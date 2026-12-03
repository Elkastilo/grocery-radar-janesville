"use strict";

// Independent product-form checks. Match sold-product phrases, never
// isolated ingredient words. Only explicit description introductions count;
// nutrition, ingredients, serving suggestions and marketing text do not.
const forms=[
  ["household","Air Care","Candles",/\b(?:scented candles?|wax melts?|jar candles?)\b/],
  ["pet","Dog Treats","",/\b(?:dog|puppy)\s+(?:treats?|chews?|biscuits?)\b/],
  ["pet","Cat Treats","",/\b(?:cat|kitten)\s+treats?\b/],
  ["baby","Infant Formula","",/\binfant formula\b/],
  ["pantry","Baking Supplies","Baking Mixes",/\b(?:pancake|waffle|cake|brownie|muffin|cookie)\s+mix\b/],
  ["drinks","Protein & Nutrition Drinks","Protein Shakes",/\bprotein\s+shakes?\b/],
  ["drinks","Coffee","",/\b(?:ground coffee|coffee pods?|whole bean coffee|pumpkin spice coffee|instant coffee)\b/],
  ["snacks","Cookies","",/\b(?:peanut butter|chocolate chip|oatmeal raisin|sandwich|butter|sugar)\s+cookies?\b/],
  ["snacks","Candy & Chocolate","Gummies",/\b(?:peelable gummy (?:cubes?|candies)|gummy (?:candies|candy|bears?|worms?))\b/],
  ["snacks","Candy & Chocolate","Chewy Candy",/\b(?:fruit chews?|chewy candies|chewy candy)\b/],
  ["snacks","Candy & Chocolate","Hard Candy",/\b(?:hard candies|hard candy|hard caramels?)\b/],
  ["snacks","Candy & Chocolate","Caramels",/\bchewy caramels?\b/],
  ["pantry","Soups & Broths","Soup",/\b(?:chicken noodle|tomato|vegetable|lentil|beef barley)\s+soup\b/],
  ["pantry","Sauces & Condiments","Pasta Sauce",/\b(?:pasta|spaghetti|marinara)\s+sauce\b/],
  ["snacks","Chips","Tortilla Chips",/\btortilla chips?\b/],
  ["snacks","Chips","Potato Chips",/\bpotato chips?\b/],
  ["drinks","Juice","Orange Juice",/\borange juice\b/],
  ["drinks","Juice","Apple Juice",/\bapple juice\b/],
  ["drinks","Juice","Cranberry Juice",/\bcranberry juice\b/]
];
const normalize=v=>String(v||"").normalize("NFKC").toLowerCase().replace(/[’']/g,"").replace(/[-–—]/g," ").replace(/\s+/g," ").trim();
function identifyForm(text){
  const value=normalize(text);
  if(!value||/\b(?:flavou?ring|extract|syrup|seasoning|sauce mix|recipe for|scented like)\b/.test(value))return null;
  const matches=forms.filter(([, , ,pattern])=>pattern.test(value));
  if(!matches.length||new Set(matches.map(r=>r[0]+"|"+r[1]+"|"+r[2])).size!==1)return null;
  const [department,type,cut]=matches[0];
  return {department,facets:{animal:"",type,cut}};
}
function descriptionForm(value){
  const description=normalize(value).split(/[.!?;]/)[0];
  // Explicit subject statements only, not "made with" ingredient lists.
  const m=description.match(/^(?:this (?:product|item) is|these are|this is|a package of|a box of|contains)\s+(.+)$/);
  if(!m||/\b(?:made with|served with|pairs with|serve with|ingredients include|may contain)\b/.test(m[1]))return null;
  return identifyForm(m[1]);
}
function validateProductForm(fields,category,facets,options={}){
  const title=identifyForm(fields.name);
  const description=descriptionForm(fields.retailer_description);
  if(title&&description&&title.department!==description.department)return {reason:"Product title and explicit description disagree.",form:null};
  const form=title||description;
  if(!form)return {reason:"",form:null};
  if(options.dedicatedFrozen && ["snacks","pantry","drinks"].includes(form.department))return {reason:"",form:null};
  if(category!==form.department)return {reason:"Independent product-form evidence disagrees with department.",form};
  if(facets?.type&&facets.type!==form.facets.type)return {reason:"Independent product-form evidence disagrees with product type.",form};
  return {reason:"",form};
}
module.exports={identifyForm,descriptionForm,validateProductForm};
