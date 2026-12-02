"use strict";

const { parsePrice, normalizeRetailerText, normalizePackage, normalizeProductUrl, validateProductFields, detectRetailer, extractProduct } = require("./productImporter");
const { extractWalmartCategory, parseWalmartStoreUrl, mergeWalmartStorePrices } = require("./importers/walmart");
const { resolveAdapter } = require("./importers/registry");
const { extractGenericListing } = require("./importers/generic");
const { extractFestivalListing } = require("./importers/festival");
const { extractAldiCollection } = require("./importers/aldi");
const { suggestCatalogFacets } = require("./catalogFacets");
const { CATEGORIES } = require("./validation");

const MAX_CATEGORY_PRODUCTS = 50;
const CATEGORY_PRODUCT_CHOICES = Object.freeze([10, 25, 50]);
const CATEGORY_PARSE_TIMEOUT_MS = 1500;
const CATEGORY_ENRICHMENT_MAX_REQUESTS = 8;
const CATEGORY_ENRICHMENT_CONCURRENCY = 2;
const CONFIDENCE_RANK = Object.freeze({ unknown: 0, low: 1, medium: 2, high: 3 });

class CategoryImportError extends Error {
  constructor(code, message) { super(message); this.name = "CategoryImportError"; this.code = code; }
}

function clean(value, limit = 500) { return normalizeRetailerText(value, limit); }

function validHttpsSource(value) {
  try { return new URL(String(value || "")).protocol === "https:"; } catch { return false; }
}

function productImportReadiness(fields = {}, options = {}) {
  const quality = validateProductFields(fields, { retailerRecognized: options.retailerRecognized });
  const reasons = [...quality.reasons];
  if (!Number.isInteger(Number(options.storeId)) || Number(options.storeId) <= 0) reasons.push("store_required");
  if (options.categorySourceUrl && normalizeProductUrl(fields.product_url || fields.source_url) === normalizeProductUrl(options.categorySourceUrl)) reasons.push("product_page_required");
  if (options.hasDuplicates && !["use_existing", "create_separate"].includes(options.duplicateDecision)) reasons.push("duplicate_decision_required");
  if (options.locationConfirmable === false) reasons.push("location_confirmation_required");
  return { ready: reasons.length === 0, status: reasons.length === 0 ? "ready" : "needs_review", reasons: [...new Set(reasons)], warnings: quality.warnings, image_required: false };
}

function needsCriticalProductDetails(product = {}) {
  const fields = product.fields || {};
  return !clean(fields.name, 120) || parsePrice(fields.price) === null;
}

function sourceForField(product, field, fallback = "category_listing") {
  return product.field_origins?.[field] || product.field_methods?.[field] || fallback;
}

