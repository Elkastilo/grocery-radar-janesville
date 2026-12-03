"use strict";
const assert=require("node:assert/strict");
const {buildMasterAudit,validGtin,packageKey}=require("../src/masterCatalogAudit");
assert.equal(validGtin("049000028904"),true);
assert.equal(validGtin("049000028905"),false);
assert.equal(validGtin("00000000"),false);
assert.equal(validGtin("89549398"),false);
assert.equal(packageKey("10 oz"),packageKey("10 ounces"));
assert.notEqual(packageKey("10 oz"),packageKey("12 oz"));
const products=[
  {id:1,display_name:"Savoritz Oyster Crackers",preferred_brand:"Savoritz",category:"snacks",default_size_text:"10 oz",facets:{type:"Crackers"},storage:{value:"Shelf-stable",source:"staff_verified_label"}},
  {id:2,display_name:"Vanilla Scented Candle",preferred_brand:"Test",category:"dairy",default_size_text:"6 oz",facets:{type:"Cream"},upc:"12345"},
  {id:3,display_name:"Frozen Corn",category:"produce",default_size_text:"10 oz",facets:{type:"Corn"},storage:{value:"Frozen",source:"staff_verified_label"}},
  {id:4,display_name:"Unusual Box",category:"other",facets:{}},
  {id:5,display_name:"Example Cola",preferred_brand:"Example",category:"drinks",default_size_text:"12 fl oz",facets:{type:"Soda"},upc:"049000028904"},
  {id:6,display_name:"Example Cola",preferred_brand:"Example",category:"drinks",default_size_text:"12 fl oz",facets:{type:"Soda"},upc:"049000028904"},
  {id:7,display_name:"Example Cola",preferred_brand:"Example",category:"drinks",default_size_text:"24 fl oz",facets:{type:"Soda"}},
  {id:8,display_name:"Red Grapes",category:"produce",default_size_text:"1 ct",facets:{type:"Grapes"}}
];
const report=(id,product_id,extra)=>({id,product_id,price:1.75,quantity:10,unit:"oz",size_text:"10 oz",price_basis:"package",comparison_price:.175,comparison_unit:"oz",verification_source:"admin_import",source_url:"https://www.aldi.us/store/aldi/products/123",location_verification_status:"verified_exact_store",...extra});
const reports=[
  report(1,1,{}),
  report(2,1,{comparison_price:1.75}),
  report(3,1,{price_basis:"per_oz",comparison_price:1.75}),
  report(4,1,{quantity:1,reviewed_price:1.5}),
  report(5,8,{price:1.69,quantity:1,unit:"count",size_text:"1 ct",price_basis:"per_oz",comparison_price:1.69,comparison_unit:"oz",import_gtin:"12345",source_url:"javascript:alert(1)",location_verification_status:"unknown"}),
  report(6,7,{price:2,quantity:24,unit:"fl oz",size_text:"24 fl oz",comparison_price:2/24,comparison_unit:"fl oz"}),
  report(7,8,{price:1.69,quantity:1,unit:"lb",size_text:"1 ct",price_basis:"per_lb",comparison_price:1.69,comparison_unit:"lb"})
];
const before=JSON.stringify({products,reports});
const audit=buildMasterAudit(products,reports);
assert.equal(audit.products_scanned,8);
assert.equal(audit.reports_scanned,7);
assert.equal(JSON.stringify({products,reports}),before,"audit must not mutate its inputs");
assert.ok(audit.findings.some(x=>x.product_id===2&&x.kind==="classification"));
assert.ok(audit.findings.some(x=>x.product_id===3&&x.kind==="storage"));
assert.ok(audit.findings.some(x=>x.product_id===4&&x.kind==="package"));
assert.ok(audit.findings.some(x=>x.product_id===5&&x.kind==="duplicate"));
assert.ok(audit.findings.some(x=>x.product_id===6&&x.kind==="identifier"));
assert.ok(!audit.findings.some(x=>x.product_id===7&&x.kind==="duplicate"));
assert.ok(!audit.findings.some(x=>x.report_id===1||x.report_id===6||x.report_id===7));
assert.ok(audit.findings.some(x=>x.report_id===2&&x.kind==="price"));
assert.ok(audit.findings.some(x=>x.report_id===3&&x.kind==="price"));
assert.ok(audit.findings.some(x=>x.report_id===4&&x.kind==="package"));
assert.ok(audit.findings.some(x=>x.report_id===5&&x.kind==="source"&&x.source_url===""));
assert.equal(Object.values(audit.counts).reduce((a,b)=>a+b,0),audit.total);
console.log("Master catalog audit: read-only classification, pricing, identity, source and package fixtures passed.");

const dairyRows=[
  {id:101,display_name:"Friendly Farms Cotton Candy & Melonberry Moo Tubes Lowfat Yogurt - 8 Pack",category:"snacks",facets:{type:"Candy & Chocolate"},default_size_text:"8 ct"},
  {id:102,display_name:"Happy Farms Shredded Colby Jack Cheese",category:"dairy",facets:{type:"Cheese"},default_size_text:"12 oz"},
  {id:103,display_name:"Happy Farms Mozzarella Cheese Block",category:"dairy",facets:{type:"Cheese Blocks",cut:"Mozzarella"},default_size_text:"8 oz"}
];
const dairyAudit=buildMasterAudit(dairyRows,[]).findings.filter(f=>f.kind==="classification");
assert.ok(dairyAudit.some(f=>f.product_id===101&&f.reason.includes("Yogurt Tubes")));
assert.ok(dairyAudit.some(f=>f.product_id===102&&f.reason.includes("Shredded Cheese")));
assert.ok(!dairyAudit.some(f=>f.product_id===103));
