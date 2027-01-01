import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
const s=fs.readFileSync(new URL('../assets/js/api.js',import.meta.url),'utf8');const start=s.indexOf('window.searchOutlets = async function(keyword)');const code=s.slice(start,s.indexOf('\n};',start)+3);
const hint={textContent:''};let rendered=null,cleared=false,payload;
const ctx={window:{},document:{getElementById:()=>hint},outletSearchRequestId:0,KOPKEN_CATALOG_API:'/api/kopken',getBrandCatalogHeaders:()=>({}),AbortSignal,fetch:async()=>({ok:true,json:async()=>payload}),renderOutletResults:(outlets,keyword)=>{rendered={outlets,keyword}},clearOutletResults:()=>{cleared=true}};
vm.createContext(ctx);vm.runInContext(code,ctx);
for(const source of ['supabase-cache','jasdor-splash'])for(const keyword of ['bekasi','grand wisata','kgv3']){rendered=null;cleared=false;payload={source,outlets:[{code:'KK.KWG.RKKGV3',name:'Ruko KGV 3 Karawang',isOpen:null}]};await ctx.window.searchOutlets(keyword);assert.equal(cleared,false);assert.equal(rendered.outlets[0].code,'KK.KWG.RKKGV3');assert.equal(rendered.keyword,keyword);assert.match(hint.textContent,/belum real-time/);}
payload={source:'unrecognized',outlets:[]};await ctx.window.searchOutlets('test');assert.equal(cleared,true);console.log('Client renders cached search responses and keeps rejecting unknown sources');

let confirmed=0;const checkoutCtx={window:{kopiKenanganOutletState:{outletCode:'KK.TEST',source:'jasdor-splash',menuUpdatedAt:'2026-12-11T19:32:48+07:00'},confirm:()=>{confirmed++;return true}},refreshKopkenOutletStatus:async()=> 'unknown'};
vm.createContext(checkoutCtx);const c=s.indexOf('window.requireKopkenPickupOpen = async function()');vm.runInContext(s.slice(c,s.indexOf('\n};',c)+3),checkoutCtx);
for(const source of ['jasdor-splash','supabase-cache']){checkoutCtx.window.kopiKenanganOutletState.source=source;await checkoutCtx.window.requireKopkenPickupOpen();}
assert.equal(confirmed,0,'Cached catalog checkout does not show a confirmation dialog');
checkoutCtx.refreshKopkenOutletStatus=async()=> 'closed';await assert.rejects(checkoutCtx.window.requireKopkenPickupOpen(),/Outlet sedang tutup/);
checkoutCtx.refreshKopkenOutletStatus=async()=> 'onsite_only';await assert.rejects(checkoutCtx.window.requireKopkenPickupOpen(),/langsung di lokasi/);
checkoutCtx.refreshKopkenOutletStatus=async()=> 'unknown';checkoutCtx.window.kopiKenanganOutletState.source='unrecognized';await assert.rejects(checkoutCtx.window.requireKopkenPickupOpen(),/belum bisa dicek/);
console.log('Cached checkout proceeds without technical confirmation; known closed/onsite-only outlets remain blocked');
