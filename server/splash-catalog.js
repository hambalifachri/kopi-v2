import productCodes from './kopken-product-codes.json' with {type:'json'};
const BASE='https://www.jasdorbysplash.com';
const cache=new Map(),pending=new Map();
async function read(path,ttl=60000){
 const old=cache.get(path);if(old?.until>Date.now())return old.value;
 if(pending.has(path))return pending.get(path);
 const request=(async()=>{const response=await fetch(BASE+path,{headers:{Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(8000)});if(!response.ok)throw Error('Katalog Splash tidak tersedia');const value=await response.json();if(cache.size>100)cache.clear();cache.set(path,{until:Date.now()+ttl,value});return value;})().finally(()=>pending.delete(path));pending.set(path,request);return request;
}
export function normalizeSplashMenu(menu,code){
 const groups=Object.entries(menu).filter(([,products])=>Array.isArray(products)).map(([group_name,products])=>({group_name,menu_products:products.filter(p=>p.key&&p.name&&Number(p.price)>0).map(p=>({id:String(productCodes[String(p.name).trim().replace(/\s+/g,' ').toLowerCase()]||p.key),name:String(p.name),image:p.img||null,brand:'Kopi Kenangan',catalog_only:true,is_sold_out:p.soldout===true,api_large_sizing:true,options_product_id:String(productCodes[String(p.name).trim().replace(/\s+/g,' ').toLowerCase()]||p.key),outlet_regular_price:Number(p.price)}))})).filter(g=>g.menu_products.length);
 if(!groups.length)throw Error('Menu Splash kosong');
 return {source:'jasdor-splash',outletCode:code,availabilityVerified:false,payload:{data:{menu_groups:groups}}};
}
export async function readSplashCatalog(params){
 const action=params.get('action');
 const outlets=await read('/data/outlets.json',300000);if(!Array.isArray(outlets))throw Error('Daftar outlet Splash tidak valid');
 if(action==='outlets'){
  const text=(params.get('keyword')||'').toLowerCase().replace(/([a-z])(\d)/g,'$1 $2').replace(/\s+/g,' ').trim();
  const tokens=text.split(' ').filter(Boolean);if(text.length<3)return {source:'jasdor-splash',outlets:[],hasMore:false};
  const found=outlets.filter(o=>{const name=(String(o.name)+' '+String(o.address||'')).toLowerCase().replace(/([a-z])(\d)/g,'$1 $2');return o.code&&o.name&&tokens.every(t=>name.includes(t));});
  return {source:'jasdor-splash',outlets:found.slice(0,40).map(o=>({code:o.code,name:o.name,address:o.address||'',category:o.category||'',isOpen:null,openStatus:'',updatedAt:o.last_synced_at||'',schedule:{open:o.hours?.open_time||o.open_time||'',close:o.hours?.order_close_time||o.order_close_time||''}})),hasMore:found.length>40};
 }
 const code=params.get('outletCode')||'';if(!/^[a-zA-Z0-9._-]{2,80}$/.test(code))throw Error('Kode outlet tidak valid');
 const outlet=outlets.find(o=>o.code===code);if(!outlet)throw Error('Outlet tidak ditemukan pada sumber Splash');
 if(action==='status')return {outletCode:code,source:'jasdor-splash',status:'unknown',message:'Sumber menyediakan jadwal tersimpan; status buka/tutup belum diverifikasi live.',outletName:outlet.name,outletAddress:outlet.address||'',schedule:{open:outlet.hours?.open_time||outlet.open_time||'',close:outlet.hours?.order_close_time||outlet.order_close_time||''},updatedAt:outlet.last_synced_at||''};
 if(action!=='live-menu')throw Error('Action Splash tidak didukung');
 const [menuIndex,bundleIndex]=await Promise.all([read('/data/menu-index.json',300000),read('/data/bundle-index.json',300000)]);
 const lookup=index=>{const target=String(outlet.name).normalize('NFKC').replace(/\s+/g,' ').trim().toLowerCase();const key=Object.keys(index).find(k=>k.normalize('NFKC').replace(/\s+/g,' ').trim().toLowerCase()===target);return key?index[key]:null;};
 const file=lookup(menuIndex),bundleFile=lookup(bundleIndex);
 if(!/^\d+\.json$/.test(file||'')||!/^bundle-\d+\.json$/.test(bundleFile||''))throw Error('Indeks menu outlet Splash belum tersedia');
 const bundle=await read('/data/menu-bundles/'+bundleFile);
 const menu=bundle?.[file];if(!menu||typeof menu!=='object')throw Error('Menu outlet tidak ditemukan pada file Splash');
 return {...normalizeSplashMenu(menu,code),updatedAt:outlet.last_synced_at||''};
}
