"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {EventEmitter} = require("node:events");
const source = fs.readFileSync(path.join(__dirname,"../server.js"),"utf8");
const start=source.indexOf("function ownerBulkImportActive("),end=source.indexOf("const adminV2RoleGuard",start);
assert.ok(start>=0&&end>start);
const policy=new Function("isSuperAdminAccount","categoryUrlHint", "const productUrlImportAttempts=new Map(),categoryUrlImportAttempts=new Map(),productImagePreviewAttempts=new Map();const PRODUCT_URL_IMPORT_WINDOW_MS=900000,PRODUCT_URL_IMPORT_LIMIT=10,CATEGORY_URL_IMPORT_LIMIT=4,PRODUCT_IMAGE_PREVIEW_LIMIT=75;"+source.slice(start,end)+";return {ownerBulkImportActive,limitProductUrlImports,limitCategoryUrlImports,limitProductImagePreviews,boundOwnerUrlAnalysis};")(user=>user?.id===1&&user.is_super_admin===1,()=>"category");
const owner={adminUser:{id:1,is_super_admin:1},adminAccessViaPin:false};
const staff={adminUser:{id:2,is_super_admin:0},adminAccessViaPin:false};
const pin={...owner,adminAccessViaPin:true};
function invoke(fn,request){let next=false;const res=new EventEmitter();res.statusCode=200;res.setHeader=()=>{};res.status=n=>{res.statusCode=n;return res};res.json=body=>{res.body=body;return res};fn(request,res,()=>{next=true});return {next,res};}
for(const fn of [policy.limitProductUrlImports,policy.limitCategoryUrlImports,policy.limitProductImagePreviews]){
 for(let i=0;i<1000;i++)assert.equal(invoke(fn,owner).next,true);
}
for(const [fn,cap] of [[policy.limitProductUrlImports,10],[policy.limitCategoryUrlImports,4],[policy.limitProductImagePreviews,75]]){
 for(let i=0;i<cap;i++)assert.equal(invoke(fn,staff).next,true);
 assert.equal(invoke(fn,staff).res.statusCode,429);
 for(let i=0;i<cap;i++)assert.equal(invoke(fn,pin).next,true);
 assert.equal(invoke(fn,pin).res.statusCode,429);
}
assert.equal(policy.ownerBulkImportActive({}),false);
assert.equal(policy.ownerBulkImportActive(pin),false);
const first={...owner},second={...owner};
const result=invoke(policy.boundOwnerUrlAnalysis,first);
assert.equal(result.next,true);
assert.equal(invoke(policy.boundOwnerUrlAnalysis,second).res.statusCode,409);
first.releaseOwnerUrlAnalysis();result.res.emit("finish");
assert.equal(invoke(policy.boundOwnerUrlAnalysis,second).next,true);
second.releaseOwnerUrlAnalysis();
assert.match(source,/requireLoggedInAdminAction, requireStaffPermission\("manage"\), limitUrlImportAnalysis, boundOwnerUrlAnalysis/);
assert.match(source,/finally \{ request\.releaseOwnerUrlAnalysis\?\.\(\); \}/);
console.log("Owner import quotas: 3000 sequential requests allowed; staff and PIN quotas retained; concurrency guard releases correctly.");
