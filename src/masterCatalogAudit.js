"use strict";
const {normalizePackage}=require("./productImporter");
const {validateProductForm}=require("./productFormValidation");
const {CATEGORIES}=require("./validation");
const {normalizeUnit}=require("./unitPrice");
const {dairyProductIdentity,petProductIdentity,bakeryProductIdentity,householdProductIdentity,personalCareIdentity,babyProductIdentity}=require("./groceryCategory");

const norm=value=>String(value||"").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
const positive=value=>value!==null&&value!==undefined&&value!==""&&Number.isFinite(Number(value))&&Number(value)>0?Number(value):null;
const unit=value=>{const u=normalizeUnit(value);return ["ct","count"].includes(u)?"count":u;};
function validGtin(value){
  const text=String(value||"").trim();
  if(!/^(?:\d{8}|\d{12}|\d{13}|\d{14})$/.test(text)||/^0+$/.test(text))return false;
  const digits=[...text].map(Number),check=digits.pop();
  return (10-digits.reverse().reduce((sum,d,i)=>sum+d*(i%2===0?3:1),0)%10)%10===check;
}
function packageKey(value){
  const p=normalizePackage(value);
  if(!p.raw_text)return "";
  return [unit(p.unit),p.quantity||1,p.item_size||""].join("|");
}
function safeSource(value){
  try{const u=new URL(value);return u.protocol==="https:"&&!u.username&&!u.password?u.origin+u.pathname:"";}catch{return "";}
}
function buildMasterAudit(products=[],reports=[]){
  const findings=[],affected=new Set(),groups=new Map(),barcodes=new Map(),byId=new Map(products.map(p=>[Number(p.id),p]));
  const add=(p,kind,severity,reason,r=null,related=[])=>{
    const id=Number(p.id);
    affected.add(id);
    findings.push({product_id:id,product_name:p.display_name,department:p.category,kind,severity,reason,report_id:r?Number(r.id):null,store:r?.store_name||"",source_url:safeSource(r?.source_url||p.source_url),related_product_ids:related.slice(0,20)});
  };
  for(const p of products){
    const f=p.facets||{};
    if(!CATEGORIES.includes(p.category)||p.category==="other"||!f.type)add(p,"classification","high","Department or product type needs review.");
    const check=validateProductForm({name:p.display_name,retailer_description:p.retailer_description},p.category,f,{dedicatedFrozen:p.category==="frozen"&&p.storage?.value==="Frozen"});
    if(check.reason)add(p,"classification","high",check.reason);
    const dairy=dairyProductIdentity({name:p.display_name});
    if(dairy&&p.category!=="frozen"&&(p.category!==dairy.department||f.type!==dairy.facets.type||(dairy.facets.cut&&f.cut!==dairy.facets.cut)))add(p,"classification","review",`Dairy product identity suggests Dairy & Eggs > ${dairy.facets.type}${dairy.facets.cut?" > "+dairy.facets.cut:""}. Verify the saved classification before changing it.`);
    const pet=petProductIdentity({name:p.display_name,brand:p.preferred_brand});
    if(pet?.facets&&(p.category!==pet.department||f.type!==pet.facets.type||(pet.facets.cut&&f.cut!==pet.facets.cut)))add(p,"classification","review",`Pet product identity suggests Pet Supplies > ${pet.facets.type}${pet.facets.cut?" > "+pet.facets.cut:""}. Verify the saved classification before changing it.`);
    const bakery=bakeryProductIdentity({name:p.display_name});
    if(bakery&&p.category!=="frozen"&&(p.category!==bakery.department||f.type!==bakery.facets.type||(bakery.facets.cut&&f.cut!==bakery.facets.cut)))add(p,"classification","review",`Bakery product identity suggests Bakery > ${bakery.facets.type}${bakery.facets.cut?" > "+bakery.facets.cut:""}. Verify the saved classification before changing it.`);
    const household=householdProductIdentity({name:p.display_name});
    if(household?.facets&&!pet?.facets&&(p.category!==household.department||f.type!==household.facets.type||(household.facets.cut&&f.cut!==household.facets.cut)))add(p,"classification","review",`Household product identity suggests Household Essentials > ${household.facets.type}${household.facets.cut?" > "+household.facets.cut:""}. Verify the saved classification before changing it.`);
    const personal=personalCareIdentity({name:p.display_name,brand:p.preferred_brand});
    if(personal&&!pet?.facets&&(!["personal care","health / personal care"].includes(p.category)||f.type!==personal.facets.type||(personal.facets.cut&&f.cut!==personal.facets.cut)))add(p,"classification","review",`Personal care identity suggests Health & Personal Care > ${personal.facets.type}${personal.facets.cut?" > "+personal.facets.cut:""}. Verify before changing.`);
    const baby=babyProductIdentity({name:p.display_name,brand:p.preferred_brand});
    if(baby&&!pet?.facets&&(p.category!==baby.department||f.type!==baby.facets.type||(baby.facets.cut&&f.cut!==baby.facets.cut)))add(p,"classification","review",`Baby identity suggests Baby Items > ${baby.facets.type}${baby.facets.cut?" > "+baby.facets.cut:""}. Verify before changing.`);
    const storage=p.storage;
    if(storage&&["staff_verified_label","catalog_record"].includes(storage.source)){
      const value=norm(storage.value);
      if((value==="frozen"&&p.category!=="frozen")||(p.category==="frozen"&&["refrigerated","shelf stable","keep dry"].includes(value)))add(p,"storage","high","Saved storage evidence conflicts with the department.");
    }
    const key=packageKey(p.default_size_text);
    if(!key)add(p,"package","review","No parseable package size; verify the sold quantity.");
    if(p.upc&&!validGtin(p.upc))add(p,"identifier","high","Saved barcode does not pass GTIN format/check-digit validation; verify before reuse.");
    if(p.upc&&validGtin(p.upc)){const gtin=String(p.upc).padStart(14,"0");if(!barcodes.has(gtin))barcodes.set(gtin,[]);barcodes.get(gtin).push(p);}
    if(key&&norm(p.display_name)&&norm(p.preferred_brand)){
      const id=[norm(p.display_name),norm(p.preferred_brand),norm(p.variant),key].join("|");
      if(!groups.has(id))groups.set(id,[]);groups.get(id).push(p);
    }
  }
  for(const group of groups.values())if(group.length>1)for(const p of group)add(p,"duplicate","review","Same normalized name, brand, variant and package on multiple active products. Verify before merging.",null,group.filter(x=>x.id!==p.id).map(x=>x.id));
  for(const group of barcodes.values())if(group.length>1)for(const p of group)add(p,"identifier","high","Same valid-format GTIN appears on multiple products; confirm exact identity and package.",null,group.filter(x=>x.id!==p.id).map(x=>x.id));
  for(const r of reports){
    const p=byId.get(Number(r.product_id));if(!p)continue;
    const price=positive(r.price),comparison=positive(r.comparison_price),quantity=positive(r.quantity),basis=String(r.price_basis||"").toLowerCase(),measure=unit(r.comparison_unit||r.unit);
    if(price===null){add(p,"price","high","Missing or invalid listed price.",r);continue;}
    if(r.verification_source==="admin_import"&&/^per_(?:oz|fl_oz|g|kg|ml|l|ct|count)$/.test(basis))add(p,"price","high","Imported measured-unit selling basis requires original retailer verification.",r);
    const pack=normalizePackage(r.size_text),expectedUnit=unit(pack.unit),total=pack.item_size&&pack.quantity?Number(pack.item_size)*Number(pack.quantity):expectedUnit==="count"?Number(pack.quantity):null;
    if(["package","each"].includes(basis)&&total>0&&comparison!==null&&measure===expectedUnit&&Math.abs(comparison-price/total)>Math.max(.005,price/total*.01))add(p,"price","high","Comparison rate does not match the listed price divided by the recorded package quantity.",r);
    if(["package","each"].includes(basis)&&total>0&&unit(r.unit)===expectedUnit&&quantity!==null&&Math.abs(quantity-total)>.001)add(p,"package","review","Report quantity differs from its recorded package size.",r);
    if(r.verification_source==="admin_import"&&positive(r.reviewed_price)!==null&&Math.abs(price-Number(r.reviewed_price))>.005)add(p,"price","high","Published amount differs from linked approved import amount; check source and audit history.",r);
    if(r.import_gtin&&!validGtin(r.import_gtin))add(p,"identifier","review","Historical import identifier is not a valid-format GTIN.",r);
    if(r.import_gtin&&p.upc&&validGtin(r.import_gtin)&&validGtin(p.upc)&&String(r.import_gtin).padStart(14,"0")!==String(p.upc).padStart(14,"0"))add(p,"identifier","high","Imported GTIN differs from the catalog GTIN.",r);
    const reportKey=packageKey(r.size_text),catalogKey=packageKey(p.default_size_text);
    if(reportKey&&catalogKey&&reportKey!==catalogKey&&["package","each"].includes(basis))add(p,"package","review","Report and catalog package differ; check whether this is a different product or a legitimate variable size.",r);
    if(r.verification_source==="admin_import"&&!safeSource(r.source_url))add(p,"source","high","Website import lacks a usable HTTPS source link.",r);
    if(r.source_url&&r.location_verification_status!=="verified_exact_store")add(p,"source","review","Source observation lacks exact-store verification; confirm applicable location.",r);
  }
  findings.sort((a,b)=>(a.severity==="high"?0:1)-(b.severity==="high"?0:1)||a.product_name.localeCompare(b.product_name)||a.product_id-b.product_id||Number(a.report_id||0)-Number(b.report_id||0)||a.kind.localeCompare(b.kind));
  const counts={};for(const f of findings)counts[f.kind]=(counts[f.kind]||0)+1;
  return {products_scanned:products.length,reports_scanned:reports.length,affected_products:affected.size,total:findings.length,counts,findings};
}
module.exports={buildMasterAudit,validGtin,packageKey};
