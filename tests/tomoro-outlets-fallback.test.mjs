import assert from 'node:assert/strict';
import handler from '../api/tomoro.js';

let cacheAvailable = true;
globalThis.fetch = async (url, options) => {
  if (String(url).startsWith('https://db.akzara.id/')) return { ok: false };
  const query = new URL(url);
  assert.equal(query.searchParams.get('select'), 'store_code,store_name,store_address');
  assert.equal(options.headers.apikey, 'public-test');
  return { ok: cacheAvailable, json: async () => [
    { store_code: 'STORE', store_name: 'Tomoro Bekasi', store_address: 'Bekasi' },
    { store_code: 'AIRPORT', store_name: 'Tomoro Airport', store_address: 'Bandara' },
  ] };
};

async function run() {
  const res = { setHeader() {}, status(code) { this.code = code; return this; }, json(body) { this.body = body; } };
  await handler({ method: 'GET', url: '/api/tomoro?action=tomoro-outlets&keyword=Bekasi', headers: { apikey: 'public-test' } }, res);
  return res;
}

let result = await run();
assert.equal(result.code, 200);
assert.equal(result.body.source, 'tomoro-cache');
assert.equal(result.body.outlets.length, 1);
assert.equal(result.body.outlets[0].storeCode, 'STORE');
assert.equal(result.body.outlets[0].isOpen, null);
cacheAvailable = false;
result = await run();
assert.equal(result.code, 503);
console.log('Tomoro cached outlets recover upstream failure without inventing live availability');
