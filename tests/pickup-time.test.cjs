const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync(require('node:path').join(__dirname,'../script.js'),'utf8');
const start=source.indexOf('function getPickupTimeZone('), end=source.indexOf('function refreshPickupTimeOptions',start);
const ctx={Intl,Date,getCartBrandId:()=>'kopi-kenangan',getKopiKenanganOutletState:()=>({})};vm.createContext(ctx);vm.runInContext(source.slice(start,end),ctx);
const slots=time=>Array.from(ctx.getAvailablePickupTimes(new Date(time)));
assert.equal(slots('2026-12-20T11:00:00Z')[0],'18:30');
assert.equal(slots('2026-12-20T10:59:00Z')[0],'18:30');
assert.equal(slots('2026-12-20T11:01:00Z')[0],'18:45');
assert.deepEqual(slots('2026-12-20T16:00:00Z'),['23:30']);
assert.equal(slots('2026-12-20T17:00:00Z')[0],'06:00');
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
assert.equal((html.match(/<option value="Sekarang">Sekarang<\/option>/g)||[]).length,2);
console.log('Pickup WIB boundaries and Sekarang choices passed');

for(const [city,label] of [['Makassar','WITA'],['Denpasar Bali','WITA'],['Balikpapan','WITA'],['Jayapura Papua','WIT'],['Ambon','WIT'],['Pontianak Kalimantan Barat','WIB'],['Palangka Raya','WIB'],['Jakarta','WIB']])assert.equal(ctx.getPickupTimeZone({address:city}).label,label);
assert.equal(ctx.getAvailablePickupTimes(new Date('2026-12-20T10:00:00Z'),ctx.getPickupTimeZone({address:'Makassar'}))[0],'18:30');
assert.equal(ctx.getAvailablePickupTimes(new Date('2026-12-20T10:00:00Z'),ctx.getPickupTimeZone({address:'Jayapura'}))[0],'19:30');

assert.deepEqual(slots('2026-12-20T11:00:00Z').slice(0,4),['18:30','18:45','19:00','19:15']);
