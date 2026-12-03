"use strict";

// Ambiguous names such as fruit bars and cookie sandwiches need reliable frozen-dessert context.
function frozenDessertType(fields={}) {
  const clean = value => String(value||"").normalize("NFKC").toLowerCase().replace(/[’']/g,"").replace(/[-–—]/g," ").replace(/\s+/g," ");
  const name=clean(fields.name);
  const context=clean([fields.department,fields.category,fields.subcategory,fields.product_type,fields.collection_context].filter(Boolean).join(" "));
  if (/\b(?:mix|flavou?ring|extract|syrup|topping|cones? empty|ice cream maker|ice cream scoop)\b/.test(name) || /\bice cream flavou?red\b/.test(name)) return "";
  const knownIce=/\b(?:ice cream|gelato|sherbet|sorbet|popsicles?|ice pops?|frozen yogurt|frozen fruit bars?)\b/.test(name);
  const contextIce=/\b(?:ice cream|gelato|frozen desserts?|ice pops?|popsicles?|sorbet)\b/.test(context);
  if (!knownIce && !contextIce) return "";
  if (/\b(?:ice cream|cookie|wafer)\b.*\bsandwich(?:es)?\b/.test(name) || (contextIce && /\bsandwich(?:es)?\b/.test(name))) return "Ice Cream Sandwiches";
  if (/\bfruit bars?\b/.test(name)) return "Frozen Fruit Bars";
  if (/\bgelato\b/.test(name)) return "Gelato";
  if (/\b(?:ice pops?|popsicles?)\b/.test(name)) return "Ice Pops";
  if (/\b(?:sorbet|sherbet)\b/.test(name)) return "Sorbet & Sherbet";
  if (/\bfrozen yogurt\b/.test(name)) return "Frozen Yogurt";
  if (/\bice cream\b/.test(name) && /\bbars?\b/.test(name)) return "Ice Cream Bars";
  if (/\bice cream\b/.test(name)) return "Ice Cream";
  return "";
}

// Recognize complete prepared-product phrases before ingredient keywords.
// A matching name is evidence of product identity, not proof of storage or label claims.
function finishedProductClassification(fields={}) {
  const norm=value=>String(value||"").normalize("NFKC").toLowerCase().replace(/[’']/g,"").replace(/[-–—]/g," ").replace(/\s+/g," ").trim();
  const name=norm(fields.name||fields.display_name);
  const context=norm([fields.department,fields.category,fields.subcategory,fields.product_type,fields.collection_context,fields.default_storage_condition].filter(Boolean).join(" "));
  if (/\b(?:recipe|batter mix|seasoning|flavou?red|dip mix|sauce mix|corn dog mix|onion ring mix|ice cream mix|ice cream maker|ice cream scoop)\b/.test(name)) return null;
  const frozenContext=/\b(?:frozen|ice cream|frozen foods|frozen appetizers|frozen snacks|freezer)\b/.test(context)||/\bfrozen\b/.test(name);
  const refrigerated=/\b(?:refrigerated|chilled|fresh deli|ready to eat|hot prepared)\b/.test(context+" "+name);
  const result=(type,cut,reason)=>({department:"frozen",facets:{animal:"",type,cut},reason});
  const dessert=frozenDessertType(fields);
  if(dessert&&!refrigerated)return result("Ice Cream & Desserts",dessert,"Frozen dessert identity");
  if(refrigerated&&!frozenContext)return null;
  const appetizers=[
    ["Corn Dogs",/\bcorn\s*dogs?\b/],
    ["Onion Rings",/\bonion rings?\b/],
    ["Mozzarella Sticks",/\bmozzarella (?:cheese )?sticks?\b/],
    ["Broccoli Bites",/\bbroccoli(?: and cheese| & cheese| cheese)? bites?\b/],
    ["Sweet Potato Bites",/\bsweet potato bites?\b/],
    ["Jalapeno Poppers",/\bjalape[nñ]o poppers?\b/],
    ["Egg Rolls",/\begg rolls?\b/],
    ["Spring Rolls",/\bspring rolls?\b/],
    ["Potstickers",/\bpot\s*stickers?\b/],
    ["Pizza Rolls",/\bpizza rolls?\b/]
  ];
  // Fresh string cheese is not a frozen appetizer. Breaded imagery alone is
  // not evidence: require frozen/collection context or the explicit cheese-stick phrase.
  for(const [cut,pattern] of appetizers)if(pattern.test(name)){
    if(cut==="Mozzarella Sticks" && !frozenContext && !/\b(?:breaded|battered|appetitos|mozzarella cheese sticks)\b/.test(name))continue;
    if(/\b(?:string cheese|cheese snack sticks|onion ring (?:chips|snacks)|onion rings? flavored)\b/.test(name))continue;
    if(["Egg Rolls","Spring Rolls","Potstickers","Pizza Rolls"].includes(cut)&&!frozenContext&&!/\b(?:frozen|appetizer)\b/.test(name))continue;
    return result(cut==="Pizza Rolls"?"Pizza":"Appetizers & Snacks",cut,"Finished appetizer identity: "+cut);
  }
  const mexican=[["Taquitos",/\btaquitos?\b/],["Burritos",/\bburritos?\b/],["Enchiladas",/\benchiladas?\b/],["Quesadillas",/\bquesadillas?\b/],["Chimichangas",/\bchimichangas?\b/]];
  for(const [cut,pattern] of mexican)if(pattern.test(name)&&(frozenContext||cut==="Taquitos"))return result("Burritos & Mexican Foods",cut,"Finished Mexican food identity: "+cut);
  if(frozenContext&&/\beggplant (?:cutlets?|fries)\b/.test(name))return result("Appetizers & Snacks","Eggplant Fries & Cutlets","Finished eggplant appetizer identity");
  return null;
}

function inferGroceryCategory(value) {
  const name = String(value || "").normalize("NFKC").toLowerCase().replace(/[’']/g, "").replace(/[-–—]/g, " ");
  // Recognize the sold product rather than an ingredient or flavor.
  if (/\b(?:dog|cat|puppy|kitten)\s+(?:food|treats?|litter|kibble|biscuits?)\b|\bcat litter\b/.test(name)) return "pet";
  if (/\b(?:diapers?|baby wipes|infant formula|baby food)\b/.test(name)) return "baby";
  if (/\b(?:toilet paper|paper towels?|trash bags?|garbage bags?|laundry detergent|dish soap|dishwasher tablets?|fabric softener|cleaning wipes|bleach|disinfectant|all purpose cleaner|aluminum foil|plastic wrap)\b/.test(name)) return "household";
  if (/\b(?:shampoo|conditioner|toothpaste|toothbrush(?:es)?|deodorant|body wash|hand soap|mouthwash|razors?|sunscreen|vitamins?|tampons?|facial tissues)\b/.test(name)) return "health / personal care";
  if (/\b(?:frozen|ice cream|ice pops?|popsicles?|sherbet|gelato)\b/.test(name)) return "frozen";
  const finished=finishedProductClassification({name});
  if(finished)return finished.department;
  if (/\b(?:ready to eat|rotisserie chicken|guacamole|hummus|prepared salad|deli salad|sushi|meal kit)\b/.test(name)) return "prepared food";
  // A snack product is not a pantry staple just because its ingredients include rice.
  if (/\b(?:rice cakes?|rice snacks?|rice crisps?|rice crackers?|cheese puffs?|cheese curls?|chocolate candies|peanut butter cups?|chocolate covered pretzels?|gummy candy)\b/.test(name)) return "snacks";
  if (/\b(?:canned|tinned|pickled|dried fruit|freeze dried|dehydrated|applesauce|jam|jelly|preserves|salsa|sauces?|seasonings?|spices?|vinegar|cooking oil|olive oil|avocado oil|coconut oil|vegetable oil|peanut butter|nut butter|salad dressing|flour|sugar|rice|pasta|noodles|angel hair|capellini|fettucc?ine|spaghetti|linguine|penne|rotini|fusilli|macaroni|lasagn[ae]|rigatoni|farfalle|orzo|ziti|cavatappi|gnocchi|ravioli|tortellini|oatmeal|cereal|beans in|baking powder|baking soda|broth|stock cubes?|soup|gravy|canned beans|lentils|ketchup|mustard|mayonnaise)\b/.test(name)) return "pantry";
  if (/\b(?:cookies?|crackers?|pretzels?|popcorn|potato chips|tortilla chips|veggie chips|fruit snacks?|trail mix|granola bars?|protein bars?|candy|chocolate bars?|jerky|gummies)\b/.test(name)) return "snacks";
  if (/\b(?:juice|lemonade|coffee|tea bags?|iced tea|green tea|black tea|herbal tea|sparkling water|bottled water|soda|soft drinks?|energy drinks?|sports drinks?|coconut water|drink mix)\b/.test(name)) return "drinks";
  if (/\b(?:bread|bagels?|buns?|croissants?|muffins?|donuts?|doughnuts?|cakes?|cupcakes?|pastr(?:y|ies)|tortillas?|pita|rolls?)\b/.test(name) && !/\b(?:egg rolls?|spring rolls?|sushi rolls?|fruit rolls?|breaded)\b/.test(name)) return "bakery";
  if (/\b(?:milk|yog[hu]+rts?|cheese|cream cheese|sour cream|cottage cheese|heavy cream|whipping cream|half and half|eggs?|butter|kefir)\b/.test(name) && !/\b(?:egg rolls?|egg noodles?|egg salad|butter lettuce|butter beans|butter cookies|butter flavored|cheese flavored)\b/.test(name)) return "dairy";
  if (/\b(?:avocados?|apples?|bananas?|oranges?|mandarins?|clementines?|tangerines?|grapefruits?|lemons?|limes?|grapes?|strawberr(?:y|ies)|blueberr(?:y|ies)|raspberr(?:y|ies)|blackberr(?:y|ies)|berries|pears?|peaches?|plums?|nectarines?|cherr(?:y|ies)|pineapples?|mango(?:es|s)?|kiwis?|melons?|watermelons?|cantaloupes?|papayas?|pomegranates?|tomatoes?|potatoes?|sweet potatoes?|carrots?|broccoli|cauliflower|cucumbers?|lettuce|spinach|kale|cabbage|celery|onions?|garlic|bell peppers?|jalapenos?|zucchini|squash|asparagus|radishes?|mushrooms?|green beans?|snap peas|brussels sprouts|beets?|cilantro|parsley|fresh basil|fresh mint|fresh herbs|sweet corn|corn on the cob)\b/.test(name) && !/\b(?:flavou?red|extract|powder|chips|dip|smoothie|beverage|dessert|pie|salad dressing|plant based|dinner|meal|sausage|sandwich|pizza|seasoned|chicken|beef|pork|turkey|salmon|tuna|shrimp|steak)\b/.test(name)) return "produce";
  return "";
}

function inferIntakeCategory(name) {
  const inferred = inferGroceryCategory(name);
  if (inferred) return inferred;
  const text = String(name || "");
  if (/\b(?:beef|chicken|pork|turkey|lamb|steak|salmon|shrimp|bacon|ham|sausage)\b/i.test(text)
      && !/\b(?:plant.based|vegan|vegetarian|style|flavou?red|dinner|meal|sandwich|pizza|breaded|dip|salad)\b/i.test(text)) return "meat";
  return "other";
}

module.exports = { inferGroceryCategory, inferIntakeCategory, frozenDessertType, finishedProductClassification };
