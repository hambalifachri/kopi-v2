const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync(path.join(__dirname, '../script.js'), 'utf8');
const data = fs.readFileSync(path.join(__dirname, '../menu-data.js'), 'utf8');
const context = { menuItems: [], getCartBrandId: () => 'kopi-kenangan' };
vm.createContext(context);
vm.runInContext(data.slice(data.indexOf('const BRANDS_DATA ='), data.indexOf('const MENU_ITEMS_DATA ='))
  + '\nfunction getBrandById(id) { return BRANDS_DATA.find(brand => brand.id === id); }', context);
for (const name of ['getItemGroups', 'sortOrderItemsByCatalog']) {
  const start = source.indexOf('function ' + name + '(');
  vm.runInContext(source.slice(start, source.indexOf('\n}', start) + 2), context);
}
context.menuItems = [
  { id:'coffee', group:'coffee', name:'Mantan' },
  { id:'new', group:['coffee'], name:'Taro', isNew:true },
  { id:'non', group:'non-coffee', name:'Milo' },
  { id:'frappe', group:'kenangan-frappe', name:'Frappe' },
  { id:'toast', group:'kenangan-toast', name:'Toast' },
  { id:'food', group:'food', name:'Donut' },
];
const items = ['food', 'coffee', 'toast', 'non', 'new', 'frappe', 'coffee']
  .map((id, index) => ({ ...context.menuItems.find(item => item.id === id),
    qty: index + 1, options: { sugar: index === 1 ? 'No Sugar' : 'Normal Sugar' } }));
const before = JSON.stringify(items);
const result = context.sortOrderItemsByCatalog(items, 'kopi-kenangan');
assert.deepEqual(Array.from(result, item => item.id), ['new','coffee','coffee','non','frappe','toast','food']);
assert.deepEqual(Array.from(result.filter(item => item.id === 'coffee'), item => item.options.sugar), ['No Sugar','Normal Sugar']);
assert.equal(result.reduce((total, item) => total + item.qty, 0), items.reduce((total, item) => total + item.qty, 0));
assert.equal(JSON.stringify(items), before);
assert.deepEqual(context.menuItems[1].group, ['coffee']);
// The cart keeps Baru even when a subsequent catalogue response omits it.
context.menuItems = [
  { id:'caramel-macchiato', name:'Caramel Macchiato', group:'coffee' },
  { id:'kopken-live-4804341000', name:'Blueberry Cheesecake Frappe', group:'kenangan-frappe' },
];
const orderItems = [
  { id:'caramel-macchiato', name:'Caramel Macchiato', group:'coffee', qty:1 },
  { id:'kopken-live-4804341000', name:'Blueberry Cheesecake Frappe', group:'baru', qty:1 },
];
assert.deepEqual(Array.from(context.sortOrderItemsByCatalog(orderItems, 'kopi-kenangan'), item => item.name),
  ['Blueberry Cheesecake Frappe','Caramel Macchiato']);
assert.equal(context.menuItems[1].group, 'kenangan-frappe');
console.log('WhatsApp category order, new-item priority and distinct item options passed');
