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
console.log("Savings price-basis regression checks passed.");
