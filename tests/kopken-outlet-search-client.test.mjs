import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
const s=fs.readFileSync(new URL('../assets/js/api.js',import.meta.url),'utf8');const start=s.indexOf('window.searchOutlets = async function(keyword)');const code=s.slice(start,s.indexOf('\n};',start)+3);
const hint={textContent:''};let rendered=null,cleared=false,payload;
const ctx={window:{},document:{getElementById:()=>hint},outletSearchRequestId:0,KOPKEN_CATALOG_API:'/api/kopken',getBrandCatalogHeaders:()=>({}),AbortSignal,fetch:async()=>({ok:true,json:async()=>payload}),renderOutletResults:(outlets,keyword)=>{rendered={outlets,keyword}},clearOutletResults:()=>{cleared=true}};
vm.createContext(ctx);vm.runInContext(code,ctx);
for(const keyword of ['bekasi','grand wisata','kgv3']){rendered=null;cleared=false;payload={source:'supabase-cache',outlets:[{code:'KK.KWG.RKKGV3',name:'Ruko KGV 3 Karawang',isOpen:null}]};await ctx.window.searchOutlets(keyword);assert.equal(cleared,false);assert.equal(rendered.outlets[0].code,'KK.KWG.RKKGV3');assert.equal(rendered.keyword,keyword);assert.match(hint.textContent,/belum real-time/);}
payload={source:'unrecognized',outlets:[]};await ctx.window.searchOutlets('test');assert.equal(cleared,true);console.log('Client renders cached search responses and keeps rejecting unknown sources');
