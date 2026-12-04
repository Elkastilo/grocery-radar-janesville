"use strict";

const { parsePrice, normalizeRetailerText, normalizePackage, normalizeProductUrl, validateProductFields, detectRetailer, extractProduct } = require("./productImporter");
const { extractWalmartCategory, parseWalmartStoreUrl, mergeWalmartStorePrices } = require("./importers/walmart");
const { resolveAdapter, festivalSourceRestriction } = require("./importers/registry");
const { extractGenericListing } = require("./importers/generic");
const { extractFestivalListing } = require("./importers/festival");
const { extractAldiCollection, ALDI_FULL_COLLECTION_LIMIT } = require("./importers/aldi");
const { suggestCatalogFacets } = require("./catalogFacets");
const { identifyForm, descriptionForm, validateProductForm } = require("./productFormValidation");
const { CATEGORIES } = require("./validation");
const { inferGroceryCategory, frozenDessertType, isAldiFrozenCollection, snackProductIdentity, eggProductIdentity, dairyProductIdentity, petProductIdentity, bakeryProductIdentity, householdProductIdentity, householdSupportingEvidence, personalCareIdentity, personalCareEvidence, babyProductIdentity, babySupportingEvidence } = require("./groceryCategory");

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

// A usable price is not evidence that the item has been understood.
function needsClassificationDetails(product={}) {
  const f=product.fields||{};
  return Boolean(f.classification_review_reason||!f.catalog_facets?.type||f.catalog_category==="other");
}
function detailIdentityMatches(listing={},detail={}) {
  const norm=v=>String(v||"").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
  const a=norm(listing.name),b=norm(detail.name);
  if(!a||!b||a!==b)return false;
  if(listing.sku&&detail.sku&&norm(listing.sku)!==norm(detail.sku))return false;
  if(listing.gtin&&detail.gtin&&norm(listing.gtin)!==norm(detail.gtin))return false;
  if(listing.brand&&detail.brand&&norm(listing.brand)!==norm(detail.brand))return false;
  if(listing.raw_size_text&&detail.raw_size_text&&norm(listing.raw_size_text)!==norm(detail.raw_size_text))return false;
  return true;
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
  if(detailIdentityMatches(categoryProduct.fields,detailFields)){
    for(const field of ["retailer_description","department","category","subcategory","product_type"])replaceField(field,value=>Boolean(clean(value,500)));
    // Re-run the same classifier after evidence changes, including the source collection.
    if(categoryProduct.fields?.catalog_category){
      const adapter=resolveAdapter(merged.fields.product_url||detail.source_url||"").adapter;
      merged.fields=catalogClassification(merged.fields,adapter);
    }
  }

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
  const critical=analysis.products.filter(product=>needsCriticalProductDetails(product)&&validHttpsSource(product.fields?.product_url));
  const classification=options.enrichClassification===true?analysis.products.filter(product=>!needsCriticalProductDetails(product)&&needsClassificationDetails(product)&&validHttpsSource(product.fields?.product_url)):[];
  const targets=[...critical,...classification];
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
        const classificationOnly=!needsCriticalProductDetails(product)&&needsClassificationDetails(product);
        if (!needsCriticalProductDetails(merged)&&(!classificationOnly||!needsClassificationDetails(merged))) updated += 1;
        else {
          failed += 1;
          merged.enrichment = { status: "incomplete", source_url: product.fields.product_url };
          if (!merged.warnings.some((warning) => /additional product details/i.test(warning))) merged.warnings.push(classificationOnly?"Additional product details did not resolve the classification.":"Additional product details did not contain a valid current price.");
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
  ["baby care", "baby"], ["baby items","baby"], ["baby health care","baby"], ["baby bath","baby"], ["baby toys","baby"], ["diapers & wipes","baby"], ["baby food & drinks","baby"], ["pet supplies", "pet"],
  ["health & personal care", "health / personal care"]
]);

function categoryFromRetailerLabel(value) {
  const label = clean(value, 100).toLowerCase().replace(/\band\b/g, "&");
  const category = IMPORT_CATEGORY_ALIASES.get(label) || label;
  return category !== "other" && CATEGORIES.includes(category) ? category : "";
}

