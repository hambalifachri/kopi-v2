import assert from 'node:assert/strict';
import handler from '../api/kopken.js';

let detail;
globalThis.fetch = async url => {
  if (String(url).endsWith('/session')) return { ok:true, headers:{getSetCookie:()=>['session=test; Path=/']} };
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
console.log('5 size API regression cases passed');
