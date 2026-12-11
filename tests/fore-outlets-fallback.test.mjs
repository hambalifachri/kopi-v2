import assert from 'node:assert/strict';
import handler from '../api/fore.js';
let primary;
let cached;
let failedPrimary = false;
let failedCache = false;
let cacheRequests;
globalThis.fetch = async url => {
  if (String(url).includes('/functions/v1/brand-catalog')) {
    return { ok: !failedPrimary, json: async () => primary };
  }
  assert(String(url).includes('/rest/v1/outlets?'));
  cacheRequests++;
  return { ok: !failedCache, json: async () => cached };
};
async function run() {
  cacheRequests = 0;
  const res = { setHeader(){}, status(n){this.code=n;return this;}, json(d){this.body=d;return this;} };
  await handler({ method:'GET', url:'/api/fore?action=fore-outlets&keyword=Grand%20Wisata', headers:{apikey:'public-test'} }, res);
  return res;
}
const outlet = { code:'300', name:'Fore Coffee - Grand Wisata', address:'Jl. Festive Garden' };
primary = { outlets:[], source:'nufs-fallback' }; cached = [outlet];
let result = await run();
assert.equal(result.code, 200);
assert.equal(result.body.source, 'fore-cache');
assert.equal(result.body.outlets[0].code, '300');
assert.equal(result.body.outlets[0].is_open, null);
assert.equal(cacheRequests, 1);
primary = { outlets:[{ ...outlet, is_open:false }], source:'fore-official' };
result = await run();
assert.equal(result.body.source, 'fore-official');
assert.equal(result.body.outlets[0].is_open, false);
assert.equal(cacheRequests, 0);
primary = { outlets:[] }; cached = [];
result = await run();
assert.equal(result.code, 200);
assert.deepEqual(result.body.outlets, []);
failedPrimary = true; cached = [outlet];
assert.equal((await run()).body.outlets[0].code, '300');
failedCache = true;
assert.equal((await run()).code, 503);
console.log('Fore outlet fallback checks passed: empty response, valid primary, no matches and service errors');
