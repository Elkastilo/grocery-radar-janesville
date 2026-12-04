"use strict";
// Offline staging contract only. Never fetch or publish retailer data here.
const STORE = Object.freeze({name:"Festival Foods Janesville",address:"2233 Humes Road",city:"Janesville",state:"WI",postal_code:"53545"});
const clean=v=>String(v??"").trim().replace(/\s+/g," ");
const norm=v=>clean(v).toLowerCase();
const positive=v=>typeof v==="number"&&Number.isFinite(v)&&v>0;
function validGtin(value){
  const x=clean(value);
  if(!/^(?:\d{8}|\d{12}|\d{13}|\d{14})$/.test(x)||/^0+$/.test(x))return "";
  const digits=x.split("").map(Number);
  const check=digits.pop();
  const sum=digits.reverse().reduce((s,n,i)=>s+n*(i%2===0?3:1),0);
  return (10-sum%10)%10===check?x.padStart(14,"0"):"";
}
function priceEvidence(row={}){
  const reasons=[];
  const price=row.price;
  const basis=clean(row.price_basis);
  if(!positive(price))reasons.push("valid_price_required");
  if(!["each","lb","oz","count","fl oz","kg","g","l","ml"].includes(basis))reasons.push("explicit_price_basis_required");
  if(!["in_store","pickup","delivery"].includes(row.channel))reasons.push("sales_channel_required");
  const promotion=row.promotion;
  if(!["none","sale","multibuy","bogo","digital_coupon","loyalty"].includes(promotion))reasons.push("promotion_type_required");
  if(["multibuy","bogo","digital_coupon","loyalty"].includes(promotion)){
    reasons.push("conditional_promotion_review_required");
    if(!clean(row.promotion_terms))reasons.push("promotion_terms_required");
  }
  if(row.regular_price!=null&&(!positive(row.regular_price)||!positive(price)||row.regular_price<=price))reasons.push("regular_price_conflict");
  if(promotion==="sale"&&!clean(row.valid_through))reasons.push("sale_expiry_required");
  if(row.valid_through&&(!/^\d{4}-\d{2}-\d{2}$/.test(row.valid_through)||Number.isNaN(Date.parse(row.valid_through))))reasons.push("invalid_sale_expiry");
  if(row.estimated_weight!=null&&(!positive(row.estimated_weight)||!["lb","kg"].includes(row.weight_unit)))reasons.push("invalid_estimated_weight");
  const estimate=basis===row.weight_unit&&["lb","kg"].includes(basis)&&positive(price)&&positive(row.estimated_weight)?Math.round(price*row.estimated_weight*100)/100:null;
  return {price:positive(price)?price:null,price_basis:basis,estimated_package_price:estimate,reasons};
}
function reviewPilotRow(row={}){
  const price=priceEvidence(row), reasons=[...price.reasons];
  const store=row.store||{};
  if(norm(store.city)!=="janesville"||norm(store.state)!=="wi"||clean(store.postal_code)!=="53545"||!/^2233 humes (?:road|rd\.?)$/i.test(clean(store.address)))reasons.push("exact_janesville_store_required");
  if(!["receipt","shelf_observation","authorized_feed"].includes(row.evidence_type)||!clean(row.evidence_reference))reasons.push("source_evidence_required");
  if(row.evidence_type==="authorized_feed"&&!clean(row.authorization_reference))reasons.push("feed_authorization_required");
  if(!clean(row.observed_at)||Number.isNaN(Date.parse(row.observed_at)))reasons.push("observation_date_required");
  if(!clean(row.name))reasons.push("product_name_required");
  if(!clean(row.category)||norm(row.category)==="other"||!clean(row.product_type))reasons.push("classification_required");
  if(row.gtin&&!validGtin(row.gtin))reasons.push("invalid_gtin");
  return {name:clean(row.name),sku:clean(row.sku),gtin:validGtin(row.gtin),store:STORE,channel:row.channel||"",...price,reasons:[...new Set(reasons)],status:reasons.length?"needs_review":"ready_for_manual_review",publishable:false};
}
// GTIN match with complete corroborating brand/size only suggests a shared identity.
// Name or category similarity is never an automatic merge.
function compareProductIdentity(a={},b={}){
  const ga=validGtin(a.gtin),gb=validGtin(b.gtin);
  const brandMatch=!!norm(a.brand)&&norm(a.brand)===norm(b.brand);
  const sizeMatch=!!norm(a.package_size)&&norm(a.package_size)===norm(b.package_size);
  const variantConflict=!!norm(a.variant)&&!!norm(b.variant)&&norm(a.variant)!==norm(b.variant);
  if(ga&&gb&&ga===gb){
    return brandMatch&&sizeMatch&&!variantConflict?{status:"exact_identity_candidate",auto_merge:false}:{status:"identity_conflict",auto_merge:false};
  }
  return {status:"separate_identity",auto_merge:false};
}
module.exports={STORE,validGtin,priceEvidence,reviewPilotRow,compareProductIdentity};