function mergeCategoryProductDetails(categoryProduct = {}, detail = {}) {
  const categoryPrice = parsePrice(categoryProduct.fields?.price);
  const categoryPriceConfidence = categoryProduct.confidence?.price || "unknown";
  const categoryPriceOrigin = sourceForField(categoryProduct, "price");
  const merged = {
    ...categoryProduct,
    fields: { ...(categoryProduct.fields || {}) },
    confidence: { ...(categoryProduct.confidence || {}) },
    field_origins: { ...(categoryProduct.field_origins || {}) },
    methods_used: [...new Set([...(categoryProduct.methods_used || []), ...(detail.methods_used || []).map((method) => `product_page_${method}`)])],
    warnings: [...(categoryProduct.warnings || [])]
  };
  const detailFields = detail.fields || {};
  const detailConfidence = detail.confidence || {};
  const replaceField = (field, valid = (value) => value !== null && value !== undefined && value !== "") => {
    const candidate = detailFields[field];
    if (!valid(candidate)) return false;
    const current = merged.fields[field];
    const currentValid = valid(current);
    const currentRank = CONFIDENCE_RANK[merged.confidence[field] || "unknown"];
    const detailRank = CONFIDENCE_RANK[detailConfidence[field] || "unknown"];
    if (currentValid && currentRank >= detailRank) return false;
    merged.fields[field] = candidate;
    merged.confidence[field] = detailConfidence[field] || "low";
    merged.field_origins[field] = `individual_product_page:${detail.field_methods?.[field] || "structured_data"}`;
    return true;
  };

  replaceField("name", (value) => Boolean(clean(value, 120)));
  // Detail-page prices may be package totals. Preserve the collection's
  // per-pound basis, even when the estimated total has no usable amount.
  const hasEstimatedPackageBasis = categoryProduct.fields?.is_estimated_package_price === true
    || categoryProduct.fields?.estimated_package_price != null;
  if (!hasEstimatedPackageBasis) {
    replaceField("price", (value) => parsePrice(value) !== null);
    replaceField("regular_price", (value) => parsePrice(value) !== null);
    replaceField("unit_price", (value) => parsePrice(value) !== null);
  }
  for (const field of ["brand", "sku", "gtin", "availability"]) replaceField(field, (value) => Boolean(clean(value, 120)));
  replaceField("image_url", (value) => validHttpsSource(value));

  const detailPackage = normalizePackage(detailFields.raw_size_text);
  const currentPackage = normalizePackage(merged.fields.raw_size_text);
  const detailPackageRank = CONFIDENCE_RANK[detailConfidence.raw_size_text || "unknown"];
  const currentPackageRank = CONFIDENCE_RANK[merged.confidence.raw_size_text || "unknown"];
  if (detailPackage.raw_text && (!currentPackage.raw_text || detailPackageRank > currentPackageRank)) {
    for (const field of ["raw_size_text", "quantity", "item_size", "unit", "package_type"]) {
      merged.fields[field] = field === "raw_size_text" ? detailPackage.raw_text : detailPackage[field];
      merged.confidence[field] = detailConfidence[field] || detailConfidence.raw_size_text || "medium";
      merged.field_origins[field] = `individual_product_page:${detail.field_methods?.raw_size_text || "size_normalization"}`;
    }
  }

  for (const field of Object.keys(merged.fields)) if (!merged.field_origins[field] && merged.fields[field] !== null && merged.fields[field] !== "") merged.field_origins[field] = sourceForField(categoryProduct, field);
  // Detail enrichment is additive. A missing/invalid detail value must never
  // erase a valid category-listing price or downgrade its confidence/source.
  if (categoryPrice !== null && parsePrice(merged.fields.price) === null) {
    merged.fields.price = categoryPrice;
    merged.confidence.price = categoryPriceConfidence;
    merged.field_origins.price = categoryPriceOrigin;
  }
  if (parsePrice(merged.fields.price) !== null) merged.warnings = merged.warnings.filter((warning) => !/price was not present|no reliable current price/i.test(warning));
  merged.overall_confidence = merged.confidence.name === "high" && merged.confidence.price === "high" ? "high" : clean(merged.fields.name, 120) && parsePrice(merged.fields.price) !== null ? "medium" : "low";
  merged.enrichment = { status: "updated", fetched_at: detail.extracted_at || new Date().toISOString(), source_url: detail.source_url || merged.fields.product_url || "" };
  return merged;
}

