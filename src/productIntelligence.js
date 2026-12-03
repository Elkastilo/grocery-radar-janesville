"use strict";

const CLAIMS = [["Gluten-free",/\bgluten free\b/],["Organic",/\borganic\b/],["Sugar-free",/\bsugar free\b/],["Lactose-free",/\blactose free\b/],["Vegan",/\bvegan\b/],["Plant-based",/\bplant based\b/],["Whole grain",/\bwhole grain\b/],["Whole wheat",/\bwhole wheat\b/]];
const ALLERGENS=["milk","eggs","fish","crustacean shellfish","tree nuts","peanuts","wheat","soybeans","sesame"];
const clean=(v,max=500)=>typeof v==="string"?v.trim().replace(/\s+/g," ").slice(0,max):"";
const normalized=v=>clean(v).normalize("NFKC").toLowerCase().replace(/[-–—]/g," ");
const distinct=values=>[...new Set(values)];
function titleClaims(name) {
  const text=normalized(name);
  return CLAIMS.filter(([,pattern])=>pattern.test(text)).map(([label])=>label);
}
function parseObject(value) { try { const obj=typeof value==="string"?JSON.parse(value):value;return obj&&typeof obj==="object"&&!Array.isArray(obj)?obj:{}; }catch{return {};} }
function evidenceUrl(value) {
  try{const url=new URL(clean(value,2000));return url.protocol==="https:"&&!url.username&&!url.password?url.href:"";}catch{return "";}
}
function verifyAttributePayload(input={}) {
  const source=evidenceUrl(input.source_url),note=clean(input.evidence_note,500);
  const ingredients=clean(input.ingredients,2000);
  const contains=distinct((Array.isArray(input.contains)?input.contains:[]).filter(v=>ALLERGENS.includes(v)));
  const mayContain=distinct((Array.isArray(input.may_contain)?input.may_contain:[]).filter(v=>ALLERGENS.includes(v)));
  const claims=distinct((Array.isArray(input.claims)?input.claims:[]).filter(v=>CLAIMS.some(([label])=>label===v)));
  const storage=["Shelf-stable","Refrigerated","Frozen","Keep dry"].includes(input.storage)?input.storage:"";
  if(!source||note.length<10||input.confirm_exact_package!==true||(!ingredients&&!contains.length&&!mayContain.length&&!claims.length&&!storage)) return null;
  return {source_url:source,evidence_note:note,ingredients,contains,may_contain:mayContain,claims,storage};
}
function productIntelligence(row={},facets=null) {
  const name=clean(row.display_name||row.item_name||row.name,300);
  const metadata=parseObject(row.product_attributes_json||row.product_attributes);
  const verified=parseObject(metadata.verified_identity);
  const valid=Boolean(verified.verified_at&&evidenceUrl(verified.source_url));
  const claims=titleClaims(name).map(label=>({label,source:"product_name"}));
  if(valid) for(const label of (Array.isArray(verified.claims)?verified.claims:[])) {
    if(!CLAIMS.some(([allowed])=>allowed===label))continue;
    const existing=claims.find(c=>c.label===label);
    if(existing)existing.source="staff_verified_label";else claims.push({label,source:"staff_verified_label"});
  }
  const explicit=clean(row.default_storage_condition,60);
  const inferred=row.category==="frozen"?"Frozen":row.category==="pantry"?"Shelf-stable":"";
  const storage=valid&&verified.storage?{value:verified.storage,source:"staff_verified_label"}:explicit?{value:explicit,source:"catalog_record"}:inferred?{value:inferred,source:"department_inference"}:null;
  const barcode=clean(row.upc||row.gtin,40);
  const size=clean(row.default_size_text||row.size_text||row.raw_size_text,100);
  const brand=clean(row.preferred_brand||row.brand,120);
  return {name,department:row.category||row.catalog_category||"",category:facets?.type||"",product_type:facets?.cut||"",animal:facets?.animal||"",brand,size,barcode,variant:clean(row.variant,120),storage,claims,
    classification_status:facets?.type?(Number(metadata.import_classification?.version)>=3?"staff_reviewed":"suggested"):"needs_review",
    evidence:valid?{source_url:verified.source_url,verified_at:verified.verified_at,ingredients:clean(verified.ingredients,2000),contains:(Array.isArray(verified.contains)?verified.contains:[]).filter(v=>ALLERGENS.includes(v)),may_contain:(Array.isArray(verified.may_contain)?verified.may_contain:[]).filter(v=>ALLERGENS.includes(v)),allergen_status:"label_observations_only"}:null};
}
function canonicalUnitPrice(price,unit,target) {
  const value=Number(price);
  if(price==null||price===""||!Number.isFinite(value)||value<=0)return null;
  const grams={oz:28.349523125,lb:453.59237,g:1,kg:1000};
  const source=normalized(unit),desired=normalized(target);
  if(source===desired)return value;
  if(grams[source]&&grams[desired])return value*grams[desired]/grams[source];
  return null;
}
function comparableWeightPrice(row,target) {
  if(!["oz","lb"].includes(target))return null;
  const direct=canonicalUnitPrice(row.comparison_price??row.unit_price,row.comparison_unit||row.unit,target);
  if(direct!==null)return direct;
  // Derive only from a stated fixed-weight package. Never convert fluid ounces,
  // variable weights, unclear multipacks, coupon or multibuy amounts.
  if(!["each","package"].includes(normalized(row.unit))||!["each","package",""].includes(normalized(row.price_basis))||
    (row.price_type&&row.price_type!=="regular")||row.sale_price||row.estimated_item_price||row.approximate_item_weight||row.multibuy_quantity)return null;
  const match=normalized(row.size_text).match(/^(\d+(?:\.\d+)?)\s*(oz|lb|g|kg)(?:\s+(?:box|bag|can|jar|package|container|bottle))?$/);
  const price=Number(row.price),weight=Number(match?.[1]);
  if(!match||!Number.isFinite(price)||price<=0||!Number.isFinite(weight)||weight<=0)return null;
  return canonicalUnitPrice(price/weight,match[2],target);
}
function applyCategoryAlias(facets,department,aliases) {
  if(!facets?.type)return facets;
  let result={...facets};
  const visited=new Set();
  for(let n=0;n<50;n++){
    const key=JSON.stringify([result.animal||"",result.type,result.cut||""]);
    if(visited.has(key))return null;
    visited.add(key);
    const match=aliases.find(a=>a.department===department&&(a.animal||"")===(result.animal||"")&&a.from_type===result.type&&(a.from_cut===""||a.from_cut===(result.cut||"")));
    if(!match)return result;
    result={...result,type:match.to_type,cut:match.from_cut?match.to_cut:(match.to_cut||result.cut||"")};
    if(JSON.stringify([result.animal||"",result.type,result.cut||""])===key)return result;
  }
  return null;
}
module.exports={CLAIMS,ALLERGENS,titleClaims,verifyAttributePayload,productIntelligence,canonicalUnitPrice,comparableWeightPrice,applyCategoryAlias,evidenceUrl};
