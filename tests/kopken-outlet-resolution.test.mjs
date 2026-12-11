import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const source = fs.readFileSync(new URL('../assets/js/api.js', import.meta.url), 'utf8');
const start = source.indexOf('window.resolveSelectedKopkenOutlet = async function()');
const resolver = source.slice(start, source.indexOf('\n};', start) + 3);
let state;
let saved;
let requests;
let respond;
const ctx = {
  window: {}, KOPKEN_CATALOG_API: '/api/kopken', URLSearchParams, AbortSignal,
  getKopiKenanganOutletState: () => state,
  getBrandCatalogHeaders: () => ({}),
  getOutletCode: outlet => outlet.code,
  getOutletDisplayName: outlet => outlet.name,
  saveSelectedOutlet: outlet => { saved = outlet; },
  fetch: async url => {
    const keyword = new URL(url, 'https://local.invalid').searchParams.get('keyword');
    requests.push(keyword);
    return { ok: true, json: async () => ({ outlets: await respond(keyword) }) };
  },
};
vm.createContext(ctx);
vm.runInContext(resolver, ctx);
const moi = { code: 'JKT.RKMOI', name: 'Ruko MOI', address: 'Italian Walk J11' };
function reset() {
  state = { outletCode: moi.code, outletName: moi.name, searchKeyword: moi.name };
  saved = undefined; requests = [];
}
reset();
respond = keyword => keyword === 'MOI' ? [moi] : [{ code: 'OTHER', name: 'Ruko lain' }];
await ctx.window.resolveSelectedKopkenOutlet();
assert.deepEqual(requests, ['Ruko MOI', 'MOI']);
assert.equal(saved.code, moi.code);
reset();
respond = () => [moi];
await ctx.window.resolveSelectedKopkenOutlet();
assert.equal(requests.length, 1);
reset();
respond = () => [{ ...moi, code: 'OTHER' }];
await assert.rejects(ctx.window.resolveSelectedKopkenOutlet(), /belum ditemukan/);
assert.equal(saved, undefined);
reset();
respond = () => { state.outletCode = 'CHANGED'; return [moi]; };
await assert.rejects(ctx.window.resolveSelectedKopkenOutlet(), /berubah/);
assert.equal(saved, undefined);
console.log('Outlet resolution passed: short keyword, exact code, fast path and selection change');
if (process.argv.includes('--live')) {
  reset();
  ctx.fetch = (url, options) => fetch('https://kopi-v2.vercel.app' + url, options);
  const result = await ctx.window.resolveSelectedKopkenOutlet();
  assert.equal(result.code, moi.code);
  console.log('Live MOI resolution passed', result.code, result.name);
}
