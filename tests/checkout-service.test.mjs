import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import handler from '../api/jasa-checkout.js';
const res={headers:{},setHeader(k,v){this.headers[k]=v},status(c){this.code=c;return this},end(body){this.body=body}};
handler({method:'GET'},res);
assert.equal(res.code,200);assert.match(res.headers['X-Robots-Tag'],/noindex/);
assert.match(res.body,/CHECKOUT_SERVICE_MODE=true/);assert.match(res.body,/<base href="\/">/);
assert(res.body.indexOf('checkout-service.js')<res.body.indexOf('src="script.js'));
assert(!res.body.includes('assets/js/order-queue.js'));assert(!res.body.includes('assets/js/payment-qris.js'));
assert(!fs.readFileSync('index.html','utf8').includes('api/jasa-checkout'));
const main=fs.readFileSync('script.js','utf8').replaceAll('\r\n','\n');
const extract=name=>{const i=main.indexOf('function '+name+'(');return main.slice(i,main.indexOf('\n}',i)+2)};
const normal=new Map([['kopiFachrindahCart','keep-customer-cart']]),separate=new Map();
const ctx={window:{CHECKOUT_SERVICE_MODE:true},document:{addEventListener(){}},cart:new Map([['x',{name:'Spanish Latte',price:13500,qty:2,options:{size:'Large',sugar:'Less Sugar'},note:'Pisah es'}]]),
 localStorage:{getItem:k=>normal.get(k),setItem:(k,v)=>normal.set(k,v)},sessionStorage:{getItem:k=>separate.get(k),setItem:(k,v)=>separate.set(k,v)},getCartBrandName:()=> 'Kopi Kenangan',rupiah:new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0})};
vm.createContext(ctx);vm.runInContext(fs.readFileSync('assets/js/checkout-service.js','utf8'),ctx);
vm.runInContext(extract('saveCartToStorage'),ctx);ctx.saveCartToStorage();
assert.equal(normal.get('kopiFachrindahCart'),'keep-customer-cart');assert(separate.has('kopiFachrindahCheckoutServiceCart'));
const text=ctx.window.checkoutService.buildMessage({pickup:'Sekarang',plastic:true,note:'Tolong kabari'},[{number:1,voucherKind:'no_minimum',items:[...ctx.cart.values()]}],{outletCode:'KK.TEST',outletName:'Ruko Test',outletAddress:'Bekasi'});
assert.match(text,/2x Spanish Latte/);assert.match(text,/Size: Large/);assert.match(text,/Sugar: Less Sugar/);
assert.match(text,/Pisah es/);assert(text.includes('*Plastik:* Ya'));assert.match(text,/KK.TEST/);
assert(text.includes('Tanpa minimal'));assert.match(text,/5.500/);assert(text.includes('TOTAL FEE JASA'));assert(!text.includes('13500'));assert(!text.includes('*Nama:*'));assert.match(text,/belum diverifikasi admin/);
vm.runInContext(extract('getOptionPriceText'),ctx);assert.equal(ctx.getOptionPriceText({priceDelta:6000},{}),'');
const start=main.indexOf('goCheckoutButton.addEventListener("click", async () => {');
assert(main.slice(start,start+230).includes('return window.checkoutService.openDetails()'));
const submit=main.indexOf('orderForm.addEventListener("submit", async (event) => {');
assert(main.slice(submit,submit+220).includes('if (window.CHECKOUT_SERVICE_MODE === true) return;'));
console.log('Checkout service: unlisted noindex page, isolated cart, price-free WhatsApp details, no normal checkout or order submission');

for(const [kind,fee] of [['no_minimum',5500],['minimum_50000',4000],['minimum_70000',3000]]) assert.equal(ctx.window.checkoutService.voucher(kind).fee,fee);
const mixed=ctx.window.checkoutService.buildMessage({pickup:'Sekarang',plastic:false,note:''},[
 {number:1,voucherKind:'minimum_50000',items:[...ctx.cart.values()]},
 {number:2,voucherKind:'minimum_70000',items:[...ctx.cart.values()]},
 {number:3,voucherKind:'no_minimum',items:[...ctx.cart.values()]}
],{outletName:'Outlet',outletCode:'TEST'});
assert.match(mixed,/12.500/);assert.match(mixed,/BAGIAN 3/);assert(!mixed.includes('13500'));

assert.equal(ctx.window.checkoutService.getBatches([]).length,0);
assert.equal(ctx.window.checkoutService.feeSummary([]),'');
