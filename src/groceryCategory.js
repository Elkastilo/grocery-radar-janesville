"use strict";

function inferGroceryCategory(value) {
  const name = String(value || "").normalize("NFKC").toLowerCase().replace(/[’']/g, "").replace(/[-–—]/g, " ");
  // Recognize the sold product rather than an ingredient or flavor.
  if (/\b(?:dog|cat|puppy|kitten)\s+(?:food|treats?|litter|kibble|biscuits?)\b|\bcat litter\b/.test(name)) return "pet";
  if (/\b(?:diapers?|baby wipes|infant formula|baby food)\b/.test(name)) return "baby";
  if (/\b(?:toilet paper|paper towels?|trash bags?|garbage bags?|laundry detergent|dish soap|dishwasher tablets?|fabric softener|cleaning wipes|bleach|disinfectant|all purpose cleaner|aluminum foil|plastic wrap)\b/.test(name)) return "household";
  if (/\b(?:shampoo|conditioner|toothpaste|toothbrush(?:es)?|deodorant|body wash|hand soap|mouthwash|razors?|sunscreen|vitamins?|tampons?|facial tissues)\b/.test(name)) return "health / personal care";
  if (/\b(?:frozen|ice cream|ice pops?|popsicles?|sherbet|gelato)\b/.test(name)) return "frozen";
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

module.exports = { inferGroceryCategory, inferIntakeCategory };
