"use strict";
const { chromium }=require("playwright");
const assert=require("node:assert/strict");
const http=require("node:http");
const fs=require("node:fs");
const path=require("node:path");
const root=path.resolve(__dirname,".."),dist=path.join(root,"public-tailwind-dist");
// Synthetic data is used only by this local browser fixture server, never by production.
const stores=[{id:1,name:"Fixture ALDI",store_type:"grocery",address:"Test address",current_price_count:2},{id:2,name:"Fixture Market",store_type:"discount",address:"Test avenue",current_price_count:0}];
const products=[{id:7,display_name:"Fixture Oranges",default_size_text:"3 lb",category:"produce",best_price:2.69,best_store_name:stores[0].name,approved_price_count:1,best_price_basis:"package",best_report_id:70,has_current_price:true}];
const reports=[{id:70,product_id:7,product_name:"Fixture Oranges",item_name:"Fixture Oranges",store_name:stores[0].name,store_id:1,category:"produce",price:2.69,price_label:"$2.69",status:"approved",size_text:"3 lb",proof_type:"store_page",source_url:"https://example.invalid/fixture"}];
const overview={eligible_stores:stores,leaderboard:{comparable_product_count:1,rankings:[{store_id:1,store_name:stores[0].name,lowest_count:1,current_price_count:2,tied_lowest_count:0}]},price_drops:[],categories:[]};
const json=(res,value)=>{res.writeHead(200,{"content-type":"application/json"});res.end(JSON.stringify(value))};
const server=http.createServer((req,res)=>{
 const url=new URL(req.url,"http://localhost"),p=url.pathname;
 if(p==="/api/stores")return json(res,{stores});
 if(p==="/api/search"||p==="/api/browse")return json(res,{products,reports,best_reports:reports});
 if(p==="/api/savings/overview")return json(res,overview);
 if(p==="/api/savings/basket"){
  let body="";req.on("data",chunk=>body+=chunk);req.on("end",()=>{
   const item=JSON.parse(body).items[0],total=2.69*item.quantity;
   const plan={stores:[stores[0]],store_ids:[1],matched_count:1,requested_count:1,estimated_total:total,matches:[{item,report:reports[0],item_price:2.69,line_total:total}]};
   json(res,{selected:plan,best_one_store:plan,best_two_stores:plan,coverage_warning:"All requested products have a current verified match in this plan."});
  });return;
 }
 if(p.startsWith("/api/"))return json(res,{loggedIn:false,owner_only_accounts:true,releases:[],service:{},known_issues:[]});
 let file=path.join(dist,p);
 if(!fs.existsSync(file)||!fs.statSync(file).isFile())file=path.join(root,"public",p);
 if(!fs.existsSync(file)||!fs.statSync(file).isFile())file=path.join(dist,"index.html");
 const mime={".html":"text/html",".js":"text/javascript",".css":"text/css",".webp":"image/webp",".png":"image/png",".svg":"image/svg+xml"}[path.extname(file)]||"application/octet-stream";
 res.writeHead(200,{"content-type":mime});fs.createReadStream(file).pipe(res);
});
(async()=>{
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
 const base="http://127.0.0.1:"+server.address().port, browser=await chromium.launch({headless:true});
 fs.mkdirSync(path.join(root,"winter-ui-screenshots"),{recursive:true});
 try{
  for(const width of [390,768,1440]){
   const page=await browser.newPage({viewport:{width,height:900}});
   const errors=[];page.on("pageerror",error=>errors.push(error.message));
   for(const route of ["/products","/savings","/stores","/my-list"]){
    await page.goto(base+route);
    await page.locator("h1").first().waitFor();
    await page.waitForTimeout(250);
    assert.equal(await page.locator(".winter-edition").count(),1);
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
    assert.ok(overflow<=3,route+" at "+width+"px overflows by "+overflow+"px");
    await page.screenshot({path:path.join(root,"winter-ui-screenshots",width+route.replaceAll("/","-")+".png"),fullPage:true});
   }
   await page.goto(base+"/stores");
   await page.getByRole("textbox",{name:"Search stores"}).fill("Fixture Market");
   await page.getByText("1 store shown",{exact:true}).waitFor();
   await page.goto(base+"/savings");
   await page.getByText("Verified price comparison snapshot",{exact:true}).waitFor();
   await page.getByRole("button",{name:"Pause snow",exact:true}).click();
   assert.equal(await page.locator(".winter-flurries.is-paused").count(),1);
   await page.goto(base+"/products");
   await page.getByRole("button",{name:"Add Fixture Oranges to My List"}).click();
   await page.goto(base+"/my-list");
   await page.getByText("$2.69",{exact:true}).first().waitFor();
   assert.deepEqual(errors,[],"Browser errors at "+width+"px");
   await page.close();
  }
  console.log("Winter UI checks passed: desktop, tablet, mobile, real component interactions with isolated fixtures.");
 }finally{await browser.close();server.close()}
})().catch(error=>{console.error(error);server.close();process.exitCode=1});
