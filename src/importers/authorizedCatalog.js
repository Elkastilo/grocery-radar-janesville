"use strict";
const {resolveAdapter}=require("./registry");
const {normalizePackage,normalizeRetailerText}=require("../productImporter");
const {validGtin}=require("../masterCatalogAudit");

const money=v=>typeof v==="number"&&Number.isFinite(v)&&v>0&&v<=100000&&Math.abs(v*100-Math.round(v*100))<1e-6?v:null;
const count=v=>Number.isSafeInteger(v)&&v>0&&v<=1000000?v:null;
const text=(v,n)=>typeof v==="string"?normalizeRetailerText(v,n):"";
const cents=v=>Math.round(v*100)/100;
const TYPES=new Set(["digital_coupon","multi_buy","bogo","minimum_spend","loyalty_price","other"]);
function date(v){
  if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v))return "";
  const t=Date.parse(v+"T00:00:00Z");
  return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===v?v:"";
}
function normalizePromotion(input, shelfPrice){
  const type=TYPES.has(input?.type)?input.type:"other",conditions=text(input?.conditions,500);
  const start=date(input?.valid_from),end=date(input?.valid_through);
  const issues=[];
  if(!conditions)issues.push("promotion_conditions_required");
  if(!start||!end||end<start)issues.push("promotion_dates_unverified");
  const result={type,conditions,valid_from:start,valid_through:end,conditional:true,estimated_total:null,required_quantity:null,reference_price:null,discount_amount:null};
  if(type==="digital_coupon"){
    const discount=money(input.discount_amount);
    if(discount===null||shelfPrice===null||discount>=shelfPrice)issues.push("coupon_value_unverified");
    else{result.discount_amount=discount;result.reference_price=shelfPrice;}
    // A coupon is never a shelf price. No redemption or stacking assumption.
  }else if(type==="multi_buy"){
    const quantity=count(input.required_quantity),total=money(input.total_price);
    if(!quantity||quantity<2||total===null)issues.push("multibuy_terms_unverified");
    else{result.required_quantity=quantity;result.estimated_total=total;}
  }else if(type==="bogo"){
    const buy=count(input.buy_quantity),free=count(input.free_quantity);
    if(!buy||!free)issues.push("bogo_terms_unverified");
    else{result.buy_quantity=buy;result.free_quantity=free;result.required_quantity=buy+free;}
  }else if(type==="minimum_spend"){
    const minimum=money(input.minimum_spend),discount=money(input.discount_amount);
    if(minimum===null||discount===null||discount>=minimum)issues.push("spend_threshold_unverified");
    else{result.minimum_spend=minimum;result.discount_amount=discount;}
  }else if(type==="loyalty_price"){
    const price=money(input.conditional_price);
    if(price===null||shelfPrice===null||price>=shelfPrice)issues.push("loyalty_price_unverified");
    else result.conditional_price=price;
  }else issues.push("unsupported_promotion_terms");
  return {...result,issues};
}
function previewAuthorizedCatalog(input){
  const resolution=resolveAdapter(input?.source_url);
  if(!resolution.retailer||!["product","category","search","store_category"].includes(resolution.page_type))throw new Error("Use a recognized retailer product, category or search source URL.");
  let source;
  try{source=new URL(input.source_url);}catch{throw new Error("Valid HTTPS source required.");}
  if(source.protocol!=="https:"||source.username||source.password)throw new Error("Valid HTTPS source required.");
  if(input.authorized_source_confirmed!==true||!text(input.authorization_reference,200))throw new Error("Confirm permission to use the supplied dataset and record its reference.");
  if(!Array.isArray(input.records)||!input.records.length||input.records.length>500)throw new Error("Provide 1–500 records from an authorized dataset in each preview.");
  const expected=count(input.expected_count),seen=new Set(),duplicateIds=new Set(),records=[];
  for(const raw of input.records){
    const issues=[],id=text(raw?.retailer_id,100),name=text(raw?.name,200);
    const price=money(raw?.shelf_price),size=normalizePackage(raw?.size_text);
    if(!id)issues.push("retailer_id_required");
    if(id&&seen.has(id)){duplicateIds.add(id);issues.push("duplicate_retailer_id");}
    if(id)seen.add(id);
    if(!name)issues.push("product_name_required");
    if(price===null)issues.push("explicit_shelf_price_required");
    if(raw?.shelf_price_basis!=="package"&&raw?.shelf_price_basis!=="each")issues.push("selling_basis_requires_review");
    if(!size.raw_text)issues.push("package_size_required");
    const gtin=typeof raw?.gtin==="string"&&validGtin(raw.gtin)?raw.gtin:"";
    if(raw?.gtin&&!gtin)issues.push("invalid_gtin");
    const productUrl=text(raw?.product_url,2000);
    let verifiedUrl="";
    try{const url=new URL(productUrl),r=resolveAdapter(url.href);if(url.protocol==="https:"&&!url.username&&!url.password&&r.retailer?.id===resolution.retailer.id&&r.page_type==="product")verifiedUrl=url.href;}catch{}
    if(!verifiedUrl)issues.push("exact_product_source_required");
    const offers=Array.isArray(raw?.promotions)?raw.promotions.slice(0,20).map(p=>normalizePromotion(p,price)):[];
    if(Array.isArray(raw?.promotions)&&raw.promotions.length>20)issues.push("promotion_list_truncated");
    if(offers.some(p=>p.issues.length))issues.push("promotion_terms_require_review");
    records.push({retailer_id:id,fields:{name,brand:text(raw?.brand,100),variant:text(raw?.variant,100),retailer_description:text(raw?.description,500),raw_size_text:size.raw_text,quantity:size.quantity,item_size:size.item_size,unit:size.unit,sku:id,gtin,product_url:verifiedUrl,price,price_basis:raw?.shelf_price_basis==="each"?"each":raw?.shelf_price_basis==="package"?"package":"unverified"},promotions:offers,issues,location_verification:"not_verified"});
  }
  for(const record of records)if(duplicateIds.has(record.retailer_id)&&!record.issues.includes("duplicate_retailer_id"))record.issues.push("duplicate_retailer_id");
  const missingIds=records.filter(r=>!r.retailer_id).length;
  // Count matching is not proof of retailer completeness. No pages fetched.
  return {retailer:resolution.retailer.label,adapter:resolution.adapter,received_count:records.length,unique_id_count:seen.size,expected_count:expected,duplicate_id_count:duplicateIds.size,missing_identity_count:missingIds,declared_count_matches:expected!==null&&expected===seen.size&&!missingIds&&!duplicateIds.size,coverage_verified:false,records,note:"Preview only. Counts refer to supplied records, not the live retailer catalog. Location, price, authorization and promotion evidence require human verification; nothing is published."};
}
module.exports={normalizePromotion,previewAuthorizedCatalog};