// Specific product-type taxonomy outranks broad merchandising departments.
const SPECIFIC_RETAILER_TYPES = [
  ["frozen", /^(?:frozen (?:foods?|meals?|entrees?|pizzas?|appetizers?|snacks?|fruit|vegetables?|seafood|meat|poultry|bread|desserts?|breakfast foods?)|ice cream(?: & (?:desserts|novelties))?|ice cream novelties)$/],
  ["prepared food", /^(?:refrigerated dips(?: & spreads)?|deli dips(?: & spreads)?|tzatziki|hummus|deli salads?|prepared salads?|prepared meals?|deli meats?|rotisserie chicken)$/],
  ["dairy", /^(?:refrigerated desserts?|refrigerated puddings?|cream cheese|spreadable cheese|yogurt|yoghurt|milk|eggs|cheese|butter & margarine)$/],
  ["snacks", /^(?:candy(?: & chocolate)?|chocolate candy|gummy candy|gummies|caramels|hard candy|chewy candy|fruit chews|meat snacks|jerky|snack cakes|rice snacks|potato chips|tortilla chips|pretzels|crackers|popcorn|trail mix)$/],
  ["pantry", /^(?:pasta sauce|canned (?:foods?|fruit|vegetables?|beans|fish|meat)|dried pasta|dry pasta|rice & grains|baking supplies|herbs & spices|oils & vinegars|shelf.stable meals)$/],
  ["drinks", /^(?:fruit juice|vegetable juice|sparkling water|bottled water|energy drinks|sports drinks|soft drinks|coffee|tea)$/],
  ["bakery", /^(?:fresh bread|bakery bread|buns & rolls|bagels|english muffins|bakery pastries)$/],
  ["produce", /^(?:fresh (?:fruit|vegetables?|herbs|mushrooms)|fresh.cut fruit|fresh.cut vegetables)$/],
  ["meat", /^(?:fresh (?:beef|pork|chicken|turkey|fish|seafood|meat|poultry)|ground beef|ground turkey|beef steaks|pork chops)$/],
  ["household", /^(?:laundry detergent|dishwashing detergent|paper products|cleaning supplies|trash bags|household cleaners)$/],
  ["health / personal care", /^(?:oral care|hair care|skin care|deodorant|first aid|personal hygiene)$/],
  ["baby", /^(?:baby food|infant formula|diapers|baby wipes)$/],
  ["pet", /^(?:dog food|cat food|dog treats|cat treats|cat litter|pet supplies)$/]
];
function specificRetailerDepartments(fields={}) {
  const values=[fields.product_type,fields.subcategory,...String(fields.category||"").split(/\s*[>›|]\s*/)].map(v=>clean(v,100).toLowerCase().replace(/\band\b/g,"&"));
  const matches=new Set();
  for(const value of values)for(const [department,pattern] of SPECIFIC_RETAILER_TYPES)if(pattern.test(value))matches.add(department);
  return [...matches];
}
function classificationEvidence(fields={},adapter) {
  const collection=String(fields.collection_context||"").toLowerCase();
  const petIdentity=petProductIdentity(fields);
  if(petIdentity?.facets?.type)return {department:"pet",source:"pet_product_identity",conflict:specificRetailerDepartments(fields).some(t=>t!=="pet")?"Pet product identity and retailer product type disagree.":""};
  const baby=babyProductIdentity(fields), babyEvidence=babySupportingEvidence(fields);
  if(baby){const f=baby.facets,e=babyEvidence?.facets;const compatiblePuree=e?.type==="Baby Food"&&f.type===e.type&&[e.cut,f.cut].includes("Purees")&&[e.cut,f.cut].includes("Puree Pouches");return {department:"baby",source:"baby_product_identity",conflict:babyEvidence?.conflict||((e&&(e.type!==f.type||(e.cut&&f.cut&&e.cut!==f.cut&&!compatiblePuree)))||specificRetailerDepartments(fields).some(t=>t!=="baby")?"Baby product title and retailer evidence disagree; verify product.":"")};}
  const personal=personalCareIdentity(fields), personalEvidence=personalCareEvidence(fields);
  if(personal){const f=personal.facets,e=personalEvidence?.facets;const compatibleSet=f.type==="Beauty Gift Sets"&&e?.type==="Bath & Body"&&/\b(?:gift set|soap.*lotion.*set|hand wash.*lotion.*set)\b/i.test(fields.name||"")&&(!e.cut||(f.cut==="Hand Care Sets"&&e.cut==="Hand & Foot Care"));return {department:personal.department,source:"personal_care_identity",conflict:personalEvidence?.conflict||((e&&!compatibleSet&&(e.type!==f.type||(e.cut&&f.cut&&e.cut!==f.cut)))||specificRetailerDepartments(fields).some(t=>t!==personal.department)?"Personal care title and retailer evidence disagree; verify product.":"")};}
  const householdIdentity=householdProductIdentity(fields);
  const householdEvidence=householdSupportingEvidence(fields);
  if(householdIdentity?.facets?.type){
    const mismatch=householdEvidence&&(householdEvidence.facets.type!==householdIdentity.facets.type||(householdEvidence.facets.cut&&householdIdentity.facets.cut&&householdEvidence.facets.cut!==householdIdentity.facets.cut));
    return {department:"household",source:"household_product_identity",conflict:householdEvidence?.conflict||(mismatch||specificRetailerDepartments(fields).some(t=>t!=="household")?"Household product title and retailer evidence disagree; verify product type.":"")};
  }
  if(adapter==="aldi"&&isAldiFrozenCollection(collection))return {department:"frozen",source:"dedicated_collection"};
  if(frozenDessertType(fields))return {department:"frozen",source:"frozen_product_identity"};
  const types=specificRetailerDepartments(fields);
  const identity=petIdentity||householdIdentity||bakeryProductIdentity(fields)||dairyProductIdentity(fields)||snackProductIdentity(fields)||eggProductIdentity(fields);
  const title=String(fields.name||"").normalize("NFKC").toLowerCase().replace(/[’']/g,"").replace(/[-–—]/g," ");
  // Whole sold-product phrases provide a second independent clue, even
  // when a retailer labels an item by an ingredient or promotion.
  const titleEvidence=[
    ["pet",/\b(?:dog|cat|puppy|kitten) (?:food|treats?|litter|kibble)\b/],
    ["baby",/\b(?:infant formula|baby food|baby wipes|diapers?)\b/],
    ["household",/\b(?:laundry detergent|dishwasher tablets?|toilet paper|paper towels?|trash bags?)\b/],
    ["health / personal care",/\b(?:toothpaste|mouthwash|body wash|deodorant|shampoo|sunscreen)\b/],
    ["frozen",/\b(?:corn dogs?|frozen (?:pizza|meals?|entrees?|fruit|vegetables?|seafood|chicken|waffles?|yogurt)|ice cream sandwiches?)\b/],
    ["pantry",/\b(?:chicken noodle soup|tomato soup|pasta sauce|spaghetti sauce|canned (?:beans|corn|tuna|tomatoes|vegetables)|(?:cake|brownie|pancake|waffle) mix)\b/],
    ["snacks",/\b(?:tortilla chips?|potato chips?|cheese puffs?|rice snacks?|fruit snacks?|peanut butter cups?|gummy candy|sandwich cookies?)\b/],
    ["drinks",/\b(?:orange juice|apple juice|cranberry juice|sparkling water|energy drinks?|sports drinks?)\b/],
    ["prepared food",/\b(?:rotisserie chicken|hummus|tzatziki|deli salad|prepared salad)\b/]
  ];
  const titleTypes=[...new Set(titleEvidence.filter(([,pattern])=>pattern.test(title)).map(([department])=>department))];
  // Exclude mixes, flavorings and combination titles from automatic title
  // precedence. Their retailer evidence remains available for review.
  const titleDepartment=titleTypes.length===1&&!/\b(?:flavou?red|flavou?ring|extract|seasoning|syrup|with a side of|variety assortment)\b/.test(title)?titleTypes[0]:"";
  if(titleDepartment&&!identity)return {department:titleDepartment,source:"whole_product_phrase",conflict:types.some(t=>t!==titleDepartment)?"Product name and retailer product type disagree.":""};
  if(identity)return {department:identity.department,source:"product_identity",conflict:types.some(t=>t!==identity.department)?"Product identity and retailer product type disagree.":""};
  const form=identifyForm(fields.name)||descriptionForm(fields.retailer_description);
  if(form)return {department:form.department,source:"product_form_evidence",conflict:types.some(t=>t!==form.department)?"Product form and retailer product type disagree.":""};
  if(babyEvidence){const inferred=inferGroceryCategory(fields.name);if(inferred&&inferred!=="baby")return {department:inferred,source:"conflicting_baby_evidence",conflict:"Baby retailer evidence and title disagree; verify product."};if(!types.some(t=>t!=="baby"))return {department:"baby",source:"baby_supporting_evidence",conflict:babyEvidence.conflict||(!babyEvidence.facets.cut?"Baby product type is broad; verify specific form.":"")};}
  if(householdEvidence){
    const titleInference=inferGroceryCategory(fields.name);
    if(titleInference&&titleInference!=="household")return {department:titleInference,source:"conflicting_household_evidence",conflict:"Product name and household retailer evidence disagree; verify product."};
    if(!types.some(t=>t!=="household"))return {department:"household",source:householdEvidence.source,conflict:householdEvidence.conflict||(!householdEvidence.facets.cut?"Household product type is broad; verify the specific product form.":"")};
  }
  if(personalEvidence){const inferred=inferGroceryCategory(fields.name);if(inferred&&inferred!=="health / personal care")return {department:inferred,source:"conflicting_personal_care_evidence",conflict:"Personal care evidence and title disagree; verify product."};if(!types.some(t=>t!==personalEvidence.department))return {department:personalEvidence.department,source:"personal_care_supporting_evidence",conflict:personalEvidence.conflict||(!personalEvidence.facets.cut?"Personal care product type is broad; verify the specific product.":"")};}
  if(types.length===1)return {department:types[0],source:"retailer_product_type"};
  if(types.length>1)return {department:"",source:"conflicting_retailer_types",conflict:"Retailer product types disagree."};
  return null;
}

function importedProductCategory(fields = {}, adapter) {
  const evidence=classificationEvidence(fields,adapter);
  if(evidence?.department) return evidence.department;
  for (const value of [fields.department, ...String(fields.category || "").split(/\s*[>›|]\s*/)]) {
    const category = categoryFromRetailerLabel(value);
    if (category) return category;
  }
  const name = fields.name || "";
  const inferred = inferGroceryCategory(name);
  if (inferred) return inferred;
  // Preserve the known department for unidentified items in the dedicated household collection.
  // This is not evidence of a specific product type; unknown types still require review.
  if(adapter==="aldi"&&/^rc-all-baby-items\/?$/i.test(String(fields.collection_context||"")))return "baby";
  if(adapter==="aldi"&&/^rc-all-personal-care\/?$/i.test(String(fields.collection_context||"")))return "health / personal care";
  if(adapter==="aldi"&&/^rc-all-household-essentials\/?$/i.test(String(fields.collection_context||"")))return "household";
  // ALDI can supply a broad product type while naming the cut in the title.
  const meatCut = /\b(?:steaks?|ground beef|(?:bottom round|top round|eye of round|sirloin(?: tip)?|chuck|rump|ribeye|prime rib) roasts?)\b/i;
  const excluded = /\b(?:sauce|seasoning|chips|pizza|sandwich|jerky|frozen|plant.based|vegan|vegetarian|style|flavou?red|fries|tomato|mushroom|dinner|meal|soup|gravy)\b/i;
  if (adapter === "aldi" && !excluded.test(name)) {
    const classification = suggestCatalogFacets(fields, "meat");
    if (classification?.cut || classification?.type || meatCut.test(name) || meatCut.test(fields.product_type || "")) return "meat";
  }
  return inferGroceryCategory(fields.product_type || fields.subcategory || fields.category) || "other";
}

// A source URL slug is not authoritative, but an explicit conflicting brand
// is a reason to verify identity, never a reason to rewrite a product.
function personalCareSourceConflict(fields,adapter,category,facets){
  if(adapter!=="aldi"||category!=="health / personal care")return "";
  const name=String(fields.name||"").toLowerCase(),brand=String(fields.brand||"").toLowerCase().trim();
  const slug=String(fields.product_url||"").match(/^https:\/\/(?:www\.)?aldi\.us\/store\/aldi\/products\/\d+-([^/?#]+)/i)?.[1]?.toLowerCase()||"";
  const known=[["old spice","old-spice"],["secret","secret"],["lacura","lacura"],["my beauty spot","my-beauty-spot"]];
  const titleBrand=known.find(([label])=>name.startsWith(label+" "));
  const urlBrand=known.find(([,prefix])=>slug.startsWith(prefix+"-"));
  if(titleBrand&&((brand&&known.some(([label])=>label===brand)&&brand!==titleBrand[0])||(urlBrand&&urlBrand[0]!==titleBrand[0])))return "Product title, brand or source URL disagree; verify the exact item before approval.";
  if(facets?.type==="Deodorant"&&!facets.cut)return "Deodorant form is not established; verify stick, spray, roll-on or gel.";
  return "";
}

function catalogClassification(fields, adapter) {
  const category = importedProductCategory(fields, adapter);
  const retailerPath = String(fields.category || "").split(/\s*[>›|]\s*/);
  if (categoryFromRetailerLabel(retailerPath[0]) === category) retailerPath.shift();
  let catalog_facets = suggestCatalogFacets({ ...fields, category: retailerPath.join(" > ") }, category);
  const evidence=classificationEvidence(fields,adapter);
  const householdEvidence=householdSupportingEvidence(fields);
  const householdConflict=householdEvidence&&(householdEvidence.conflict||(category!=="household"?"Household retailer evidence conflicts with the inferred department; verify product.":""));
  const personalEvidence=personalCareEvidence(fields);
  const personalConflict=personalEvidence&&(personalEvidence.conflict||(!["health / personal care","personal care"].includes(category)?"Personal care evidence conflicts with inferred department; verify product.":""));
  const babyEvidence=babySupportingEvidence(fields);
  const babyConflict=babyEvidence&&(babyEvidence.conflict||(category!=="baby"?"Baby retailer evidence conflicts with inferred department; verify product.":""));
  const babyCollectionConflict=adapter==="aldi"&&/^rc-all-baby-items\/?$/i.test(String(fields.collection_context||""))&&category!=="baby"?"Product classified outside baby collection; verify department.":"";
  const babyFormConflict=category==="baby"&&catalog_facets?.type==="Infant Formula"&&!catalog_facets.cut?"Infant formula form not established; verify package label.":"";
  const sourceConflict=personalCareSourceConflict(fields,adapter,category,catalog_facets);
  const collectionConflict=adapter==="aldi"&&/^rc-all-personal-care\/?$/i.test(String(fields.collection_context||""))&&!["health / personal care","personal care"].includes(category)?"Product classified outside the personal care collection; verify department.":"";
  const validation=validateProductForm(fields,category,catalog_facets,{dedicatedFrozen:adapter==="aldi"&&isAldiFrozenCollection(fields.collection_context)});
  if(!catalog_facets?.type&&validation.form?.department===category)catalog_facets=validation.form.facets;
  return { ...fields, catalog_category: category, catalog_facets, meat_classification: category === "meat" ? catalog_facets : null, classification_source:evidence?.source || "department_or_name_inference", classification_review_reason:sourceConflict || evidence?.conflict || babyConflict || babyCollectionConflict || babyFormConflict || householdConflict || personalConflict || collectionConflict || validation.reason || (!catalog_facets?.type || category==="other" ? "Unrecognized product type; review retailer evidence." : category==="pet" && /^(?:Dog|Cat|Pet) Food$/.test(catalog_facets.type) && !catalog_facets.cut ? "Pet food form is not established; confirm dry, wet, fresh or topper from retailer evidence." : ""), classification_validation:validation.reason?"conflicting":validation.form?"corroborated":"limited_evidence" };
}

function extractCategory(htmlInput, pageUrl, stores = [], requestedMax = 25, options = {}) {
  const restriction = festivalSourceRestriction(pageUrl);
  if (restriction) return { url_type:"unsupported", source_url:pageUrl, products:[], detected_count:0, priced_count:0, warnings:[restriction], collection_coverage:{complete:false,stop_reason:"festival_source_restricted"} };
  const html = String(htmlInput || "");
  const maxProducts = Number(requestedMax) === ALDI_FULL_COLLECTION_LIMIT && resolveAdapter(pageUrl).adapter === "aldi" ? ALDI_FULL_COLLECTION_LIMIT : CATEGORY_PRODUCT_CHOICES.includes(Number(requestedMax)) ? Number(requestedMax) : 25;
  const deadline = Date.now() + CATEGORY_PARSE_TIMEOUT_MS;
  const warnings = [];
  const context = { pageUrl, maxProducts, deadline, timeoutError: () => new CategoryImportError("CATEGORY_PARSE_TIMEOUT", "Category page parsing exceeded the safety time limit."), aldiCollection: options.aldiCollection, aldiContext: options.aldiContext || options.aldiCollection?.__aldiContext };
  const values = scriptJson(html, warnings, deadline);
  const resolution = resolveAdapter(pageUrl);
  const adapter = resolution.adapter;
  let products = [];
  let collectionCoverage = null;
  if (adapter === "walmart") {
    products = extractWalmartCategory(values, context);
  } else if (adapter === "aldi" && context.aldiCollection) {
    const extracted = extractAldiCollection(context.aldiCollection, pageUrl, maxProducts);
    products = extracted.products;
    collectionCoverage = context.aldiCollection.__aldiCoverage || {...extracted.coverage,request_count:1,scope:"limited",requested_limit:maxProducts,stop_reason:"single_request"};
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
    return { ...item, fields: catalogClassification({...item.fields, collection_context: adapter === "aldi" ? new URL(pageUrl).pathname.split("/").pop() : ""}, adapter), category_relevance: item.category_relevance || "medium", selected_by_default: item.selected_by_default !== false && item.category_relevance !== "low", retailer, location, price_source: priceSource || item.price_source, warnings: [...new Set([...(item.warnings || []), ...readiness.warnings])], readiness };
  });
  const paginationLikely = /(?:[?&](?:page|p)=\d+|rel=["']next["']|pagination|load more|next page)/i.test(html);
  if (collectionCoverage) {
    if (!collectionCoverage.complete) warnings.push("ALDI collection coverage is incomplete or unverified. Additional products may exist. Do not treat these results as the entire collection.");
    if (collectionCoverage.identity_unverified) warnings.push("Retailer item IDs could not be reconciled with returned product records. Missing count is unknown.");
    if (collectionCoverage.missing_id_count) warnings.push(`ALDI listed ${collectionCoverage.missing_id_count} product IDs without matching returned product records.`);
    if (collectionCoverage.unparseable_count) warnings.push(`${collectionCoverage.unparseable_count} retailer records lacked a usable product name or identity.`);
    if (collectionCoverage.omitted_count) warnings.push(`${collectionCoverage.omitted_count} unique returned products exceeded the selected limit.`);
    if (collectionCoverage.duplicate_count) warnings.push(`${collectionCoverage.duplicate_count} repeated retailer product IDs were removed.`);
  } else {
    if (paginationLikely) warnings.push("Additional products may exist on other pages. Only the supplied page was analyzed.");
    if (products.length >= maxProducts) warnings.push(`Detection stopped at the selected ${maxProducts}-product limit.`);
  }
  if (!products.length) warnings.push("No safely parseable product listing items were detected.");
  const pricedCount = products.filter((item) => parsePrice(item.fields?.price) !== null).length;
  return { url_type: products.length ? "category" : "unsupported", page_type: resolution.page_type, source_type: walmartStore ? "walmart_store_category" : resolution.page_type === "search" ? "search" : "category", walmart_store: walmartStore, source_url: pageUrl, extracted_at: new Date().toISOString(), category_title: pageTitle(html), adapter, adapter_label: resolution.retailer?.label || "Generic structured data", capabilities: resolution.retailer?.capabilities || null, retailer, location, products: products.slice(0, maxProducts), detected_count: Math.min(products.length, maxProducts), priced_count: Math.min(pricedCount, maxProducts), max_products: maxProducts, pagination_likely: collectionCoverage ? !collectionCoverage.complete : paginationLikely, collection_coverage: collectionCoverage, warnings };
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
  const restriction = festivalSourceRestriction(pageUrl);
  if (restriction) return {url_type:"unsupported",source_url:pageUrl,products:[],warnings:[restriction]};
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

module.exports = { MAX_CATEGORY_PRODUCTS, CATEGORY_PRODUCT_CHOICES, CATEGORY_PARSE_TIMEOUT_MS, CATEGORY_ENRICHMENT_MAX_REQUESTS, CATEGORY_ENRICHMENT_CONCURRENCY, CategoryImportError, categoryUrlHint, productImportReadiness, needsCriticalProductDetails, mergeCategoryProductDetails, enrichCategoryAnalysis, extractCategory, analyzePage, mergeWalmartStoreAnalysis, specificRetailerDepartments, catalogClassification, needsClassificationDetails, detailIdentityMatches };
