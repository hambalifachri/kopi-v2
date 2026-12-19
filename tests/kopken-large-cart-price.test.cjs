const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../script.js'), 'utf8');
function extract(name) {
  const start = source.indexOf('function ' + name + '(');
  return source.slice(start, source.indexOf('\n}', start) + 2);
}
const original = { id: 'butterscotch', name: 'Butterscotch Aren Latte', brand: 'kopi-kenangan',
  price: 15000, oldPrice: 21000, largePrice: 22000, hasOutletOfficialPrice: true };
const groups = [
  { key: 'size', options: [{ value: 'Large', price: 22000 }] },
  { key: 'topping', options: [{ value: 'Oreo', priceDelta: 6000 }] },
];
const ctx = {
  menuItems: [original], cart: new Map(), selections: { size: 'Large' },
  window: {}, getItemOptionGroups: () => groups,
  getKopkenPremiumOutletPromoSurcharge: () => 0,
  getKopkenPremiumOutletOfficialSurcharge: () => 0,
  getCleanSelectedOptions: () => ({ ...ctx.selections }), isFoodItem: () => false,
  canAddBrandToCart: () => true, checkKopkenItemLimit: () => '', supportsItemNotes: () => true,
  isResellerEligible: () => false, renderCart: () => {},
  getSelectedKopkenOutletSnapshot: () => ({ code: 'TEST' }),
  getBrandById: () => ({ label: 'Kopi Kenangan' }), getCartBrandId: () => 'kopi-kenangan',
  sortOrderItemsByCatalog: items => items,
  kopkenMinimumEnabled: false, kopkenMinimumOfficialTotal: 50000, kopkenMax3ItemsEnabled: false,
};
vm.createContext(ctx);
for (const name of ['getItemGroups', 'isPromoItem', 'isDisabledKopkenBundle', 'getMenuPriceValue', 'getOfficialItemPrice', 'calculateItemPrice', 'addItem',
  'serializeStoredOrderItem', 'buildStoredOrderBatches', 'buildKopkenOrderBatches']) {
  vm.runInContext(extract(name), ctx);
}
ctx.addItem(original.id);
const item = [...ctx.cart.values()][0];
assert.equal(item.price, 22000);
assert.equal(item.officialPrice, 28000);
assert.equal(item.voucherEligiblePrice, 28000);
// A focus refresh replaces the catalogue with Regular-only size metadata.
ctx.menuItems = [{ ...original, largePrice: undefined, noLarge: true }];
assert.equal(ctx.getOfficialItemPrice(item), 28000);
ctx.menuItems = [];
assert.equal(ctx.getOfficialItemPrice(item, true), 28000);
assert.equal(ctx.serializeStoredOrderItem(item).officialPrice, 28000);
const milo = { id: 'milo', name: 'Milo Dinosaurus', brand: 'kopi-kenangan',
  oldPrice: 24000, price: 15500, options: {}, qty: 1, cartKey: 'milo', hasOutletOfficialPrice: true };
const batches = ctx.buildStoredOrderBatches([item, milo]);
assert.equal(batches[0].officialTotal, 52000);
assert.equal(batches[0].voucherEligibleTotal, 52000);
assert.equal(batches[0].voucherKind, 'minimum_50000');
ctx.cart.clear(); ctx.menuItems = [original]; ctx.selections = { size: 'Large', topping: 'Oreo' };
ctx.addItem(original.id);
const toppingItem = [...ctx.cart.values()][0];
ctx.menuItems = [];
assert.equal(ctx.getOfficialItemPrice(toppingItem), 34000);
assert.equal(ctx.getOfficialItemPrice(toppingItem, true), 28000);
const fresh = { ...original, oldLargePrice: 30000 };
assert.equal(ctx.getOfficialItemPrice({ ...toppingItem, options: { size: 'Large' } }, true, fresh), 30000);
ctx.cart.clear();
ctx.menuItems = [{ ...original, id: 'bundle-test', group: 'promo-50k' }];
ctx.addItem('bundle-test');
assert.equal(ctx.cart.size, 0, 'stale bundle links cannot add a retired package');
console.log('Large pricing survives catalogue refresh and restore; batch voucher base and topping exclusion passed');
