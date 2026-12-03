"use strict";
const {normalizePackage,parsePrice}=require("./productImporter");
const norm=v=>String(v||"").toLowerCase().trim().replace(/\b(?:pounds?|lbs)\b/g,"lb").replace(/\bounces?\b/g,"oz").replace(/\bfluid oz\b/g,"fl oz").replace(/\b(?:counts?|ct)\b/g,"count").replace(/\b(?:ea|item)\b/g,"each");
const positive=v=>{const n=Number(v);return Number.isFinite(n)&&n>0?n:null;};
const measurement=new Set(["oz","fl oz","lb","g","kg","ml","l","gal","qt","pt"]);
function urlImportPriceFields(input, currentPrice){
  const price=positive(currentPrice),unit=norm(input.unit),explicitUnit=norm(input.comparison_unit||input.unit_price_unit);
  const explicitPrice=positive(input.comparison_price??input.unit_price);
  const size=normalizePackage(input.raw_size_text||input.size_text);
  if(positive(input.estimated_item_price)&&explicitUnit==="lb"){
    return {quantity:1,unit:"lb",comparison_price:price,comparison_unit:"lb",price_basis:"per_lb"};
  }
  const raw=String(input.raw_price_text||"").trim();
  const match=raw.match(/^\$?\s*(\d+(?:\.\d{1,2})?)\s*(?:\/|per\s+)\s*(lb|lbs|pounds?|oz|ounces?|kg|g)\s*$/i);
  if(match&&price!==null&&Math.abs(Number(match[1])-price)<0.005){
    const rate=norm(match[2]);
    return {quantity:1,unit:rate,comparison_price:price,comparison_unit:rate,price_basis:"per_"+rate};
  }
  // Package amount and unit-comparison amount are distinct, even for one
  // ounce, multipacks, or fixed-weight packages measured in pounds.
  const measure=norm(size.unit||unit);
  const amount=positive(size.item_size)||positive(input.item_size);
  const count=positive(size.quantity)||positive(input.quantity)||1;
  if(price!==null&&measurement.has(measure)&&amount!==null){
    const total=amount*count;
    return {quantity:total,unit:measure,comparison_price:Number((price/total).toFixed(4)),comparison_unit:measure,price_basis:"package"};
  }
  if(price!==null&&measure==="count"&&count>1){
    return {quantity:count,unit:"count",comparison_price:Number((price/count).toFixed(4)),comparison_unit:"count",price_basis:"package"};
  }
  // Do not promote a retailer comparison-unit label to the shelf basis.
  if(measure==="each"||measure==="count")return {comparison_price:price,comparison_unit:"each",price_basis:"each"};
  return {comparison_price:price,comparison_unit:"package",price_basis:"package"};
}
function shopperPriceBasis(row={}){
  const basis=String(row.price_basis||"").toLowerCase();
  if(!/^per_/.test(basis))return basis||"unverified";
  const unit=norm(basis.slice(4).replace(/_/g," "));
  // Older URL imports could copy their comparison unit into the selling
  // basis. Do not advertise an unsupported ounce/count rate as fact.
  if(row.verification_source==="admin_import"&&["oz","fl oz","g","kg","ml","l","count"].includes(unit)){
    return "unverified";
  }
  return basis;
}
module.exports={urlImportPriceFields,shopperPriceBasis};
