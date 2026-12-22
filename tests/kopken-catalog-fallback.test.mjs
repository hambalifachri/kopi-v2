import assert from 'node:assert/strict';
import handler from '../api/kopken.js';
const code='KK.KWG.RKKGV3';
globalThis.fetch=async input=>{
 const url=new URL(input);
 if(url.hostname==='jasdorin-byklikkopi.vercel.app')return {ok:false,status:403};
 if(url.pathname.endsWith('/outlets')){assert.equal(url.searchParams.get('brand'),'eq.kenangan');return {ok:true,json:async()=>[{code,name:'Ruko KGV 3 Karawang',address:'Karawang'}]};}
 if(url.pathname.endsWith('/store_menus'))return {ok:true,json:async()=>[{product_code:'7833007000',regular_price:19000,large_price:27000,is_sold_out:false}]};
 if(url.pathname.endsWith('/menu_items'))return {ok:true,json:async()=>[{product_code:'7833007000',name:'Kopi Kenangan Mantan',categories:['Coffee']}]};
 throw Error('Unexpected source');
};
async function run(query){const r={setHeader(){},status(n){this.code=n;return this},json(d){this.data=d;return this}};await handler({method:'GET',url:'/api/kopken?'+query,headers:{}},r);assert.equal(r.code,200);return r.data;}
const search=await run('action=outlets&keyword=kgv3');assert.equal(search.outlets[0].code,code);assert.equal(search.outlets[0].isOpen,null);
const menu=await run('action=live-menu&outletCode='+code);assert.equal(menu.source,'supabase-cache');assert.equal(menu.payload.data.menu_groups[0].menu_products[0].outlet_large_price,27000);
const status=await run('action=status&outletCode='+code);assert.equal(status.status,'unknown');
console.log('Blocked live source recovers cached outlet/menu without inventing availability');
