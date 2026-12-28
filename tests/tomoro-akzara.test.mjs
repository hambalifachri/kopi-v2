import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import handler from '../api/tomoro.js';
import { tomoroProducts } from '../server/akzara-tomoro.js';
const product = {name:'TOMORO Aren Latte',product_code:'AREN',small_price:21000,categories:['Coffee'],is_small_available:true,image_url:'https://example.test/aren.png'};
let emptyStock = false;
const master = [product, {...product,name:'Other outlet only',product_code:'OTHER'},
  {...product,name:'Matcha Frappe',product_code:'FRAPPE'}, {...product,name:'No Small',product_code:'REG',is_small_available:false},
  {...product,name:'Sold',product_code:'SOLD'}, {...product,name:'Master S.O.E Latte',product_code:'SOE'},
  {...product,name:'Matcha',product_code:'NO_PRICE'}];
const stock = ['AREN','FRAPPE','REG','SOLD','SOE','NO_PRICE'].map(product_code=>({product_code,small_price:product_code==='NO_PRICE'?null:21000,is_sold_out:product_code==='SOLD'}));
assert.deepEqual(tomoroProducts(master,stock).map(p=>p.product_code),['AREN']);
assert.equal(tomoroProducts([product],[],true)[0].name,'TOMORO Aren Latte');
assert.equal(tomoroProducts([product],[]).length,0);
assert.equal(tomoroProducts([{...product,is_small_available:false}],[],true).length,0);
let requests=[];
globalThis.fetch=async input=>{
 const url=new URL(input); requests.push(url);
 assert.equal(url.host,'db.akzara.id');
 if(url.pathname.endsWith('/outlets')) return {ok:true,json:async()=>url.searchParams.has('code')
  ? [{code:'BKS',name:'Bekasi',address:'Bekasi'}]
  : [{code:'FRESH',name:'Fresh',is_open:true,last_sync_at:new Date().toISOString()},
     {code:'OLD',name:'Old',is_open:true,last_sync_at:'2020-01-01T00:00:00Z'},
     {code:'AIRPORT',name:'Bandara'}]};
 if(url.pathname.endsWith('/menu_items')) return {ok:true,json:async()=>master};
 if(url.pathname.endsWith('/store_menus')) return {ok:true,json:async()=>emptyStock?[]:stock};
 throw Error('Unexpected request');
};
async function run(query){const res={setHeader(){},status(code){this.code=code;return this;},json(body){this.body=body;return this;}};await handler({method:'GET',url:'/api/tomoro?'+query,headers:{}},res);return res;}
let result=await run('action=tomoro-outlets&keyword=bekasi');
assert.equal(result.code,200);assert.equal(result.body.source,'tomoro-akzara');
assert.deepEqual(result.body.outlets.map(o=>o.isOpen),[true,null]);
result=await run('action=tomoro-menu&outletCode=BKS');assert.equal(result.code,200);
assert.equal(result.body.sharedCatalog,false);assert.deepEqual(result.body.menu.map(p=>p.name),['TOMORO Aren Latte']);
assert(requests.some(u=>u.searchParams.get('store_code')==='eq.BKS'));
const source=fs.readFileSync('assets/js/api.js','utf8');
const context={Map,Set,Number,Array,String,Boolean,Object,RegExp,
 firstNumber:(...args)=>args.map(Number).find(n=>n>0)||0,
 normalizeApiText:s=>String(s).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''),
 cacheOriginalLiveBrandMenus(){},originalLiveBrandMenus:{tomoro:[{id:'aren',name:'TOMORO Aren Latte',price:15000,oldPrice:21000}]},
 BRANDS_DATA:[{id:'tomoro',defaultOptions:[{key:'cupSize',options:[{value:'Small'},{value:'Regular'}]}]}]};
vm.createContext(context);
for(const name of ['normalizedLiveName','tomoroUiMenuGroup','collectTomoroProducts','getTomoroCapturedPrice','getTomoroCapturedOldPrice','getLocalTomoroMenuByName','isTomoroLiterMenu','isTomoroDrinkMenu','buildTomoroUiCapturedMenu','buildTomoroLiveMenu']){
 const start=source.indexOf('function '+name+'('),end=source.indexOf('\n}',start)+2;vm.runInContext(source.slice(start,end),context);
}
emptyStock=true;
const shared=await run('action=tomoro-menu&outletCode=BKS');
assert.equal(shared.body.source,'tomoro-akzara');assert.equal(shared.body.sharedCatalog,true);
assert(shared.body.menu.some(p=>p.product_code==='AREN'));
assert(!shared.body.menu.some(p=>p.product_code==='FRAPPE'));
context.payload=result.body;
const menu=vm.runInContext('buildTomoroLiveMenu(payload)',context);
assert.equal(menu.length,1);assert.equal(menu[0].price,15000);assert.equal(menu[0].image,product.image_url);
assert.deepEqual(Array.from(menu[0].options[0].options,o=>o.value),['Small']);
console.log('Tomoro Akzara: exact outlet stock, Small/promo filtering, stale status, own prices and client rendering passed');

context.originalLiveBrandMenus.tomoro.push({id:'chocolate',name:'Chocolate',price:17000,oldPrice:24000});
context.payload={source:'tomoro-akzara',menu:[{name:'Chocolate Signature',catalog_only:true}]};
const renamed=vm.runInContext('buildTomoroLiveMenu(payload)',context);
assert.equal(renamed[0].name,'Chocolate Signature');assert.equal(renamed[0].price,17000);

context.payload={source:'tomoro-akzara',menu:[
 {name:'Triple Pistachio Matcha',product_code:'TRIPLE',catalog_only:true,smallAvailable:true,officialSmallPrice:32000,imageUrl:'https://example.test/triple.png'},
 {name:'Choco Mont Blanc',product_code:'MONT',catalog_only:true,smallAvailable:true,officialSmallPrice:29000},
 {name:'Matcha Frappe',catalog_only:true,smallAvailable:true,officialSmallPrice:30000},
 {name:'Price missing',catalog_only:true,smallAvailable:true},
 {name:'No Small',catalog_only:true,officialSmallPrice:30000}
]};
const added=vm.runInContext('buildTomoroLiveMenu(payload)',context);
assert.deepEqual(Array.from(added,p=>p.name),['Triple Pistachio Matcha','Choco Mont Blanc']);
assert.deepEqual(Array.from(added,p=>p.price),[21000,19500]);
assert.equal(added[0].image,'https://example.test/triple.png');
assert(added.every(p=>p.brand==='tomoro'&&p.options[0].options.length===1&&p.options[0].options[0].value==='Small'));
assert.equal(added[0].oldPrice,32000);
console.log('New Tomoro menus use official Small price / 2 + 5000; existing and renamed menu prices stay unchanged');
