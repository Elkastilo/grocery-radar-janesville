"use strict";

const { classifyMeat } = require("./meatClassification");
const { frozenDessertType, snackProductIdentity, eggProductIdentity, dairyProductIdentity, petProductIdentity, bakeryProductIdentity, householdProductIdentity, householdSupportingEvidence, personalCareIdentity, personalCareEvidence, babyProductIdentity, babySupportingEvidence } = require("./groceryCategory");

function facetLabel(value) {
  if (typeof value !== "string") return "";
  const label = value.normalize("NFKC").trim().replace(/\s+/g, " ");
  if (label.length > 56 || !/^[\p{L}\p{N}][\p{L}\p{N} &'’%.-]*$/u.test(label)
      || /^(?:all|other|unknown|uncategorized|products)$/i.test(label)) return "";
  if (/^rib[ -]?eye$/i.test(label)) return "Ribeye";
  return label.toLowerCase().replace(/(^|[ -])\p{L}/gu, (part) => part.toUpperCase());
}

function cleanCatalogFacets(input, department) {
  if (!department || department === "other") return null;
  const animal = department === "meat" ? facetLabel(input?.animal) : "";
  const type = facetLabel(input?.type);
  const cut = facetLabel(input?.cut);
  return animal || type || cut ? { animal, type, cut } : null;
}

// Ordered rules: specific sold products precede their ingredients or flavors.
// Fixed labels are shared across retailers. Unknown items are deliberately left unclassified.
const rules = {
  frozen: [
    ["Appetizers & Snacks", /\b(?:mozzarella(?: cheese)? sticks?|(?:cheddar|cheese) filled pretzel bites?|stuffed pretzels?|onion rings?)\b/, [["Mozzarella Sticks", /\bmozzarella(?: cheese)? sticks?\b/], ["Pretzel Bites", /\bpretzel\b/], ["Onion Rings", /\bonion rings?\b/]]],
    ["Frozen Bread & Toast", /\b(?:texas toast|garlic (?:bread|toast)|flatbreads?)(?!\s+pizzas?)\b/, [["Texas Toast", /\btexas toast\b/], ["Garlic Bread", /\bgarlic (?:bread|toast)\b/], ["Flatbread", /\bflatbreads?\b/]]],
    ["Frozen Meat & Seafood", /\b(?:chicken fries|mussels?|scallops?|clams?|oysters?|calamari|crab|lobster|cod|tilapia|pollock|haddock)\b/, [["Chicken Fries", /\bchicken fries\b/], ["Seafood", /\b(?:mussels?|scallops?|clams?|oysters?|calamari|crab|lobster|cod|tilapia|pollock|haddock)\b/]]],
    ["Appetizers & Snacks", /\bcorn\s*dogs?\b/, [["Corn Dogs", /\bcorn\s*dogs?\b/]]],
    ["Pizza", /\bpizzas?\b/, [["Pizza Rolls", /\bpizza rolls?\b/], ["Pepperoni", /\bpepperoni\b/], ["Supreme", /\bsupreme\b/], ["Meat Lovers", /\bmeat lovers?\b/], ["Cheese", /\b(?:cheese|margherita)\b/]]],
    ["Burritos & Mexican Foods", /\b(?:burritos?|enchiladas?|quesadillas?|taquitos?|chimichangas?|tacos?)\b/, [["Burritos", /\bburritos?\b/], ["Taquitos", /\btaquitos?\b/], ["Enchiladas", /\benchiladas?\b/], ["Quesadillas", /\bquesadillas?\b/], ["Chimichangas", /\bchimichangas?\b/], ["Tacos", /\btacos?\b/]]],
    ["Ice Cream & Desserts", /\b(?:ice cream|gelato|sherbet|sorbet|popsicles?|ice pops?|frozen yogurt|cheesecake|desserts?|frozen pies?)\b/, [["Ice Cream Bars", /\bice cream bars?\b/], ["Ice Cream Sandwiches", /\bice cream sandwiches\b/], ["Ice Cream", /\bice cream\b/], ["Frozen Yogurt", /\bfrozen yogurt\b/], ["Ice Pops", /\b(?:ice pops?|popsicles?)\b/], ["Sorbet & Sherbet", /\b(?:sorbet|sherbet)\b/]]],
    ["Breakfast Foods", /\b(?:breakfast|waffles?|pancakes?|french toast|hash browns?)\b/, [["Waffles", /\bwaffles?\b/], ["Pancakes", /\bpancakes?\b/], ["Hash Browns", /\bhash browns?\b/], ["Breakfast Sandwiches", /\bsandwiches?\b/]]],
    ["Potatoes & Fries", /\b(?:fries|tater tots?|potato wedges?|potato puffs?)\b/, [["French Fries", /\bfries\b/], ["Tater Tots", /\b(?:tater tots?|potato puffs?)\b/]]],
    ["Appetizers & Snacks", /\b(?:egg rolls?|spring rolls?|mozzarella sticks?|dumplings?|potstickers?|jalapeno poppers?|appetizers?|pretzels?)\b/, [["Egg Rolls", /\begg rolls?\b/], ["Dumplings", /\b(?:dumplings?|potstickers?)\b/], ["Mozzarella Sticks", /\bmozzarella sticks?\b/]]],
    ["Frozen Meals", /\b(?:meals?|entrees?|dinners?|bowls?|lasagna|mac(?:aroni)? (?:and |& )?cheese|pot pies?|stir fry|ravioli|fried rice|skillet|alfredo|fettuccine|spaghetti|pasta)\b/, [["Pasta Meals", /\b(?:pasta|lasagna|alfredo|ravioli|fettuccine|spaghetti|mac(?:aroni)?)\b/], ["Rice Meals", /\brice\b/], ["Pot Pies", /\bpot pies?\b/]]],
    ["Frozen Meat & Seafood", /\b(?:chicken|beef|pork|turkey|shrimp|salmon|fish|seafood|burgers?|meatballs?|nuggets?)\b/, [["Chicken", /\b(?:chicken|nuggets?)\b/], ["Seafood", /\b(?:shrimp|salmon|fish|seafood)\b/], ["Beef", /\bbeef\b/], ["Pork", /\bpork\b/], ["Turkey", /\bturkey\b/]]],
    ["Frozen Fruit", /\b(?:fruit|berries|strawberr\w*|blueberr\w*|raspberr\w*|mango\w*|pineapple\w*|peach\w*)\b/, [["Berries", /\b(?:berries|strawberr\w*|blueberr\w*|raspberr\w*)\b/]]],
    ["Frozen Vegetables", /\b(?:vegetables?|veggies?|broccoli|cauliflower|peas|corn|green beans?|spinach|carrots?|edamame)\b/, [["Broccoli", /\bbroccoli\b/], ["Corn", /\bcorn\b/], ["Mixed Vegetables", /\b(?:mixed|blend|medley)\b/], ["Peas", /\bpeas\b/]]]
  ],
  pantry: [
    ["Sauces & Condiments", /\b(?:sauces?|ketchup|mustard|mayonnaise|salsa|dressing|pesto|gravy|marinade|relish|hot sauce)\b/, [["Pasta Sauce", /\b(?:pasta|spaghetti|marinara|alfredo|vodka sauce)\b/], ["Salsa", /\bsalsa\b/], ["Salad Dressing", /\bdressing\b/], ["Hot Sauce", /\bhot sauce\b/]]],
    ["Pasta", /\b(?:pasta|angel hair|capellini|fettucc?ine|spaghetti|linguine|penne|rotini|fusilli|macaroni|elbows?|lasagn[ae]|rigatoni|farfalle|bow ?ties?|orzo|ziti|cavatappi|shells|gnocchi|ravioli|tortellini|noodles?)\b/, [["Angel Hair", /\b(?:angel hair|capellini)\b/], ["Fettuccine", /\bfettucc?ine\b/], ["Spaghetti", /\bspaghetti\b/], ["Linguine", /\blinguine\b/], ["Penne", /\bpenne\b/], ["Rotini", /\brotini\b/], ["Fusilli", /\bfusilli\b/], ["Macaroni", /\b(?:macaroni|elbows?)\b/], ["Lasagna", /\blasagn[ae]\b/], ["Rigatoni", /\brigatoni\b/], ["Farfalle", /\b(?:farfalle|bow ?ties?)\b/], ["Orzo", /\borzo\b/], ["Ziti", /\bziti\b/], ["Cavatappi", /\bcavatappi\b/], ["Shells", /\bshells\b/], ["Gnocchi", /\bgnocchi\b/], ["Ravioli", /\bravioli\b/], ["Tortellini", /\btortellini\b/], ["Egg Noodles", /\begg noodles?\b/], ["Ramen", /\bramen\b/], ["Rice Noodles", /\brice noodles?\b/]]],
    ["Soups & Broths", /\b(?:soup|broth|stock|bouillon|chili)\b/, [["Broth & Stock", /\b(?:broth|stock|bouillon)\b/], ["Soup", /\bsoup\b/]]],
    ["Canned & Jarred Foods", /\b(?:canned|tinned|pickled|olives|tuna|canned salmon)\b/, [["Beans", /\bbeans?\b/], ["Tomatoes", /\btomatoes?\b/], ["Fish", /\b(?:tuna|salmon|sardines)\b/], ["Vegetables", /\b(?:corn|peas|carrots|green beans|vegetables)\b/], ["Fruit", /\b(?:fruit|peaches|pineapple|pears)\b/]]],
    ["Rice & Grains", /\b(?:rice|quinoa|couscous|barley|bulgur|farro)\b/, [["Jasmine Rice", /\bjasmine\b/], ["Basmati Rice", /\bbasmati\b/], ["Brown Rice", /\bbrown rice\b/], ["White Rice", /\bwhite rice\b/], ["Quinoa", /\bquinoa\b/]]],
    ["Beans & Lentils", /\b(?:beans?|lentils?|chickpeas?|split peas)\b/, [["Black Beans", /\bblack beans?\b/], ["Pinto Beans", /\bpinto beans?\b/], ["Lentils", /\blentils?\b/], ["Chickpeas", /\b(?:chickpeas?|garbanzo)\b/]]],
    ["Cereal & Breakfast", /\b(?:cereal|oatmeal|oats|granola|breakfast cereal)\b/, [["Oatmeal", /\b(?:oatmeal|oats)\b/], ["Granola", /\bgranola\b/], ["Cereal", /\bcereal\b/]]],
    ["Baking Supplies", /\b(?:flour|sugar|baking powder|baking soda|yeast|cake mix|brownie mix|cornstarch|baking chocolate|vanilla extract)\b/, [["Flour", /\bflour\b/], ["Sugar", /\bsugar\b/], ["Baking Mixes", /\b(?:cake|brownie) mix\b/]]],
    ["Oils & Vinegars", /\b(?:oil|vinegar)\b/, [["Olive Oil", /\bolive oil\b/], ["Avocado Oil", /\bavocado oil\b/], ["Vinegar", /\bvinegar\b/]]],
    ["Herbs & Spices", /\b(?:spices?|seasonings?|salt|pepper|paprika|cinnamon|garlic powder|onion powder|dried herbs)\b/, []],
    ["Spreads & Preserves", /\b(?:peanut butter|nut butter|almond butter|jam|jelly|preserves|honey|syrup)\b/, []],
    ["Shelf-Stable Meals", /\b(?:ramen|instant noodles|meal kits?|mac and cheese|mac & cheese)\b/, []],
    ["Dried Fruit & Nuts", /\b(?:dried fruit|raisins?|dates|nuts?|almonds?|walnuts?)\b/, []]
  ],
  produce: [
    ["Apples", /\bapples?\b/, [["Honeycrisp", /\bhoneycrisp\b/], ["Gala", /\bgala\b/], ["Fuji", /\bfuji\b/], ["Granny Smith", /\bgranny smith\b/], ["Pink Lady", /\bpink lady\b/], ["Red Delicious", /\bred delicious\b/]]],
    ["Citrus", /\b(?:oranges?|mandarins?|clementines?|lemons?|limes?|grapefruits?|tangerines?)\b/, [["Oranges", /\boranges?\b/], ["Lemons", /\blemons?\b/], ["Limes", /\blimes?\b/], ["Mandarins", /\b(?:mandarins?|clementines?|tangerines?)\b/]]],
    ["Berries", /\b(?:berries|strawberr\w*|blueberr\w*|raspberr\w*|blackberr\w*)\b/, [["Strawberries", /\bstrawberr\w*\b/], ["Blueberries", /\bblueberr\w*\b/], ["Raspberries", /\braspberr\w*\b/], ["Blackberries", /\bblackberr\w*\b/]]],
    ["Bananas", /\bbananas?\b/, []], ["Grapes", /\bgrapes?\b/, [["Red Grapes", /\bred grapes?\b/], ["Green Grapes", /\bgreen grapes?\b/]]],
    ["Melons", /\b(?:melons?|watermelons?|cantaloupes?|honeydew)\b/, [["Watermelon", /\bwatermelon\b/], ["Cantaloupe", /\bcantaloupe\b/]]],
    ["Tropical Fruit", /\b(?:mango\w*|pineapple\w*|kiwis?|papayas?|pomegranates?)\b/, []],
    ["Stone Fruit & Pears", /\b(?:peaches|pears?|plums?|nectarines?|cherr(?:y|ies)(?!\s+tomatoes?))\b/, []],
    ["Avocados", /\bavocados?\b/, []], ["Tomatoes", /\btomatoes?\b/, [["Cherry Tomatoes", /\bcherry\b/], ["Roma Tomatoes", /\broma\b/], ["Grape Tomatoes", /\bgrape\b/]]],
    ["Leafy Greens", /\b(?:lettuce|spinach|kale|cabbage|salad greens|arugula|chard)\b/, [["Lettuce", /\blettuce\b/], ["Spinach", /\bspinach\b/], ["Kale", /\bkale\b/]]],
    ["Root Vegetables & Potatoes", /\b(?:potatoes?|carrots?|beets?|radishes?|turnips?|parsnips?)\b/, [["Sweet Potatoes", /\bsweet potatoes?\b/], ["Potatoes", /\bpotatoes?\b/], ["Carrots", /\bcarrots?\b/]]],
    ["Onions & Garlic", /\b(?:onions?|garlic|shallots?|leeks?)\b/, []],
    ["Peppers", /\b(?:peppers?|jalapenos?)\b/, []],
    ["Cruciferous Vegetables", /\b(?:broccoli|cauliflower|brussels sprouts)\b/, []],
    ["Mushrooms", /\bmushrooms?\b/, []], ["Fresh Herbs", /\b(?:cilantro|parsley|basil|mint|dill|herbs)\b/, []],
    ["Other Vegetables", /\b(?:cucumbers?|celery|zucchini|squash|asparagus|green beans?|peas|corn|eggplant|okra)\b/, []]
  ],
  dairy: [
    ["Yogurt", /\b(?:yogurt|yoghurt|kefir)\b/, [["Greek Yogurt", /\bgreek\b/], ["Kefir", /\bkefir\b/], ["Drinkable Yogurt", /\bdrinkable\b/]]],
    ["Cheese", /\b(?:cheese|cheddar|mozzarella|parmesan|gouda|swiss|feta|ricotta|provolone|brie|colby|monterey jack)\b/, [["Cream Cheese", /\bcream cheese\b/], ["Cottage Cheese", /\bcottage cheese\b/], ["Cheddar", /\bcheddar\b/], ["Mozzarella", /\bmozzarella\b/], ["Parmesan", /\bparmesan\b/], ["Feta", /\bfeta\b/], ["Swiss", /\bswiss\b/], ["Ricotta", /\bricotta\b/]]],
    ["Milk", /\b(?:milk|almondmilk|oatmilk)\b/, [["Plant-Based Milk", /\b(?:almond|oat|soy|coconut|almondmilk|oatmilk)\b/], ["Whole Milk", /\bwhole\b/], ["2% Milk", /\b2\s*%/], ["1% Milk", /\b1\s*%/], ["Skim Milk", /\b(?:skim|fat free)\b/], ["Lactose-Free Milk", /\blactose free\b/]]],
    ["Eggs", /\beggs?\b/, [["Egg Whites", /\begg whites?\b/], ["Free Range Eggs", /\bfree range\b/]]],
    ["Butter & Margarine", /\b(?:butter|margarine|ghee)\b/, []],
    ["Cream & Creamers", /\b(?:creamers?|cream|half and half|half & half)\b/, [["Sour Cream", /\bsour cream\b/], ["Heavy Cream", /\b(?:heavy|whipping)\b/], ["Coffee Creamer", /\bcreamer\b/]]],
    ["Refrigerated Dough", /\b(?:dough|biscuits|crescent rolls)\b/, []]
  ],
  snacks: [
    ["Chips", /\b(?:chips(?!\s+cookies?)|crisps|cheese puffs?|cheese curls?)\b/, [["Tortilla Chips", /\btortilla\b/], ["Potato Chips", /\bpotato\b/], ["Corn Chips", /\bcorn\b/], ["Veggie Chips", /\b(?:veggie|vegetable)\b/], ["Cheese Puffs", /\bcheese (?:puffs?|curls?)\b/]]],
    ["Crackers", /\bcrackers?\b/, []], ["Pretzels", /\bpretzels?\b/, []], ["Popcorn", /\bpopcorn\b/, []],
    ["Cookies", /\b(?:cookies?|wafers?)\b/, []], ["Snack Bars", /\b(?:granola|protein|cereal|snack|energy) bars?\b/, [["Granola Bars", /\bgranola\b/], ["Protein Bars", /\bprotein\b/]]],
    ["Candy & Chocolate", /\b(?:candy|candies|chocolate|gummies|gummy|peanut butter cups?)\b/, [["Chocolate", /\bchocolate\b/], ["Gummies", /\b(?:gummies|gummy)\b/]]],
    ["Nuts & Trail Mix", /\b(?:nuts?|trail mix|almonds?|cashews?|pistachios?|peanuts?)\b/, []],
    ["Fruit Snacks", /\b(?:fruit snacks?|fruit rolls?|fruit strips?)\b/, []], ["Jerky & Meat Snacks", /\b(?:jerky|meat sticks?|beef sticks?)\b/, []],
    ["Rice Snacks", /\b(?:rice cakes?|rice snacks?)\b/, []]
  ],
  bakery: [
    ["Bread", /\b(?:bread|loaves?|loaf|sourdough|baguettes?)\b/, [["Sourdough", /\bsourdough\b/], ["Whole Wheat", /\b(?:whole wheat|whole grain)\b/], ["White Bread", /\bwhite\b/], ["Rye", /\brye\b/]]],
    ["Buns & Rolls", /\b(?:buns?|rolls?)\b/, [["Hamburger Buns", /\bhamburger\b/], ["Hot Dog Buns", /\bhot dog\b/], ["Dinner Rolls", /\bdinner rolls?\b/]]],
    ["Bagels & English Muffins", /\b(?:bagels?|english muffins?)\b/, []], ["Tortillas & Flatbread", /\b(?:tortillas?|flatbread|pita|naan|wraps?)\b/, [["Flour Tortillas", /\bflour\b/], ["Corn Tortillas", /\bcorn\b/]]],
    ["Pastries & Muffins", /\b(?:pastr\w*|croissants?|muffins?|danish|donuts?|doughnuts?|scones?)\b/, []], ["Cakes & Desserts", /\b(?:cakes?|cupcakes?|pies?|brownies?|cookies?)\b/, []]
  ],
  drinks: [
    ["Coffee", /\b(?:coffee|espresso|cappuccino|latte)\b/, [["Ground Coffee", /\bground\b/], ["Coffee Pods", /\b(?:pods?|k cups?)\b/], ["Whole Bean", /\bwhole bean\b/], ["Instant Coffee", /\binstant\b/]]],
    ["Tea", /\btea\b/, [["Iced Tea", /\biced\b/], ["Green Tea", /\bgreen\b/], ["Herbal Tea", /\bherbal\b/], ["Black Tea", /\bblack\b/]]],
    ["Juice", /\b(?:juice|lemonade|fruit punch)\b/, [["Orange Juice", /\borange\b/], ["Apple Juice", /\bapple\b/], ["Cranberry Juice", /\bcranberry\b/]]],
    ["Water", /\bwater\b/, [["Sparkling Water", /\b(?:sparkling|seltzer)\b/], ["Coconut Water", /\bcoconut\b/], ["Flavored Water", /\bflavou?red\b/]]],
    ["Soda", /\b(?:soda|cola|soft drinks?|root beer|ginger ale)\b/, []], ["Energy Drinks", /\benergy drinks?\b/, []], ["Sports Drinks", /\b(?:sports drinks?|electrolyte|gatorade|powerade)\b/, []],
    ["Drink Mixes", /\b(?:drink mix|powdered drink|hot cocoa|hot chocolate)\b/, []], ["Protein & Nutrition Drinks", /\b(?:protein shakes?|nutrition shakes?|meal replacement)\b/, []]
  ],
  "prepared food": [
    ["Prepared Meals", /\b(?:meals?|entrees?|dinners?|meal kits?|pasta(?!\s+salad)|lasagna|pizza)\b/, []], ["Sandwiches & Wraps", /\b(?:sandwiches?|wraps?|subs?)\b/, []],
    ["Salads", /\bsalads?\b/, [["Potato Salad", /\bpotato\b/], ["Pasta Salad", /\bpasta\b/], ["Chicken Salad", /\bchicken\b/]]],
    ["Dips & Spreads", /\b(?:dips?|hummus|guacamole|salsa)\b/, []], ["Deli Meat & Cheese", /\b(?:deli meat|lunch meat|sliced ham|salami|deli cheese)\b/, []], ["Rotisserie Chicken", /\brotisserie\b/, []], ["Sushi", /\bsushi\b/, []], ["Soups", /\bsoup\b/, []]
  ],
  household: [
    ["Paper Products", /\b(?:toilet paper|paper towels?|napkins?|facial tissues?|bath tissue)\b/, [["Toilet Paper", /\b(?:toilet paper|bath tissue)\b/], ["Paper Towels", /\bpaper towels?\b/]]],
    ["Laundry", /\b(?:laundry|fabric softener|dryer sheets?|stain remover)\b/, [["Detergent", /\bdetergent\b/], ["Fabric Softener", /\bfabric softener\b/]]],
    ["Dishwashing", /\b(?:dish soap|dishwashing|dishwasher|dish detergent)\b/, []], ["Cleaning Supplies", /\b(?:cleaner|cleaning|bleach|disinfectant|sponges?|mops?)\b/, []],
    ["Trash & Storage Bags", /\b(?:trash bags?|garbage bags?|storage bags?|freezer bags?)\b/, []], ["Kitchen Supplies", /\b(?:foil|plastic wrap|parchment|paper plates?|disposable cups?)\b/, []], ["Air Care", /\b(?:air fresheners?|candles?|odor eliminator)\b/, []]
  ],
  "personal care": [
    ["Hair Care", /\b(?:shampoo|conditioner|hair spray|hair gel|hair care)\b/, [["Shampoo", /\bshampoo\b/], ["Conditioner", /\bconditioner\b/]]],
    ["Oral Care", /\b(?:toothpaste|toothbrush|mouthwash|dental floss)\b/, []], ["Bath & Body", /\b(?:body wash|hand soap|bar soap|body lotion|bath)\b/, []],
    ["Deodorant", /\b(?:deodorant|antiperspirant)\b/, []], ["Shaving", /\b(?:razors?|shaving cream)\b/, []], ["Skin Care", /\b(?:sunscreen|moisturizer|face wash|facial cleanser|skin care)\b/, []], ["Vitamins & Supplements", /\b(?:vitamins?|supplements?|multivitamins?)\b/, []], ["Feminine Care", /\b(?:tampons?|menstrual|sanitary pads?)\b/, []], ["First Aid", /\b(?:bandages?|first aid|antiseptic)\b/, []]
  ],
  baby: [
    ["Diapers & Wipes", /\b(?:diapers?|wipes|training pants)\b/, [["Diapers", /\bdiapers?\b/], ["Wipes", /\bwipes\b/]]], ["Infant Formula", /\bformula\b/, []], ["Baby Food", /\b(?:baby food|baby puree|baby cereal|baby snacks?|pouches?)\b/, []], ["Baby Care", /\b(?:baby shampoo|baby lotion|diaper cream|baby wash)\b/, []], ["Feeding Supplies", /\b(?:bottles?|pacifiers?|sippy cups?)\b/, []]
  ],
  pet: [
    ["Cat Litter", /\b(?:cat litter|kitty litter)\b/, []], ["Dog Treats", /\b(?:dog|puppy)\b.*\b(?:treats?|chews?|biscuits?)\b/, []], ["Cat Treats", /\b(?:cat|kitten)\b.*\btreats?\b/, []],
    ["Dog Food", /\b(?:dog|puppy)\b.*\b(?:food|kibble|dinner|recipe)\b/, [["Wet Food", /\b(?:wet|canned)\b/], ["Dry Food", /\b(?:dry|kibble)\b/]]], ["Cat Food", /\b(?:cat|kitten)\b.*\b(?:food|kibble|dinner|recipe)\b/, [["Wet Food", /\b(?:wet|canned|pate)\b/], ["Dry Food", /\b(?:dry|kibble)\b/]]],
    ["Pet Supplies", /\b(?:pet toys?|leash|collar|pet bowls?|pet shampoo|pet beds?)\b/, []]
  ]
};
function normalized(value) {
  return String(value || "").normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[’']/g, "").replace(/[-–—]/g, " ").replace(/\s+/g, " ").trim();
}
function classifyDepartmentProduct(fields, department) {
  if (department === "meat") return classifyMeat(fields.name);
  const wholeTitle=normalized(fields.name);
  const exactType=normalized(fields.product_type||fields.subcategory);
  const result=(type,cut="")=>({animal:"",type,cut});
  // Product form beats an ingredient, flavor, or packaging term.
  if(department==="pantry"){
    if(/\b(?:chicken noodle|tomato|vegetable|beef barley|lentil|cream of (?:chicken|mushroom)) soup\b/.test(wholeTitle)||/\b(?:bone broth|chicken broth|beef broth|vegetable broth|bouillon)\b/.test(wholeTitle))return result("Soups & Broths",/\bsoup\b/.test(wholeTitle)?"Soup":"Broth & Stock");
    if(/\b(?:pasta|spaghetti|pizza|marinara) sauce\b/.test(wholeTitle))return result("Sauces & Condiments","Pasta Sauce");
    if(/\b(?:cake|brownie|pancake|waffle|muffin|cookie) mix\b/.test(wholeTitle))return result("Baking Supplies","Baking Mixes");
    if(/\b(?:canned|tinned)\b/.test(wholeTitle)&&/\b(?:tuna|salmon|sardines|mackerel)\b/.test(wholeTitle))return result("Canned & Jarred Foods","Fish");
  }
  if(department==="drinks"&&/\b(?:orange|apple|cranberry|grape|pineapple|tomato) juice\b/.test(wholeTitle)){
    const variety=[["Orange Juice",/\borange juice\b/],["Apple Juice",/\bapple juice\b/],["Cranberry Juice",/\bcranberry juice\b/]].find(([,p])=>p.test(wholeTitle));
    return result("Juice",variety?.[0]||"");
  }
  if(department==="dairy"&&(/^(?:refrigerated desserts?|refrigerated puddings?)$/.test(exactType)||/\brefrigerated pudding\b/.test(wholeTitle)))return result("Refrigerated Desserts",/\bpudding\b/.test(wholeTitle)?"Pudding":"");
  if(department==="prepared food"&&/\b(?:hummus|tzatziki|spinach artichoke dip|street corn dip)\b/.test(wholeTitle))return result("Dips & Spreads",/\bhummus\b/.test(wholeTitle)?"Hummus":/\btzatziki\b/.test(wholeTitle)?"Tzatziki":"Dip");

  const identity=petProductIdentity(fields)||babyProductIdentity(fields)||personalCareIdentity(fields)||householdProductIdentity(fields)||bakeryProductIdentity(fields)||dairyProductIdentity(fields)||snackProductIdentity(fields)||eggProductIdentity(fields);
  if(department==="baby"&&identity?.department==="baby"&&!identity.facets.cut){const supporting=babySupportingEvidence(fields);if(supporting&&!supporting.conflict&&supporting.facets.type===identity.facets.type&&supporting.facets.cut)return supporting.facets;}
  if(identity?.department===department||(department==='personal care'&&identity?.department==='health / personal care')) return identity.facets;
  if(department==="baby"){
    const supporting=babySupportingEvidence(fields);
    if(supporting&&!supporting.conflict&&!identity)return supporting.facets;
    return null;
  }
  if(['personal care','health / personal care'].includes(department)){
    const supporting=personalCareEvidence(fields);
    if(supporting&&!supporting.conflict&&!identity)return supporting.facets;
  }
  if(department==="household"){
    const supporting=householdSupportingEvidence(fields);
    if(supporting&&!supporting.conflict&&!identity)return supporting.facets;
  }
  if (department === "frozen") { const dessert=frozenDessertType(fields); if(dessert) return {animal:"",type:"Ice Cream & Desserts",cut:dessert}; }
  const key = department === "health / personal care" ? "personal care" : department;
  const candidates = rules[key] || [];
  const title = normalized(fields.name);
  // Specific retailer taxonomy is secondary evidence; never copy free-form retailer labels.
  const context = normalized([fields.product_type, fields.subcategory, fields.category].filter(Boolean).join(" "));
  const matched = candidates.find(([,pattern]) => pattern.test(title)) || candidates.find(([,pattern]) => pattern.test(context));
  if (!matched) return null;
  const [type,, varieties] = matched;
  const cut = varieties.find(([,pattern]) => pattern.test(title))?.[0] || varieties.find(([,pattern]) => pattern.test(context))?.[0] || "";
  return { animal: "", type, cut };
}

function suggestCatalogFacets(fields = {}, department) {
  return classifyDepartmentProduct(fields, department);
}


// Reuse only uniquely identified, explicitly manager-reviewed product knowledge.
// Duplicate candidates are advisory; name-only matches never qualify.
function reviewedCatalogIdentity(fields={}, candidates=[], productsById=new Map()) {
  const exact=candidates.filter(c=>c.confidence==="high"&&["gtin","sku_retailer","canonical_url"].includes(c.type)&&Number(c.product_id)>0);
  const ids=[...new Set(exact.map(c=>Number(c.product_id)))];
  if(ids.length!==1)return null;
  const row=productsById.get(ids[0]);
  if(!row||row.status!=="active")return null;
  let saved;try{saved=JSON.parse(row.product_attributes_json||"{}").import_classification;}catch{return null;}
  if(Number(saved?.version)<3||saved?.department!==row.category)return null;
  const facets=cleanCatalogFacets(saved,row.category);
  if(!facets?.type)return null;
  const dairyIdentity=petProductIdentity(fields)||babyProductIdentity(fields)||personalCareIdentity(fields)||householdProductIdentity(fields)||bakeryProductIdentity(fields)||dairyProductIdentity(fields);
  if(dairyIdentity?.facets&&((dairyIdentity.department!==row.category&&!(dairyIdentity.department==='health / personal care'&&row.category==='personal care'))||dairyIdentity.facets.type!==facets.type||(dairyIdentity.facets.cut&&dairyIdentity.facets.cut!==facets.cut)))return null;
  // A retailer identifier may be reused. Require package/name/brand
  // consistency rather than accepting a bare barcode at face value.
  if(!normalized(fields.name)||normalized(fields.name)!==normalized(row.display_name))return null;
  const incomingSize=normalized(fields.raw_size_text||fields.size_text),storedSize=normalized(row.default_size_text);
  if(!incomingSize||!storedSize||incomingSize!==storedSize)return null;
  const brand=normalized(fields.brand),storedBrand=normalized(row.preferred_brand);
  if(brand&&storedBrand&&brand!==storedBrand)return null;
  return {department:row.category,facets,product_id:ids[0]};
}

module.exports = { cleanCatalogFacets, suggestCatalogFacets, reviewedCatalogIdentity };
