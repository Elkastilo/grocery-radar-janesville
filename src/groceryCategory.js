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

// Dedicated ALDI collections are department evidence; mixed deals are not.
function isAldiFrozenCollection(value) {
  let slug = String(value || "").toLowerCase();
  if (slug.includes("://")) {
    try {
      const url = new URL(slug);
      if (url.protocol !== "https:" || !["aldi.us", "www.aldi.us"].includes(url.hostname) || !/^\/store\/aldi\/collections\/[^/]+\/?$/.test(url.pathname)) return false;
      slug = url.pathname.split("/").filter(Boolean).pop();
    } catch { return false; }
  }
  return /^rc-(?:frozen-foods(?:-all)?|more-frozen(?:-[a-z0-9]+)*|frozen-[a-z0-9-]+|mozzarella-sticks|corn-dogs|chicken-nuggets|chicken-strips|chicken-wings|onion-rings|pizza-bites|tater-tots)(?:-\d+)?$/.test(slug);
}

// Specific sold-product identities, not isolated ingredient words.
// A mixed retail snack collection may contain refrigerated deli and dairy items.
function snackProductIdentity(fields={}) {
  const name=String(fields.name||"").normalize("NFKC").toLowerCase().replace(/[’']/g,"").replace(/[-–—]/g," ").replace(/\s+/g," ").trim();
  if (!name || /\b(?:flavou?red|flavou?ring|seasoning|baking mix|cake mix|syrup|extract|ice cream|frozen)\b/.test(name)) return null;
  const result=(department,type,cut="")=>({department,facets:{animal:"",type,cut}});
  // Exact product-family evidence: ALDI lists Sophiepops & Gumdrops Blind Box
  // as peelable gummy cubes (retailer product 91036212), not a toy.
  // Do not classify an arbitrary "blind box" as candy.
  if(/\bsophiepops\s*(?:&|and)\s*gumdrops\b/.test(name)&&/\b(?:blind box|peelable gummy|peelable gummies|gummy cubes)\b/.test(name)) return result("snacks","Candy & Chocolate","Gummies");
  // ALDI Park Street Deli protein pudding (89549398 / 89549202) is a
  // refrigerated dessert. Ordinary shelf-stable pudding cups stay separate.
  if(/\bpark street deli\b/.test(name)&&/\bprotein pudding\b/.test(name)) return result("dairy","Refrigerated Desserts","Protein Pudding");

  if(/\b(?:spreadable cheese|cheese spread)\b/.test(name)) return result("dairy","Cheese","Spreadable Cheese");
  if(/\b(?:tzatziki|park street deli)\b/.test(name)&&/\b(?:dip|tzatziki)\b/.test(name)) return result("prepared food","Dips & Spreads",/\btzatziki\b/.test(name)?"Tzatziki":"Dip");
  if(/\b(?:m\s*&\s*m(?:s)?|reeses peanut butter (?:cups?|trees?|eggs?|hearts?)|hersheys (?:milk chocolate )?kisses)\b/.test(name)&&!/\b(?:cookies?|brownies?|cakes?|trail mix|snack mix|pretzels?|muffins?|cereal|yogurt)\b/.test(name)) return result("snacks","Candy & Chocolate","Chocolate");
  if(/\bferrero (?:ferrero )?collection\b/.test(name)) return result("snacks","Candy & Chocolate","Chocolate Assortments");
  if(/\b(?:hard caramel(?:s)?|hard candy|hard candies)\b/.test(name)) return result("snacks","Candy & Chocolate","Hard Candy");
  if(/\b(?:chewy caramels?|caramel candies|caramel candy)\b/.test(name)) return result("snacks","Candy & Chocolate","Caramels");
  if(/\b(?:fruit chews?|chewy candy|chewy candies)\b/.test(name)&&!/\b(?:dog|puppy|cat|supplement|vitamins?)\b/.test(name)) return result("snacks","Candy & Chocolate","Chewy Candy");
  if(/\b(?:chomplings?|snack mates|(?:beef|chicken|turkey|meat) (?:mini )?sticks?)\b/.test(name)&&!/\b(?:breaded|mozzarella|fish|crab|raw|dog|puppy|cat|frozen)\b/.test(name)) return result("snacks","Jerky & Meat Snacks","Meat Sticks");
  if(/\b(?:frito lay|fritolay|clancys)\b/.test(name)&&/\b(?:variety pack|snack combo pack|snack mix variety pack)\b/.test(name)) return result("snacks","Chips","Variety Packs");
  if(/\b(?:rice cakes?|rice snacks?|rice crisps?)\b/.test(name)) return result("snacks","Rice Snacks");
  if(/\bbagel chips?\b/.test(name)) return result("snacks","Chips","Bagel Chips");
  if(/\b(?:pudding cups?|pudding snacks?)\b/.test(name)) return result("snacks","Pudding & Desserts","Pudding Cups");
  if(/\b(?:mini muffins?|cake bites|cakebites|snack cakes?)\b/.test(name)) return result("snacks","Snack Cakes & Pastries",/\bmuffins?\b/.test(name)?"Mini Muffins":"Snack Cakes");
  return null;
}

// A product's form matters more than the word egg in a flavor or ingredient.
function eggProductIdentity(fields={}) {
  const name=String(fields.name||"").normalize("NFKC").toLowerCase().replace(/[’']/g,"").replace(/[-–—]/g," ").replace(/\s+/g," ").trim();
  const result=(department,type,cut="")=>({department,facets:{animal:"",type,cut}});
  if (!/\beggs?\b/.test(name)) return null;
  if (/\b(?:frozen|ice cream)\b/.test(name)) return null;
  if (/\b(?:chocolate|creme|cream|candy|caramel) eggs?\b/.test(name)||/\beggs?\b.*\b(?:chocolate|candy)\b/.test(name)) return result("snacks","Candy & Chocolate","Chocolate");
  if (/\begg noodles?\b/.test(name)) return result("pantry","Pasta & Noodles");
  if (/\begg salad\b/.test(name)) return result("prepared food","Salads","Egg Salad");
  if (/\b(?:egg rolls?|egg sandwiches|egg sandwich|egg bites?|egg muffins?|egg wash|egg powder|powdered eggs?|egg flavor|egg flavoured|egg flavored|eggplant|egg custard|egg cups?)\b/.test(name)) return null;
  if (/\b(?:egg whites?|egg substitutes?|liquid eggs?|egg replacers?)\b/.test(name)) {
    if (/\b(?:powder|powdered|dried|dry|shelf stable|baking)\b/.test(name)) return null;
    return result("dairy","Eggs",/\begg whites?\b/.test(name)?"Egg Whites":/\b(?:substitutes?|replacers?)\b/.test(name)?"Egg Substitutes":"Liquid Eggs");
  }
  if (/\b(?:grade [a-z]{1,2}|cage free|free range|pasture raised|large|medium|jumbo|extra large|brown|white|organic|dozen|[0-9]+\s*(?:ct|count))\b/.test(name)&&/\beggs\b/.test(name)) {
    if (/\b(?:sandwich(?:es)?|salad|noodles?|rolls?|bites?|muffins?|cookies?|cakes?|mix|pizza|breakfast bowls?|chocolate|candy|hard boiled|deviled|pickled)\b/.test(name)) return null;
    return result("dairy","Eggs",/\bpasture raised\b/.test(name)?"Pasture-Raised Eggs":/\bfree range\b/.test(name)?"Free Range Eggs":/\bcage free\b/.test(name)?"Cage-Free Eggs":/\bbrown\b/.test(name)?"Brown Eggs":/\bwhite\b/.test(name)?"White Eggs":"Shell Eggs");
  }
  return null;
}

// The sold product and its physical form outrank flavor and ingredient words.
function dairyProductIdentity(fields={}) {
  const name=String(fields.name||"").normalize("NFKC").toLowerCase().replace(/[’']/g,"").replace(/[-–—]/g," ").replace(/\s+/g," ").trim();
  const result=(type,cut="")=>({department:"dairy",facets:{animal:"",type,cut}});
  if(!name||/\b(?:frozen|ice cream|freeze dried|shelf stable|powdered|dog|cat|baby formula|flavou?ring|extract|syrup|seasoning|dressing|sauce|soup|pizza|sandwich(?:es)?|crackers?|chips|puffs?|pretzels?|popcorn|breaded|pasta|noodles?|cheesecake|cookies?|cakes?|baking mix|protein bars?|granola bars?|yogurt covered|yogurt coated|yogurt bites?|yogurt melts?)\b/.test(name))return null;
  if(/\b(?:whipped dairy topping|whipped cream(?!\s+cheese)|whipped topping)\b/.test(name))return result("Whipped Cream & Toppings",/\bwhipped dairy topping\b/.test(name)?"Dairy Topping":/\bwhipped cream\b/.test(name)?"Whipped Cream":"Whipped Topping");
  if(/\b(?:yogurt|yoghurt|kefir)\b/.test(name)){
    if(/\b(?:yogurt|yoghurt)\s+(?:flavou?red|flavour|flavor|dip|spread|candy|chocolate|snacks?)\b/.test(name))return null;
    return result("Yogurt",/\b(?:moo tubes|yogurt tubes?|yoghurt tubes?)\b/.test(name)?"Yogurt Tubes":/\bgreek\b/.test(name)?"Greek Yogurt":/\bkefir\b/.test(name)?"Kefir":/\b(?:drinkable|yogurt drinks?)\b/.test(name)?"Drinkable Yogurt":/\bskyr\b/.test(name)?"Skyr":/\b(?:lowfat|low fat)\b/.test(name)?"Low-Fat Yogurt":/\b(?:nonfat|non fat|fat free)\b/.test(name)?"Nonfat Yogurt":"");
  }
  if(!/\b(?:cheese|cheddar|mozzarella|parmesan|gouda|swiss|feta|ricotta|provolone|brie|colby|monterey jack|havarti|asiago|gruyere|pepper jack|manchego)\b/.test(name)||/\b(?:cheese flavou?red|cheese dip|cheese snack mix|rice snacks?|rice cakes?|rice crisps?|snack mix|trail mix|mac and cheese|mac & cheese)\b/.test(name))return null;
  const varieties=[["Colby Jack",/\bcolby jack\b/],["Monterey Jack",/\bmonterey jack\b/],["Pepper Jack",/\bpepper jack\b/],["Goat Cheese",/\bgoat cheese\b/],["Mozzarella",/\bmozzarella\b/],["Cheddar",/\bcheddar\b/],["Parmesan",/\bparmesan\b/],["Swiss",/\bswiss\b/],["Havarti",/\bhavarti\b/],["Gouda",/\bgouda\b/],["Feta",/\bfeta\b/],["Provolone",/\bprovolone\b/],["Brie",/\bbrie\b/],["Ricotta",/\bricotta\b/],["American",/\bamerican\b/],["Asiago",/\basiago\b/],["Colby",/\bcolby\b/],["Gruyere",/\bgruyere\b/],["Manchego",/\bmanchego\b/]];
  const variety=varieties.find(([,p])=>p.test(name))?.[0]||"";
  if(/\bcream cheese\b/.test(name))return result("Cream Cheese",/\bwhipped\b/.test(name)?"Whipped":/\bspread\b/.test(name)?"Spread":/\bblock\b/.test(name)?"Block":"");
  if(/\bcottage cheese\b/.test(name))return result("Cottage Cheese",/\b(?:lowfat|low fat)\b/.test(name)?"Low-Fat":"");
  const forms=[["Shredded Cheese",/\b(?:shredded|shreds|shred)\b/],["Grated Cheese",/\bgrated\b/],["Sliced Cheese",/\b(?:sliced|slices)\b/],["Cheese Cubes",/\b(?:cubed|cubes)\b/],["Cheese Blocks",/\b(?:block|blocks)\b/],["Cheese Logs",/\blogs?\b/],["Cheese Crumbles",/\b(?:crumbles|crumbled)\b/],["String Cheese",/\b(?:string cheese|cheese strings)\b/],["Cheese Sticks",/\bcheese sticks?\b/],["Cheese Wedges",/\bwedges?\b/],["Cheese Wheels",/\bwheels?\b/],["Cheese Curds",/\bcurds?\b/]];
  const form=forms.find(([,p])=>p.test(name))?.[0];
  if(form)return result(form,variety);
  if(/\b(?:spreadable cheese|cheese spread)\b/.test(name))return result("Cheese","Spreadable Cheese");
  return result("Cheese",variety);
}

// Identify a baked product before interpreting its fruit, nuts, or flavor as a department.
function bakeryProductIdentity(fields={}) {
  const name=String(fields.name||"").normalize("NFKC").toLowerCase().replace(/[’']/g,"").replace(/[-–—]/g," ").replace(/\s+/g," ").trim();
  const result=(type,cut="")=>({department:"bakery",facets:{animal:"",type,cut}});
  if(!name||/\b(?:frozen|freeze dried|ice cream|pot pies?|shepherds? pie|cottage pie|meat pies?|chicken pies?|pizza|dog|cat|candles?|air freshener|protein bars?|granola bars?|cereal|flavou?ring|extract|syrup|seasoning|baking mix|pie filling|pie crusts?|pie shells?|donut mix|doughnut mix|cake mix|muffin mix|cookie mix|brownie mix|pudding mix|donut maker|pie pans?)\b/.test(name))return null;
  if(/\b(?:donuts?|doughnuts?)\b/.test(name)&&!/\b(?:donuts?|doughnuts?)\s+(?:flavou?red|flavor|flavour|cereal|cookies?|candy|chips|coffee)\b/.test(name))return result("Donuts",/\b(?:donut|doughnut) holes?\b/.test(name)?"Donut Holes":/\bfilled\b/.test(name)?"Filled Donuts":/\bglazed\b/.test(name)?"Glazed Donuts":/\bpowdered\b/.test(name)?"Powdered Donuts":/\bcake (?:donuts?|doughnuts?)\b/.test(name)?"Cake Donuts":/\bfrosted\b/.test(name)?"Frosted Donuts":"");
  if(/\b(?:macaroons?|macarons?)\b/.test(name)&&!/\b(?:macaroons?|macarons?)\s+(?:flavou?red|flavor|flavour|candy|coffee)\b/.test(name))return result("Cookies & Macaroons",/\bmacaroons?\b/.test(name)?(/\bcoconut\b/.test(name)?"Coconut Macaroons":"Macaroons"):"Macarons");
  if(/\bpies?\b/.test(name)&&!/\b(?:pies?\s+(?:flavou?red|flavor|flavour|spice|crackers?|cookies?|candy|coffee)|pie spice|apple pie bars?|pie bites?)\b/.test(name)){
    const varieties=[["Dutch Apple Pie",/\bdutch apple\b/],["Apple Pie",/\bapple\b/],["Pecan Pie",/\bpecan\b/],["Pumpkin Pie",/\bpumpkin\b/],["Cherry Pie",/\bcherry\b/],["Blueberry Pie",/\bblueberry\b/],["Key Lime Pie",/\bkey lime\b/],["Sweet Potato Pie",/\bsweet potato\b/],["Lemon Meringue Pie",/\blemon meringue\b/],["Cream Pie",/\bcream pie\b/]];
    const variety=varieties.find(([,p])=>p.test(name))?.[0];
    if(variety||/\b(?:bake shop|bakery|dessert|fruit pie)\b/.test(name))return result("Pies",variety||"");
  }
  return null;
}

function inferGroceryCategory(value) {
  const name = String(value || "").normalize("NFKC").toLowerCase().replace(/[’']/g, "").replace(/[-–—]/g, " ");
  const eggIdentity = bakeryProductIdentity({name}) || dairyProductIdentity({name}) || eggProductIdentity({name});
  if (eggIdentity) return eggIdentity.department;
  // Recognize the sold product rather than an ingredient or flavor.
  if (/\b(?:dog|cat|puppy|kitten)\s+(?:food|treats?|litter|kibble|biscuits?)\b|\bcat litter\b/.test(name)) return "pet";
  if (/\b(?:diapers?|baby wipes|infant formula|baby food)\b/.test(name)) return "baby";
  if (/\b(?:toilet paper|paper towels?|trash bags?|garbage bags?|laundry detergent|dish soap|dishwasher tablets?|fabric softener|cleaning wipes|bleach|disinfectant|all purpose cleaner|aluminum foil|plastic wrap)\b/.test(name)) return "household";
  if (/\b(?:shampoo|conditioner|toothpaste|toothbrush(?:es)?|deodorant|body wash|hand soap|mouthwash|razors?|sunscreen|vitamins?|tampons?|facial tissues)\b/.test(name)) return "health / personal care";
  if (/\b(?:frozen|ice cream|ice pops?|popsicles?|sherbet|gelato)\b/.test(name)) return "frozen";
  if (/\bcorn\s*dogs?\b/.test(name) && !/\b(?:mix|batter|seasoning|flavou?red|ready to eat)\b/.test(name)) return "frozen";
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

module.exports = { inferGroceryCategory, inferIntakeCategory, frozenDessertType, isAldiFrozenCollection, snackProductIdentity, eggProductIdentity, dairyProductIdentity, bakeryProductIdentity };
