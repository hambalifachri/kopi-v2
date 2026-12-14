const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'script.js'), 'utf8').replace(/\r\n/g, '\n');
function extract(name) {
  const start = source.indexOf('function ' + name + '(');
  assert(start >= 0);
  return source.slice(start, source.indexOf('\n}', start) + 2);
}
const customer = new Map([['kopiFachrindahCart', 'customer-cart']]);
const admin = new Map();
const storage = map => ({setItem: (key, value) => map.set(key, value), getItem: key => map.get(key)});
const ctx = {window: {ADMIN_CATALOG_MODE: true}, localStorage: storage(customer), sessionStorage: storage(admin), cart: new Map([['test', {price: 10000}]])};
vm.createContext(ctx);
vm.runInContext(extract('saveCartToStorage') + '\n' + extract('checkStoreStatus'), ctx);
ctx.saveCartToStorage();
assert.equal(customer.get('kopiFachrindahCart'), 'customer-cart');
assert(admin.has('kopiFachrindahAdminCart'));
assert.equal(ctx.checkStoreStatus('kopi-kenangan').closed, false);
ctx.window.ADMIN_CATALOG_MODE = false;
ctx.getJakartaDate = () => new Date(2026, 11, 14, 23);
ctx.allStoresClosed = true;
ctx.globalStoreClosedMessage = 'Tutup';
assert.equal(ctx.checkStoreStatus('kopi-kenangan').closed, true);
ctx.window.ADMIN_CATALOG_MODE = true;
const callbacks = {};
for (const name of ['orderForm', 'goCheckoutButton']) {
  ctx[name] = {addEventListener: (event, callback) => { callbacks[name] = callback; }};
  const start = source.indexOf(name + '.addEventListener("' + (name === 'orderForm' ? 'submit' : 'click') + '"');
  const end = source.indexOf('\n});', start) + 4;
  vm.runInContext(source.slice(start, end), ctx);
}
(async () => {
  let prevented = false;
  await callbacks.orderForm({preventDefault: () => { prevented = true; }});
  await callbacks.goCheckoutButton();
  assert(prevented);
  console.log('Admin preview isolates cart storage; customer closures and read-only checkout guards passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