async function enrichCategoryAnalysis(analysis, options = {}) {
  const fetchProductPage = options.fetchProductPage;
  if (!analysis || analysis.url_type !== "category" || typeof fetchProductPage !== "function") return analysis;
  const maxRequests = Math.max(0, Math.min(Number(options.maxRequests) || CATEGORY_ENRICHMENT_MAX_REQUESTS, CATEGORY_ENRICHMENT_MAX_REQUESTS));
  const concurrency = Math.max(1, Math.min(Number(options.concurrency) || CATEGORY_ENRICHMENT_CONCURRENCY, CATEGORY_ENRICHMENT_CONCURRENCY));
  const targets = analysis.products.filter((product) => needsCriticalProductDetails(product) && validHttpsSource(product.fields?.product_url));
  const attempted = targets.slice(0, maxRequests);
  const targetIndexes = new Map(attempted.map((product) => [product, analysis.products.indexOf(product)]));
  let cursor = 0;
  let updated = 0;
  let failed = 0;
  const workers = Array.from({ length: Math.min(concurrency, attempted.length) }, async () => {
    while (cursor < attempted.length) {
      const product = attempted[cursor++];
      const index = targetIndexes.get(product);
      try {
        const fetched = await fetchProductPage(product.fields.product_url);
        const detail = extractProduct(fetched.body, fetched.url || product.fields.product_url, options.stores || []);
        const merged = mergeCategoryProductDetails(product, detail);
        analysis.products[index] = merged;
        if (!needsCriticalProductDetails(merged)) updated += 1;
        else {
          failed += 1;
          merged.enrichment = { status: "incomplete", source_url: product.fields.product_url };
          if (!merged.warnings.some((warning) => /additional product details/i.test(warning))) merged.warnings.push("Additional product details did not contain a valid current price.");
        }
      } catch (error) {
        failed += 1;
        analysis.products[index] = { ...product, enrichment: { status: "unavailable", code: clean(error.code, 50), source_url: product.fields.product_url }, warnings: [...(product.warnings || []), "Could not retrieve additional product details. Manual correction remains available."] };
      }
    }
  });
  await Promise.all(workers);
  for (const product of targets.slice(maxRequests)) product.enrichment = { status: "not_attempted", source_url: product.fields.product_url };
  analysis.priced_count = analysis.products.filter((product) => parsePrice(product.fields?.price) !== null).length;
  analysis.enrichment = { attempted: attempted.length, updated, failed, deferred: Math.max(0, targets.length - attempted.length), max_requests: maxRequests, concurrency };
  return analysis;
}

function categoryUrlHint(input) {
  const pageType = resolveAdapter(input).page_type;
  if (pageType === "product") return "product";
  if (["category", "search", "department", "store_category", "listing"].includes(pageType)) return "category";
  return pageType === "unsupported" ? "unknown" : pageType;
}

