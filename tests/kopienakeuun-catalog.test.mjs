import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {normalizeMenu, normalizeOutlets, skuSizing, readCatalog} from '../server/kopienakeuun-catalog.js';
const product={product_code:'7833007000',name:'Kopi Kenangan Mantan',image:'https://cdn.kopikenangan.com/photo',orig_price:22000,price:22000,skus:[],sold_out:false};
const raw={ok:true,account_id:321,store_code:'KK.TEST',groups:[{group_name:'Coffee',products:[product]}]};
const normalized=normalizeMenu(raw,'KK.TEST');
assert.equal(normalized.payload.data.menu_groups[0].menu_products[0].outlet_regular_price,22000);
const pricing = readFileSync(new URL('../assets/js/api.js', import.meta.url), 'utf8')
  .match(/function getApiProductPrice\(item, localItem\) \{[\s\S]*?\n\}/)[0];
const getApiProductPrice = runInNewContext(`(${pricing})`, {
  firstNumber: (...values) => values.map(Number).find(value => value > 0),
});
assert.equal(getApiProductPrice({price: 22000}, {}), 15500);
assert.equal(getApiProductPrice({orig_price: 19000}, {}), 14000);
assert.equal(getApiProductPrice({orig_price: 9000}, {}), 8000);
assert.equal(getApiProductPrice({price: 10000}, {}), 9500);
assert.equal(getApiProductPrice({}, {price: 14000}), 14000, 'do not increase the local price twice');
assert.equal(normalized.payload.data.menu_groups[0].menu_products[0].image,product.image);
assert.equal(JSON.stringify(normalized).includes('account_id'),false);
assert.throws(()=>normalizeMenu(raw,'OTHER'),/outlet/);
assert.equal(skuSizing(product),null,'missing SKU metadata must not declare Large unavailable');
assert.deepEqual(skuSizing({...product,skus:[{name:'Regular',price:22000,available:true},{name:'Large',price:30000,available:true}]}),{largeAvailable:true,largeSurcharge:8000,regularOfficialPrice:22000,largeOfficialPrice:30000});
assert.equal(skuSizing({...product,skus:[{name:'Regular',price:19000,available:true},{name:'Large',price:27000,available:true}]}),null,'do not mix promotional SKU and regular outlet prices');
const outlets=normalizeOutlets({outlets:[{store_code:'KK.TEST',name:'Outlet Test',address:'Address',open:'06:00',close:'22:00'}]});
assert.equal(outlets.outlets[0].isOpen,null,'hours alone must not claim live opening status');
assert.equal(outlets.outlets[0].code,'KK.TEST');
const env={KOPIENAKEUUN_API_KEY:'test-private-key'};
const calls=[];
const fetcher=async(url,options)=>{
 calls.push({url,options});
 assert.equal(options.headers['X-API-Key'],env.KOPIENAKEUUN_API_KEY);
 assert.equal(options.redirect,'error');
 if(url.endsWith('/accounts')) return {ok:true,json:async()=>({ok:true,accounts:[{account_id:321,status:'ACTIVE',phone:'PRIVATE'}]})};
 if(url.endsWith('/outlets')) return {ok:true,json:async()=>({ok:true,outlets:[{store_code:'KK.TEST',name:'Test'}]})};
 assert(url.endsWith('/menu'));
 assert.deepEqual(JSON.parse(options.body),{account_id:321,store_code:'KK.TEST'});
 return {ok:true,json:async()=>raw};
};
const params=new URLSearchParams({action:'live-menu',outletCode:'KK.TEST'});
const results=await Promise.all([readCatalog(params,{env,fetcher}),readCatalog(params,{env,fetcher})]);
assert.equal(calls.filter(c=>c.url.endsWith('/menu')).length,1,'coalesce duplicate requests');
assert.equal(calls.filter(c=>c.url.endsWith('/accounts')).length,1);
assert(!JSON.stringify(results).includes(env.KOPIENAKEUUN_API_KEY));
assert(!JSON.stringify(results).includes('PRIVATE'));
await assert.rejects(readCatalog(new URLSearchParams({action:'size-options',outletCode:'KK.TEST',productId:product.product_code}),{env,fetcher}),/ukuran/);
await assert.rejects(readCatalog(new URLSearchParams({action:'live-menu',outletCode:'https://evil.test'}),{env,fetcher}),/outlet/);
console.log('Kopienakeuun catalogue: matching outlet, official prices, images, private credentials, request coalescing, conservative Large and live-status handling passed');

const fallbackContext={};runInNewContext(readFileSync(new URL('../menu-data.js',import.meta.url),'utf8')+';globalThis.items=MENU_ITEMS_DATA;',fallbackContext);
for(const item of fallbackContext.items){
 if((item.brand||'kopi-kenangan')!=='kopi-kenangan'||String(item.group).includes('promo')||!(Number(item.oldPrice)>0))continue;
 assert.equal(item.price,Math.round(item.oldPrice/2)+(Number(item.oldPrice)===9000?3500:4500),item.name+' fallback base price');
}
assert.equal(fallbackContext.items.find(i=>i.id==='tomoro-aren-latte').price,15000);
assert.equal(fallbackContext.items.find(i=>i.id==='oatside-latte').fixedRegularPrice,false);
