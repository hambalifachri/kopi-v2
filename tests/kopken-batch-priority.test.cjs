const fs=require('fs'),vm=require('vm'),assert=require('assert');
const source=fs.readFileSync(require('path').join(__dirname,'../script.js'),'utf8');
const start=source.indexOf('function buildKopkenOrderBatches(items) {');
const end=source.indexOf('function buildWhatsappMessage(',start);
const ctx={kopkenMinimumEnabled:false,kopkenMinimumOfficialTotal:50000,kopkenMax3ItemsEnabled:false};
vm.createContext(ctx);vm.runInContext(source.slice(start,end),ctx);
function check(prices,wanted){
 const items=prices.map((batchPrice,id)=>({batchPrice,id}));const t=Date.now();
 const batches=ctx.buildKopkenOrderBatches(items),sums=Array.from(batches,b=>b.reduce((s,x)=>s+x.batchPrice,0));
 assert.deepStrictEqual(Array.from(batches.flat(),x=>x.id).sort((a,b)=>a-b),items.map(x=>x.id));
 assert(sums.every(s=>s>0&&s<=78000));if(wanted)assert.deepStrictEqual(sums,wanted);
 console.log(JSON.stringify({prices,sums,ms:Date.now()-t}));return sums;
}
check([38000,36000,32000,31000,25000],[70000,56000,36000]);
assert(check([33000,31000,27000,25000]).every(total=>total>=50000&&total<=60000));
check([38000,34000,32000,31000],[70000,65000]);
check([25000,25000,20000],[70000]);
check([38000,30000,25000],[55000,38000]);
check([35000,34500],[69500]);check([39000,39000],[78000]);
check([22000,19000,12000,12000],[65000]);
check([25000,25000,15000],[65000]);
check(Array(28).fill(19000),Array(7).fill(76000));
ctx.kopkenMax3ItemsEnabled=true;check([10000,10000,10000,10000,10000,10000,10000],[70000]);
check([22000,19000,12000,12000],[65000]);
ctx.kopkenMinimumEnabled=true;check([22000,19000,12000,12000],[65000]);
ctx.kopkenMinimumEnabled=true;ctx.kopkenMax3ItemsEnabled=false;check([38000,32000,31000,25000],[70000,56000]);
ctx.kopkenMinimumEnabled=false;
// Compare bounded searches against all partitions of small carts.
function score(s){return [s.filter(x=>x>=70000).length,s.filter(x=>x>=50000&&x<70000).length,s.filter(x=>x>=50000&&x<=60000).length,-s.filter(x=>x<50000).length,-s.filter(x=>x>=70000).reduce((a,b)=>a+b,0),-s.filter(x=>x>=50000&&x<70000).reduce((a,b)=>a+b,0)];}
function greater(a,b){for(let i=0;i<a.length;i++){if(a[i]!==b[i])return a[i]>b[i];}return false;}
function oracle(p){
 const total=p.reduce((a,b)=>a+b,0);
 if(total<=78000)return score([total]);
 let best=null;
 function assign(i,b){
  if(i===p.length){const s=score(b);if(!best||greater(s,best))best=s;return;}
  const seen=new Set();
  for(let j=0;j<b.length;j++){
   if(seen.has(b[j])||b[j]+p[i]>78000)continue;
   seen.add(b[j]);b[j]+=p[i];assign(i+1,b);b[j]-=p[i];
  }
  b.push(p[i]);assign(i+1,b);b.pop();
 }
 assign(0,[]);return best;
}
let seed=37;for(let k=0;k<30;k++){const p=Array.from({length:7},()=>{seed=(seed*16807)%2147483647;return (10+seed%71)*500;});const got=ctx.buildKopkenOrderBatches(p.map(batchPrice=>({batchPrice}))).map(b=>b.reduce((s,i)=>s+i.batchPrice,0));assert.deepStrictEqual(score(Array.from(got)),oracle(p),JSON.stringify({p,got}));}
console.log('30 small-cart exhaustive comparisons passed');
