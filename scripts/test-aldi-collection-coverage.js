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
 const babyCases=[["Little Journey Diaper Rash Ointment","Baby Health Care","Diaper Rash Care"],["Little Journey Baby Eczema Therapy Cream","Baby Health Care","Eczema Care"],["Little Journey Sensitive Baby Wipes","Diapers & Wipes","Wipes"],["Little Journey Thick & Quilted Baby Wipes Value Pack","Diapers & Wipes","Wipes"],["Little Journey Club Pack Diapers Size 4","Diapers & Wipes","Diapers"],["Little Journey Club Pack Diapers Size 6","Diapers & Wipes","Diapers"],["Little Journey Organic Apple Sweet Potato Baby Food Puree","Baby Food","Purees"],["Little Journey Organic Pear Blueberry Spinach Baby Food Puree","Baby Food","Purees"],["Little Journey Strawberry Yogurt Bites","Baby & Toddler Snacks","Yogurt Bites"],["Little Journey Little Munchers Corn Snacks","Baby & Toddler Snacks","Corn Snacks"],["Little Journey Banana Puffs","Baby & Toddler Snacks","Puffs"],["Little Journey Training Pants","Diapers & Wipes","Training Pants"],["Little Journey Gentle Baby Wash","Baby Bath & Skin Care","Baby Wash & Soap"],["Little Journey Infant Formula Powder","Infant Formula","Powder"],["Infant Formula Ready to Feed","Infant Formula","Ready To Feed"],["Infant Formula Liquid Concentrate","Infant Formula","Liquid Concentrate"],["Toddler Formula Powder","Toddler Nutrition","Powder"],["Baby Food Puree Pouches","Baby Food","Puree Pouches"],["Baby Food Jars","Baby Food","Jarred Baby Food"],["Infant Cereal","Baby Food","Baby Cereal"],["Nursery Water","Baby Drinks","Nursery Water"],["Baby Shampoo","Baby Bath & Skin Care","Shampoo"],["Baby Lotion","Baby Bath & Skin Care","Baby Moisturizers"],["Baby Bath Towels","Baby Bath Accessories","Bath Linens"],["Baby Thermometer","Baby Health Care","Thermometers"],["Baby Bottles","Feeding & Soothing","Bottles"],["Bottle Nipples","Feeding & Soothing","Bottle Accessories"],["Pacifiers","Feeding & Soothing","Pacifiers"],["Sippy Cups","Feeding & Soothing","Training Cups"],["Baby Rattles","Baby Toys","Rattles"],["Baby Teethers","Baby Toys","Teethers"],["Baby Sensory Toys","Baby Toys","Developmental Toys"],["Tummy Time Mat","Activity & Play","Play Mats & Gyms"],["Baby Activity Center","Activity & Play","Activity Centers"],["Baby Sleep Sacks","Nursery & Sleep","Swaddles & Sleep Sacks"],["Baby Stroller","Baby Gear & Safety","Strollers"],["Baby Pajamas","Baby Clothing","Sleepwear"],["Diaper Pail","Changing Accessories","Diaper Pails"],["Swim Diapers","Diapers & Wipes","Swim Diapers"],["Baby Feeding Set","Feeding & Soothing","Feeding Utensils"]];
 babyCases.push(["Little Journey Gentle Baby Wash & Shampoo","Baby Bath & Skin Care","Wash & Shampoo"],["Little Journey Boy's Training Pants - 3T/4T","Diapers & Wipes","Training Pants"],["Little Journey Girls Training Pants - 4T/5T","Diapers & Wipes","Training Pants"],["Little Journey Girl's Training Pants - 3T/4T","Diapers & Wipes","Training Pants"]);
 for(const [name,type,cut] of babyCases){const x=catalogClassification({name,collection_context:"rc-all-baby-items"},"aldi");assert.equal(x.catalog_category,"baby",name);assert.deepEqual(x.catalog_facets,{animal:"",type,cut},name);assert.equal(x.classification_review_reason,"",name);const saved=require("../src/catalogFacets").cleanCatalogFacets(x.catalog_facets,"baby");assert.equal(saved?.type,type,name);assert.equal(saved?.cut,cut,name);}
 const babyListing=extractCategory("<title>All Baby Items</title>","https://www.aldi.us/store/aldi/collections/rc-all-baby-items",[],500,{aldiCollection:reply(babyCases.map(([name],i)=>({...item(6000+i,name),department:"Baby Items"})),false)});
 assert.equal(babyListing.products.length,babyCases.length);
 for(const [i,[name,type,cut]] of babyCases.entries()){assert.equal(babyListing.products[i].fields.catalog_category,"baby",name);assert.deepEqual(babyListing.products[i].fields.catalog_facets,{animal:"",type,cut},name);}
 assert.equal(catalogClassification({name:"Baby Back Ribs",product_type:"fresh pork"},"aldi").catalog_category,"meat");
 const babyUnknown=catalogClassification({name:"Unfamiliar Item Z",collection_context:"rc-all-baby-items"},"aldi");assert.equal(babyUnknown.catalog_category,"baby");assert.equal(babyUnknown.catalog_facets,null);assert.ok(babyUnknown.classification_review_reason);
 const babyMeta=catalogClassification({name:"Assorted Item Q",product_type:"baby wipes"},"aldi");assert.equal(babyMeta.catalog_facets?.cut,"Wipes");
 const babyDesc=catalogClassification({name:"Assorted Item R",retailer_description:"This product is a diaper rash ointment."},"aldi");assert.equal(babyDesc.catalog_facets?.cut,"Diaper Rash Care");
 assert.ok(catalogClassification({name:"Little Journey Infant Formula"},"aldi").classification_review_reason);
 assert.equal(catalogClassification({name:"Little Journey Infant Formula",product_type:"infant formula powder"},"aldi").catalog_facets?.cut,"Powder");
 assert.ok(catalogClassification({name:"Little Journey Baby Shampoo",product_type:"baby wipes"},"aldi").classification_review_reason);
 assert.ok(catalogClassification({name:"Fresh Strawberries",collection_context:"rc-all-baby-items"},"aldi").classification_review_reason);
 for(const [name,department] of [["Baby Spinach","produce"],["Baby Carrots","produce"],["Adult Incontinence Underwear","health / personal care"],["Dog Shampoo","pet"],["Radiance Lemon Disinfectant Wipes","household"],["Gummy Candy Bears","snacks"]])assert.equal(catalogClassification({name},"aldi").catalog_category,department,name);

 // Sanitized retailer product identity fixtures from the complete exported 83-row batch.
 const actualPersonalCareBatch=[[{"name":"Lacura Make-up Removing Cleansing Towelettes","brand":"lacura","department":"","category":"Facial Wipes","product_type":"Facial Wipes","subcategory":"Facial Wipes","product_url":"https://www.aldi.us/store/aldi/products/20392031-lacura-facial-wipes-25-ct","retailer_description":"","collection_context":"rc-all-personal-care"},"Skin Care","Facial & Makeup Wipes",false],[{"name":"Welby Pain Reliever/Fever Reducer Tablets","brand":"welby","department":"","category":"Pain & Fever Relievers","product_type":"Pain & Fever Relievers","subcategory":"Pain & Fever Relievers","product_url":"https://www.aldi.us/store/aldi/products/18649536-welby-ibuprofen-tablets-200mg-100-ct","retailer_description":"","collection_context":"rc-all-personal-care"},"Pain & Fever Relief","Pain Relievers",false],[{"name":"Welby Extra Strength Pain Reliever and Fever Reducer for Adults","brand":"welby","department":"","category":"Pain & Fever Relievers","product_type":"Pain & Fever Relievers","subcategory":"Pain & Fever Relievers","product_url":"https://www.aldi.us/store/aldi/products/20968003-welby-500mg-extra-strength-acetaminophen-caplets-100-ct","retailer_description":"","collection_context":"rc-all-personal-care"},"Pain & Fever Relief","Pain Relievers",false],[{"name":"Old Spice 24/7 Crisp Orchard Scent Shower Fresh Body Wash","brand":"old spice","department":"","category":"Body Wash","product_type":"Body Wash","subcategory":"Body Wash","product_url":"https://www.aldi.us/store/aldi/products/29053056-old-spice-shower-bath-liquid-24-fl-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Bath & Body","Body Wash",false],[{"name":"Lacura Soothing Aloe Vera Moisturizing Hand Soap","brand":"lacura","department":"","category":"Hand Soap","product_type":"Hand Soap","subcategory":"Hand Soap","product_url":"https://www.aldi.us/store/aldi/products/20184696-source-aloe-vera-liquid-hand-soap-7-5-fl-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Bath & Body","Hand Soap",false],[{"name":"Lacura Soothing Moisture Women's 3 Blade Razors","brand":"lacura","department":"","category":"Razors","product_type":"Razors","subcategory":"Razors","product_url":"https://www.aldi.us/store/aldi/products/19930452-lacura-women-s-triple-blade-razor-4-ct","retailer_description":"","collection_context":"rc-all-personal-care"},"Shaving & Hair Removal","Razors",false],[{"name":"Lacura Clear Liquid Hand Soap Refill","brand":"lacura","department":"","category":"Hand Soap","product_type":"Hand Soap","subcategory":"Hand Soap","product_url":"https://www.aldi.us/store/aldi/products/93327119-lacura-hand-soap-refill-50-fl-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Bath & Body","Hand Soap",false],[{"name":"Lacura Vanilla Gentle Foaming Hand Soap","brand":"lacura","department":"","category":"Hand Soap","product_type":"Hand Soap","subcategory":"Hand Soap","product_url":"https://www.aldi.us/store/aldi/products/93435471-lacura-vanilla-foaming-hand-soap-875-fl-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Bath & Body","Hand Soap",false],[{"name":"Lacura Hydrating Facial Cleanser","brand":"lacura","department":"","category":"Facial Wash","product_type":"Facial Wash","subcategory":"Facial Wash","product_url":"https://www.aldi.us/store/aldi/products/55594529-lacura-hydrating-facial-cleanser-12-fl-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Skin Care","Facial Cleansers",false],[{"name":"Lacura Day Cream","brand":"lacura","department":"","category":"Facial Moisturizers","product_type":"Facial Moisturizers","subcategory":"Facial Moisturizers","product_url":"https://www.aldi.us/store/aldi/products/18648192-lacura-anti-wrinkle-q10-day-face-cream-1-7-fl-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Skin Care","Facial Moisturizers",false],[{"name":"Lacura Sparkling Lemon Gentle Foaming Hand Soap","brand":"lacura","department":"","category":"Hand Soap","product_type":"Hand Soap","subcategory":"Hand Soap","product_url":"https://www.aldi.us/store/aldi/products/101130811-lacura-foaming-soaplemon-875-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Bath & Body","Hand Soap",false],[{"name":"Lacura Clear Hand Soap","brand":"lacura","department":"","category":"Hand Soap","product_type":"Hand Soap","subcategory":"Hand Soap","product_url":"https://www.aldi.us/store/aldi/products/24109418-source-aquarium-liquid-hand-soap-7-5-fl-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Bath & Body","Hand Soap",false],[{"name":"Lacura Peppermint Gentle Foaming Hand Soap","brand":"lacura","department":"","category":"Hand Soap","product_type":"Hand Soap","subcategory":"Hand Soap","product_url":"https://www.aldi.us/store/aldi/products/93435477-lacura-peppermint-foaming-hand-soap-875-fl-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Bath & Body","Hand Soap",false],[{"name":"Lacura Eucalyptus & Spearmint Gentle Foaming Hand Soap","brand":"lacura","department":"","category":"Hand Soap","product_type":"Hand Soap","subcategory":"Hand Soap","product_url":"https://www.aldi.us/store/aldi/products/101131116-lacura-foaming-soap-eclypts-8-75-fl-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Bath & Body","Hand Soap",false],[{"name":"Lacura Champagne Celebration Gentle Foaming Hand Soap","brand":"lacura","department":"","category":"Hand Soap","product_type":"Hand Soap","subcategory":"Hand Soap","product_url":"https://www.aldi.us/store/aldi/products/101130779-lacura-foaming-soap-champ-8-75-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Bath & Body","Hand Soap",false],[{"name":"Old Spice Cedarwood Scent Shower Fresh Body Wash","brand":"old spice","department":"","category":"Body Wash","product_type":"Body Wash","subcategory":"Body Wash","product_url":"https://www.aldi.us/store/aldi/products/28419770-old-spice-cwagger-cedarwood-body-wash-24-fl-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Bath & Body","Body Wash",false],[{"name":"Lacura H20 Advance Aqua Gel","brand":"lacura","department":"","category":"Facial Moisturizers","product_type":"Facial Moisturizers","subcategory":"Facial Moisturizers","product_url":"https://www.aldi.us/store/aldi/products/48482422-lacura-h2o-cream-1-7-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Skin Care","Facial Moisturizers",false],[{"name":"Lacura Sensitive Skin Body Wash","brand":"lacura","department":"","category":"Body Wash","product_type":"Body Wash","subcategory":"Body Wash","product_url":"https://www.aldi.us/store/aldi/products/94959290-lacura-sensitive-skin-body-wash-20-fl-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Bath & Body","Body Wash",false],[{"name":"Lacura Sensitive Men's 3 Blade Razors","brand":"lacura","department":"","category":"Razors","product_type":"Razors","subcategory":"Razors","product_url":"https://www.aldi.us/store/aldi/products/20105970-lacura-men-s-triple-blade-disposable-razors-4-ct","retailer_description":"","collection_context":"rc-all-personal-care"},"Shaving & Hair Removal","Razors",false],[{"name":"Lacura Oatmeal Body Wash","brand":"lacura","department":"","category":"Body Wash","product_type":"Body Wash","subcategory":"Body Wash","product_url":"https://www.aldi.us/store/aldi/products/25320331-lacura-body-wash-18-fl-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Bath & Body","Body Wash",false],[{"name":"Lacura Eucalyptus Sage Hand Wash & Lotion Set","brand":"lacura","department":"","category":"Body Care Sets","product_type":"Body Care Sets","subcategory":"Body Care Sets","product_url":"https://www.aldi.us/store/aldi/products/34949286-lacura-eucalyptus-sage-soap-lotion-gift-33-82-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Beauty Gift Sets","Soap & Lotion Sets",false],[{"name":"Lacura Oatmeal Body Lotion","brand":"lacura","department":"","category":"Body Lotion & Creams","product_type":"Body Lotion & Creams","subcategory":"Body Lotion & Creams","product_url":"https://www.aldi.us/store/aldi/products/25320145-lacura-body-lotion-18-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Bath & Body","Body Moisturizers",false],[{"name":"Lacura Bergamot Orange Soap & Lotion Set","brand":"lacura","department":"","category":"Body Care Sets","product_type":"Body Care Sets","subcategory":"Body Care Sets","product_url":"https://www.aldi.us/store/aldi/products/34949417-lacura-soap-lotion-gift-bergamot-orange-33-82-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Beauty Gift Sets","Soap & Lotion Sets",false],[{"name":"Lacura Night Cream","brand":"lacura","department":"","category":"Facial Night Creams","product_type":"Facial Night Creams","subcategory":"Facial Night Creams","product_url":"https://www.aldi.us/store/aldi/products/18648512-lacura-anti-wrinkle-q10-night-cream-all-skin-types-1-7-fl-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Skin Care","Facial Moisturizers",false],[{"name":"Crest Alcohol Free Multi-Protection Clean Mint Oral Rinse","brand":"crest","department":"","category":"Oral Wash & Mouthwash","product_type":"Oral Wash & Mouthwash","subcategory":"Oral Wash & Mouthwash","product_url":"https://www.aldi.us/store/aldi/products/16852272-crest-outlast-anticavity-fluroide-mouthwash-long-lasting-mint-contains-cpc-33-8-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Oral Care","Mouthwash",false],[{"name":"Lacura Nourishing Deep Moisturizing Body Wash","brand":"lacura","department":"","category":"Body Wash","product_type":"Body Wash","subcategory":"Body Wash","product_url":"https://www.aldi.us/store/aldi/products/94959373-lacura-deep-moisturizing-body-wash-20-fl-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Bath & Body","Body Wash",false],[{"name":"Old Spice Shower Fresh Deodorant","brand":"secret","department":"","category":"Deodorants and Antiperspirants","product_type":"Deodorants and Antiperspirants","subcategory":"Deodorants and Antiperspirants","product_url":"https://www.aldi.us/store/aldi/products/35001-secret-invisible-solid-antiperspirant-and-deodorant-shower-fresh-2-6-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Deodorant","",true],[{"name":"Lacura They're Brilliant Mascara","brand":"lacura","department":"","category":"Mascara","product_type":"Mascara","subcategory":"Mascara","product_url":"https://www.aldi.us/store/aldi/products/25929811-lacura-they-re-brilliant-mascara-each","retailer_description":"","collection_context":"rc-all-personal-care"},"Cosmetics","Eye Makeup",false],[{"name":"Lacura They're Brilliant Waterproof Mascara","brand":"lacura","department":"","category":"Mascara","product_type":"Mascara","subcategory":"Mascara","product_url":"https://www.aldi.us/store/aldi/products/25929843-lacura-they-re-brilliant-waterproof-mascara-each","retailer_description":"","collection_context":"rc-all-personal-care"},"Cosmetics","Eye Makeup",false],[{"name":"Lacura Skincare, Moisturizer","brand":"lacura","department":"","category":"Facial Moisturizers","product_type":"Facial Moisturizers","subcategory":"Facial Moisturizers","product_url":"https://www.aldi.us/store/aldi/products/61509172-watermelon-hydrating-gel-moisturizer","retailer_description":"","collection_context":"rc-all-personal-care"},"Skin Care","Facial Moisturizers",false],[{"name":"Lacura Vanilla Spice Soap & Hand Lotion Set","brand":"lacura","department":"","category":"Hand Care Sets","product_type":"Hand Care Sets","subcategory":"Hand Care Sets","product_url":"https://www.aldi.us/store/aldi/products/143824145-lacura-vanilla-spice-soap-lotion-gift-set-33-82-fl-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Beauty Gift Sets","Soap & Lotion Sets",false],[{"name":"Lacura Moisturizing Cream Beauty Bar, Original Fragrance","brand":"lacura","department":"","category":"Bar Soaps","product_type":"Bar Soaps","subcategory":"Bar Soaps","product_url":"https://www.aldi.us/store/aldi/products/92579245-lacura-deep-moisturizing-beauty-bar-4-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Bath & Body","Bar Soap",false],[{"name":"Lacura Extra Fresh Spiced Confidence Body Wash","brand":"lacura","department":"","category":"Body Wash","product_type":"Body Wash","subcategory":"Body Wash","product_url":"https://www.aldi.us/store/aldi/products/136953486-lacura-body-wash-pump-30-fl-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Bath & Body","Body Wash",false],[{"name":"Lacura Skincare, Face Scrub","brand":"lacura","department":"","category":"Facial Exfoliants","product_type":"Facial Exfoliants","subcategory":"Facial Exfoliants","product_url":"https://www.aldi.us/store/aldi/products/61508740-papaya-enzyme-face-scrub","retailer_description":"","collection_context":"rc-all-personal-care"},"Skin Care","Facial Scrubs",false],[{"name":"Elevation Creatine, Unflavored","brand":"elevation","department":"","category":"Muscle Builders","product_type":"Muscle Builders","subcategory":"Muscle Builders","product_url":"https://www.aldi.us/store/aldi/products/128558928-elevation-creatine-unflavored-1058-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Sports Nutrition","Performance Supplements",false],[{"name":"Lacura Vitamin C Facial Serum","brand":"lacura","department":"","category":"Facial Serums","product_type":"Facial Serums","subcategory":"Facial Serums","product_url":"https://www.aldi.us/store/aldi/products/32544058-lacura-vitamin-c-super-booster-serum-1-fl-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Skin Care","Serums",false],[{"name":"Lacura Collagen Facial Serum","brand":"lacura","department":"","category":"Facial Serums","product_type":"Facial Serums","subcategory":"Facial Serums","product_url":"https://www.aldi.us/store/aldi/products/32563216-aldi-lacura-collagen-super-booster-serum-1-fl-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Skin Care","Serums",false],[{"name":"Lacura Hyaluronic Acid Facial Serum","brand":"lacura","department":"","category":"Facial Serums","product_type":"Facial Serums","subcategory":"Facial Serums","product_url":"https://www.aldi.us/store/aldi/products/32563230-lacura-super-booster-hyaluronic-acid-serum-30-ml","retailer_description":"","collection_context":"rc-all-personal-care"},"Skin Care","Serums",false],[{"name":"Lacura Naturals Eye Palette, Intense Eye","brand":"lacura","department":"","category":"Eyeshadow","product_type":"Eyeshadow","subcategory":"Eyeshadow","product_url":"https://www.aldi.us/store/aldi/products/25929810-lacura-naturals-intense-eye-shadow-palette-each","retailer_description":"","collection_context":"rc-all-personal-care"},"Cosmetics","Eye Makeup",false],[{"name":"Lacura Apple Gentle Foaming Hand Soap","brand":"lacura","department":"","category":"Hand Soap","product_type":"Hand Soap","subcategory":"Hand Soap","product_url":"https://www.aldi.us/store/aldi/products/93435567-lacura-apple-foaming-hand-soap-875-fl-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Bath & Body","Hand Soap",false],[{"name":"Lacura Fragrance Free Hypo-Allergenic Moisturizing Beauty Bar","brand":"lacura","department":"","category":"Bar Soaps","product_type":"Bar Soaps","subcategory":"Bar Soaps","product_url":"https://www.aldi.us/store/aldi/products/92579522-lacura-sensitive-skin-beauty-bar-4-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Bath & Body","Bar Soap",false],[{"name":"Puraqua White Peach Clear Whey Protein Drink Mix Sticks - 6 Count","brand":"puraqua","department":"","category":"Protein Powders and Supplements","product_type":"Protein Powders and Supplements","subcategory":"Protein Powders and Supplements","product_url":"https://www.aldi.us/store/aldi/products/136953531-puraqua-white-peach-clear-whey-protein-drink-mix-sticks-6-ct","retailer_description":"","collection_context":"rc-all-personal-care"},"Sports Nutrition","Protein Drink Mixes",false],[{"name":"Lacura Skincare, Under Eye Cream","brand":"lacura","department":"","category":"Eye Creams","product_type":"Eye Creams","subcategory":"Eye Creams","product_url":"https://www.aldi.us/store/aldi/products/61508882-avocado-overnight-undereye-cream","retailer_description":"","collection_context":"rc-all-personal-care"},"Skin Care","Eye Creams",false],[{"name":"Lacura Naturals Smokey Eyeshadow Palette","brand":"lacura","department":"","category":"Eyeshadow","product_type":"Eyeshadow","subcategory":"Eyeshadow","product_url":"https://www.aldi.us/store/aldi/products/25929797-lacura-naturals-smoke-eye-shadow-palette-each","retailer_description":"","collection_context":"rc-all-personal-care"},"Cosmetics","Eye Makeup",false],[{"name":"Lacura Naturals Eyeshadow Palette 2","brand":"lacura","department":"","category":"Eyeshadow","product_type":"Eyeshadow","subcategory":"Eyeshadow","product_url":"https://www.aldi.us/store/aldi/products/25929775-lacura-naturals-2-eye-shadow-palette-each","retailer_description":"","collection_context":"rc-all-personal-care"},"Cosmetics","Eye Makeup",false],[{"name":"Lacura Medium Brown Microblade Effect Pen","brand":"lacura","department":"","category":"Eyebrow Makeup","product_type":"Eyebrow Makeup","subcategory":"Eyebrow Makeup","product_url":"https://www.aldi.us/store/aldi/products/34107175-lacura-brow-pen-m-each","retailer_description":"","collection_context":"rc-all-personal-care"},"Cosmetics","Eye Makeup",false],[{"name":"Lacura Naturals Eyeshadow Palette 3","brand":"lacura","department":"","category":"Eyeshadow","product_type":"Eyeshadow","subcategory":"Eyeshadow","product_url":"https://www.aldi.us/store/aldi/products/35719604-lacura-naturals-3-eye-shadow-palette-1-each","retailer_description":"","collection_context":"rc-all-personal-care"},"Cosmetics","Eye Makeup",false],[{"name":"Serra Ivory Premium Hair Set","brand":"serra","department":"","category":"Haircare Sets","product_type":"Haircare Sets","subcategory":"Haircare Sets","product_url":"https://www.aldi.us/store/aldi/products/143826271-serra-premium-hair-set-ivory-1-each","retailer_description":"","collection_context":"rc-all-personal-care"},"Beauty Gift Sets","Hair Care Sets",false],[{"name":"Lacura Dark Brown Microblade Effect Pen","brand":"lacura","department":"","category":"Eyebrow Makeup","product_type":"Eyebrow Makeup","subcategory":"Eyebrow Makeup","product_url":"https://www.aldi.us/store/aldi/products/34107024-lacura-dark-brow-pencil-1-each","retailer_description":"","collection_context":"rc-all-personal-care"},"Cosmetics","Eye Makeup",false],[{"name":"Lacura Clear Brow Gel","brand":"lacura","department":"","category":"Eyebrow Makeup","product_type":"Eyebrow Makeup","subcategory":"Eyebrow Makeup","product_url":"https://www.aldi.us/store/aldi/products/34106871-lacura-brow-gel-1-2-ml","retailer_description":"","collection_context":"rc-all-personal-care"},"Cosmetics","Eye Makeup",false],[{"name":"Lacura Laboring Hands Hand Cream","brand":"lacura","department":"","category":"Hand Cream","product_type":"Hand Cream","subcategory":"Hand Cream","product_url":"https://www.aldi.us/store/aldi/products/61509111-laboring-hands-hand-cream","retailer_description":"","collection_context":"rc-all-personal-care"},"Bath & Body","Hand & Foot Care",false],[{"name":"Burt's Bees Beeswax Bounty Gift Set","brand":"burt's bees","department":"","category":"Lip Balm & Lip Treatment","product_type":"Lip Balm & Lip Treatment","subcategory":"Lip Balm & Lip Treatment","product_url":"https://www.aldi.us/store/aldi/products/122592374-burt-s-bees-beeswax-bounty-lip-balm-gift-set-peppermint-flavor-lip-balm-tubes","retailer_description":"","collection_context":"rc-all-personal-care"},"Skin Care","Lip Care",false],[{"name":"Burt's Bees Holiday Minis","brand":"burt's bees","department":"","category":"Lip Balm & Lip Treatment","product_type":"Lip Balm & Lip Treatment","subcategory":"Lip Balm & Lip Treatment","product_url":"https://www.aldi.us/store/aldi/products/122592368-burt-s-bees-holiday-minis-lip-balm-gift-set-natural-origin-lip-care-beeswax-and-rose","retailer_description":"","collection_context":"rc-all-personal-care"},"Skin Care","Lip Care",false],[{"name":"Old Spice Pure Sport Deodorant","brand":"old spice","department":"","category":"Deodorants and Antiperspirants","product_type":"Deodorants and Antiperspirants","subcategory":"Deodorants and Antiperspirants","product_url":"https://www.aldi.us/store/aldi/products/88338-old-spice-high-endurance-pure-sport-scent-deodorant-for-men-3-25-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Deodorant","",true],[{"name":"Elevation Gluten Free Chocolate Whey Protein Blend","brand":"elevation","department":"","category":"Protein Powders and Supplements","product_type":"Protein Powders and Supplements","subcategory":"Protein Powders and Supplements","product_url":"https://www.aldi.us/store/aldi/products/133421096-elevation-chocolate-protein-powder-2-lb","retailer_description":"","collection_context":"rc-all-personal-care"},"Sports Nutrition","Protein Powder",false],[{"name":"Old Spice Powder Fresh Deodorant","brand":"secret","department":"","category":"Deodorants and Antiperspirants","product_type":"Deodorants and Antiperspirants","subcategory":"Deodorants and Antiperspirants","product_url":"https://www.aldi.us/store/aldi/products/16848391-secret-invisible-solid-powder-fresh-antiperspirant-deodorant-2-6-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Deodorant","",true],[{"name":"Elevation Clear Whey Protein, Watermelon","brand":"elevation","department":"","category":"Protein Powders and Supplements","product_type":"Protein Powders and Supplements","subcategory":"Protein Powders and Supplements","product_url":"https://www.aldi.us/store/aldi/products/128645915-elevation-clear-whey-protein-watermelon-1488-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Sports Nutrition","Protein Powder",false],[{"name":"Welby Children's Gummy Vitamins - Berry, Orange & Pineapple Flavors","brand":"welby","department":"","category":"Children's Supplements & Vitamins","product_type":"Children's Supplements & Vitamins","subcategory":"Children's Supplements & Vitamins","product_url":"https://www.aldi.us/store/aldi/products/20114970-welby-children-s-berry-orange-pineapple-flavors-gummy-vitamins-190-ct","retailer_description":"","collection_context":"rc-all-personal-care"},"Vitamins & Supplements","Children's Vitamins",false],[{"name":"Elevation Gluten Free Vanilla Whey Protein Blend","brand":"elevation","department":"","category":"Protein Powders and Supplements","product_type":"Protein Powders and Supplements","subcategory":"Protein Powders and Supplements","product_url":"https://www.aldi.us/store/aldi/products/133421074-elevation-protein-powder-vanilla-2-lb","retailer_description":"","collection_context":"rc-all-personal-care"},"Sports Nutrition","Protein Powder",false],[{"name":"Old Spice High Endurance Pure Sport Anti-Perspirant & Deodorant","brand":"old spice","department":"","category":"Deodorants and Antiperspirants","product_type":"Deodorants and Antiperspirants","subcategory":"Deodorants and Antiperspirants","product_url":"https://www.aldi.us/store/aldi/products/36053-old-spice-anti-perspirant-deodorant-for-men-pure-sport-scent-3-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Deodorant","",true],[{"name":"Head & Shoulders Tea Tree Oil 2 in 1 Shampoo & Conditioner","brand":"head & shoulders","department":"","category":"2 in 1 Shampoo and Conditioner","product_type":"2 in 1 Shampoo and Conditioner","subcategory":"2 in 1 Shampoo and Conditioner","product_url":"https://www.aldi.us/store/aldi/products/28283132-head-shoulders-2-in-1-tea-tree-oil-hair-shampoo-12-5-fl-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Hair Care","Shampoo & Conditioner",false],[{"name":"Pantene Moisture Renewal Conditioner","brand":"pantene","department":"","category":"Hair Conditioners","product_type":"Hair Conditioners","subcategory":"Hair Conditioners","product_url":"https://www.aldi.us/store/aldi/products/25324258-pantene-daily-moisture-renewal-conditioner-10-4-oz-308-ml-10-4-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Hair Care","Conditioner",false],[{"name":"Merry Moments Elf Holiday Headband - S","brand":"merry moments","department":"","category":"Head Bands","product_type":"Head Bands","subcategory":"Head Bands","product_url":"https://www.aldi.us/store/aldi/products/90301913-merry-moments-holiday-headband-elf-s-1-each","retailer_description":"","collection_context":"rc-all-personal-care"},"Hair Accessories","Hair Accessories",false],[{"name":"Merry Moments Santa Holiday Headband - L","brand":"merry moments","department":"","category":"Head Bands","product_type":"Head Bands","subcategory":"Head Bands","product_url":"https://www.aldi.us/store/aldi/products/90301891-merry-moments-holiday-headband-santa-l-1-each","retailer_description":"","collection_context":"rc-all-personal-care"},"Hair Accessories","Hair Accessories",false],[{"name":"Merry Moments Antlers Holiday Headband - M","brand":"merry moments","department":"","category":"Head Bands","product_type":"Head Bands","subcategory":"Head Bands","product_url":"https://www.aldi.us/store/aldi/products/90302136-merry-moments-holiday-headband-reindeer-m-1-each","retailer_description":"","collection_context":"rc-all-personal-care"},"Hair Accessories","Hair Accessories",false],[{"name":"Merry Moments Santa Holiday Headband - M","brand":"merry moments","department":"","category":"Head Bands","product_type":"Head Bands","subcategory":"Head Bands","product_url":"https://www.aldi.us/store/aldi/products/90301728-merry-moments-holiday-headband-santa-m-1-each","retailer_description":"","collection_context":"rc-all-personal-care"},"Hair Accessories","Hair Accessories",false],[{"name":"Merry Moments Elf Holiday Headband - M","brand":"merry moments","department":"","category":"Head Bands","product_type":"Head Bands","subcategory":"Head Bands","product_url":"https://www.aldi.us/store/aldi/products/90301967-merry-moments-holiday-headband-elf-medium-1-each","retailer_description":"","collection_context":"rc-all-personal-care"},"Hair Accessories","Hair Accessories",false],[{"name":"Merry Moments Reindeer Holiday Headband - L","brand":"merry moments","department":"","category":"Head Bands","product_type":"Head Bands","subcategory":"Head Bands","product_url":"https://www.aldi.us/store/aldi/products/90302029-merry-moments-holiday-headband-antlers-l-1-each","retailer_description":"","collection_context":"rc-all-personal-care"},"Hair Accessories","Hair Accessories",false],[{"name":"Merry Moments Antlers Holiday Headband - S","brand":"merry moments","department":"","category":"Head Bands","product_type":"Head Bands","subcategory":"Head Bands","product_url":"https://www.aldi.us/store/aldi/products/90302030-merry-moments-holiday-headband-reindeer-s-1-each","retailer_description":"","collection_context":"rc-all-personal-care"},"Hair Accessories","Hair Accessories",false],[{"name":"Merry Moments Reindeer Holiday Headband - M","brand":"merry moments","department":"","category":"Head Bands","product_type":"Head Bands","subcategory":"Head Bands","product_url":"https://www.aldi.us/store/aldi/products/90301652-merry-moments-holiday-headband-antlers-m-1-each","retailer_description":"","collection_context":"rc-all-personal-care"},"Hair Accessories","Hair Accessories",false],[{"name":"Merry Moments Santa Holiday Headband - S","brand":"merry moments","department":"","category":"Head Bands","product_type":"Head Bands","subcategory":"Head Bands","product_url":"https://www.aldi.us/store/aldi/products/90301632-merry-moments-holiday-headband-santa-s-1-each","retailer_description":"","collection_context":"rc-all-personal-care"},"Hair Accessories","Hair Accessories",false],[{"name":"Old Spice Holiday Gift Set","brand":"old spice","department":"","category":"Body Care","product_type":"Body Care","subcategory":"Body Care","product_url":"https://www.aldi.us/store/aldi/products/123226786-old-spice-gift-set","retailer_description":"","collection_context":"rc-all-personal-care"},"Beauty Gift Sets","Body Care Sets",false],[{"name":"Herbal Essences Tea Tree Conditioner","brand":"herbal essences","department":"","category":"Hair Conditioners","product_type":"Hair Conditioners","subcategory":"Hair Conditioners","product_url":"https://www.aldi.us/store/aldi/products/23140444-herbal-essences-clarifying-tea-tree-conditioner-13-5-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Hair Care","Conditioner",false],[{"name":"Herbal Essences Chamomile Conditioner","brand":"herbal essences","department":"","category":"Hair Conditioners","product_type":"Hair Conditioners","subcategory":"Hair Conditioners","product_url":"https://www.aldi.us/store/aldi/products/20971604-herbal-essences-chamomile-shine-conditioner-13-5-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Hair Care","Conditioner",false],[{"name":"Head & Shoulders 2 in 1 Dry Scalp Care","brand":"head & shoulders","department":"","category":"2 in 1 Shampoo and Conditioner","product_type":"2 in 1 Shampoo and Conditioner","subcategory":"2 in 1 Shampoo and Conditioner","product_url":"https://www.aldi.us/store/aldi/products/27893751-head-shoulders-dry-scalp-care-anti-dandruff-2-in-1-shampoo-conditioner-12-75-fl-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Hair Care","Shampoo & Conditioner",false],[{"name":"Lacura Hand Cream Gift Set","brand":"lacura","department":"","category":"Hand Cream","product_type":"Hand Cream","subcategory":"Hand Cream","product_url":"https://www.aldi.us/store/aldi/products/25929944-my-beauty-spot-7-piece-hand-cream-set-each","retailer_description":"","collection_context":"rc-all-personal-care"},"Beauty Gift Sets","Hand Care Sets",true],[{"name":"Head & Shoulders Classic Clean Shampoo","brand":"head & shoulders","department":"","category":"Shampoo","product_type":"Shampoo","subcategory":"Shampoo","product_url":"https://www.aldi.us/store/aldi/products/28283383-head-shoulders-classic-clean-daily-shampoo-12-5-fl-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Hair Care","Shampoo",false],[{"name":"Herbal Essences Rose Hips Shampoo","brand":"herbal essences","department":"","category":"Hair Conditioners","product_type":"Hair Conditioners","subcategory":"Hair Conditioners","product_url":"https://www.aldi.us/store/aldi/products/20984876-herbal-essences-rose-hips-smooth-conditioner-13-5-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Hair Care","Shampoo",true],[{"name":"Herbal Essences Tea Tree Shampoo","brand":"herbal essences","department":"","category":"Shampoo","product_type":"Shampoo","subcategory":"Shampoo","product_url":"https://www.aldi.us/store/aldi/products/23140454-herbal-essences-clarifying-tea-tree-shampoo-400-0-ml","retailer_description":"","collection_context":"rc-all-personal-care"},"Hair Care","Shampoo",false],[{"name":"Herbal Essences Chamomile Shampoo","brand":"herbal essences","department":"","category":"Shampoo","product_type":"Shampoo","subcategory":"Shampoo","product_url":"https://www.aldi.us/store/aldi/products/20969616-herbal-essences-chamomile-shine-shampoo-13-5-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Hair Care","Shampoo",false],[{"name":"Pantene Pro-V 2 in 1 Classic Clean","brand":"pantene","department":"","category":"2 in 1 Shampoo and Conditioner","product_type":"2 in 1 Shampoo and Conditioner","subcategory":"2 in 1 Shampoo and Conditioner","product_url":"https://www.aldi.us/store/aldi/products/25324336-pantene-classic-clean-2-n-1-in-shampoo-conditioner-12-fl-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Hair Care","Shampoo & Conditioner",false],[{"name":"Herbal Essences Rose Hips Conditioner","brand":"herbal essences","department":"","category":"Shampoo","product_type":"Shampoo","subcategory":"Shampoo","product_url":"https://www.aldi.us/store/aldi/products/20855541-herbal-essences-rose-hips-smooth-shampoo-13-5-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Hair Care","Conditioner",true],[{"name":"Pantene Moisture Renewal Shampoo","brand":"pantene","department":"","category":"Hair Conditioners","product_type":"Hair Conditioners","subcategory":"Hair Conditioners","product_url":"https://www.aldi.us/store/aldi/products/16697983-pantene-pro-v-sheer-volume-conditioner-12-6-fl-oz","retailer_description":"","collection_context":"rc-all-personal-care"},"Hair Care","Shampoo",true]];
 for(const [fields,type,cut,hold] of actualPersonalCareBatch){const x=catalogClassification(fields,'aldi');assert.equal(x.catalog_category,'health / personal care',fields.name);assert.deepEqual(x.catalog_facets,{animal:'',type,cut},fields.name);assert.equal(!!x.classification_review_reason,hold,fields.name);const saved=require('../src/catalogFacets').cleanCatalogFacets(x.catalog_facets,x.catalog_category);assert.equal(saved?.type,type,fields.name);assert.equal(saved?.cut,cut,fields.name);}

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
