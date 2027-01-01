import {readFileSync} from 'node:fs';
const publicConfig=readFileSync(new URL('../supabase-config.js',import.meta.url),'utf8');
const BASE=publicConfig.match(/url:\s*["']([^"']+)/)?.[1];
const PUBLIC_KEY=publicConfig.match(/anonKey:\s*["']([^"']+)/)?.[1];
const cache=new Map();
async function rows(params){
 if(!BASE||!PUBLIC_KEY)throw Error('Katalog belum dikonfigurasi');
 const query=new URLSearchParams(params).toString();const previous=cache.get(query);if(previous?.until>Date.now())return previous.rows;
 const response=await fetch(BASE+'/rest/v1/kopken_outlets_catalog?'+query,{headers:{apikey:PUBLIC_KEY,Authorization:'Bearer '+PUBLIC_KEY},signal:AbortSignal.timeout(4000)});
 if(!response.ok)throw Error('Katalog Juls tersimpan belum tersedia');const result=await response.json();if(!Array.isArray(result))throw Error('Format katalog tidak valid');
 if(cache.size>150)cache.clear();cache.set(query,{until:Date.now()+30000,rows:result});return result;
}
function status(row){
 const age=Date.now()-Date.parse(row.juls_status_at||'');
 return row.juls_status_verified===true&&age>=0&&age<300000&&typeof row.juls_is_open==='boolean'?(row.juls_is_open?'open':'closed'):'unknown';
}
export async function readJulsCache(params){
 const action=params.get('action');
 if(action==='outlets'){
  const keyword=String(params.get('keyword')||'').normalize('NFKC').replace(/[^\p{L}\p{N}\s-]/gu,' ').replace(/\s+/g,' ').trim().slice(0,100);
  if(keyword.length<3)return {source:'juls-cache',outlets:[],hasMore:false};
  const terms=keyword.split(' ').filter(Boolean);
  const found=await rows({select:'outlet_code,outlet_name,outlet_address,juls_status_at,juls_status_verified,juls_is_open',juls_status_at:'not.is.null',and:'('+terms.map(t=>`or(outlet_name.ilike.*${t}*,outlet_address.ilike.*${t}*)`).join(',')+')',order:'outlet_name.asc',limit:'41'});
  if(!found.length)throw Error('Pencarian belum tersinkron dari Juls');
  return {source:'juls-cache',hasMore:found.length>40,outlets:found.slice(0,40).map(row=>({code:row.outlet_code,name:row.outlet_name,address:row.outlet_address||'',isOpen:status(row)==='unknown'?null:status(row)==='open',updatedAt:row.juls_status_at,openStatus:''}))};
 }
 const code=params.get('outletCode')||'';if(!/^[A-Za-z0-9._-]{2,100}$/.test(code))throw Error('Kode outlet tidak valid');
 const select=action==='status'?'outlet_code,outlet_name,juls_status_at,juls_status_verified,juls_is_open':'outlet_code,outlet_name,menu,juls_menu_at,juls_status_at,juls_status_verified,juls_is_open';
 const [row]=await rows({select,outlet_code:'eq.'+code,limit:'1'});if(!row)throw Error('Outlet belum tersinkron');
 if(action==='status'){
  if(!row.juls_status_at)throw Error('Status outlet belum tersinkron');
  return {source:'juls-cache',outletCode:code,status:status(row),updatedAt:row.juls_status_at,message:status(row)==='unknown'?'Status mengikuti pembaruan terakhir.':''};
 }
 if(row.menu?._juls?.source!=='juls'||!row.menu?.data?.menu_groups?.length)throw Error('Menu Juls belum tersinkron');
 if(action==='size-options'){
  const id=params.get('productId');const detail=row.menu.official_size_options?.[id];if(!detail)throw Error('Ukuran belum tersinkron');
  return {source:'juls-cache',outletCode:code,productId:id,capturedAt:row.juls_menu_at,...detail};
 }
 if(action!=='live-menu')throw Error('Action tidak didukung');
 return {source:'juls-cache',outletCode:code,updatedAt:row.juls_menu_at,payload:row.menu,availabilityVerified:status(row)!=='unknown'};
}
