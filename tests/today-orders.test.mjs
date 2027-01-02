import assert from 'node:assert/strict';
import {dayWindow,publicOrders,maskName} from '../supabase/functions/today-orders/public.js';
import handler from '../api/today-orders.js';
assert.equal(dayWindow(Date.parse('2027-01-01T17:00:00Z')).day,'2027-01-02');
assert.equal(dayWindow(Date.parse('2027-01-01T16:59:59Z')).day,'2027-01-01');
assert.equal(dayWindow(Date.parse('2027-01-02T05:00:00Z')).start,'2027-01-01T17:00:00.000Z');
const rows=[{customer_name:'Desi Ayu',customer_address:'Ruko H Nawi',status:'completed',created_at:'2027-01-02T01:25:00Z',phone:'081234567890',payment_proof:'SECRET'},
 {customer_name:'Budi',customer_address:'Mall',status:'cancelled'},
 {customer_name:'Ditentukan admin',customer_address:'Mall',status:'new'},
 {customer_name:'mail@example.com',customer_address:'Mall',status:'new'},
 {customer_name:'0812345',customer_address:'Mall',status:'new'}];
assert.deepEqual(publicOrders(rows),[{name:'D***',outlet:'Ruko H Nawi',time:'08.25'}]);
assert.equal(publicOrders(Array.from({length:50},()=>rows[0])).length,20);
const original=globalThis.fetch;
let calls=0;globalThis.fetch=async url=>{calls++;assert(url.endsWith('/functions/v1/today-orders?v=2'));return {ok:true,json:async()=>({day:'2027-01-02',orders:[{name:'Desi',outlet:'Ruko H Nawi',time:'08.25',secret:'hidden'}]})};};
const res=()=>({headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.code=n;return this},json(body){this.body=body;return this},end(){return this}});
let response=res();await handler({method:'GET',query:{select:'*'}},response);assert.equal(response.code,200);assert.deepEqual(response.body.orders,[{name:'D***',outlet:'Ruko H Nawi',time:'08.25'}]);
response=res();await handler({method:'POST'},response);assert.equal(response.code,405);assert.equal(calls,1);
globalThis.fetch=async()=>{throw Error('hidden upstream failure')};response=res();await handler({method:'GET'},response);assert.equal(response.code,503);assert(!JSON.stringify(response.body).includes('hidden'));
globalThis.fetch=original;
console.log('PASS: WIB midnight, first names only, cancelled/placeholders excluded, bounded public projection, no query passthrough, graceful failure.');

assert.equal(maskName('Desi Ayu'),'D***');assert.equal(maskName('D***'),'D***');assert.equal(maskName('Élise'),'É***');
assert.deepEqual(publicOrders([{...rows[0],created_at:'invalid'}]),[]);
