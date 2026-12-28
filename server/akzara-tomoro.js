import { rows } from '../api/kopken.js';

export const TOMORO_SOURCE = 'tomoro-akzara';
const excluded = /ice[ -]?cream|es krim|frapp|master[ ._-]*s[ ._-]*o[ ._-]*e|\bsoe\b|jujutsu|kaisen|collab|kolaborasi|character cup|limited edition|one piece|sanrio|pokemon/i;

export function tomoroProducts(master, stock, sharedCatalog = false) {
  const inventory = new Map(stock.map(item => [String(item.product_code), item]));
  return master.flatMap(item => {
    const entry = sharedCatalog ? {small_price: item.small_price} : inventory.get(String(item.product_code));
    const label = [item.name, ...(item.categories || [])].join(' ');
    if (!entry || entry.is_sold_out === true || item.is_small_available !== true
      || !(Number(entry.small_price) > 0) || excluded.test(label)) return [];
    return [{ name: item.name, product_code: item.product_code, categories: item.categories,
      imageUrl: item.image_url, officialSmallPrice: Number(entry.small_price), catalog_only: true, smallAvailable: true }];
  });
}

export async function readAkzaraTomoro(action, params) {
  if (action === 'tomoro-outlets') {
    const keyword = (params.get('keyword') || '').replace(/[^\p{L}\p{N}\s-]/gu, ' ').trim().slice(0, 100);
    if (keyword.length < 3) return { source: TOMORO_SOURCE, outlets: [] };
    const found = await rows('outlets', { select: 'code,name,address,is_open,last_sync_at',
      brand: 'eq.tomoro', is_active: 'eq.true',
      or: '(name.ilike.*' + keyword + '*,address.ilike.*' + keyword + '*)', order: 'name.asc', limit: '30' });
    const now = Date.now();
    return { source: TOMORO_SOURCE, outlets: found.filter(item => item.code && item.name
      && !/bandara|airport|soekarno.?hatta|ngurah rai|juanda international|apt pranoto/i.test(item.name + ' ' + (item.address || '')))
      .slice(0, 15).map(item => {
        const age = now - Date.parse(item.last_sync_at);
        return { storeCode: item.code, storeName: item.name, storeAddress: item.address || '',
          isOpen: age >= -5000 && age < 300000 && typeof item.is_open === 'boolean' ? item.is_open : null,
          availabilityObservedAt: item.last_sync_at || null };
      }) };
  }
  const code = params.get('outletCode');
  const outlet = await rows('outlets', { select: 'code,name,address,last_sync_at', brand: 'eq.tomoro',
    code: 'eq.' + code, is_active: 'eq.true', limit: '1' });
  if (!outlet.length || /bandara|airport|soekarno.?hatta|ngurah rai|juanda international|apt pranoto/i.test(outlet[0].name + ' ' + (outlet[0].address || ''))) throw Error('Outlet Tomoro tidak tersedia');
  const [master, stock] = await Promise.all([
    rows('menu_items', { select: 'name,product_code,categories,image_url,is_small_available,small_price', brand: 'eq.tomoro', is_available: 'eq.true', limit: '1000' }),
    rows('store_menus', { select: 'product_code,small_price,is_sold_out', store_code: 'eq.' + code, limit: '1000' }),
  ]);
  const sharedCatalog = stock.length === 0;
  return { source: TOMORO_SOURCE, outletCode: code, menu: tomoroProducts(master, stock, sharedCatalog),
    updatedAt: outlet[0].last_sync_at || null, sharedCatalog };
}
