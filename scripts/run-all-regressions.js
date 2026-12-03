"use strict";
// Run every configured regression suite and preserve a failing exit code.
// Each suite gets a fresh process; a failed assertion cannot hide later failures.
const { spawnSync } = require("node:child_process");
const { scripts } = require("../package.json");
const names = scripts.test.split(/\s*&&\s*/).map(command => {
  const match = /^npm run (test:[\w-]+)$/.exec(command.trim());
  if (!match || !scripts[match[1]]) throw new Error("Unknown regression command: " + command);
  return match[1];
});
const failures=[];
for (const name of names) {
  console.log("\n=== REGRESSION START: "+name+" ===");
  const result = spawnSync(process.platform==="win32"?"npm.cmd":"npm", ["run",name], {stdio:"inherit",shell:process.platform==="win32"});
  if (result.status!==0 || result.error) failures.push(name);
  console.log("=== REGRESSION "+(result.status===0&&!result.error?"PASS":"FAIL")+": "+name+" ===");
}
console.log("\nRegression summary: "+(names.length-failures.length)+"/"+names.length+" passed.");
if(failures.length){console.error("Failed suites: "+failures.join(", "));process.exitCode=1;}
