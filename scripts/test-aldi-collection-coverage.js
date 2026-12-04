"use strict";
const assert=require("node:assert/strict");
const {fetchAldiFullCollection,extractAldiCollection}=require("../src/importers/aldi");
const {extractCategory}=require("../src/categoryImporter");
const {frozenDessertType}=require("../src/groceryCategory");
const url="https://www.aldi.us/store/aldi/collections/rc-more-ice-cream-14321";
const item=(id,name="Fixture product "+id)=>({productId:String(id),name,size:"6 oz",price:{viewSection:{itemCard:{priceString:"$3.29"}}}});
const reply=(items,hasMore,itemIds=items.map(row=>row?.productId).filter(Boolean))=>({data:{collectionProducts:{items,hasMore,itemIds}}});
(async()=>{
 const items=Array.from({length:83},(_,i)=>item(i+1));
 const calls=[];
 const data=await fetchAldiFullCollection(async n=>{calls.push(n);return reply(items.slice(0,n),n<83,items.map(i=>i.productId))},url);
 assert.deepEqual(calls,[50,100]);assert.equal(data.__aldiCoverage.complete,true);
 assert.equal(extractAldiCollection(data,url,500).products.length,83);
 const stuck=await fetchAldiFullCollection(async()=>reply(items.slice(0,19),true,items.map(i=>i.productId)),url);
 assert.equal(stuck.__aldiCoverage.complete,false);assert.equal(stuck.__aldiCoverage.missing_id_count,64);assert.equal(stuck.__aldiCoverage.stop_reason,"retailer_window_not_expanding");
 const mismatch=await fetchAldiFullCollection(async()=>reply(items.slice(0,19),false,items.map(i=>i.productId)),url);
 assert.equal(mismatch.__aldiCoverage.complete,false);
 const capped=await fetchAldiFullCollection(async n=>reply(Array.from({length:n},(_,i)=>item(i+1)),true),url,{limit:100});
 assert.equal(capped.__aldiCoverage.complete,false);assert.equal(capped.__aldiCoverage.stop_reason,"safety_limit");
 let attempts=0;const failure=await fetchAldiFullCollection(async()=>{if(attempts++)throw new Error("retailer stopped");return reply(items.slice(0,19),true)},url);
 assert.equal(failure.__aldiCoverage.complete,false);assert.equal(failure.__aldiCoverage.stop_reason,"retailer_request_failed");
 const duplicates=extractAldiCollection(reply([items[0],items[0],null,items[1],items[2]],false),url,3);
 assert.equal(duplicates.products.length,3);assert.equal(duplicates.coverage.unparseable_count,1);assert.equal(duplicates.coverage.duplicate_count,1);
 assert.equal(duplicates.coverage.complete,false);
 const unknown=extractAldiCollection(reply(items.slice(0,19),undefined),url,50);
 assert.equal(unknown.coverage.complete,false);
 const named=[["Sundae Shoppe Strawberry Fruit Bars - 6 count","Frozen Fruit Bars"],["ALDI Mango Purely Fruit Bars - 5 Bars","Frozen Fruit Bars"],["M&M's Vanilla Cookie Sandwiches","Ice Cream Sandwiches"],["Sundae Shoppe Triple Chocolate Gelato","Gelato"],["Sundae Shoppe Strawberry Flavor Ice Cream Crunch Bars","Ice Cream Bars"]];
 const listing=extractCategory("<title>More Ice Cream</title>",url,[{id:1,name:"ALDI Janesville",city:"Janesville",state:"WI"}],500,{aldiCollection:reply(named.map(([name],i)=>item(i+1,name)),false),aldiContext:{postalCode:"53546",city:"Janesville",source:"configured_janesville"}});
 assert.equal(listing.products.length,5);
 for(const [i,[name,cut]] of named.entries()){assert.equal(listing.products[i].fields.catalog_category,"frozen",name);assert.equal(listing.products[i].fields.catalog_facets.type,"Ice Cream & Desserts",name);assert.equal(listing.products[i].fields.catalog_facets.cut,cut,name);}
 assert.equal(frozenDessertType({name:"Strawberry Fruit Bars",department:"Snacks"}),"");
 assert.equal(frozenDessertType({name:"Vanilla Cookie Sandwiches",department:"Snacks"}),"");
 assert.equal(frozenDessertType({name:"Fresh Strawberries",collection_context:"rc-more-ice-cream-14321"}),"");
 const {suggestCatalogFacets}=require("../src/catalogFacets");
 const {inferGroceryCategory}=require("../src/groceryCategory");
 const cornDogUrl="https://www.aldi.us/store/aldi/collections/rc-corn-dogs-59010";
 const cornDogItem={...item(91,"Bremer Corn Dogs - 6 Count"),size:"16 oz",department:"Frozen Foods",price:{viewSection:{itemCard:{priceString:"$3.75"}}}};
 const cornDog=extractCategory("<title>Corn Dogs</title>",cornDogUrl,[{id:1,name:"ALDI Janesville",city:"Janesville",state:"WI"}],50,{aldiCollection:reply([cornDogItem],false),aldiContext:{postalCode:"53546",city:"Janesville",source:"configured_janesville"}}).products[0].fields;
 assert.equal(cornDog.catalog_category,"frozen");
 assert.deepEqual(cornDog.catalog_facets,{animal:"",type:"Appetizers & Snacks",cut:"Corn Dogs"});
 assert.equal(cornDog.price,3.75);assert.equal(cornDog.raw_size_text,"16 oz");
 assert.equal(inferGroceryCategory("Bremer Mini Corn Dogs"),"frozen");
 assert.deepEqual(suggestCatalogFacets({name:"Frozen Sweet Corn"},"frozen"),{animal:"",type:"Frozen Vegetables",cut:"Corn"});
 assert.equal(suggestCatalogFacets({name:"Frozen chicken corn dogs"},"frozen").cut,"Corn Dogs");
 const adminSource=require("node:fs").readFileSync(require("node:path").join(__dirname,"../public/admin.js"),"utf8");
 assert.ok(adminSource.includes('preview.querySelector("[data-category-location-note] strong")'));
 const {reviewedCatalogIdentity}=require("../src/catalogFacets");
 const reviewedRow={id:42,status:"active",category:"snacks",display_name:"Unusual Candy Box",preferred_brand:"Example",default_size_text:"6 oz",product_attributes_json:JSON.stringify({import_classification:{version:3,department:"snacks",type:"Candy & Chocolate",cut:"Gummies"}})};
 const knownMap=new Map([[42,reviewedRow]]);
 const exact=[{type:"sku_retailer",confidence:"high",product_id:42}];
 const fields={name:"Unusual Candy Box",brand:"Example",raw_size_text:"6 oz"};
 assert.deepEqual(reviewedCatalogIdentity(fields,exact,knownMap),{department:"snacks",facets:{animal:"",type:"Candy & Chocolate",cut:"Gummies"},product_id:42});
 assert.equal(reviewedCatalogIdentity({...fields,raw_size_text:"12 oz"},exact,knownMap),null);
 assert.equal(reviewedCatalogIdentity({...fields,name:"Different Candy Box"},exact,knownMap),null);
 assert.equal(reviewedCatalogIdentity({...fields,brand:"Another Brand"},exact,knownMap),null);
 assert.equal(reviewedCatalogIdentity(fields,[{type:"name_brand_size",confidence:"medium",product_id:42}],knownMap),null);
 assert.equal(reviewedCatalogIdentity(fields,[...exact,{type:"gtin",confidence:"high",product_id:43}],knownMap),null);
 assert.equal(reviewedCatalogIdentity(fields,exact,new Map([[42,{...reviewedRow,status:"merged"}]])),null);
 assert.equal(reviewedCatalogIdentity(fields,exact,new Map([[42,{...reviewedRow,product_attributes_json:JSON.stringify({import_classification:{version:2,department:"snacks",type:"Candy & Chocolate"}})}]])),null);
 const {isAldiFrozenCollection}=require("../src/groceryCategory");
 assert.equal(isAldiFrozenCollection("https://www.aldi.us/store/aldi/collections/rc-frozen-foods-all"),true);
 assert.equal(isAldiFrozenCollection("https://www.aldi.us/store/aldi/collections/rc-more-frozen-snacks-51724"),true);
 assert.equal(isAldiFrozenCollection("https://www.aldi.us/store/aldi/collections/rc-weekly-deals-123"),false);
 assert.equal(isAldiFrozenCollection("https://aldi.us.example.com/store/aldi/collections/rc-frozen-foods-all"),false);
 assert.equal(isAldiFrozenCollection("https://www.aldi.us/store/aldi/products/rc-frozen-foods-all"),false);
 assert.equal(isAldiFrozenCollection("https://www.aldi.us/store/aldi/collections/rc-frozen-foods-all/"),true);
 const snackUrl="https://www.aldi.us/store/aldi/collections/rc-all-snacks-candy";
 const snackExamples=[
 ["Park Street Deli Vanilla Protein Pudding Cup","dairy","Refrigerated Desserts","Protein Pudding"],
 ["Park Street Deli Chocolate Protein Pudding","dairy","Refrigerated Desserts","Protein Pudding"],
 ["Sophiepops & Gumdrops Blind Box","snacks","Candy & Chocolate","Gummies"],
 ["Sophiepops & Gumdrops Magical Peelable Gummy Cubes Blind Box","snacks","Candy & Chocolate","Gummies"],
 ["Mars Peanut M&M's","snacks","Candy & Chocolate","Chocolate"],
 ["Werther's Original Hard Caramel","snacks","Candy & Chocolate","Hard Candy"],
 ["Werther's Original Chewy Caramels","snacks","Candy & Chocolate","Caramels"],
 ["Ferrero Ferrero Collection 12 pc","snacks","Candy & Chocolate","Chocolate Assortments"],
 ["Mamba Berrytasty Fruit Chews - 18 Count","snacks","Candy & Chocolate","Chewy Candy"],
 ["Mamba Fruit Chews","snacks","Candy & Chocolate","Chewy Candy"],
 ["Chomps Original Beef Chomplings Mini Sticks - 6 Count","snacks","Jerky & Meat Snacks","Meat Sticks"],
 ["The New Primal Chicken and Maple Snack Mates","snacks","Jerky & Meat Snacks","Meat Sticks"],
 ["Frito Lay Party Size Classic Mix Variety Pack - 28 Bags","snacks","Chips","Variety Packs"],
 ["Clancy's Snack Combo Pack","snacks","Chips","Variety Packs"],
 ["Emporium Selection Horseradish & Cheddar Gourmet Spreadable Cheese","dairy","Cheese","Spreadable Cheese"],
 ["Park Street Deli Cucumber Dill Tzatziki Dip","prepared food","Dips & Spreads","Tzatziki"],
 ["Park Street Deli Street Corn Dip","prepared food","Dips & Spreads","Dip"],
 ["Lunch Buddies Vanilla Pudding Cups - 4 Pack","snacks","Pudding & Desserts","Pudding Cups"],
 ["Fit & Active Cheddar Cheese Rice Snacks","snacks","Rice Snacks",""],
 ["Baker's Treat Blueberry Mini Muffins, 5 Packs","snacks","Snack Cakes & Pastries","Mini Muffins"],
 ["Clancy's Roasted Garlic Bagel Chips","snacks","Chips","Bagel Chips"],
 ["Doritos Nacho Cheese Tortilla Chips","snacks","Chips","Tortilla Chips"],
 ["Nabisco Party Size Oreo Original Sandwich Cookies","snacks","Cookies",""],
 ["Haribo Goldbears Gummi Candy","snacks","Candy & Chocolate",""],
 ["Plain Roasted Peanuts","snacks","Nuts & Trail Mix",""]
 ];
 const snackListing=extractCategory("<title>Snacks & Candy</title>",snackUrl,[],50,{aldiCollection:reply(snackExamples.map(([name],i)=>({...item(500+i,name),department:"Snacks"})),false)});
 assert.equal(snackListing.products.length,snackExamples.length);
 for(const [i,[name,department,type,cut]] of snackExamples.entries()){
   const fields=snackListing.products[i].fields;
   assert.equal(fields.catalog_category,department,name);
   assert.deepEqual(fields.catalog_facets,{animal:"",type,cut},name);
 }
 const {snackProductIdentity}=require("../src/groceryCategory");
 assert.equal(snackProductIdentity({name:"M&M's Chocolate Cookies"}),null);
 assert.equal(snackProductIdentity({name:"Frozen Chicken Sticks"}),null);
 assert.equal(snackProductIdentity({name:"Roasted Peanuts"}),null);
 assert.equal(snackProductIdentity({name:"Collectible Toy Blind Box"}),null);
 assert.equal(snackProductIdentity({name:"Vanilla Protein Pudding Mix"}),null);
 assert.equal(snackProductIdentity({name:"Peanut Butter Flavored Dog Treats"}),null);
 const {specificRetailerDepartments}=require("../src/categoryImporter");
 const taxonomyCases=[
 ["Unfamiliar Item A","Snacks","refrigerated dips","prepared food"],
 ["Unfamiliar Item B","Pantry","energy drinks","drinks"],
 ["Unfamiliar Item C","Produce","canned vegetables","pantry"],
 ["Unfamiliar Item D","Household","dog treats","pet"],
 ["Unfamiliar Item E","Snacks","infant formula","baby"],
 ["Unfamiliar Item F","Pantry","laundry detergent","household"],
 ["Unfamiliar Item G","Snacks","refrigerated desserts","dairy"],
 ["Unfamiliar Item H","Pantry","frozen meals","frozen"],
 ["Unfamiliar Item I","Dairy","fresh seafood","meat"],
 ["Unfamiliar Item J","Snacks","fresh bread","bakery"]
 ];
 assert.deepEqual(specificRetailerDepartments({product_type:"Chocolate Candy",category:"Snacks & Candy"}),["snacks"]);
 assert.deepEqual(new Set(specificRetailerDepartments({product_type:"fresh fruit",category:"canned fruit"})),new Set(["produce","pantry"]));
 // Adapter fixture uses retailer tracking properties; assert the exact taxonomy function independently.
 for(const [name,department,product_type,expected] of taxonomyCases)assert.deepEqual(specificRetailerDepartments({name,department,product_type}),[expected]);
 const {catalogClassification}=require("../src/categoryImporter");
 const personalCareCases=[["Lacura Make-up Removing Cleansing Towelettes","Skin Care","Facial & Makeup Wipes"],["Welby Pain Reliever/Fever Reducer Tablets","Pain & Fever Relief","Pain Relievers"],["Lacura Soothing Moisture Women's 3 Blade Razors","Shaving & Hair Removal","Razors"],["Welby Extra Strength Pain Reliever and Fever Reducer for Adults","Pain & Fever Relief","Pain Relievers"],["Welby 24 Hour Indoor & Outdoor Allergy Relief Tablets","Cold Flu & Allergy","Allergy Relief"],["Welby High Potency Immune Support Vitamin C Gummies","Vitamins & Supplements","Individual Vitamins"],["Welby Children's Gummy Vitamins - Berry, Orange & Pineapple Flavors","Vitamins & Supplements","Children's Vitamins"],["Welby Vitamin D3 Adult Gummies for Bone & Immune Support","Vitamins & Supplements","Individual Vitamins"],["Welby Elderberry Gummy","Vitamins & Supplements","Supplements"],["Lacura Sensitive Men's 3 Blade Razors","Shaving & Hair Removal","Razors"],["Lacura Bonded, Shampoo","Hair Care","Shampoo"],["Lacura Facial Sheet Masks, Vitamin C","Skin Care","Facial Masks"],["Lacura Eucalyptus & Spearmint Gentle Foaming Hand Soap","Bath & Body","Hand Soap"],["Lacura Clear Hand Soap","Bath & Body","Hand Soap"],["Lacura Hydrating Facial Cleanser","Skin Care","Facial Cleansers"],["Lacura Oatmeal Body Wash","Bath & Body","Body Wash"],["Lacura Sensitive Skin Body Wash","Bath & Body","Body Wash"],["Lacura Lemonade & Sunshine Foaming Hand Soap","Bath & Body","Hand Soap"],["Lacura Day Cream","Skin Care","Facial Moisturizers"],["Lacura Berry Lip Kit","Cosmetics","Lip Makeup"],["Lacura Ruby Lip Kit","Cosmetics","Lip Makeup"],["Lacura Vanilla Overnight Lip Mask","Skin Care","Lip Care"],["Electric Toothbrush","Oral Care","Electric Toothbrushes"],["Dental Floss Picks","Oral Care","Floss & Interdental Care"],["Blossom Menstrual Pads","Feminine Care","Pads"],["Adult Incontinence Underwear","Incontinence Care","Protective Underwear"],["Lacura Makeup Sponge","Beauty Accessories","Makeup Sponges"],["Lacura Bath Bombs","Bath & Body","Bath Treatments"],["Hair Clips","Hair Accessories","Hair Accessories"],["Spray Deodorant","Deodorant","Spray"],["First Aid Kit","First Aid","First Aid Kits"],["Antacid Tablets","Digestive Health","Heartburn Relief"],["Melatonin Tablets","Sleep Support","Melatonin"],["Digital Thermometer","Health Devices & Supplies","Monitoring Devices"],["Cotton Swabs","Personal Accessories","Cotton Products"],["Whey Protein Powder","Sports Nutrition","Protein Powder"]];
 personalCareCases.push(["Eye Drops","Eye & Ear Care","Eye Care"],["Earplugs","Eye & Ear Care","Ear Protection"],["Contact Lens Solution","Eye & Ear Care","Contact Lens Care"],["Body Mist","Fragrance","Body Mists"],["Beauty Gift Set","Beauty Gift Sets",""]);
 for(const [name,type,cut] of personalCareCases){const x=catalogClassification({name,collection_context:"rc-all-personal-care"},"aldi");assert.equal(x.catalog_category,"health / personal care",name);assert.deepEqual(x.catalog_facets,{animal:"",type,cut},name);assert.equal(x.classification_review_reason,"",name);const stored=require("../src/catalogFacets").cleanCatalogFacets(x.catalog_facets,x.catalog_category);assert.ok(stored?.type,name);if(cut)assert.ok(stored?.cut,name);}
 const pcListing=extractCategory("<title>All Personal Care</title>","https://www.aldi.us/store/aldi/collections/rc-all-personal-care",[],500,{aldiCollection:reply(personalCareCases.map(([name],i)=>({...item(3000+i,name),department:"Personal Care"})),false)});
 assert.equal(pcListing.products.length,personalCareCases.length);
 for(const [i,[name,type,cut]] of personalCareCases.entries()){assert.equal(pcListing.products[i].fields.catalog_category,"health / personal care",name);assert.deepEqual(pcListing.products[i].fields.catalog_facets,{animal:"",type,cut},name);}
 const pcMeta=catalogClassification({name:"Assorted Item X",product_type:"toothpaste"},"aldi");assert.equal(pcMeta.catalog_facets?.cut,"Toothpaste");
 const pcDesc=catalogClassification({name:"Assorted Item Y",retailer_description:"This product is a facial cleanser."},"aldi");assert.equal(pcDesc.catalog_facets?.cut,"Facial Cleansers");
 const pcConflict=catalogClassification({name:"Lacura Shampoo",product_type:"oral care"},"aldi");assert.ok(pcConflict.classification_review_reason);
 const pcUnknown=catalogClassification({name:"Unfamiliar Item Z",collection_context:"rc-all-personal-care"},"aldi");assert.equal(pcUnknown.catalog_category,"health / personal care");assert.equal(pcUnknown.catalog_facets,null);assert.ok(pcUnknown.classification_review_reason);
 for(const [name,department] of [["Baby Wipes","baby"],["Dog Shampoo","pet"],["Radiance Lemon Disinfectant Wipes","household"],["Vitamin C Orange Juice","drinks"],["Gummy Candy Bears","snacks"],["Kirkton House Frosted Sugar Plum Candle","household"],["Frozen Dog Treats","pet"],["Boulder 6 Roll Towel - 110 Sheets","household"]])assert.equal(catalogClassification({name},"aldi").catalog_category,department,name);



 const finalHouseholdCases=[
 ["OxiClean Odor Blasters","Laundry","Stain Removers"],
 ["Merry Moments Red & White Decorative Twine","Party & Seasonal","Ribbon & Twine"],
 ["Method Method All Purpose Clea, Pink Grapefruit","Cleaning Solutions","All-Purpose Cleaners"],
 ["Boulder Utility Pans with Covers - 2 Count","Foil & Food Wrap","Disposable Pans"],
 ["Piccadilly Weekly Planner for a Tidy Home","Stationery & Office","Planners"],
 ["Merry Moments Metallic Gold Decorative Ribbon","Party & Seasonal","Ribbon & Twine"],
 ["Boulder Large Trash Four Flap Bags - 40 Count","Trash Bins & Bags","Flap Tie Trash Bags"],
 ["Merry Moments Velvet Green Decorative Ribbon","Party & Seasonal","Ribbon & Twine"],
 ["Kirkton House Ivory Unscented Flameless Candle Set - 4 Pieces","Air Care","Flameless Candles"],
 ["Merry Moments Silver Snowflake Decorative Ribbon","Party & Seasonal","Ribbon & Twine"],
 ["Merry Moments Green Velvet Decorative Ribbon","Party & Seasonal","Ribbon & Twine"],
 ["Kirkton House Puzzle Organizer","Toys & Crafts","Puzzle Accessories"],
 ["Piccadilly Book Club Weekly Planner","Stationery & Office","Planners"],
 ["Piccadilly Weekly Finance Planner","Stationery & Office","Planners"],
 ["Merry Moments Black Satin Decorative Ribbon","Party & Seasonal","Ribbon & Twine"],
 ["Pembrook Pers. Weekly Monthly Plann, Pink Flowers","Stationery & Office","Planners"],
 ["Pembrook Pers. Weekly Monthly Plan, Beige Flowers","Stationery & Office","Planners"],
 ["Kirkton House White Vanilla Flameless Candle Set - 4 Pieces","Air Care","Flameless Candles"],
 ["Boulder 6 Roll Towel - 110 Sheets","Paper Products","Paper Towels"],
 ["Febreze Linen & Sky Bathroom Air Freshener","Air Care","Air Fresheners"]
 ];
 for(const [name,type,cut] of finalHouseholdCases){
   const row=catalogClassification({name,collection_context:"rc-all-household-essentials"},"aldi");
   assert.equal(row.catalog_category,"household",name);
   assert.deepEqual(row.catalog_facets,{animal:"",type,cut},name);
   assert.equal(row.classification_review_reason,"",name);
 }
 const genericCandle=catalogClassification({name:"Kirkton House Ivory Unscented Flameless Candle Set - 4 Pieces",product_type:"candles"},"aldi");
 assert.equal(genericCandle.catalog_facets.cut,"Flameless Candles");assert.equal(genericCandle.classification_review_reason,"");
 const genuineCandleConflict=catalogClassification({name:"Kirkton House Flameless Candle",product_type:"scented candles"},"aldi");
 assert.ok(genuineCandleConflict.classification_review_reason);
 const flapBag=catalogClassification({name:"Boulder Large Trash Four Flap Bags - 40 Count",product_type:"trash bags"},"aldi");
 assert.equal(flapBag.catalog_facets.cut,"Flap Tie Trash Bags");assert.equal(flapBag.classification_review_reason,"");
 const {calculateUnitPrice,normalizeUnit}=require("../src/unitPrice");
 assert.equal(calculateUnitPrice(3.79,7.5,"ml").unitPrice,0.5053);
 for(const [alias,unit] of [["milliliters","ml"],["liters","l"],["grams","g"],["kilograms","kg"],["quarts","qt"],["pints","pt"]]){
   assert.equal(normalizeUnit(alias),unit);assert.equal(calculateUnitPrice(5,2,alias).unitPrice,2.5);
 }
 assert.throws(()=>calculateUnitPrice(3.79,7.5,"unknown"));
 const householdAuditCases=[
 ["Easy Home Black Wet Travel Laundry Bag","Laundry","Laundry Bags"],
 ["Easy Home Red Wet Travel Laundry Bag","Laundry","Laundry Bags"],
 ["Easy Home Fabric Laundry Hamper, Floral","Laundry","Laundry Hampers"],
 ["Merry Moments Tree Holiday Crochet Plushie","Toys & Crafts","Plush Toys"],
 ["Kirkton House Frosted Sugar Plum Candle","Air Care","Candles"],
 ["Kirkton House Gingerbread House Room Spray","Air Care","Room Sprays & Odor Control"],
 ["Kirkton House Game Day Garland, Sports","Party & Seasonal","Holiday Decor"],
 ["KIRKTON HOUSE Marshmallow Washcloths, 8Pk","Home Furnishings","Bath Linens"],
 ["KIRKTON HOUSE Bag or Wrap Organizer, Wrap Org, Natural","Home Organization","Organizers"],
 ["Kirkton House Vinyl Tablecloth","Kitchen & Housewares","Table Linens"],
 ["Kirkton House Flameless LED Candles","Air Care","Flameless Candles"],
 ["Boulder Tall Drawstring Kitchen Bags","Trash Bins & Bags","Kitchen Trash Bags"],
 ["Boulder Heavy Duty Aluminum Foil","Foil & Food Wrap","Aluminum Foil"],
 ["Boulder Heavy Duty Everyday Paper Plates - 10 inch","Disposable Tableware","Plates"],
 ["Boulder Lavender Scent Extra Strong Tall Kitchen Drawstring Bags - 40 Bags","Trash Bins & Bags","Kitchen Trash Bags"],
 ["Boulder BPA Free Plastic Wrap","Foil & Food Wrap","Plastic Wrap"],
 ["Power Force Power Sponge","Cleaning Tools","Sponges & Scrub Pads"],
 ["Power Force Hero Sponge","Cleaning Tools","Sponges & Scrub Pads"],
 ["Tide Laundry Pods Free & Gentle, 42 count","Laundry","Detergent Pods"],
 ["Radiance Premium Dishwasher Gel Pacs","Dishwashing","Dishwasher Pods & Tablets"],
 ["Tandil Mountain Fresh Liquid Laundry Detergent","Laundry","Liquid Detergent"],
 ["Mesh Wash Bags","Laundry","Delicates Bags"],
 ["Cloth Napkins","Kitchen & Housewares","Table Linens"],
 ["Vacuum Filter","Cleaning Tools","Vacuum Accessories"],
 ["Reusable Water Bottle","Kitchen & Housewares","Reusable Drinkware"],
 ["Crochet Kit","Toys & Crafts","Craft Supplies"]
 ];
 for(const [name,type,cut] of householdAuditCases){
   const row=catalogClassification({name,collection_context:"rc-all-household-essentials"},"aldi");
   assert.equal(row.catalog_category,"household",name);
   assert.deepEqual(row.catalog_facets,{animal:"",type,cut},name);
 }
 const metaCase=catalogClassification({name:"Assorted Item 7",product_type:"bath tissue"},"aldi");
 assert.equal(metaCase.catalog_category,"household");
 assert.deepEqual(metaCase.catalog_facets,{animal:"",type:"Paper Products",cut:"Toilet Paper"});
 const descCase=catalogClassification({name:"Assorted Item 8",retailer_description:"This product is a set of cleaning eraser pads."},"aldi");
 assert.deepEqual(descCase.catalog_facets,{animal:"",type:"Cleaning Tools",cut:"Cleaning Erasers"});
 const badEvidence=catalogClassification({name:"Kirkton House Sugar Plum Candle",product_type:"paper towels"},"aldi");
 assert.ok(badEvidence.classification_review_reason);
 const badDescription=catalogClassification({name:"Assorted Item 9",product_type:"bath tissue",retailer_description:"These are cleaning eraser pads."},"aldi");
 assert.ok(badDescription.classification_review_reason);
 const ingredientOnly=catalogClassification({name:"Unfamiliar Item R",retailer_description:"Made with candle wax.",collection_context:"rc-all-household-essentials"},"aldi");
 assert.equal(ingredientOnly.catalog_facets,null);
 assert.ok(ingredientOnly.classification_review_reason);
 assert.equal(catalogClassification({name:"Bottled Water"},"aldi").catalog_category,"drinks");
 assert.equal(catalogClassification({name:"Baby Wipes"},"aldi").catalog_category,"baby");
 assert.equal(catalogClassification({name:"Frozen Chicken Skillet Meal"},"aldi").catalog_category,"frozen");
 const householdRepairCases=[
 ["Boulder Premium 2-Ply All Occasion Napkins","Paper Products","Napkins"],
 ["Power Force Extra Strength Cleaning Eraser Pads - 2 Count","Cleaning Tools","Cleaning Erasers"],
 ["Boulder Red Party Cups","Disposable Tableware","Cups"],
 ["Kirkton House Vanilla Frosting Mirror House Candle","Air Care","Candles"],
 ["Kirkton House Glowing Embers Mirror House Candle","Air Care","Candles"],
 ["Kirkton House Merry Christmas Holiday Matches Holder","Air Care","Candle & Match Accessories"],
 ["Kirkton House Holiday Magic Holiday Matches Holder","Air Care","Candle & Match Accessories"],
 ["Power Force Lavender Scented Wet Mopping Cloths - 12 Refills","Cleaning Tools","Mop Pads & Refills"],
 ["Arm & Hammer Plus OxiClean Liquid Detergent","Laundry","Liquid Detergent"],
 ["Fabuloso Multi Purpose Cleaner Lavender","Cleaning Solutions","All-Purpose Cleaners"],
 ["Willow Fragrance Free Flushable Wipes","Paper Products","Flushable Wipes"],
 ["Easy Home White Cable Tie Assortment Set 5","Home Organization","Cable Management"],
 ["Kirkton House Christmas Ornaments","Party & Seasonal","Holiday Decor"],
 ["Easy Home Extension Cord","Home Essentials","Electrical Accessories"],
 ["Easy Home Screwdriver Set","Tools & Hardware","Hand Tools"],
 ["Easy Home Adhesive Hooks","Tools & Hardware","Fasteners & Hooks"],
 ["Holiday Gift Wrap","Party & Seasonal","Gift Wrap & Bags"],
 ["Kirkton House Throw Blanket","Home Furnishings","Blankets"],
 ["Lint Roller","Laundry","Lint Removers"],
 ["Finish Dishwasher Powerballs","Dishwashing","Dishwasher Pods & Tablets"],
 ["Easy Home Meal Prep Container Set","Food Storage","Food Containers"],
 ["Fly Swatter","Pest Control","Traps & Swatters"]
 ];
 for(const [name,type,cut] of householdRepairCases){
   const row=catalogClassification({name,collection_context:"rc-all-household-essentials"},"aldi");
   assert.equal(row.catalog_category,"household",name);
   assert.deepEqual(row.catalog_facets,{animal:"",type,cut},name);
 }
 const gap=catalogClassification({name:"Unfamiliar Item Q",collection_context:"rc-all-household-essentials"},"aldi");
 assert.equal(gap.catalog_category,"household");assert.equal(gap.catalog_facets,null);assert.ok(gap.classification_review_reason);
 assert.equal(catalogClassification({name:"Baby Wipes",collection_context:"rc-all-household-essentials"},"aldi").catalog_category,"baby");
 assert.equal(catalogClassification({name:"Heart To Tail Cat Litter",collection_context:"rc-all-household-essentials"},"aldi").catalog_category,"pet");
 assert.ok(adminSource.includes("data-export-classification-gaps"));
 assert.ok(adminSource.includes("data-export-classification-audit"));
 const humanConflict=catalogClassification({name:"Fresh Strawberries",product_type:"bath tissue"},"aldi");
 assert.equal(humanConflict.catalog_category,"produce");assert.ok(humanConflict.classification_review_reason);
 const broadHousehold=catalogClassification({name:"Assorted Item X",product_type:"cleaning tools"},"aldi");
 assert.ok(broadHousehold.classification_review_reason);
 const householdCases=[
 ["Radiance Lemon Scented Disinfectant Wipes - 75 Count","Cleaning Solutions","Disinfectant & Cleaning Wipes"],
 ["Willow 12 Roll Soft & Strong Bath Tissue - 320 Sheets","Paper Products","Toilet Paper"],
 ["Power Force Original Dishwashing Liquid Detergent","Dishwashing","Hand Dishwashing Liquid"],
 ["Boulder Ultra Heavy Duty Leak Proof Paper Bowls","Disposable Tableware","Bowls"],
 ["Willow Soft 2-Ply White Facial Tissue","Paper Products","Facial Tissues"],
 ["Boulder Everyday Paper Towels - 2 Rolls","Paper Products","Paper Towels"],
 ["Tandil Fresh Essentials Liquid Laundry Detergent","Laundry","Liquid Detergent"],
 ["Tandil Free & Clear Premium Laundry Detergent Pacs, 42 count","Laundry","Detergent Pods"],
 ["Tandil Fabric Softener","Laundry","Fabric Softener"],
 ["Dryer Sheets","Laundry","Dryer Sheets"],
 ["Dishwasher Tablets","Dishwashing","Dishwasher Pods & Tablets"],
 ["Dishwashing Sponges","Cleaning Tools","Sponges & Scrub Pads"],
 ["Power Force Scrubbing Pads","Cleaning Tools","Sponges & Scrub Pads"],
 ["Toilet Bowl Cleaner","Cleaning Solutions","Toilet Bowl Cleaners"],
 ["Glass Cleaner","Cleaning Solutions","Glass Cleaners"],
 ["Boulder Tall Kitchen Trash Bags","Trash Bins & Bags","Kitchen Trash Bags"],
 ["Boulder Reclosable Freezer Bags","Food Storage","Freezer Bags"],
 ["Boulder Aluminum Foil","Foil & Food Wrap","Aluminum Foil"],
 ["Parchment Paper","Foil & Food Wrap","Parchment Paper"],
 ["Plastic Wrap","Foil & Food Wrap","Plastic Wrap"],
 ["Vanilla Scented Candle","Air Care","Candles"],
 ["Reed Diffuser","Air Care","Diffusers"],
 ["Nonstick Frying Pan","Kitchen & Housewares","Cookware"],
 ["Laundry Basket","Home Organization","Laundry Baskets"],
 ["AA Batteries","Home Essentials","Batteries"]
 ];
 for(const [name,type,cut] of householdCases){
   const result=catalogClassification({name,collection_context:"rc-all-household-essentials"},"aldi");
   assert.equal(result.catalog_category,"household",name);
   assert.deepEqual(result.catalog_facets,{animal:"",type,cut},name);
 }
 const householdListing=extractCategory("<title>All Household Essentials</title>","https://www.aldi.us/store/aldi/collections/rc-all-household-essentials",[],50,{aldiCollection:reply(householdCases.map(([name],i)=>({...item(1000+i,name),department:"Household Essentials"})),false)});
 assert.equal(householdListing.products.length,householdCases.length);
 for(const [i,[name,type,cut]] of householdCases.entries()){
   assert.equal(householdListing.products[i].fields.catalog_category,"household",name);
   assert.deepEqual(householdListing.products[i].fields.catalog_facets,{animal:"",type,cut},name);
 }
 const {householdProductIdentity}=require("../src/groceryCategory");
 for(const name of ["Lemon Sponge Cake","Baby Wipes","Dog Shampoo","Cat Litter with Baking Soda","Frozen Chicken Skillet Meal","Hand Sanitizer","Baking Soda","Peanut Butter Cookies"])assert.equal(householdProductIdentity({name}),null,name);
 assert.equal(catalogClassification({name:"Heart To Tail Cat Litter with Baking Soda"},"aldi").catalog_category,"pet");
 assert.equal(catalogClassification({name:"Baby Wipes"},"aldi").catalog_category,"baby");
 assert.equal(catalogClassification({name:"Bake Shop Pecan Pie"},"aldi").catalog_category,"bakery");

 const bakeryCases=[
 ["Livegfree Gluten Free Cranberry Glazed Donuts - 6 Count","Donuts","Glazed Donuts"],
 ["Livegfree Gluten Free Pumpkin Glazed Donuts - 6 Count","Donuts","Glazed Donuts"],
 ["Benton's Chocolatey Coconut Macaroons - 6 Count","Cookies & Macaroons","Coconut Macaroons"],
 ["Bake Shop Pecan Pie","Pies","Pecan Pie"],
 ["Bake Shop Dutch Apple Pie","Pies","Dutch Apple Pie"],
 ["French Macarons","Cookies & Macaroons","Macarons"],
 ["Powdered Donut Holes","Donuts","Donut Holes"]
 ];
 for(const [name,type,cut] of bakeryCases){
   const result=catalogClassification({name},"aldi");
   assert.equal(result.catalog_category,"bakery",name);
   assert.deepEqual(result.catalog_facets,{animal:"",type,cut},name);
 }
 const {bakeryProductIdentity}=require("../src/groceryCategory");
 for(const name of ["Frozen Apple Pie","Chicken Pot Pie","Apple Pie Filling","Pie Crusts","Donut Mix","Pumpkin Pie Spice","Chocolate Donut Flavored Coffee","Apple Pie Bars","Apple Pie Scented Candle","Apple Pie Protein Bar"])assert.equal(bakeryProductIdentity({name}),null,name);
 assert.equal(catalogClassification({name:"Frozen Apple Pie",collection_context:"rc-frozen-foods"},"aldi").catalog_category,"frozen");
 assert.equal(catalogClassification({name:"Fit & Active Cheddar Cheese Rice Snacks"},"aldi").catalog_category,"snacks");

 const petCases=[
 ["Heart To Tail Fresh Scent Multi-Cat Scoopable Litter with Baking Soda","Cat Litter & Accessories","Clumping Litter"],
 ["Heart To Tail Beef Flavored Dog Treats","Dog Treats",""],
 ["Heart To Tail Naturally Flavored Dental Dog Treats","Dog Treats","Dental Treats"],
 ["Heart To Tail Chicken Flavor Cat Treats with Creamy Center","Cat Treats","Soft & Chewy Treats"],
 ["Heart To Tail Original Flavor and Cheese Bac'n Flavor Frozen Dog Treats - 4 count","Dog Treats","Frozen Treats"],
 ["Heart To Tail Snacks Pet Toy Set, Cat Toys","Cat Toys & Enrichment",""],
 ["Heart to Tail Plush Dog Toy - Hot Dog","Dog Toys & Enrichment","Plush Toys"],
 ["Heart to Tail 3-Tier Pet Food Puzzle","Pet Toys & Enrichment","Puzzle Feeders"],
 ["Heart To Tail Pet Food Storage, Bone","Feeding & Watering","Food Storage"],
 ["Heart To Tail Grilled Chicken Flavor Dog Food in Savory Juices","Dog Food","Wet Food"],
 ["Heart To Tail No Artificial Flavors Beef Entrée Cat Food","Cat Food",""],
 ["Pure Being Beef & Cheddar Chewy Dog Treats","Dog Treats","Soft & Chewy Treats"],
 ["Pure Being Made with Real Chicken Puree Cat Lickable Treats","Cat Treats","Lickable Treats"],
 ["Pure Being Premium Chicken Jerky Dog Treats","Dog Treats","Jerky Treats"],
 ["Heart To Tail Medium Original Dog Biscuits","Dog Treats","Crunchy Treats"],
 ["Dry Dog Food","Dog Food","Dry Food"],
 ["Cat Litter Scoop","Cat Litter & Accessories","Litter Scoops"],
 ["Puppy Training Pads","Waste & Cleanup","Training Pads"],
 ["Pet Water Fountain","Feeding & Watering","Water Dispensers"],
 ["Dog Harness","Walking & Apparel","Harnesses"],
 ["Cat Carrier","Beds & Travel","Carriers"],
 ["Dog Shampoo","Grooming & Hygiene","Bath Products"]
 ];
 const petListing=extractCategory("<title>All Pet Supplies</title>","https://www.aldi.us/store/aldi/collections/rc-all-pet-supplies",[],50,{aldiCollection:reply(petCases.map(([name],i)=>({...item(900+i,name),department:"Pet Supplies"})),false)});
 assert.equal(petListing.products.length,petCases.length);
 for(const [i,[name,type,cut]] of petCases.entries()){
   assert.equal(petListing.products[i].fields.catalog_category,"pet",name);
   assert.deepEqual(petListing.products[i].fields.catalog_facets,{animal:"",type,cut},name);
 }
 const {petProductIdentity}=require("../src/groceryCategory");
 const {cleanCatalogFacets}=require("../src/catalogFacets");
 for(const [name,type,cut] of petCases){
   const result=catalogClassification({name,collection_context:"rc-all-pet-supplies"},"aldi");
   assert.equal(result.catalog_category,"pet",name);
   assert.deepEqual(result.catalog_facets,{animal:"",type,cut},name);
   assert.ok(cleanCatalogFacets(result.catalog_facets,"pet")?.type,name);
 }
 assert.deepEqual(petProductIdentity({name:"Pure Being Antler Assortment",product_url:"https://www.aldi.us/store/aldi/products/20947105-pure-being-large-split-antler-dog-chews-2-1-oz"}).facets,{animal:"",type:"Dog Treats",cut:"Chews"});
 assert.equal(petProductIdentity({name:"Bremer Corn Dogs"}),null);
 assert.equal(petProductIdentity({name:"Classic Hot Dogs"}),null);
 assert.equal(petProductIdentity({name:"Baking Soda"}),null);
 assert.equal(petProductIdentity({name:"Plain Chicken Breast"}),null);
 assert.equal(catalogClassification({name:"Mystery Pet Product",collection_context:"rc-all-pet-supplies"},"aldi").catalog_facets,null);
 assert.ok(catalogClassification({name:"Heart To Tail Premium Adult Cat Food Indoor Formula"},"aldi").classification_review_reason);
 assert.equal(catalogClassification({name:"Frozen Dog Treats",collection_context:"rc-all-pet-supplies"},"aldi").catalog_category,"pet");
 assert.equal(catalogClassification({name:"Fit & Active Cheddar Cheese Rice Snacks"},"aldi").catalog_category,"snacks");

 for(const [name,department,product_type,expected] of taxonomyCases)assert.equal(catalogClassification({name,department,product_type},"aldi").catalog_category,expected);
 const conflict=catalogClassification({name:"Park Street Deli Vanilla Protein Pudding Cup",product_type:"candy",department:"Snacks"},"aldi");
 assert.equal(conflict.catalog_category,"dairy");assert.ok(conflict.classification_review_reason);
 const soup=catalogClassification({name:"Chicken Noodle Soup",department:"Meat",product_type:"fresh chicken"},"aldi");
 assert.equal(soup.catalog_category,"pantry");assert.equal(soup.catalog_facets.type,"Soups & Broths");assert.ok(soup.classification_review_reason);
 const juice=catalogClassification({name:"Orange Juice",department:"Produce"},"aldi");
 assert.equal(juice.catalog_category,"drinks");assert.equal(juice.catalog_facets.type,"Juice");
 const chips=catalogClassification({name:"Nacho Cheese Tortilla Chips",department:"Dairy",product_type:"cheese"},"aldi");
 assert.equal(chips.catalog_category,"snacks");assert.equal(chips.catalog_facets.type,"Chips");assert.ok(chips.classification_review_reason);
 const unknownClass=catalogClassification({name:"Unfamiliar Item Z",department:"Snacks"},"aldi");
 assert.ok(unknownClass.classification_review_reason);
 const {identifyForm,descriptionForm,validateProductForm}=require("../src/productFormValidation");
 const formCases=[
 ["Vanilla Scented Candle","household"],["Chocolate Protein Shake","drinks"],["Peanut Butter Cookies","snacks"],["Blueberry Pancake Mix","pantry"],["Pumpkin Spice Coffee","drinks"],["Beef Flavored Dog Treats","pet"],["Chicken Noodle Soup","pantry"],["Peelable Gummy Cubes","snacks"]
 ];
 for(const [name,expected] of formCases){
   assert.equal(identifyForm(name)?.department,expected,name);
   for(const prefix of ["Example Brand","Limited Edition","Family Size","Premium"]){
     const title=prefix+" "+name+" 6 oz";
     assert.equal(identifyForm(title)?.department,expected,title);
   }
 }
 assert.equal(descriptionForm("Ingredients include gummy bears"),null);
 assert.equal(descriptionForm("Serve with peanut butter cookies"),null);
 assert.equal(descriptionForm("These are peelable gummy cubes. Enjoy!").department,"snacks");
 assert.ok(validateProductForm({name:"Vanilla Scented Candle"},"dairy",{type:"Cream"}).reason);
 const unknownCandy=catalogClassification({name:"Mystery Gift Box",retailer_description:"These are peelable gummy cubes.",department:"Snacks"},"aldi");
 assert.equal(unknownCandy.catalog_category,"snacks");assert.equal(unknownCandy.catalog_facets.type,"Candy & Chocolate");
 const {mergeCategoryProductDetails,detailIdentityMatches}=require("../src/categoryImporter");
 const mysteryListing={fields:{name:"Mystery Gift Box",price:3.29,product_url:"https://www.aldi.us/store/aldi/products/123-mystery-gift-box",catalog_category:"snacks",catalog_facets:null,classification_review_reason:"Unrecognized"},confidence:{name:"high",price:"high"},warnings:[]};
 const detail={fields:{name:"Mystery Gift Box",price:4.99,retailer_description:"These are peelable gummy cubes."},confidence:{name:"high",price:"medium",retailer_description:"high"}};
 const enriched=mergeCategoryProductDetails(mysteryListing,detail);
 assert.equal(enriched.fields.price,3.29);assert.equal(enriched.fields.catalog_facets.type,"Candy & Chocolate");
 assert.equal(detailIdentityMatches(mysteryListing.fields,{...detail.fields,name:"Another Product"}),false);
 assert.equal(mergeCategoryProductDetails(mysteryListing,{...detail,fields:{...detail.fields,name:"Another Product"}}).fields.retailer_description,undefined);
 const frozenUrl="https://www.aldi.us/store/aldi/collections/rc-frozen-foods-all";
 const examples=[
 ["Appetitos Mozzarella Cheese Sticks","Dairy","Appetizers & Snacks","Mozzarella Sticks"],
 ["Kirkwood Chicken Fries","Meat","Frozen Meat & Seafood","Chicken Fries"],
 ["Mama Cozzi's Pizza Kitchen Garlic Texas Toast - 8 count","Bakery","Frozen Bread & Toast","Texas Toast"],
 ["Specially Selected Mussels in Garlic Butter Sauce","Pantry","Frozen Meat & Seafood","Seafood"],
 ["Mama Cozzi's Pizza Kitchen 5 Cheese Texas Toast - 8 count","Dairy","Frozen Bread & Toast","Texas Toast"],
 ["Appetitos Cheddar Filled Pretzel Bites","Snacks","Appetizers & Snacks","Pretzel Bites"],
 ["85% Lean 15% Fat Ground Beef","Meat","Frozen Meat & Seafood","Beef"],
 ["Kirkwood Ground Turkey","Meat","Frozen Meat & Seafood","Turkey"],
 ["Season's Choice Gourmet Onion Ring","Produce","Appetizers & Snacks","Onion Rings"],
 ["Specially Selected Wood-fired Garlic Provola Flatbread","Produce","Frozen Bread & Toast","Flatbread"],
 ["Season's Choice Frozen Steamed Super Sweet Corn","Produce","Frozen Vegetables","Corn"],
 ["Fremont Fish Market Raw Bay Scallops","Meat","Frozen Meat & Seafood","Seafood"]
 ];
 const frozenListing=extractCategory("<title>Frozen Foods</title>",frozenUrl,[],500,{aldiCollection:reply(examples.map(([name,department],i)=>({...item(100+i,name),department})),false)});
 assert.equal(frozenListing.products.length,examples.length);
 for(const [i,[name,,type,cut]] of examples.entries()){
   const fields=frozenListing.products[i].fields;
   assert.equal(fields.catalog_category,"frozen",name);
   assert.deepEqual(fields.catalog_facets,{animal:"",type,cut},name);
   assert.equal(fields.price,3.29,name);
 }
 const mixed=extractCategory("<title>Weekly Deals</title>","https://www.aldi.us/store/aldi/collections/rc-weekly-deals-123",[],50,{aldiCollection:reply([{...item(200,"Fresh Mozzarella Cheese"),department:"Dairy"},{...item(201,"Fresh Yellow Onion"),department:"Produce"}],false)});
 assert.deepEqual(mixed.products.map(p=>p.fields.catalog_category),["dairy","produce"]);
 const records=Array.from({length:32},(_,i)=>({...item("sku-"+(i+1)),id:"store-item-"+(i+1)}));
 const allIds=records.map(row=>row.id);
 const requests=[];
 const hydrated=await fetchAldiFullCollection(async()=>({...reply(records.slice(0,20),false,allIds),__aldiContext:{shopId:"31930",postalCode:"53546",zoneId:"797"}}),url,{fetchItems:async(ids,context)=>{requests.push(ids);assert.equal(context.postalCode,"53546");return {data:{items:records.filter(row=>ids.includes(row.id))}}}});
 assert.equal(hydrated.__aldiCoverage.complete,true);
 assert.equal(hydrated.__aldiCoverage.recovered_count,12);
 assert.equal(hydrated.__aldiCoverage.missing_id_count,0);
 assert.equal(extractAldiCollection(hydrated,url,500).products.length,32);
 assert.deepEqual(requests,[allIds.slice(20)]);
 const noMapping=records.slice(0,20).map(({id,...row})=>row);
 const hydratedNoMapping=await fetchAldiFullCollection(async()=>reply(noMapping,false,allIds),url,{fetchItems:async ids=>({data:{items:records.filter(row=>ids.includes(row.id))}})});
 assert.equal(hydratedNoMapping.__aldiCoverage.complete,true);assert.equal(hydratedNoMapping.__aldiCoverage.recovered_count,12);
 assert.equal(extractAldiCollection(reply(noMapping,false,allIds),url,500).coverage.missing_id_count,null);
 const blocked=await fetchAldiFullCollection(async()=>reply(records.slice(0,20),true,allIds),url,{fetchItems:async()=>({errors:[{message:"unavailable"}]})});
 assert.equal(blocked.__aldiCoverage.complete,false);assert.equal(blocked.__aldiCoverage.missing_id_count,12);
 const openEnded=await fetchAldiFullCollection(async()=>reply(records.slice(0,20),true,allIds),url,{fetchItems:async ids=>({data:{items:records.filter(row=>ids.includes(row.id))}})});
 assert.equal(openEnded.__aldiCoverage.complete,false);assert.equal(openEnded.__aldiCoverage.recovered_count,12);
 const query=new URL(require("../src/importers/aldi").aldiItemsRequest({shopId:"31930",zoneId:"797",postalCode:"53546"},allIds.slice(20)));
 assert.equal(query.hostname,"www.aldi.us");assert.equal(query.searchParams.get("operationName"),"Items");assert.deepEqual(JSON.parse(query.searchParams.get("variables")).ids,allIds.slice(20));
 console.log("ALDI full collection coverage, bounded retries, missing IDs, duplicate diagnostics, and frozen dessert classification tests passed.");
})().catch(e=>{console.error(e);process.exitCode=1});