function scriptJson(html, warnings, deadline) {
  const values = [];
  const regex = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;
  let match;
  while ((match = regex.exec(html))) {
    if (Date.now() > deadline) throw new CategoryImportError("CATEGORY_PARSE_TIMEOUT", "Category page parsing exceeded the safety time limit.");
    const attrs = match[1];
    if (!/type\s*=\s*["'](?:application\/json|application\/ld\+json)["']/i.test(attrs) && !/id\s*=\s*["'](?:__NEXT_DATA__|__APOLLO_STATE__)["']/i.test(attrs)) continue;
    try { values.push(JSON.parse(match[2].trim())); } catch { warnings.push("One serialized-data script was malformed and ignored."); }
  }
  return values;
}

function pageTitle(html) {
  const h1 = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1];
  const title = h1 || html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "Category import";
  return clean(title.replace(/<[^>]+>/g, " ").replace(/&amp;/gi, "&"), 160);
}

function categoryLocation(html, matchedStore) {
  const visible = clean(html.replace(/<script[\s\S]*?<\/script\s*>/gi, " ").replace(/<[^>]+>/g, " "), 30000).toLowerCase();
  if (/\bjanesville\b/.test(visible)) return { confidence: "likely_janesville", evidence: "The listing mentions Janesville, but an administrator must confirm the selected store before marking its prices Confirmed Janesville." };
  return { confidence: "unknown", evidence: matchedStore?.city?.toLowerCase() === "janesville" ? "A Janesville store can be selected, but the listing did not establish that its prices apply to that location." : "The listing did not establish a Janesville price location." };
}

const IMPORT_CATEGORY_ALIASES = new Map([
  ["fresh produce", "produce"], ["fruits & vegetables", "produce"],
  ["fresh fruits", "produce"], ["fresh vegetables", "produce"], ["fruit", "produce"], ["vegetables", "produce"], ["fruit & vegetables", "produce"], ["fruits & veggies", "produce"],
  ["milk & eggs", "dairy"], ["bread & bakery", "bakery"], ["food cupboard", "pantry"], ["pantry staples", "pantry"], ["snacks & sweets", "snacks"], ["household & cleaning", "household"],
  ["meat & seafood", "meat"], ["fresh meat", "meat"], ["fresh seafood", "meat"],
  ["meat & poultry", "meat"], ["ground beef", "meat"], ["beef", "meat"], ["seafood", "meat"],
  ["dairy & eggs", "dairy"], ["frozen foods", "frozen"], ["beverages", "drinks"],
  ["bakery & bread", "bakery"], ["pantry essentials", "pantry"], ["snacks & candy", "snacks"],
  ["household essentials", "household"], ["deli", "prepared food"],
  ["baby care", "baby"], ["pet supplies", "pet"],
  ["health & personal care", "health / personal care"]
]);

function categoryFromRetailerLabel(value) {
  const label = clean(value, 100).toLowerCase().replace(/\band\b/g, "&");
  const category = IMPORT_CATEGORY_ALIASES.get(label) || label;
  return category !== "other" && CATEGORIES.includes(category) ? category : "";
}

function inferGroceryCategory(value) {
  const name = String(value || "").normalize("NFKC").toLowerCase().replace(/[’']/g, "").replace(/[-–—]/g, " ");
  // Recognize the sold product rather than an ingredient or flavor.
  if (/\b(?:dog|cat|puppy|kitten)\s+(?:food|treats?|litter|kibble|biscuits?)\b|\bcat litter\b/.test(name)) return "pet";
  if (/\b(?:diapers?|baby wipes|infant formula|baby food)\b/.test(name)) return "baby";
  if (/\b(?:toilet paper|paper towels?|trash bags?|garbage bags?|laundry detergent|dish soap|dishwasher tablets?|fabric softener|cleaning wipes|bleach|disinfectant|all purpose cleaner|aluminum foil|plastic wrap)\b/.test(name)) return "household";
  if (/\b(?:shampoo|conditioner|toothpaste|toothbrush(?:es)?|deodorant|body wash|hand soap|mouthwash|razors?|sunscreen|vitamins?|tampons?|facial tissues)\b/.test(name)) return "health / personal care";
  if (/\b(?:frozen|ice cream|ice pops?|popsicles?|sherbet|gelato)\b/.test(name)) return "frozen";
  if (/\b(?:ready to eat|rotisserie chicken|guacamole|hummus|prepared salad|deli salad|sushi|meal kit)\b/.test(name)) return "prepared food";
  if (/\b(?:canned|tinned|pickled|dried fruit|freeze dried|dehydrated|applesauce|jam|jelly|preserves|salsa|sauces?|seasonings?|spices?|vinegar|cooking oil|olive oil|avocado oil|coconut oil|vegetable oil|peanut butter|nut butter|salad dressing|flour|sugar|rice|pasta|noodles|oatmeal|cereal|beans in|baking powder|baking soda|broth|stock cubes?|soup|gravy|canned beans|lentils|ketchup|mustard|mayonnaise)\b/.test(name)) return "pantry";
  if (/\b(?:cookies?|crackers?|pretzels?|popcorn|potato chips|tortilla chips|veggie chips|fruit snacks?|trail mix|granola bars?|protein bars?|candy|chocolate bars?|jerky|gummies)\b/.test(name)) return "snacks";
  if (/\b(?:juice|lemonade|coffee|tea bags?|iced tea|green tea|black tea|herbal tea|sparkling water|bottled water|soda|soft drinks?|energy drinks?|sports drinks?|coconut water|drink mix)\b/.test(name)) return "drinks";
  if (/\b(?:bread|bagels?|buns?|croissants?|muffins?|donuts?|doughnuts?|cakes?|cupcakes?|pastr(?:y|ies)|tortillas?|pita|rolls?)\b/.test(name) && !/\b(?:egg rolls?|spring rolls?|sushi rolls?|fruit rolls?|breaded)\b/.test(name)) return "bakery";
  if (/\b(?:milk|yog[hu]+rts?|cheese|cream cheese|sour cream|cottage cheese|heavy cream|whipping cream|half and half|eggs?|butter|kefir)\b/.test(name) && !/\b(?:egg rolls?|egg noodles?|egg salad|butter lettuce|butter beans|butter cookies|butter flavored|cheese flavored)\b/.test(name)) return "dairy";
  if (/\b(?:avocados?|apples?|bananas?|oranges?|mandarins?|clementines?|tangerines?|grapefruits?|lemons?|limes?|grapes?|strawberr(?:y|ies)|blueberr(?:y|ies)|raspberr(?:y|ies)|blackberr(?:y|ies)|berries|pears?|peaches?|plums?|nectarines?|cherr(?:y|ies)|pineapples?|mango(?:es|s)?|kiwis?|melons?|watermelons?|cantaloupes?|papayas?|pomegranates?|tomatoes?|potatoes?|sweet potatoes?|carrots?|broccoli|cauliflower|cucumbers?|lettuce|spinach|kale|cabbage|celery|onions?|garlic|bell peppers?|jalapenos?|zucchini|squash|asparagus|radishes?|mushrooms?|green beans?|snap peas|brussels sprouts|beets?|cilantro|parsley|fresh basil|fresh mint|fresh herbs|sweet corn|corn on the cob)\b/.test(name) && !/\b(?:flavou?red|extract|powder|chips|dip|smoothie|beverage|dessert|pie|salad dressing|plant based|dinner|meal|sausage|sandwich|pizza|seasoned|chicken|beef|pork|turkey|salmon|tuna|shrimp|steak)\b/.test(name)) return "produce";
  return "";
}

function importedProductCategory(fields = {}, adapter) {
  for (const value of [fields.department, ...String(fields.category || "").split(/\s*[>›|]\s*/)]) {
    const category = categoryFromRetailerLabel(value);
    if (category) return category;
  }
  const name = fields.name || "";
  const inferred = inferGroceryCategory(name);
  if (inferred) return inferred;
  // ALDI can supply a broad product type while naming the cut in the title.
  const meatCut = /\b(?:steaks?|ground beef|(?:bottom round|top round|eye of round|sirloin(?: tip)?|chuck|rump|ribeye|prime rib) roasts?)\b/i;
  const excluded = /\b(?:sauce|seasoning|chips|pizza|sandwich|jerky|frozen|plant.based|vegan|vegetarian|style|flavou?red|fries|tomato|mushroom|dinner|meal|soup|gravy)\b/i;
  if (adapter === "aldi" && !excluded.test(name)) {
    const classification = suggestCatalogFacets(fields, "meat");
    if (classification?.cut || classification?.type || meatCut.test(name) || meatCut.test(fields.product_type || "")) return "meat";
  }
  return inferGroceryCategory(fields.product_type || fields.subcategory || fields.category) || "other";
}

function catalogClassification(fields, adapter) {
  const category = importedProductCategory(fields, adapter);
  const retailerPath = String(fields.category || "").split(/\s*[>›|]\s*/);
  if (categoryFromRetailerLabel(retailerPath[0]) === category) retailerPath.shift();
  const catalog_facets = suggestCatalogFacets({ ...fields, category: retailerPath.join(" > ") }, category);
  return { ...fields, catalog_category: category, catalog_facets, meat_classification: category === "meat" ? catalog_facets : null };
}

function extractCategory(htmlInput, pageUrl, stores = [], requestedMax = 25, options = {}) {
  const html = String(htmlInput || "");
  const maxProducts = CATEGORY_PRODUCT_CHOICES.includes(Number(requestedMax)) ? Number(requestedMax) : 25;
  const deadline = Date.now() + CATEGORY_PARSE_TIMEOUT_MS;
  const warnings = [];
  const context = { pageUrl, maxProducts, deadline, timeoutError: () => new CategoryImportError("CATEGORY_PARSE_TIMEOUT", "Category page parsing exceeded the safety time limit."), aldiCollection: options.aldiCollection, aldiContext: options.aldiContext || options.aldiCollection?.__aldiContext };
  const values = scriptJson(html, warnings, deadline);
  const resolution = resolveAdapter(pageUrl);
  const adapter = resolution.adapter;
  let products = [];
  if (adapter === "walmart") {
    products = extractWalmartCategory(values, context);
  } else if (adapter === "aldi" && context.aldiCollection) {
    products = extractAldiCollection(context.aldiCollection, pageUrl, maxProducts).products;
  } else if (adapter === "festival") {
    products = extractFestivalListing(html, context);
  } else {
    products = extractGenericListing(values, context);
  }
  // Retailer adapters and schema.org ItemList/Product collections are authoritative.
  // Never recursively harvest arbitrary application state or recommendation modules.
  if (Date.now() > deadline) throw context.timeoutError();
  const retailer = detectRetailer(pageUrl, "", stores);
  const matchedStore = stores.find((store) => String(store.id) === String(retailer.store_id));
  const aldiContext = context.aldiContext || {};
  const aldiPostalMatchesJanesville = String(aldiContext.postalCode || "") === "53546";
  const aldiCityMatchesJanesville = !aldiContext.city || String(aldiContext.city).toLowerCase() === "janesville";
  const aldiStore = adapter === "aldi" && aldiPostalMatchesJanesville && aldiCityMatchesJanesville
    ? stores.find((store) => /aldi/i.test(String(store.name || "")) && String(store.city || "").toLowerCase() === "janesville")
    : null;
  if (aldiStore) {
    retailer.store_id = aldiStore.id;
    retailer.retailer_name = aldiStore.name;
  }
  const walmartStore = parseWalmartStoreUrl(pageUrl);
  const location = walmartStore
    ? { confidence: "confirmed_store_source", evidence: `The retailer URL establishes Walmart store #${walmartStore.retailer_store_id}.` }
    : adapter === "aldi" && aldiStore && aldiPostalMatchesJanesville && aldiContext.source === "configured_janesville"
      ? { confidence: "likely_janesville", evidence: "The ALDI Janesville catalog was requested. Confirm the exact store before approving its prices." }
      : adapter === "aldi" && aldiStore && aldiPostalMatchesJanesville
      ? { confidence: "confirmed_janesville", evidence: `ALDI GraphQL storefront matched ${aldiStore.name} with postal code ${aldiContext.postalCode}.` }
      : categoryLocation(html, matchedStore || aldiStore);
  products = products.map((item) => {
    const price = parsePrice(item.fields?.price);
    const priceSource = walmartStore && price !== null ? { type: "retailer_store_page", url: pageUrl, retailer_store_id: walmartStore.retailer_store_id, retailer_store_slug: walmartStore.retailer_store_slug, retrieved_at: new Date().toISOString(), location_confirmation_method: "retailer_store_page" } : null;
    const readiness = productImportReadiness(item.fields, { storeId: retailer.store_id, retailerRecognized: retailer.recognized, categorySourceUrl: pageUrl, locationConfirmable: location.confidence === "confirmed_janesville" || location.confidence === "confirmed_store_source" });
    return { ...item, fields: catalogClassification(item.fields, adapter), category_relevance: item.category_relevance || "medium", selected_by_default: item.selected_by_default !== false && item.category_relevance !== "low", retailer, location, price_source: priceSource || item.price_source, warnings: [...new Set([...(item.warnings || []), ...readiness.warnings])], readiness };
  });
  const paginationLikely = /(?:[?&](?:page|p)=\d+|rel=["']next["']|pagination|load more|next page)/i.test(html);
  if (paginationLikely) warnings.push("Additional products may exist on other pages. Only the supplied page was analyzed.");
  if (products.length >= maxProducts) warnings.push(`Detection stopped at the selected ${maxProducts}-product limit.`);
  if (!products.length) warnings.push("No safely parseable product listing items were detected.");
  const pricedCount = products.filter((item) => parsePrice(item.fields?.price) !== null).length;
  return { url_type: products.length ? "category" : "unsupported", page_type: resolution.page_type, source_type: walmartStore ? "walmart_store_category" : resolution.page_type === "search" ? "search" : "category", walmart_store: walmartStore, source_url: pageUrl, extracted_at: new Date().toISOString(), category_title: pageTitle(html), adapter, adapter_label: resolution.retailer?.label || "Generic structured data", capabilities: resolution.retailer?.capabilities || null, retailer, location, products: products.slice(0, maxProducts), detected_count: Math.min(products.length, maxProducts), priced_count: Math.min(pricedCount, maxProducts), max_products: maxProducts, pagination_likely: paginationLikely, warnings };
}

function mergeWalmartStoreAnalysis(discovery, storeAnalysis, expectedStore) {
  if (!discovery || !storeAnalysis || storeAnalysis.source_type !== "walmart_store_category") return discovery;
  const actual = storeAnalysis.walmart_store;
  if (!expectedStore || !actual || String(expectedStore.retailer_store_id) !== String(actual.retailer_store_id) || expectedStore.retailer_store_slug !== actual.retailer_store_slug) {
    discovery.warnings = [...(discovery.warnings || []), `Walmart store source did not match the selected Grocery Radar store${actual?.retailer_store_id ? ` (received #${actual.retailer_store_id})` : ""}.`];
    discovery.store_enrichment = { status: "store_mismatch", expected_store_id: String(expectedStore?.retailer_store_id || ""), actual_store_id: String(actual?.retailer_store_id || "") };
    return discovery;
  }
  discovery.products = mergeWalmartStorePrices(discovery.products, storeAnalysis.products, { ...actual, source_url: storeAnalysis.source_url, retrieved_at: storeAnalysis.extracted_at });
  discovery.store_enrichment = { status: "completed", retailer_store_id: actual.retailer_store_id, retailer_store_slug: actual.retailer_store_slug, source_url: storeAnalysis.source_url, matched: discovery.products.filter((product) => product.price_source?.type === "retailer_store_page").length };
  return discovery;
}

function analyzePage(html, pageUrl, stores = [], options = {}) {
  const hint = categoryUrlHint(pageUrl);
  if (hint === "category") {
    const categoryOptions = options.aldiCollection ? { aldiCollection: options.aldiCollection, aldiContext: options.aldiContext || options.aldiCollection.__aldiContext } : {};
    return extractCategory(html, pageUrl, stores, options.maxProducts, categoryOptions);
  }
  const product = extractProduct(html, pageUrl, stores);
  if (product.fields?.name && (product.fields.price !== undefined || product.fields.sku || product.fields.gtin)) return { url_type: "product", extraction: { ...product, fields: catalogClassification(product.fields, resolveAdapter(pageUrl).adapter) } };
  const category = extractCategory(html, pageUrl, stores, options.maxProducts, options.aldiCollection ? { aldiCollection: options.aldiCollection, aldiContext: options.aldiContext || options.aldiCollection.__aldiContext } : {});
  return category.products.length > 1 ? category : { url_type: "unsupported", source_url: pageUrl, warnings: [...(category.warnings || []), "The page was not recognized as an individual product or product listing."] };
}

module.exports = { MAX_CATEGORY_PRODUCTS, CATEGORY_PRODUCT_CHOICES, CATEGORY_PARSE_TIMEOUT_MS, CATEGORY_ENRICHMENT_MAX_REQUESTS, CATEGORY_ENRICHMENT_CONCURRENCY, CategoryImportError, categoryUrlHint, productImportReadiness, needsCriticalProductDetails, mergeCategoryProductDetails, enrichCategoryAnalysis, extractCategory, analyzePage, mergeWalmartStoreAnalysis };
