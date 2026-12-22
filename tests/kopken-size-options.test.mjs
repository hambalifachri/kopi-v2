import assert from 'node:assert/strict';
import handler, { readLargeSizing, readVerifiedStockSizing } from '../api/kopken.js';

let detail;
let savedCatalog;
let outletMenu;
let outletStock;
globalThis.fetch = async url => {
  if (String(url).endsWith('/session')) return { ok:true, headers:{getSetCookie:()=>['session=test; Path=/']} };
  if (String(url).includes('/functions/v1/kopken-catalog')) return { ok: Boolean(savedCatalog), json: async () => savedCatalog };
  if (String(url).includes('/rest/v1/store_menus?')) {
    assert.equal(new URL(url).searchParams.get('store_code'), 'eq.KK.BDL.RKSDRMN');
    return { ok: Boolean(outletStock), json: async () => outletStock };
  }
  if (String(url).includes('/api/kopken/menu?')) return { ok: Boolean(outletMenu), json: async () => outletMenu };
  assert(String(url).includes('/product-options?'));
  return {ok:true,json:async()=>detail};
};

async function check(values, expected, status=200) {
  detail={productId:'7833007000',dimensions:[{code:'size',values}]};
  const result={setHeader(){},status(n){this.code=n;return this;},json(data){this.data=data;return this;}};
  await handler({method:'GET',url:'/api/kopken?action=size-options&outletCode=KK.BDL.RKSDRMN&productId=7833007000',headers:{}},result);
  assert.equal(result.code,status);
  if(status===200) assert.deepEqual([result.data.largeAvailable,result.data.largeSurcharge],expected);
}

await check([{value:'0',text:'Regular',addonPrice:0},{value:'1',text:'Large',addonPrice:8000}],[true,8000]);
await check([{value:'regular',addonPrice:0},{value:'large',addonPrice:7000}],[true,7000]);
await check([{value:'0',text:' Reguler ',addonPrice:2000},{value:'1',text:' LARGE ',addonPrice:10000}],[true,8000]);
await check([{value:'0',text:'Regular',addonPrice:0}],[false,null]);
await check([{value:'0',text:'Regular',addonPrice:0},{value:'1',text:'Large',addonPrice:-1}],null,503);
const numericDetail = {
  storeCode: 'KK.BDL.RKSDRMN',
  dimensions: [{ code: 2899, text: 'Size', values: [
    { value: 4066, text: 'Regular', addonPrice: 0 },
    { value: 4067, text: 'Large', addonPrice: 0 },
  ] }],
  defaults: { 2898: '4064', 2901: '4071' },
  combinations: [
    { selectionKey: '2898-4065:2899-4066:2901-4071:', origPrice: 19000 },
    { selectionKey: '2898-4065:2899-4067:2901-4071:', origPrice: 25000 },
    { selectionKey: '2898-4064:2899-4066:2901-4071:', origPrice: 19000 },
    { selectionKey: '2898-4064:2899-4067:2901-4071:', origPrice: 27000 },
  ],
};
assert.deepEqual(readLargeSizing(numericDetail, numericDetail.storeCode), { largeAvailable: true, largeSurcharge: 8000 });
assert.throws(() => readLargeSizing(numericDetail, 'OTHER.OUTLET'), /outlet berbeda/);
assert.throws(() => readLargeSizing({ ...numericDetail, combinations: numericDetail.combinations.slice(0, 3) }, numericDetail.storeCode), /kombinasi/);
detail = { ...numericDetail, productId: '7833007000', storeCode: 'OTHER.OUTLET' };
savedCatalog = { outletCode: numericDetail.storeCode, payload: { official_size_options: {
  '7833007000': { ...numericDetail, productId: '7833007000' }
} } };
const fallbackResult = { setHeader(){}, status(n){this.code=n;return this;}, json(data){this.data=data;return this;} };
await handler({ method:'GET', url:'/api/kopken?action=size-options&outletCode=KK.BDL.RKSDRMN&productId=7833007000', headers:{} }, fallbackResult);
assert.equal(fallbackResult.code, 200);
assert.equal(fallbackResult.data.source, 'vsphone-official-capture');
assert.equal(fallbackResult.data.largeSurcharge, 8000);
savedCatalog.payload.official_size_options['7833007000'].storeCode = 'OTHER.OUTLET';
await handler({ method:'GET', url:'/api/kopken?action=size-options&outletCode=KK.BDL.RKSDRMN&productId=7833007000', headers:{} }, fallbackResult);
assert.equal(fallbackResult.code, 503);
savedCatalog = undefined;
outletMenu = { storeCode: 'KK.BDL.RKSDRMN', menu: [
  { id:'9645', productCode:'7833007000', allowLarge:true, origPrice:19000 },
] };
outletStock = [{ product_code:'7833007000', regular_price:19000, large_price:27000 }];
detail = { ...numericDetail, productId:'9645', storeCode:'OTHER.OUTLET' };
const stockRequest = { method:'GET', url:'/api/kopken?action=size-options&outletCode=KK.BDL.RKSDRMN&productId=9645', headers:{} };
await handler(stockRequest, fallbackResult);
assert.equal(fallbackResult.code, 200);
assert.equal(fallbackResult.data.source, 'catalog-provider');
assert.equal(fallbackResult.data.largeSurcharge, 8000);
outletStock[0].regular_price = 24000;
await handler(stockRequest, fallbackResult);
assert.equal(fallbackResult.code, 503);
console.log('12 size API regression cases passed');

const ownMenu = {outletCode:'KOKAS',payload:{data:{menu_groups:[{menu_products:[{id:'7833007000',outlet_regular_price:24000}]}]}}};
const ownStock = [{product_code:'7833007000',regular_price:24000,large_price:31000}];
assert.equal(readVerifiedStockSizing(ownMenu,ownStock,'KOKAS','7833007000').largeSurcharge,7000);
assert.throws(()=>readVerifiedStockSizing(ownMenu,[{...ownStock[0],regular_price:19000}],'KOKAS','7833007000'));
assert.throws(()=>readVerifiedStockSizing(ownMenu,ownStock,'OTHER','7833007000'));
assert.throws(()=>readVerifiedStockSizing(ownMenu,[{...ownStock[0],large_price:null}],'KOKAS','7833007000'));

outletStock = undefined;
await check([{value:'regular',addonPrice:0},{value:'large',addonPrice:0}],null,503);
outletMenu = {storeCode:'KK.BDL.RKSDRMN',menu:[{id:'9645',productCode:'9645',name:'Kopi Kenangan Mantan',allowLarge:true,origPrice:19000}]};
outletStock=[{product_code:'7833007000',regular_price:19000,large_price:27000}];
await handler(stockRequest,fallbackResult);
assert.equal(fallbackResult.code,200);
assert.equal(fallbackResult.data.largeSurcharge,8000);
