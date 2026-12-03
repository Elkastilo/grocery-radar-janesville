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
 const examples=[
 ["Season's Choice Gourmet Onion Ring","Appetizers & Snacks","Onion Rings","Produce"],
 ["Appetitos Mozzarella Cheese Sticks","Appetizers & Snacks","Mozzarella Sticks","Dairy"],
 ["Simply Nature Gluten Free Broccoli Bites","Appetizers & Snacks","Broccoli Bites","Produce"],
 ["Casa Mamita Chicken & Cheddar Cheese Taquitos - 15 Count","Burritos & Mexican Foods","Taquitos","Dairy"],
 ["Simply Nature Gluten Free Sweet Potato Bites","Appetizers & Snacks","Sweet Potato Bites","Frozen Foods"],
 ["Season's Choice Eggplant Cutlets/Fries, Fries","Appetizers & Snacks","Eggplant Fries & Cutlets","Frozen Foods"]
 ];
 const appetizerUrl="https://www.aldi.us/store/aldi/collections/rc-frozen-appetizers";
 const appetizerRows=extractCategory("<title>Frozen appetizers</title>",appetizerUrl,[{id:1,name:"ALDI Janesville",city:"Janesville",state:"WI"}],50,{aldiCollection:reply(examples.map(([name,,,department],i)=>({...item("app-"+i,name),department})),false),aldiContext:{postalCode:"53546",city:"Janesville",source:"configured_janesville"}}).products;
 for(const [i,[name,type,cut]] of examples.entries()){assert.equal(appetizerRows[i].fields.catalog_category,"frozen",name);assert.deepEqual(appetizerRows[i].fields.catalog_facets,{animal:"",type,cut},name);}
 const {finishedProductClassification}=require("../src/groceryCategory");
 for(const name of ["Fresh Broccoli","Yellow Onions","Mozzarella String Cheese","Onion Ring Chips","Corn Dog Batter Mix","Fresh Strawberries","Sweet Potatoes"])assert.equal(finishedProductClassification({name}),null,name);
 assert.equal(finishedProductClassification({name:"Mozzarella Sticks",department:"Dairy"}),null);
 assert.equal(finishedProductClassification({name:"Mozzarella Sticks",department:"Frozen Foods"}).facets.cut,"Mozzarella Sticks");
 assert.equal(finishedProductClassification({name:"Hot Prepared Onion Rings",department:"Deli"}),null);
 assert.equal(inferGroceryCategory("Fresh Broccoli"),"produce");
 assert.equal(inferGroceryCategory("Mozzarella String Cheese"),"dairy");
 assert.ok(adminSource.includes("Apply reviewed corrections"));
 const serverSource=require("node:fs").readFileSync(require("node:path").join(__dirname,"../server.js"),"utf8");
 assert.match(serverSource,/classification-audit",requireAdminAccess,requireLoggedInAdminAction,requireStaffPermission\("manage"\)/);
 assert.ok(serverSource.includes("if(Number(saved?.version)>=3){reviewed++;continue;}"));
 console.log("ALDI full collection coverage, bounded retries, missing IDs, duplicate diagnostics, and frozen dessert classification tests passed.");
})().catch(e=>{console.error(e);process.exitCode=1});
