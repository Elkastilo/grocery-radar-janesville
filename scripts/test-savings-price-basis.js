"use strict";
const assert=require("node:assert/strict");
const {savingsDifference}=require("../src/priceArena");
const cases=[
  [
    {
      "price": 6.55,
      "comparison_price": 0.44,
      "comparison_unit": "oz",
      "price_basis": "package",
      "regular_price": 6.55,
      "size_text": "15 oz"
    },
    null
  ],
  [
    {
      "price": 4.99,
      "comparison_price": 0.33,
      "comparison_unit": "oz",
      "price_basis": "package",
      "regular_price": 6.55,
      "size_text": "15 oz"
    },
    {
      "previous_price": 6.55,
      "current_price": 4.99,
      "dollar_drop": 1.56,
      "percent_drop": 23.8,
      "price_basis_label": "per package"
    }
  ],
  [
    {
      "price": 4.99,
      "comparison_price": 0.33,
      "comparison_unit": "oz",
      "price_basis": "per_oz",
      "regular_price": 6.55
    },
    null
  ],
  [
    {
      "price": 3.99,
      "comparison_price": 3.99,
      "comparison_unit": "lb",
      "price_basis": "per_lb",
      "regular_price": 5.99
    },
    {
      "previous_price": 5.99,
      "current_price": 3.99,
      "dollar_drop": 2,
      "percent_drop": 33.4,
      "price_basis_label": "per lb"
    }
  ]
];
for(const [row,expected] of cases)assert.deepEqual(savingsDifference(row),expected);
const row=cases[1][0];
assert.equal(savingsDifference(row,{...row,price:6.55,size_text:"12 oz"}),null);
assert.equal(savingsDifference(row,{...row,price:6.55,price_type:"digital_coupon"}),null);

const {urlImportPriceFields,shopperPriceBasis}=require("../src/shelfPriceBasis");
const crackers=urlImportPriceFields({raw_size_text:"10 oz",unit:"oz",item_size:10,quantity:1,unit_price_unit:"oz",raw_price_text:"$1.75"},1.75);
assert.deepEqual(crackers,{quantity:10,unit:"oz",comparison_price:0.175,comparison_unit:"oz",price_basis:"package"});
assert.deepEqual(urlImportPriceFields({raw_size_text:"1 ct",unit:"count",quantity:1,unit_price_unit:"oz",raw_price_text:"$1.69"},1.69),{comparison_price:1.69,comparison_unit:"each",price_basis:"each"});
assert.equal(urlImportPriceFields({raw_size_text:"1 oz",unit:"oz",item_size:1,raw_price_text:"$1.75"},1.75).price_basis,"package");
assert.equal(urlImportPriceFields({raw_size_text:"3 lb",unit:"lb",item_size:3,raw_price_text:"$6.00"},6).comparison_price,2);
assert.equal(urlImportPriceFields({raw_size_text:"12 x 12 fl oz",unit:"fl oz",raw_price_text:"$7.20"},7.2).comparison_price,.05);
assert.equal(urlImportPriceFields({raw_price_text:"$1.69 / lb",unit:"lb"},1.69).price_basis,"per_lb");
assert.equal(urlImportPriceFields({estimated_item_price:11.69,unit_price_unit:"lb"},8.99).price_basis,"per_lb");
assert.equal(shopperPriceBasis({price_basis:"per_oz",verification_source:"admin_import"}),"unverified");
assert.equal(shopperPriceBasis({price_basis:"package",verification_source:"admin_import"}),"package");
assert.equal(shopperPriceBasis({price_basis:"per_lb",verification_source:"admin_import"}),"per_lb");

console.log("Savings and shelf price-basis regression checks passed.");
