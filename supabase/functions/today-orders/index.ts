import {dayWindow,publicOrders} from './public.js';
const headers={'Access-Control-Allow-Origin':'*','Content-Type':'application/json; charset=utf-8','Cache-Control':'public, max-age=30, s-maxage=60'};
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers:{...headers,'Access-Control-Allow-Headers':'apikey, authorization','Access-Control-Allow-Methods':'GET, HEAD, OPTIONS'}});
 if(!['GET','HEAD'].includes(req.method))return new Response(null,{status:405,headers});
 try{
  const base=Deno.env.get('SUPABASE_URL'),key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if(!base||!key)throw Error('Not configured');
  const day=dayWindow();
  // Fixed query: no caller-controlled columns/filters; never return raw order rows.
  const query=new URLSearchParams({select:'customer_name,customer_address,status,created_at',status:'in.(new,processing,completed)',and:`(created_at.gte.${day.start},created_at.lt.${day.end})`,order:'created_at.desc',limit:'40'});
  const response=await fetch(base+'/rest/v1/orders?'+query,{headers:{apikey:key,Authorization:'Bearer '+key},signal:AbortSignal.timeout(4000)});
  if(!response.ok)throw Error('Unavailable');
  const rows=await response.json();if(!Array.isArray(rows))throw Error('Invalid rows');
  return new Response(req.method==='HEAD'?null:JSON.stringify({day:day.day,timezone:'Asia/Jakarta',orders:publicOrders(rows)}),{headers});
 }catch{return new Response(JSON.stringify({error:'Pesanan hari ini belum tersedia'}),{status:503,headers:{...headers,'Cache-Control':'no-store'}});}
});
