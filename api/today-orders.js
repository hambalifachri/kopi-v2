import {maskName} from '../supabase/functions/today-orders/public.js';
import {readFileSync} from 'node:fs';
const config=readFileSync(new URL('../supabase-config.js',import.meta.url),'utf8');
const base=config.match(/url:\s*["']([^"']+)/)?.[1];
export default async function handler(req,res){
 res.setHeader('X-Content-Type-Options','nosniff');
 if(!['GET','HEAD'].includes(req.method)){res.setHeader('Allow','GET, HEAD');return res.status(405).end();}
 try{
  if(!base)throw Error('Not configured');
  const response=await fetch(base+'/functions/v1/today-orders?v=2',{signal:AbortSignal.timeout(5000)});
  if(!response.ok)throw Error('Unavailable');
  const data=await response.json();
  if(!/^\d{4}-\d{2}-\d{2}$/.test(data.day)||!Array.isArray(data.orders))throw Error('Invalid response');
  const orders=data.orders.slice(0,20).filter(row=>/^([01]\d|2[0-3])\.[0-5]\d$/.test(row.time)).map(row=>({name:maskName(row.name),outlet:String(row.outlet||'').slice(0,110),time:row.time}));
  const midnight=Date.parse(data.day+'T00:00:00+07:00')+86400000;
  const ttl=Math.max(0,Math.min(60,Math.floor((midnight-Date.now())/1000)));
  res.setHeader('Cache-Control',`public, max-age=15, s-maxage=${ttl}`);
  return req.method==='HEAD'?res.status(200).end():res.status(200).json({day:data.day,timezone:'Asia/Jakarta',orders});
 }catch{res.setHeader('Cache-Control','no-store');return res.status(503).json({error:'Pesanan hari ini belum tersedia'});}
}
