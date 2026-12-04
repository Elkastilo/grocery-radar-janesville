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

// Pet identity is evaluated before human-food flavors and storage terms.
function petProductIdentity(fields={}) {
  const norm=v=>String(v||"").normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase().replace(/[’']/g,"").replace(/[-–—]/g," ").replace(/\s+/g," ").trim();
  const name=norm(fields.name);
  const context=norm([fields.department,fields.category,fields.subcategory,fields.product_type,fields.collection_context].filter(Boolean).join(" "));
  const brand=norm(fields.brand);
  const sourceSlug=norm(String(fields.product_url||"").match(/^https:\/\/(?:www\.)?aldi\.us\/store\/aldi\/products\/([^/?#]+)(?:\/?(?:[?#].*)?)?$/i)?.[1]||"");
  const trusted=/\b(?:heart to tail|pure being)\b/.test(name+" "+brand)||/\b(?:pet supplies|pet food|dog food|cat food|dog treats|cat treats|cat litter|rc all pet supplies|rc dogs|rc cats|rc more pet supplies)\b/.test(context);
  const dog=/\b(?:dogs?|pupp(?:y|ies)|canine)\b/.test(name.replace(/\b(?:hot|corn) dogs?\b/g,""));
  const cat=/\b(?:cats?|kittens?|kitty|feline)\b/.test(name);
  const pet=/\bpets?\b/.test(name);
  if(!name||(!trusted&&!dog&&!cat&&!pet))return null;
  const contextDog=trusted&&/\b(?:dogs?|puppies|dog food|dog treats)\b/.test(context+" "+sourceSlug),contextCat=trusted&&/\b(?:cats?|kittens|cat food|cat treats)\b/.test(context+" "+sourceSlug);
  const species=dog&&!cat?"Dog":cat&&!dog?"Cat":!dog&&!cat&&contextDog&&!contextCat?"Dog":!dog&&!cat&&contextCat&&!contextDog?"Cat":"Pet";
  const result=(type,cut="")=>({department:"pet",facets:{animal:"",type,cut}});
  // Accessories are sold objects, not the food named on their packaging.
  if(/\b(?:toys?|scratching posts?|scratchers?|cat trees?|food puzzles?|puzzle feeders?|play tunnels?)\b/.test(name))return result(species+" Toys & Enrichment",/\b(?:scratching|scratchers?|cat trees?)\b/.test(name)?"Scratchers":/\b(?:puzzles?|puzzle feeders?)\b/.test(name)?"Puzzle Feeders":/\bplush\b/.test(name)?"Plush Toys":/\bchew toys?\b/.test(name)?"Chew Toys":/\b(?:balls?|fetch)\b/.test(name)?"Fetch Toys":"");
  if(/\b(?:litter boxes?|litter trays?|litter scoops?|litter mats?)\b/.test(name))return result("Cat Litter & Accessories",/\b(?:boxes?|trays?)\b/.test(name)?"Litter Boxes":/\bscoops?\b/.test(name)?"Litter Scoops":"Litter Mats");
  if(/\blitter (?:deodorizers?|fresheners?)\b/.test(name))return result("Cat Litter & Accessories","Litter Deodorizers");
  if(/\b(?:cat litter|kitty litter|multi cat.*litter)\b/.test(name)||(trusted&&/\blitter\b/.test(name)))return result("Cat Litter & Accessories",/\b(?:non clumping|nonclumping)\b/.test(name)?"Non-Clumping Litter":/\b(?:clumping|scoopable)\b/.test(name)?"Clumping Litter":/\b(?:crystals?|silica)\b/.test(name)?"Crystal Litter":/\b(?:pellets?|pine)\b/.test(name)?"Pellet Litter":"Cat Litter");
  if(/\b(?:training pads?|puppy pads?|pee pads?|waste bags?|poop bags?|pet waste|pet stain|pet odor)\b/.test(name))return result("Waste & Cleanup",/\bpads?\b/.test(name)?"Training Pads":/\bbags?\b/.test(name)?"Waste Bags":"Stain & Odor Cleaners");
  if(/\b(?:bowls?|food storage|food containers?|water fountains?|feeders?|water dispensers?|feeding mats?)\b/.test(name))return result("Feeding & Watering",/\b(?:storage|containers?)\b/.test(name)?"Food Storage":/\b(?:water fountains?|water dispensers?)\b/.test(name)?"Water Dispensers":/\bfeeders?\b/.test(name)?"Feeders":/\bmats?\b/.test(name)?"Feeding Mats":"Bowls");
  if(/\b(?:beds?|blankets?|crates?|carriers?|kennels?|houses?|cages?)\b/.test(name))return result("Beds & Travel",/\b(?:crates?|kennels?|cages?)\b/.test(name)?"Crates & Kennels":/\bcarriers?\b/.test(name)?"Carriers":/\bblankets?\b/.test(name)?"Blankets":/\bhouses?\b/.test(name)?"Pet Houses":"Beds");
  if(/\b(?:leashes?|collars?|harness(?:es)?|pet clothing|dog coats?|dog sweaters?|pet apparel|bandanas?)\b/.test(name))return result("Walking & Apparel",/\bleashes?\b/.test(name)?"Leashes":/\bcollars?\b/.test(name)?"Collars":/\bharness(?:es)?\b/.test(name)?"Harnesses":"Pet Apparel");
  if(/\b(?:shampoo|conditioner|grooming|brushes?|combs?|nail clippers?|pet wipes|dog wipes|cat wipes|toothbrushes?|toothpaste)\b/.test(name))return result("Grooming & Hygiene",/\b(?:shampoo|conditioner)\b/.test(name)?"Bath Products":/\b(?:brushes?|combs?)\b/.test(name)?"Brushes & Combs":/\bnail\b/.test(name)?"Nail Care":/\bwipes\b/.test(name)?"Pet Wipes":/\b(?:toothbrushes?|toothpaste)\b/.test(name)?"Dental Care":"");
  if(/\b(?:flea|tick|supplements?|vitamins?|probiotics?|joint support)\b/.test(name))return result("Pet Health & Wellness",/\b(?:flea|tick)\b/.test(name)?"Flea & Tick Care":"Supplements");
  if(/\b(?:treats?|chews?|biscuits?|dental sticks?|rawhide|antlers?|jerky|lickable|catnip)\b/.test(name)&&(dog||cat||pet||trusted)){
    const type=species+" Treats";
    const cut=/\b(?:dental|dental sticks?)\b/.test(name)?"Dental Treats":/\b(?:frozen|ice cream)\b/.test(name)?"Frozen Treats":/\b(?:lickable|puree)\b/.test(name)?"Lickable Treats":/\b(?:biscuits?|crunchy|crispy)\b/.test(name)?"Crunchy Treats":/\b(?:rawhide|antlers?|chews?)\b/.test(name)?"Chews":/\bjerky\b/.test(name)?"Jerky Treats":/\b(?:creamy center|soft|chewy|moist)\b/.test(name)?"Soft & Chewy Treats":/\bcatnip\b/.test(name)?"Catnip":"";
    return result(type,cut);
  }
  if(/\b(?:food|kibble|entrees?|pate|meal toppers?)\b/.test(name)&&(dog||cat||pet||trusted)){
    const foodEvidence=norm([fields.product_type,fields.subcategory].filter(Boolean).join(" "));
    const cut=/\b(?:toppers?|mix ins?)\b/.test(name)?"Food Toppers":/\b(?:wet|canned|pate|gravy|savory juices|broth)\b/.test(name)||/\b(?:wet dog food|wet cat food|wet pet food)\b/.test(sourceSlug+" "+foodEvidence)||/^wet food$/.test(foodEvidence)?"Wet Food":/\b(?:dry|kibble)\b/.test(name)||/\b(?:dry dog food|dry cat food|dry pet food)\b/.test(sourceSlug+" "+foodEvidence)||/^dry food$/.test(foodEvidence)?"Dry Food":/\b(?:freeze dried|frozen|fresh food|refrigerated)\b/.test(name)?"Fresh & Frozen Food":"";
    return result(species+" Food",cut);
  }
  if(trusted)return {department:"pet",facets:null};
  return null;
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

// Recognize household items by sold form, not scent, flavor, or material alone.
function householdProductIdentity(fields={}) {
  const name=String(fields.name||"").normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase().replace(/[’']/g,"").replace(/[-–—]/g," ").replace(/\s+/g," ").trim();
  const result=(type,cut="")=>({department:"household",facets:{animal:"",type,cut}});
  if(!name||/\b(?:baby wipes|diaper wipes|facial wipes|makeup remover wipes|personal cleansing wipes|body wipes|pet wipes|dog wipes|cat wipes|hand sanitizer|antiseptic wipes|skin disinfectant)\b/.test(name))return null;
  const evidence=[fields.product_type,fields.subcategory,...String(fields.category||"").split(/\s*[>›|]\s*/)].map(v=>String(v||"").normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase().replace(/[-–—]/g," ").trim());
  const brand=String(fields.brand||"").toLowerCase();
  const householdBrand=/\b(?:boulder|willow|power force|radiance|tandil|kirkton house|easy home|activenergy)\b/.test(name+" "+brand);
  // Shortened retailer titles and named product lines require corroborating words or brand.
  if(/\boxiclean\b/.test(name+" "+brand)&&/\bodor blasters?\b/.test(name))return result("Laundry","Stain Removers");
  if(/\b(?:decorative|gift wrapping|gift wrap|craft|holiday)\s+(?:ribbons?|twine)\b/.test(name))return result("Party & Seasonal","Ribbon & Twine");
  if(/\b(?:weekly|monthly|daily|finance|budget|book club|personal)\s+planners?\b/.test(name)||(/\bpembrook\b/.test(name+" "+brand)&&/\bweekly monthly plan(?:n|ner|ners)?\b/.test(name)))return result("Stationery & Office","Planners");
  if(/\b(?:notebooks?|journals?|notepads?|sticky notes?)\b/.test(name)&&!/\b(?:laptop|computer|digital)\b/.test(name))return result("Stationery & Office","Notebooks & Journals");
  if(/\b(?:ballpoint pens?|gel pens?|pencils?|highlighters?|markers?)\b/.test(name)&&!/\b(?:eye|eyebrow|lip|makeup|food coloring)\b/.test(name))return result("Stationery & Office","Writing Supplies");
  if(/\b(?:puzzle organizers?|puzzle boards?|puzzle mats?|puzzle sorting trays?)\b/.test(name))return result("Toys & Crafts","Puzzle Accessories");
  if(/\bboulder\b/.test(name+" "+brand)&&/\butility pans?\b/.test(name))return result("Foil & Food Wrap","Disposable Pans");
  if(/\bboulder\b/.test(name+" "+brand)&&/\brolls?\s+towels?\b/.test(name)&&/\bsheets?\b/.test(name))return result("Paper Products","Paper Towels");
  if(/\b(?:trash|garbage)\b.*\b(?:four|4)[ -]?flap bags?\b/.test(name))return result("Trash Bins & Bags","Flap Tie Trash Bags");
  if(/\bmethod\b/.test(name+" "+brand)&&/\ball purpose clea\b/.test(name))return result("Cleaning Solutions","All-Purpose Cleaners");
  if(/\b(?:flushable wipes?|moist toilet (?:wipes?|tissue)|wet toilet tissue)\b/.test(name))return result("Paper Products","Flushable Wipes");
  if(/\b(?:candle holders?|candle accessories|match(?:es)? holders?|matchstick holders?|candle warmers?|candle wicks?|candle wax)\b/.test(name))return result("Air Care","Candle & Match Accessories");
  if(/\b(?:flameless candles?|led candles?|battery operated candles?)\b/.test(name))return result("Air Care","Flameless Candles");
  if(/\b(?:candles?)\b/.test(name)&&!/\b(?:birthday cake|candle shaped|candle making)\b/.test(name))return result("Air Care","Candles");
  if(/\b(?:cleaning erasers?|eraser pads?|magic erasers?|melamine sponges?)\b/.test(name))return result("Cleaning Tools","Cleaning Erasers");
  if(/\b(?:mopping cloths?|mop pads?|mop refills?|mopping pads?|wet floor cloths?|sweeper refills?|sweeper pads?)\b/.test(name))return result("Cleaning Tools","Mop Pads & Refills");
  if(/\b(?:multi\s*purpose|multi\s*surface|all\s*purpose)\s+cleaners?\b/.test(name))return result("Cleaning Solutions","All-Purpose Cleaners");
  if(/\b(?:party cups?|disposable drinkware)\b/.test(name))return result("Disposable Tableware","Cups");
  if(/\bcloth napkins?\b/.test(name))return result("Kitchen & Housewares","Table Linens");
  if(/\b(?:napkins?)\b/.test(name)&&(householdBrand||/\b(?:ply|paper|disposable|dinner napkins?|cocktail napkins?)\b/.test(name)))return result("Paper Products","Napkins");
  if(/\bliquid detergent\b/.test(name)&&!/\b(?:dish|dishwashing|dishwasher)\b/.test(name)&&(/\b(?:arm\s*&\s*hammer|tide|gain|persil|tandil|oxiclean|laundry)\b/.test(name+" "+brand)||evidence.some(v=>/^laundry(?: detergent)?$/.test(v))))return result("Laundry","Liquid Detergent");
  if(/\b(?:cable ties?|zip ties?|cord organizers?|cable clips?)\b/.test(name))return result("Home Organization","Cable Management");
  if(/\b(?:extension cords?|power strips?|surge protectors?|outlet adapters?)\b/.test(name))return result("Home Essentials","Electrical Accessories");
  if(/\b(?:screwdrivers?|pliers|wrenches?|socket sets?|tool kits?|tape measures?|utility knives?|hex keys?)\b/.test(name))return result("Tools & Hardware","Hand Tools");
  if(/\b(?:picture hanging kits?|adhesive hooks?|wall hooks?|fastener assortments?|screw assortments?)\b/.test(name))return result("Tools & Hardware","Fasteners & Hooks");
  if(/\b(?:gift wrap|wrapping paper|gift bags?|gift tags?|gift bows?)\b/.test(name))return result("Party & Seasonal","Gift Wrap & Bags");
  if(/\b(?:holiday ornaments?|christmas ornaments?|tree ornaments?|holiday decorations?|christmas decorations?|decorative garlands?|holiday wreaths?)\b/.test(name))return result("Party & Seasonal","Holiday Decor");
  if(/\b(?:throw pillows?|decorative pillows?|throw blankets?|area rugs?|doormats?|bath mats?)\b/.test(name))return result("Home Furnishings",/\bpillows?\b/.test(name)?"Pillows":/\bblankets?\b/.test(name)?"Blankets":"Mats & Rugs");
  // Seasonal and durable products need explicit sold forms, not brand-only guesses.
  if(/\b(?:laundry bags?|laundry hampers?|mesh wash bags?|delicates bags?)\b/.test(name))return result("Laundry",/\b(?:mesh wash|delicates)\b/.test(name)?"Delicates Bags":/\b(?:hampers?|baskets?)\b/.test(name)?"Laundry Hampers":"Laundry Bags");
  if(/\b(?:crochet plushies?|crochet plush toys?|stuffed animals?|plushies?|plush toys?)\b/.test(name)&&!/\b(?:dog|cat|pet|baby)\b/.test(name))return result("Toys & Crafts","Plush Toys");
  if(/\b(?:crochet kits?|knitting kits?|embroidery kits?|craft kits?|yarn|crochet hooks?)\b/.test(name)&&!/\b(?:cat|dog|pet)\b/.test(name))return result("Toys & Crafts","Craft Supplies");
  if(/\b(?:board games?|jigsaw puzzles?|playing cards?)\b/.test(name)&&!/\b(?:cat|dog|pet)\b/.test(name))return result("Toys & Crafts","Games & Puzzles");
  if(/\b(?:garlands?|wreaths?)\b/.test(name)&&/\b(?:holiday|christmas|seasonal|game day|decorative|kirkton house|merry moments)\b/.test(name+" "+brand))return result("Party & Seasonal","Holiday Decor");
  if(/\b(?:washcloths?|bath towels?|hand towels?|bath sheets?|shower curtains?|bathroom rugs?)\b/.test(name)&&!/\bpaper towels?\b/.test(name))return result("Home Furnishings",/\bshower curtains?\b/.test(name)?"Shower Curtains":/\brug[s]?\b/.test(name)?"Mats & Rugs":"Bath Linens");
  if(/\b(?:bag or wrap organizer|bag organizers?|wrap organizers?|drawer organizers?|drawer dividers?|closet organizers?|shelf organizers?)\b/.test(name))return result("Home Organization","Organizers");
  if(/\b(?:tablecloths?|table runners?|placemats?|cloth napkins?)\b/.test(name))return result("Kitchen & Housewares","Table Linens");
  if(/\b(?:drinkware|wine glasses|coffee mugs?|ceramic mugs?|glass tumblers?|travel mugs?|reusable water bottles?|insulated water bottles?)\b/.test(name)&&!/\b(?:bottled water|water bottle packs?|drinking water)\b/.test(name))return result("Kitchen & Housewares","Reusable Drinkware");
  if(/\b(?:dish racks?|dish drying mats?|sink strainers?|sink caddies)\b/.test(name))return result("Kitchen & Housewares","Sink Accessories");
  if(/\b(?:vacuum cleaners?|handheld vacuums?|carpet sweepers?|steam mops?)\b/.test(name)&&!/\b(?:bags?|filters?|refills?)\b/.test(name))return result("Cleaning Tools","Cleaning Appliances");
  if(/\b(?:vacuum bags?|vacuum filters?|vacuum attachments?)\b/.test(name))return result("Cleaning Tools","Vacuum Accessories");
  if(/\b(?:greeting cards?|holiday cards?)\b/.test(name))return result("Party & Seasonal","Greeting Cards");
  if(/\b(?:garden hoses?|watering cans?|plant pots?|planters?|garden gloves?)\b/.test(name)&&!/\b(?:peanuts?|mixed nuts|plant based)\b/.test(name))return result("Garden & Outdoor","Gardening Supplies");
  if(/\b(?:picture frames?|decorative vases?|wall art|decorative figurines?|decorative lanterns?)\b/.test(name))return result("Home Furnishings","Home Decor");
  if(/\b(?:lint rollers?|lint removers?)\b/.test(name))return result("Laundry","Lint Removers");
  if(/\b(?:stain remover|stain removal)\b/.test(name)&&/\b(?:oxiclean|laundry|fabric|shout)\b/.test(name+" "+brand))return result("Laundry","Stain Removers");
  if(/\b(?:dishwasher|dishwashing)\b/.test(name)&&/\b(?:gelpacs?|powerballs?|actionpacs?|tabs?)\b/.test(name))return result("Dishwashing","Dishwasher Pods & Tablets");
  if(/\b(?:dishwashing|dishwasher)\b/.test(name)&&/\b(?:scrubbers?|scrub sponges?)\b/.test(name))return result("Cleaning Tools","Sponges & Scrub Pads");
  if(/\b(?:food storage|meal prep)\b/.test(name)&&/\b(?:containers?|sets?|bowls?)\b/.test(name))return result("Food Storage","Food Containers");
  if(/\b(?:fly swatters?|insect traps?|ant traps?|mouse traps?)\b/.test(name))return result("Pest Control","Traps & Swatters");
  if(/\b(?:insect repellent|bug spray)\b/.test(name)&&/\b(?:home|indoor|outdoor|household)\b/.test(name))return result("Pest Control","Insect Control");
  if(/\b(?:toilet paper|bath tissue|bathroom tissue|paper towels?|facial tissues?|paper napkins?|disposable napkins?)\b/.test(name))return result("Paper Products",/\b(?:toilet paper|bath tissue|bathroom tissue)\b/.test(name)?"Toilet Paper":/\bpaper towels?\b/.test(name)?"Paper Towels":/\b(?:facial tissues?)\b/.test(name)?"Facial Tissues":"Napkins");
  if(/\b(?:paper|plastic|foam|disposable|compostable|palm leaf)\s+(?:plates?|bowls?|cups?|cutlery|utensils?|forks?|spoons?|knives|straws?)\b/.test(name))return result("Disposable Tableware",/\bplates?\b/.test(name)?"Plates":/\bbowls?\b/.test(name)?"Bowls":/\bcups?\b/.test(name)?"Cups":/\bstraws?\b/.test(name)?"Straws":"Cutlery");
  if(/\b(?:laundry detergents?|laundry detergent pacs?|washing powder|laundry pods?|laundry pacs?|laundry sheets?|fabric softener|dryer sheets?|dryer balls?|scent boosters?|laundry sanitizer|laundry stain remover|laundry bleach)\b/.test(name))return result("Laundry",/\b(?:fabric softener)\b/.test(name)?"Fabric Softener":/\bdryer sheets?\b/.test(name)?"Dryer Sheets":/\bdryer balls?\b/.test(name)?"Dryer Balls":/\bscent boosters?\b/.test(name)?"Scent Boosters":/\bstain remover\b/.test(name)?"Stain Removers":/\bsanitizer\b/.test(name)?"Laundry Sanitizers":/\bbleach\b/.test(name)?"Laundry Bleach":/\b(?:pods?|pacs?|capsules?|tablets?)\b/.test(name)?"Detergent Pods":/\b(?:powder|powdered)\b/.test(name)?"Powder Detergent":/\b(?:laundry sheets?|detergent sheets?)\b/.test(name)?"Detergent Sheets":/\bliquid\b/.test(name)?"Liquid Detergent":"Detergent");
  if(/\b(?:dish soap|dishwashing(?: liquid)?(?: detergent)?|dishwasher|dish detergent|rinse aid)\b/.test(name)&&!/\b(?:sponges?|scrub(?:bing)? pads?|brushes?|gloves?|dishwasher safe|dishwasher rack|dishwasher racks)\b/.test(name))return result("Dishwashing",/\brinse aid\b/.test(name)?"Rinse Aid":/\bdishwasher\b/.test(name)&&/\b(?:cleaner|cleaning)\b/.test(name)?"Dishwasher Cleaner":/\b(?:pods?|pacs?|tablets?|capsules?)\b/.test(name)?"Dishwasher Pods & Tablets":/\bdishwasher\b/.test(name)?(/\bpowder\b/.test(name)?"Dishwasher Powder":/\b(?:gel|liquid)\b/.test(name)?"Dishwasher Gel":"Dishwasher Detergent"):"Hand Dishwashing Liquid");
  if(/\b(?:disinfect(?:ant|ing)|sanitizing|cleaning)\s+wipes?\b/.test(name))return result("Cleaning Solutions","Disinfectant & Cleaning Wipes");
  if(/\b(?:scrub(?:bing)? (?:pads?|brushes?)|scouring pads?|sponges?|microfib(?:er|re) cloths?|cleaning cloths?|mops?|brooms?|dustpans?|dusters?|cleaning gloves?|rubber gloves?|toilet brushes?|cleaning brushes?|spray bottles?)\b/.test(name)&&!/\b(?:sponge cake|makeup sponge|bath sponge|mop solution|mop cleaner|floor cleaner)\b/.test(name))return result("Cleaning Tools",/\b(?:sponges?|scouring pads?|scrub(?:bing)? pads?)\b/.test(name)?"Sponges & Scrub Pads":/\b(?:mops?|brooms?|dustpans?|dusters?)\b/.test(name)?"Mops & Brooms":/\b(?:cloths?|microfib(?:er|re))\b/.test(name)?"Cleaning Cloths":/\bgloves?\b/.test(name)?"Cleaning Gloves":/\bbrushes?\b/.test(name)?"Cleaning Brushes":"Spray Bottles");
  if(/\b(?:toilet bowl cleaner|bathroom cleaner|shower cleaner|tub cleaner|glass cleaner|window cleaner|floor cleaner|carpet cleaner|oven cleaner|drain cleaner|all purpose cleaner|multi surface cleaner|multipurpose cleaner|disinfectant|disinfecting spray|bleach|degreaser|cleaning spray|cleaning solution|stain remover)\b/.test(name)&&!/\b(?:hair bleach|teeth bleach|face cleaner|pet stain|pet odor)\b/.test(name))return result("Cleaning Solutions",/\btoilet bowl\b/.test(name)?"Toilet Bowl Cleaners":/\b(?:bathroom|shower|tub)\b/.test(name)?"Bathroom Cleaners":/\b(?:glass|window)\b/.test(name)?"Glass Cleaners":/\b(?:floor|carpet)\b/.test(name)?"Floor & Carpet Cleaners":/\boven\b/.test(name)?"Oven Cleaners":/\bdrain\b/.test(name)?"Drain Cleaners":/\bbleach\b/.test(name)?"Bleach":/\bdisinfect(?:ant|ing)\b/.test(name)?"Disinfectant Sprays":/\bdegreaser\b/.test(name)?"Degreasers":/\bstain remover\b/.test(name)?"Stain Removers":"All-Purpose Cleaners");
  if(/\b(?:trash|garbage|rubbish|waste)\s+(?:bags?|liners?|bins?|cans?)\b/.test(name)||/\b(?:kitchen|contractor|drawstring|tall kitchen)\s+(?:trash |garbage )?bags?\b/.test(name))return result("Trash Bins & Bags",/\b(?:bins?|cans?)\b/.test(name)?"Trash Bins":/\b(?:kitchen|tall kitchen)\b/.test(name)?"Kitchen Trash Bags":/\b(?:contractor|outdoor|lawn|leaf)\b/.test(name)?"Outdoor & Heavy-Duty Bags":"Trash Bags");
  if(/\b(?:freezer bags?|storage bags?|sandwich bags?|snack bags?|reclosable bags?|zip(?:per| top) bags?|food storage containers?|food storage bags?)\b/.test(name))return result("Food Storage",/\bfreezer bags?\b/.test(name)?"Freezer Bags":/\bsandwich bags?\b/.test(name)?"Sandwich Bags":/\bsnack bags?\b/.test(name)?"Snack Bags":/\bcontainers?\b/.test(name)?"Food Containers":"Storage Bags");
  if(/\b(?:alumin(?:um|ium) foil|tin foil|plastic wrap|cling wrap|cling film|parchment paper|wax paper|foil pans?|disposable baking pans?|cooking bags?|oven bags?)\b/.test(name))return result("Foil & Food Wrap",/\b(?:foil pans?|disposable baking pans?)\b/.test(name)?"Disposable Pans":/\bfoil\b/.test(name)?"Aluminum Foil":/\b(?:plastic wrap|cling wrap|cling film)\b/.test(name)?"Plastic Wrap":/\bparchment\b/.test(name)?"Parchment Paper":/\bwax paper\b/.test(name)?"Wax Paper":"Cooking Bags");
  if(/\b(?:air fresheners?|scented candles?|jar candles?|wax melts?|reed diffusers?|room sprays?|plug in refills?|odor eliminators?)\b/.test(name)&&!/\b(?:candle holder|pet odor|cat litter)\b/.test(name))return result("Air Care",/\bcandles?\b/.test(name)?"Candles":/\bwax melts?\b/.test(name)?"Wax Melts":/\bdiffusers?\b/.test(name)?"Diffusers":/\b(?:plug in|refills?)\b/.test(name)?"Plug-In Refills":/\b(?:room sprays?|odor eliminators?)\b/.test(name)?"Room Sprays & Odor Control":"Air Fresheners");
  if(/\b(?:cookware|frying pans?|skillets?|saucepans?|baking sheets?|bakeware|cutting boards?|measuring cups?|measuring spoons?|kitchen utensils?|spatulas?|colanders?|kitchen towels?|dish towels?|oven mitts?|pot holders?|laundry baskets?|storage bins?|storage baskets?|hangers?|batteries|light bulbs?)\b/.test(name)&&!/\b(?:frozen|meals?|dinners?|entrees?|skillet meal|skillet dinner)\b/.test(name)){
    if(/\b(?:batteries|light bulbs?)\b/.test(name))return result("Home Essentials",/\bbatteries\b/.test(name)?"Batteries":"Light Bulbs");
    if(/\b(?:laundry baskets?|storage bins?|storage baskets?|hangers?)\b/.test(name))return result("Home Organization",/\bhangers?\b/.test(name)?"Hangers":/\blaundry baskets?\b/.test(name)?"Laundry Baskets":"Storage Bins & Baskets");
    return result("Kitchen & Housewares",/\b(?:cookware|frying pans?|skillets?|saucepans?)\b/.test(name)?"Cookware":/\b(?:baking sheets?|bakeware)\b/.test(name)?"Bakeware":/\b(?:kitchen towels?|dish towels?|oven mitts?|pot holders?)\b/.test(name)?"Kitchen Linens":"Kitchen Tools");
  }
  return null;
}

// Only exact retailer taxonomy labels or explicit sold-product descriptions may supplement a title.
function householdSupportingEvidence(fields={}) {
  const norm=v=>String(v||"").normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase().replace(/[-–—]/g," ").replace(/\s+/g," ").trim();
  const map=[
    ["Stationery & Office","Planners",/^(?:weekly |monthly |personal )?planners?$/],
    ["Party & Seasonal","Ribbon & Twine",/^(?:decorative ribbon|decorative twine|ribbons?|twine)$/],
    ["Toys & Crafts","Puzzle Accessories",/^(?:puzzle organizers?|puzzle accessories)$/],
    ["Trash Bins & Bags","Flap Tie Trash Bags",/^(?:flap tie|four flap|4 flap) trash bags$/],
    ["Paper Products","Toilet Paper",/^(?:bath tissue|bathroom tissue|toilet paper)$/],
    ["Paper Products","Paper Towels",/^paper towels?$/],
    ["Paper Products","Napkins",/^(?:paper |disposable )?napkins?$/],
    ["Paper Products","Facial Tissues",/^(?:facial )?tissues?$/],
    ["Paper Products","Flushable Wipes",/^flushable wipes?$/],
    ["Disposable Tableware","",/^disposable tableware$/],
    ["Disposable Tableware","Cups",/^(?:paper|plastic|disposable|party) cups?$/],
    ["Disposable Tableware","Plates",/^(?:paper|plastic|disposable) plates?$/],
    ["Disposable Tableware","Bowls",/^(?:paper|plastic|disposable) bowls?$/],
    ["Laundry","Liquid Detergent",/^(?:liquid laundry detergent|laundry liquid detergent)$/],
    ["Laundry","Detergent Pods",/^laundry (?:detergent )?(?:pods|pacs|capsules)$/],
    ["Laundry","Laundry Bags",/^(?:travel )?laundry bags?$/],
    ["Laundry","Laundry Hampers",/^laundry hampers?$/],
    ["Laundry","",/^laundry detergents?$/],
    ["Dishwashing","Hand Dishwashing Liquid",/^(?:hand dishwashing liquid|dishwashing liquid|dish soap)$/],
    ["Dishwashing","Dishwasher Pods & Tablets",/^dishwasher (?:pods|tablets|pacs)$/],
    ["Cleaning Solutions","Disinfectant & Cleaning Wipes",/^(?:disinfectant|disinfecting|cleaning) wipes$/],
    ["Cleaning Solutions","All-Purpose Cleaners",/^(?:all purpose|multi purpose|multipurpose|multi surface) cleaners?$/],
    ["Cleaning Tools","Cleaning Erasers",/^(?:cleaning erasers?|melamine sponges?)$/],
    ["Cleaning Tools","Mop Pads & Refills",/^(?:mop pads|mop refills|mopping cloths)$/],
    ["Cleaning Tools","",/^cleaning tools$/],
    ["Cleaning Solutions","",/^cleaning solutions$/],
    ["Trash Bins & Bags","",/^(?:trash bins & bags|trash bags|garbage bags)$/],
    ["Food Storage","Freezer Bags",/^freezer bags$/],
    ["Food Storage","Food Containers",/^food storage containers$/],
    ["Foil & Food Wrap","Aluminum Foil",/^alumin(?:um|ium) foil$/],
    ["Foil & Food Wrap","Plastic Wrap",/^plastic wrap$/],
    ["Air Care","",/^candles?$/],
    ["Air Care","Candles",/^scented candles?$/],
    ["Air Care","Flameless Candles",/^(?:led|flameless) candles?$/],
    ["Air Care","Candle & Match Accessories",/^(?:candle|match|matches) holders?$/],
    ["Home Organization","Cable Management",/^(?:cable ties|zip ties|cable management)$/],
    ["Toys & Crafts","Plush Toys",/^(?:plush toys|plushies|stuffed animals)$/],
    ["Party & Seasonal","Holiday Decor",/^(?:holiday|christmas) (?:decor|decorations|ornaments)$/],
    ["Home Furnishings","Bath Linens",/^(?:bath linens|bath towels|washcloths)$/]
  ];
  const evidence=[fields.product_type,fields.subcategory,...String(fields.category||"").split(/\s*[>›|]\s*/)].map(norm).filter(Boolean);
  const candidates=[];
  for(const value of evidence){const hit=map.find(([, ,pattern])=>pattern.test(value));if(hit)candidates.push({source:"retailer_household_taxonomy",facets:{animal:"",type:hit[0],cut:hit[1]}});}
  const sentence=norm(fields.retailer_description).split(/[.!?;]/)[0];
  const explicit=sentence.match(/^(?:this (?:product|item) is|these are|this is|a package of|a box of)\s+(?:an?\s+)?(.+)$/);
  if(explicit&&!/\b(?:made with|served with|pairs with|serve with|ingredients include|may contain|scented like|shaped like)\b/.test(explicit[1])){
    const identity=householdProductIdentity({name:explicit[1]});
    if(identity?.facets)candidates.push({source:"household_description_identity",facets:identity.facets});
  }
  if(!candidates.length)return null;
  const detailed=candidates.find(x=>x.facets.cut)||candidates[0];
  const conflict=candidates.some(x=>x.facets.type!==detailed.facets.type||(x.facets.cut&&detailed.facets.cut&&x.facets.cut!==detailed.facets.cut));
  return {department:"household",facets:detailed.facets,source:detailed.source,conflict:conflict?"Household retailer taxonomy and description disagree; verify product type.":""};
}

// Classify merchandise, not medical indications inferred from ingredients or brands.
function personalCareIdentity(fields={}) {
  const name=String(fields.name||"").normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase().replace(/[’']/g,"").replace(/[-–—]/g," ").replace(/\s+/g," ").trim();
  const brand=String(fields.brand||"").toLowerCase();
  const result=(type,cut="")=>({department:"health / personal care",facets:{animal:"",type,cut}});
  if(!name||/\b(?:wine|beer|dog|cat|pet|puppy|kitten|baby wipes|baby shampoo|baby lotion|baby wash|diaper cream|infant formula|baby diapers?|laundry|dishwasher|dishwashing|surface cleaner|cleaning wipes|disinfectant wipes|flushable wipes|facial tissues?|paper towels?|candles?|room spray|air freshener|hand soap dispenser|soap dish|toothbrush holder|shower curtain)\b/.test(name))return null;
  const labels=[fields.product_type,fields.subcategory,fields.category].map(v=>String(v||"").toLowerCase().trim());
  const evidence=(pattern)=>labels.some(v=>pattern.test(v));
  if(/\b(?:soap|hand wash)\b.*\blotion\b.*\bset\b/.test(name))return result("Beauty Gift Sets","Soap & Lotion Sets");
  if(/\b(?:hand cream|hand lotion)\b.*\bgift set\b/.test(name))return result("Beauty Gift Sets","Hand Care Sets");
  if(/\bold spice\b/.test(name+" "+brand)&&/\bgift set\b/.test(name)&&evidence(/^body care$/))return result("Beauty Gift Sets","Body Care Sets");
  if(/\b(?:haircare|hair care|hair)\s+sets?\b/.test(name)&&evidence(/^haircare sets?$/))return result("Beauty Gift Sets","Hair Care Sets");
  if(/\b(?:beauty bars?|bar soaps?)\b/.test(name))return result("Bath & Body","Bar Soap");
  if(/\b(?:oral rinse|oral wash)\b/.test(name))return result("Oral Care","Mouthwash");
  if(/\b(?:eye palettes?|microblade effect pens?|brow pens?)\b/.test(name)&&(/\blacura\b/.test(name+" "+brand)||evidence(/^(?:eyeshadow|eyebrow makeup)$/)))return result("Cosmetics","Eye Makeup");
  if(/\b(?:whey protein)\b/.test(name)&&!/\b(?:bars?|shakes?|ready to drink|cookies?|cereal|yogurt)\b/.test(name)){
    if(/\bdrink mix\b/.test(name))return result("Sports Nutrition","Protein Drink Mixes");
    if(/\b(?:powder|blend)\b/.test(name)||evidence(/^protein powders and supplements$/))return result("Sports Nutrition","Protein Powder");
  }
  if(/\bcreatine\b/.test(name)&&evidence(/^muscle builders$/))return result("Sports Nutrition","Performance Supplements");
  if(/\b2 in 1\b/.test(name)&&/\b(?:head & shoulders|pantene)\b/.test(name+" "+brand)&&evidence(/^2 in 1 shampoo and conditioner$/))return result("Hair Care","Shampoo & Conditioner");
  if(/\b(?:aqua gel|moisturizer)\b/.test(name)&&evidence(/^facial moisturizers$/))return result("Skin Care","Facial Moisturizers");
  if(/\b(?:burt'?s bees|burts bees)\b/.test(name+" "+brand)&&/\b(?:gift set|holiday minis)\b/.test(name)&&evidence(/^lip balm & lip treatment$/))return result("Skin Care","Lip Care");
  if(/\b(?:make\s*up remov(?:er|ing)|cleansing towelettes|facial cleansing wipes|micellar water)\b/.test(name))return result("Skin Care",/\b(?:towelettes|wipes)\b/.test(name)?"Facial & Makeup Wipes":/\bmicellar\b/.test(name)?"Micellar Water":"Makeup Removers");
  if(/\b(?:lip masks?|lip balms?|lip treatments?|lip scrub)\b/.test(name))return result("Skin Care","Lip Care");
  if(/\b(?:facial (?:sheet |sht )?masks?|sheet masks?|eye patches?)\b/.test(name)||(/\b(?:face masks?|eye masks?)\b/.test(name)&&/\b(?:skincare|skin care|hydrating|lacura|beauty|retinol|vitamin c)\b/.test(name)&&!/\b(?:respirator|disposable face mask|sleep mask)\b/.test(name)))return result("Skin Care",/\beye\b/.test(name)?"Eye Masks & Patches":"Facial Masks");
  if(/\b(?:face wash|facial cleansers?|face cleansers?|facial scrub|face scrub|exfoliating facial)\b/.test(name))return result("Skin Care",/\bscrub\b/.test(name)?"Facial Scrubs":"Facial Cleansers");
  if(/\b(?:facial serum|face serum|skin serum|retinol serum|hyaluronic acid serum|vitamin c serum|face creams?|facial creams?|day creams?|night creams?|eye creams?|facial moisturizers?|face moisturizers?|facial toner|face toner|acne patches?|acne treatment|sunscreen|sunblock|after sun|spf \d+)\b/.test(name))return result("Skin Care",/\b(?:sunscreen|sunblock|spf \d+)\b/.test(name)?"Sun Protection":/\bafter sun\b/.test(name)?"After-Sun Care":/\bacne\b/.test(name)?"Acne Care":/\bserum\b/.test(name)?"Serums":/\btoner\b/.test(name)?"Toners":/\beye cream\b/.test(name)?"Eye Creams":"Facial Moisturizers");
  if(/\b(?:makeup brushes?|make up brushes?|makeup sponges?|beauty blenders?|eyelash curlers?|makeup bags?|cosmetic bags?)\b/.test(name))return result("Beauty Accessories",/\bbags?\b/.test(name)?"Cosmetic Bags":/\bbrushes?\b/.test(name)?"Makeup Brushes":/\bsponges?|blenders?\b/.test(name)?"Makeup Sponges":"Beauty Tools");
  if(/\b(?:lip kits?|lipstick|lip gloss|lip liners?|mascara|eyeliners?|eye shadow|eyeshadow|brow pencils?|brow gels?|foundation makeup|concealer|blush|bronzer|setting spray|setting powder|nail polish remover|nail polish)\b/.test(name))return result("Cosmetics",/\blip\b|lipstick/.test(name)?"Lip Makeup":/\b(?:mascara|eyeliners?|eye shadow|eyeshadow|brow)\b/.test(name)?"Eye Makeup":/\bnail polish remover\b/.test(name)?"Nail Polish Removers":/\bnail polish\b/.test(name)?"Nail Polish":"Face Makeup");
  if(/\b(?:hair dryers?|hair straighteners?|flat irons?|curling irons?|hair brushes?|hairbrushes?|hair combs?|hair clips?|hair ties?|scrunchies?|headbands?)\b/.test(name))return result("Hair Accessories",/\b(?:dryers?|irons?|straighteners?)\b/.test(name)?"Styling Appliances":/\b(?:brushes?|hairbrushes?|combs?)\b/.test(name)?"Brushes & Combs":"Hair Accessories");
  if(/\b(?:shampoo|hair conditioners?|conditioners?|hair masks?|hair serum|hair oil|hair spray|hairspray|hair gel|hair mousse|hair dye|hair color)\b/.test(name)&&!/\b(?:air conditioner|fabric conditioner|water conditioner|leather conditioner)\b/.test(name))return result("Hair Care",/\b(?:shampoo and conditioner|shampoo & conditioner|2 in 1 shampoo)\b/.test(name)?"Shampoo & Conditioner":/\bdry shampoo\b/.test(name)?"Dry Shampoo":/\bshampoo\b/.test(name)?"Shampoo":/\bconditioner\b/.test(name)?"Conditioner":/\b(?:hair dye|hair color)\b/.test(name)?"Hair Color":/\b(?:spray|gel|mousse)\b/.test(name)?"Styling Products":"Hair Treatments");
  if(/\b(?:toothbrush(?:es)?|toothpaste|mouthwash|mouth rinse|dental floss|floss picks?|denture adhesive|denture cleanser|teeth whitening strips?|water flosser)\b/.test(name))return result("Oral Care",/\btoothpaste\b/.test(name)?"Toothpaste":/\b(?:mouthwash|mouth rinse)\b/.test(name)?"Mouthwash":/\b(?:floss|flosser)\b/.test(name)?"Floss & Interdental Care":/\bdenture\b/.test(name)?"Denture Care":/\bwhitening\b/.test(name)?"Teeth Whitening":/\b(?:replacement heads?|brush heads?)\b/.test(name)?"Replacement Brush Heads":/\b(?:electric|powered)\b/.test(name)?"Electric Toothbrushes":"Manual Toothbrushes");
  if(/\b(?:razors?|razor blades?|shaving cream|shave gel|shaving gel|aftershave|after shave|beard oil|beard trimmer|hair removal cream|wax strips?)\b/.test(name))return result("Shaving & Hair Removal",/\b(?:refills?|cartridges?|razor blades?)\b/.test(name)?"Replacement Blades":/\b(?:electric|trimmer)\b/.test(name)?"Electric Shavers & Trimmers":/\brazors?\b/.test(name)?"Razors":/\b(?:shaving cream|shave gel|shaving gel)\b/.test(name)?"Shaving Cream & Gel":/\b(?:aftershave|after shave|beard oil)\b/.test(name)?"Aftershave & Beard Care":"Hair Removal");
  if(/\b(?:deodorants?|antiperspirants?)\b/.test(name))return result("Deodorant",/\b(?:spray|aerosol)\b/.test(name)?"Spray":/\broll on\b/.test(name)?"Roll-On":/\bstick\b/.test(name)?"Stick":/\bgel\b/.test(name)?"Gel":"");
  if(/\b(?:body wash|shower gel|bar soap|hand soap|bath bombs?|bubble bath|bath salts?|body scrubs?|body lotions?|body butter|hand cream|foot cream|hand sanitizer|body oil|bath sponges?|loofahs?)\b/.test(name))return result("Bath & Body",/\bhand sanitizer\b/.test(name)?"Hand Sanitizer":/\bhand soap\b/.test(name)?"Hand Soap":/\bbar soap\b/.test(name)?"Bar Soap":/\b(?:body wash|shower gel)\b/.test(name)?"Body Wash":/\b(?:bath bombs?|bubble bath|bath salts?)\b/.test(name)?"Bath Treatments":/\b(?:body scrubs?)\b/.test(name)?"Body Scrubs":/\b(?:loofahs?|bath sponges?)\b/.test(name)?"Bath Accessories":/\b(?:hand cream|foot cream)\b/.test(name)?"Hand & Foot Care":"Body Moisturizers");
  if(/\b(?:tampons?|menstrual cups?|menstrual discs?|panty liners?|pantyliners?|sanitary pads?|menstrual pads?|period pads?|feminine wipes|feminine wash)\b/.test(name))return result("Feminine Care",/\btampons?\b/.test(name)?"Tampons":/\b(?:panty liners?|pantyliners?)\b/.test(name)?"Liners":/\bcups?\b/.test(name)?"Menstrual Cups":/\bdiscs?\b/.test(name)?"Menstrual Discs":/\b(?:wipes|wash)\b/.test(name)?"Intimate Hygiene":"Pads");
  if(/\b(?:incontinence pads?|incontinence underwear|adult diapers?|bladder control pads?)\b/.test(name))return result("Incontinence Care",/\b(?:underwear|diapers?)\b/.test(name)?"Protective Underwear":"Pads & Liners");
  if(/\b(?:bandages?|first aid kits?|gauze pads?|medical tape|antiseptic wipes|hydrogen peroxide|rubbing alcohol|antibiotic ointment|burn cream)\b/.test(name))return result("First Aid",/\bbandages?\b/.test(name)?"Bandages":/\b(?:gauze|medical tape)\b/.test(name)?"Dressings & Tape":/\bkits?\b/.test(name)?"First Aid Kits":/\b(?:ointment|burn cream)\b/.test(name)?"Topical First Aid":"Antiseptics");
  if(/\b(?:pain relievers?|fever reducers?|ibuprofen|acetaminophen|naproxen|aspirin|pain relief patches?|pain relief cream)\b/.test(name))return result("Pain & Fever Relief",/\b(?:patches?|cream|gel|rub)\b/.test(name)?"Topical Pain Relief":/\b(?:childrens|children|kids|infants)\b/.test(name)?"Children's Pain Relief":"Pain Relievers");
  if(/\b(?:cough drops?|cough syrup|cough medicine|cold medicine|cold relief|flu relief|allergy relief|antihistamine|nasal spray|decongestant|saline nasal|throat lozenges?)\b/.test(name))return result("Cold Flu & Allergy",/\b(?:cough drops?|lozenges?)\b/.test(name)?"Throat Lozenges":/\b(?:nasal spray|saline nasal)\b/.test(name)?"Nasal Care":/\b(?:allergy|antihistamine)\b/.test(name)?"Allergy Relief":/\bcough\b/.test(name)?"Cough Relief":"Cold & Flu Relief");
  if(/\b(?:antacids?|acid reducer|heartburn relief|laxatives?|stool softener|anti diarrhea|antidiarrheal|gas relief|digestive enzymes?)\b/.test(name))return result("Digestive Health",/\b(?:antacids?|acid reducer|heartburn)\b/.test(name)?"Heartburn Relief":/\b(?:laxatives?|stool softener)\b/.test(name)?"Constipation Relief":/\b(?:anti diarrhea|antidiarrheal)\b/.test(name)?"Diarrhea Relief":/\bgas relief\b/.test(name)?"Gas Relief":"Digestive Supplements");
  if(/\b(?:sleep aid|melatonin)\b/.test(name))return result("Sleep Support",/\bmelatonin\b/.test(name)?"Melatonin":"Sleep Aids");
  if(/\b(?:juice|cereal|milk|yogurt|protein shakes?|energy drinks?|fruit snacks?|gummy candy|fortified|cookies?|crackers?|vitamin water)\b/.test(name))return null;
  if(/\b(?:multivitamins?|gummy vitamins?|vitamin [a-k](?:\d+)?|dietary supplements?|fish oil capsules?|omega 3 supplements?|probiotics?|magnesium supplements?|calcium supplements?|iron supplements?)\b/.test(name)||(/\bwelby\b/.test(name+" "+brand)&&/\b(?:elderberry gummy|fish oil|magnesium|calcium|zinc|biotin|vitamin gummies)\b/.test(name)))return result("Vitamins & Supplements",/\b(?:childrens|children|kids)\b/.test(name)?"Children's Vitamins":/\bmultivitamins?\b/.test(name)?"Multivitamins":/\bprobiotics?\b/.test(name)?"Probiotics":/\b(?:fish oil|omega 3)\b/.test(name)?"Omega & Fish Oil":/\b(?:magnesium|calcium|iron|zinc)\b/.test(name)?"Minerals":/\bvitamin [a-k](?:\d+)?\b/.test(name)?"Individual Vitamins":"Supplements");
  if(/\b(?:protein powder|whey protein powder|creatine supplement|creatine powder|collagen peptides|pre workout supplement)\b/.test(name))return result("Sports Nutrition",/\bprotein\b/.test(name)?"Protein Powder":/\bcollagen\b/.test(name)?"Collagen":"Performance Supplements");
  if(/\b(?:thermometers?|blood pressure monitors?|pulse oximeters?|heating pads?|ice packs?|medical compression socks?|pill organizers?|pregnancy tests?|ovulation tests?)\b/.test(name))return result("Health Devices & Supplies",/\b(?:thermometers?|monitors?|oximeters?)\b/.test(name)?"Monitoring Devices":/\b(?:heating pads?|ice packs?)\b/.test(name)?"Hot & Cold Therapy":/\btests?\b/.test(name)?"Home Tests":/\bpill organizers?\b/.test(name)?"Pill Organizers":"Support Supplies");
  if(/\b(?:ear drops?|ear wax remover|earwax removal|ear plugs?|earplugs?)\b/.test(name))return result("Eye & Ear Care",/\b(?:ear plugs?|earplugs?)\b/.test(name)?"Ear Protection":"Ear Care");
  if(/\b(?:eye drops?|contact lens solution|contact solution|eye wash)\b/.test(name))return result("Eye & Ear Care",/\bcontact\b/.test(name)?"Contact Lens Care":"Eye Care");
  if(/\b(?:eau de parfum|eau de toilette|body mist|body fragrance|perfume|cologne)\b/.test(name))return result("Fragrance",/\bbody mist\b/.test(name)?"Body Mists":/\bcologne\b/.test(name)?"Cologne":"Perfume");
  if(/\b(?:beauty gift sets?|skincare gift sets?|skin care gift sets?|bath gift sets?|body care gift sets?)\b/.test(name))return result("Beauty Gift Sets","");
  if(/\b(?:cotton swabs?|cotton balls?|cotton rounds?|nail clippers?|nail files?|tweezers?|manicure sets?|pedicure sets?|sleep masks?)\b/.test(name))return result("Personal Accessories",/\bcotton\b/.test(name)?"Cotton Products":/\b(?:nail|manicure|pedicure)\b/.test(name)?"Nail Tools":/\bsleep masks?\b/.test(name)?"Sleep Masks":"Grooming Tools");
  return null;
}
function personalCareEvidence(fields={}) {
  const norm=v=>String(v||"").toLowerCase().replace(/[-–—]/g," ").replace(/\s+/g," ").trim();
  const labels=[fields.product_type,fields.subcategory,...String(fields.category||"").split(/\s*[>›|]\s*/)].map(norm).filter(Boolean);
  const broad={"oral hygiene":"Oral Care","oral care":"Oral Care","hair care":"Hair Care","skin care":"Skin Care","body care":"Bath & Body","shaving":"Shaving & Hair Removal","cold, flu & allergy":"Cold Flu & Allergy","vitamins & supplements":"Vitamins & Supplements","first aid":"First Aid","feminine care":"Feminine Care"};
  const exact={
    "facial wipes":["Skin Care","Facial & Makeup Wipes"],"facial wash":["Skin Care","Facial Cleansers"],"facial moisturizers":["Skin Care","Facial Moisturizers"],"facial night creams":["Skin Care","Facial Moisturizers"],"facial serums":["Skin Care","Serums"],"facial exfoliants":["Skin Care","Facial Scrubs"],"eye creams":["Skin Care","Eye Creams"],
    "body care sets":["Beauty Gift Sets",""],"hand care sets":["Beauty Gift Sets",""],"haircare sets":["Beauty Gift Sets","Hair Care Sets"],
    "bar soaps":["Bath & Body","Bar Soap"],"body lotion & creams":["Bath & Body","Body Moisturizers"],"hand cream":["Bath & Body","Hand & Foot Care"],
    "oral wash & mouthwash":["Oral Care","Mouthwash"],"eyeshadow":["Cosmetics","Eye Makeup"],"eyebrow makeup":["Cosmetics","Eye Makeup"],"mascara":["Cosmetics","Eye Makeup"],
    "lip balm & lip treatment":["Skin Care","Lip Care"],"muscle builders":["Sports Nutrition","Performance Supplements"],"protein powders and supplements":["Sports Nutrition",""],
    "hair conditioners":["Hair Care","Conditioner"],"2 in 1 shampoo and conditioner":["Hair Care","Shampoo & Conditioner"],"head bands":["Hair Accessories","Hair Accessories"],
    "pain & fever relievers":["Pain & Fever Relief","Pain Relievers"],"children's supplements & vitamins":["Vitamins & Supplements","Children's Vitamins"],"deodorants and antiperspirants":["Deodorant",""]
  };
  const candidates=[];
  // Exact label only; do not treat arbitrary descriptions as product names.
  for(const label of labels){
    const type=broad[label];
    if(exact[label])candidates.push({animal:"",type:exact[label][0],cut:exact[label][1]});
    else if(type)candidates.push({animal:"",type,cut:""});
    else if(/^(?:toothpaste|mouthwash|shampoo|conditioner|body wash|hand soap|razors?|pain relievers?|fever reducers?|allergy relief|facial cleansers?|makeup removers?|tampons?|multivitamins?|protein powder|vitamin gummies|bandages?|antacids?|nasal spray)$/.test(label)){
      const x=personalCareIdentity({name:label});if(x)candidates.push(x.facets);
    }
  }
  const intro=norm(fields.retailer_description).split(/[.!?;]/)[0].match(/^(?:this (?:product|item) is|these are|this is|a package of|a box of)\s+(?:an?\s+)?(.+)$/);
  if(intro&&!/\b(?:made with|ingredients include|may contain|pairs with|scented like|flavored like)\b/.test(intro[1])){
    const x=personalCareIdentity({name:intro[1]});if(x)candidates.push(x.facets);
  }
  if(!candidates.length)return null;
  const facets=candidates.find(x=>x.cut)||candidates[0];
  return {department:"health / personal care",facets,conflict:candidates.some(x=>x.type!==facets.type||(x.cut&&facets.cut&&x.cut!==facets.cut))?"Personal care retailer evidence disagrees; verify product type.":""};
}

// Require a baby-specific sold form or corroborating brand/taxonomy, not the word baby alone.
function babyProductIdentity(fields={}) {
  const norm=v=>String(v||"").normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase().replace(/[’']/g,"").replace(/[-–—]/g," ").replace(/\s+/g," ").trim();
  const name=norm(fields.name),brand=norm(fields.brand);
  const babyBrand=/\blittle journey\b/.test(name+" "+brand);
  const explicit=/\b(?:baby|babies|infant|infants|toddler|toddlers|newborn)\b/.test(name);
  const trusted=babyBrand||explicit;
  const result=(type,cut="")=>({department:"baby",facets:{animal:"",type,cut}});
  if(!name||/\b(?:adult diapers?|adult incontinence|dog diapers?|cat diapers?|pet diapers?|diaper bags? for dolls|doll diapers?|baby doll|baby spinach|baby carrots?|baby potatoes?|baby corn|baby bella|baby back ribs|baby arugula|baby kale|baby greens|baby broccoli|baby bok choy|baby swiss|baby oil infused|dog|cat|pet|puppy|kitten)\b/.test(name))return null;
  if(/\b(?:diaper rash|nappy rash)\b/.test(name))return result("Baby Health Care","Diaper Rash Care");
  if(trusted&&/\beczema\b/.test(name)&&/\b(?:cream|lotion|ointment|balm|therapy)\b/.test(name))return result("Baby Health Care","Eczema Care");
  if(/\b(?:diaper bags?|changing bags?|changing pads?|changing mats?|diaper pails?|diaper disposal bags?|diaper caddies?|wipes warmers?)\b/.test(name))return result("Changing Accessories",/\b(?:bags?)\b/.test(name)?"Diaper Bags & Disposal":/\bpails?\b/.test(name)?"Diaper Pails":/\b(?:pads?|mats?)\b/.test(name)?"Changing Pads":/\bwarmers?\b/.test(name)?"Wipes Warmers":"Changing Organizers");
  if(/\b(?:swim diapers?|swim nappies)\b/.test(name))return result("Diapers & Wipes","Swim Diapers");
  if(/\b(?:training pants|potty training pants|pull ups)\b/.test(name)&&!/\b(?:adult|exercise|workout)\b/.test(name)&&(!/\bpull ups\b/.test(name)||trusted||/\b(?:size|diaper|potty)\b/.test(name)))return result("Diapers & Wipes","Training Pants");
  if(/\b(?:diapers?|nappies)\b/.test(name)&&!/\b(?:rash|cream|ointment|bags?|pails?|liners?|covers?)\b/.test(name))return result("Diapers & Wipes",/\b(?:cloth|reusable)\b/.test(name)?"Cloth Diapers":"Diapers");
  if(/\b(?:baby wipes?|diaper wipes?|nappy wipes?)\b/.test(name)||(babyBrand&&/\bwipes?\b/.test(name)))return result("Diapers & Wipes","Wipes");
  if(/\b(?:infant formula|baby formula|toddler formula|toddler nutritional drink)\b/.test(name)||(babyBrand&&/\bformula\b/.test(name)&&!/\b(?:wash|shampoo|cream|lotion|wipes)\b/.test(name))){
    const toddler=/\btoddler\b/.test(name);
    return result(toddler?"Toddler Nutrition":"Infant Formula",/\b(?:ready to feed|ready to use)\b/.test(name)?"Ready To Feed":/\b(?:liquid concentrate|concentrated liquid)\b/.test(name)?"Liquid Concentrate":/\b(?:powder|powdered)\b/.test(name)?"Powder": "");
  }
  if(trusted&&/\b(?:baby food|puree|pureed|purée|baby cereal|infant cereal|toddler meals?|baby meals?)\b/.test(name)&&!/\b(?:empty pouches?|pouch holders?|reusable pouches?|feeding spoons?|snack pouches? holders?)\b/.test(name)){
    if(/\b(?:cereal)\b/.test(name))return result("Baby Food","Baby Cereal");
    if(/\b(?:toddler meals?|baby meals?)\b/.test(name))return result("Baby Food","Baby & Toddler Meals");
    return result("Baby Food",/\bpouches?\b/.test(name)?"Puree Pouches":/\b(?:jars?|jarred)\b/.test(name)?"Jarred Baby Food":/\bpuree\b/.test(name)?"Purees":"");
  }
  if(trusted&&/\b(?:puffs?|yogurt bites?|yogurt melts?|little munchers|teething biscuits?|teething wafers?|snacks?|rice rusks?)\b/.test(name)&&!/\b(?:snack cups?|snack containers?|toys?|holders?)\b/.test(name))return result("Baby & Toddler Snacks",/\b(?:yogurt bites?|yogurt melts?)\b/.test(name)?"Yogurt Bites":/\bpuffs?\b/.test(name)?"Puffs":/\b(?:teething biscuits?|teething wafers?|rice rusks?)\b/.test(name)?"Teething Snacks":/\blittle munchers\b/.test(name)?"Corn Snacks":"");
  if(/\bnursery water\b/.test(name)||(trusted&&/\b(?:baby juice|toddler juice|baby water)\b/.test(name)))return result("Baby Drinks",/\bwater\b/.test(name)?"Nursery Water":"Juice");
  if(trusted&&/\b(?:baby wash|body wash|baby shampoo|shampoo|bubble bath|baby soap|baby lotion|lotion|baby oil|baby powder|baby cream|baby balm)\b/.test(name)&&!/\b(?:laundry|dishwashing)\b/.test(name))return result("Baby Bath & Skin Care",/\b(?:wash|shampoo)\b/.test(name)&&/\b(?:2 in 1|head to toe|wash & shampoo|wash and shampoo)\b/.test(name)?"Wash & Shampoo":/\bshampoo\b/.test(name)?"Shampoo":/\b(?:wash|soap|bubble bath)\b/.test(name)?"Baby Wash & Soap":/\b(?:lotion|cream|balm)\b/.test(name)?"Baby Moisturizers":/\boil\b/.test(name)?"Baby Oil":"Baby Powder");
  if(/\b(?:baby bathtubs?|infant tubs?|baby bath seats?|baby bath towels?|hooded baby towels?|baby washcloths?)\b/.test(name))return result("Baby Bath Accessories",/\b(?:towels?|washcloths?)\b/.test(name)?"Bath Linens":"Tubs & Seats");
  if(trusted&&/\b(?:nasal aspirators?|baby thermometers?|infant thermometers?|baby nail clippers?|baby grooming kits?|baby toothbrushes?|infant toothbrushes?|baby sunscreen|infant sunscreen|infant pain relievers?|infant acetaminophen|infant vitamin d drops|baby vitamin d drops)\b/.test(name))return result("Baby Health Care",/\baspirators?\b/.test(name)?"Nasal Care":/\bthermometers?\b/.test(name)?"Thermometers":/\b(?:grooming|nail)\b/.test(name)?"Grooming":/\btoothbrushes?\b/.test(name)?"Oral Care":/\bsunscreen\b/.test(name)?"Sun Care":/\bvitamin\b/.test(name)?"Infant Vitamins":"Infant Pain Relief");
  if(/\b(?:pacifiers?|soothers?)\b/.test(name)&&!/\b(?:dog|cat|pet)\b/.test(name))return result("Feeding & Soothing","Pacifiers");
  if(/\b(?:baby bottles?|infant bottles?|feeding bottles?|bottle nipples?|bottle brushes?|bottle sterilizers?|bottle warmers?|sippy cups?|toddler cups?|baby feeding sets?|baby spoons?|baby bibs?|burp cloths?|breast pumps?|breast milk storage bags?|nursing pads?)\b/.test(name))return result("Feeding & Soothing",/\b(?:breast pumps?|breast milk|nursing pads?)\b/.test(name)?"Nursing Supplies":/\b(?:nipples?|brushes?|sterilizers?|warmers?)\b/.test(name)?"Bottle Accessories":/\bbottles?\b/.test(name)?"Bottles":/\bcups?\b/.test(name)?"Training Cups":/\b(?:bibs?|burp cloths?)\b/.test(name)?"Bibs & Burp Cloths":"Feeding Utensils");
  if((trusted||/\b(?:teethers?|teething toys?|rattles?)\b/.test(name))&&/\b(?:teethers?|teething toys?|rattles?|sensory toys?|stacking toys?|baby toys?|infant toys?|baby plush|baby plushies?|soft baby books?)\b/.test(name))return result("Baby Toys",/\bteeth(?:ers?|ing)\b/.test(name)?"Teethers":/\brattles?\b/.test(name)?"Rattles":/\bbooks?\b/.test(name)?"Soft Books":/\b(?:sensory|stacking)\b/.test(name)?"Developmental Toys":"Soft Toys");
  if(/\b(?:activity gyms?|play gyms?|tummy time mats?|baby play mats?|infant play mats?|baby bouncers?|baby walkers?|baby swings?|baby activity centers?|infant activity centers?)\b/.test(name))return result("Activity & Play",/\b(?:gyms?|mats?)\b/.test(name)?"Play Mats & Gyms":/\b(?:walkers?|bouncers?|swings?)\b/.test(name)?"Activity Equipment":"Activity Centers");
  if(/\b(?:baby blankets?|infant blankets?|swaddle blankets?|swaddles?|baby sleep sacks?|infant sleep sacks?|crib sheets?|baby fitted sheets?)\b/.test(name))return result("Nursery & Sleep",/\b(?:swaddles?|swaddle|sleep sacks?)\b/.test(name)?"Swaddles & Sleep Sacks":/\bsheets?\b/.test(name)?"Crib Sheets":"Blankets");
  if(/\b(?:baby gates?|baby monitors?|outlet covers? for babies|childproof locks?|baby safety locks?|baby carriers?|infant carriers?|strollers?|infant car seats?|baby car seats?|high chairs?)\b/.test(name))return result("Baby Gear & Safety",/\b(?:gates?|locks?|covers?|monitors?)\b/.test(name)?"Safety & Monitoring":/\bhigh chairs?\b/.test(name)?"High Chairs":/\bcar seats?\b/.test(name)?"Car Seats":/\bstrollers?\b/.test(name)?"Strollers":"Carriers");
  if(trusted&&/\b(?:onesies|bodysuits?|baby pajamas?|baby socks?|baby booties?|baby clothing|baby outfits?)\b/.test(name))return result("Baby Clothing",/\b(?:socks?|booties?)\b/.test(name)?"Socks & Booties":/\bpajamas?\b/.test(name)?"Sleepwear":"Clothing");
  return null;
}
function babySupportingEvidence(fields={}) {
  const norm=v=>String(v||"").normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase().replace(/[-–—]/g," ").replace(/\s+/g," ").trim();
  const labels=[fields.product_type,fields.subcategory,...String(fields.category||"").split(/\s*[>›|]\s*/)].map(norm);
  const broad={"baby health care":"Baby Health Care","baby bath":"Baby Bath & Skin Care","diapers & wipes":"Diapers & Wipes","baby food":"Baby Food","infant formula":"Infant Formula","baby toys":"Baby Toys","baby activity":"Activity & Play","baby feeding supplies":"Feeding & Soothing"};
  const exact={"powder infant formula":["Infant Formula","Powder"],"infant formula powder":["Infant Formula","Powder"],"ready to feed infant formula":["Infant Formula","Ready To Feed"],"liquid concentrate infant formula":["Infant Formula","Liquid Concentrate"],"baby wipes":["Diapers & Wipes","Wipes"],"diapers":["Diapers & Wipes","Diapers"],"training pants":["Diapers & Wipes","Training Pants"],"baby food purees":["Baby Food","Purees"],"baby food pouches":["Baby Food","Puree Pouches"],"baby cereal":["Baby Food","Baby Cereal"],"baby puffs":["Baby & Toddler Snacks","Puffs"],"baby yogurt bites":["Baby & Toddler Snacks","Yogurt Bites"],"baby shampoo":["Baby Bath & Skin Care","Shampoo"],"baby wash":["Baby Bath & Skin Care","Baby Wash & Soap"],"baby lotion":["Baby Bath & Skin Care","Baby Moisturizers"],"diaper rash cream":["Baby Health Care","Diaper Rash Care"],"diaper rash ointment":["Baby Health Care","Diaper Rash Care"],"nursery water":["Baby Drinks","Nursery Water"],"baby bottles":["Feeding & Soothing","Bottles"],"pacifiers":["Feeding & Soothing","Pacifiers"]};
  const candidates=[];
  for(const label of labels){if(exact[label])candidates.push({animal:"",type:exact[label][0],cut:exact[label][1]});else if(broad[label])candidates.push({animal:"",type:broad[label],cut:""});}
  const intro=norm(fields.retailer_description).split(/[.!?;]/)[0].match(/^(?:this (?:product|item) is|these are|this is|a package of|a box of)\s+(?:an?\s+)?(.+)$/);
  if(intro&&!/\b(?:made with|ingredients include|may contain|pairs with|scented like|flavored like)\b/.test(intro[1])){const x=babyProductIdentity({name:intro[1]});if(x)candidates.push(x.facets);}
  if(!candidates.length)return null;
  const facets=candidates.find(x=>x.cut)||candidates[0];
  const compatible=(a,b)=>a.type===b.type&&(!a.cut||!b.cut||a.cut===b.cut||(a.type==="Baby Food"&&[a.cut,b.cut].includes("Purees")&&[a.cut,b.cut].includes("Puree Pouches")));
  return {department:"baby",facets,conflict:candidates.some(x=>!compatible(x,facets))?"Baby retailer evidence disagrees; verify product type.":""};
}

function inferGroceryCategory(value) {
  const name = String(value || "").normalize("NFKC").toLowerCase().replace(/[’']/g, "").replace(/[-–—]/g, " ");
  const eggIdentity = babyProductIdentity({name}) || petProductIdentity({name}) || personalCareIdentity({name}) || householdProductIdentity({name}) || bakeryProductIdentity({name}) || dairyProductIdentity({name}) || eggProductIdentity({name});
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

module.exports = { inferGroceryCategory, inferIntakeCategory, frozenDessertType, isAldiFrozenCollection, snackProductIdentity, eggProductIdentity, dairyProductIdentity, petProductIdentity, bakeryProductIdentity, householdProductIdentity, householdSupportingEvidence, personalCareIdentity, personalCareEvidence, babyProductIdentity, babySupportingEvidence };
