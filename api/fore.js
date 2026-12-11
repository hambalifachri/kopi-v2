import { rows } from './kopken.js';

const OFFICIAL = 'https://omkboytvivjxoobyhumc.supabase.co/functions/v1/brand-catalog';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method tidak didukung' });
  const params = new URL(req.url, 'https://local.invalid').searchParams;
  const action = params.get('action');
  if (!['fore-outlets', 'fore-menu'].includes(action)) return res.status(400).json({ error: 'Action tidak valid' });
  const keyword = (params.get('keyword') || '').replace(/[^\p{L}\p{N}\s-]/gu, ' ').trim().slice(0, 100);
  const code = params.get('outletCode') || '';
  if (action === 'fore-outlets' && keyword.length < 3) return res.status(200).json({ outlets: [] });
  if (action === 'fore-menu' && !/^[a-zA-Z0-9._-]{1,80}$/.test(code)) return res.status(400).json({ error: 'Kode outlet tidak valid' });
  try {
    const headers = { Accept: 'application/json' };
    for (const key of ['apikey', 'authorization']) if (typeof req.headers[key] === 'string') headers[key] = req.headers[key];
    const response = await fetch(OFFICIAL + '?' + params, { headers, signal: AbortSignal.timeout(4000) });
    if (response.ok) {
      const body = await response.json();
      if (action === 'fore-outlets' ? Array.isArray(body.outlets) && body.outlets.length > 0 : Array.isArray(body.master) && Array.isArray(body.storeMenu)) return res.status(200).json(body);
    }
  } catch { /* Try the existing catalog below. */ }
  try {
    if (action === 'fore-outlets') {
      const outlets = await rows('outlets', { select: 'code,name,address', brand: 'eq.fore', is_active: 'eq.true', name: 'ilike.*' + keyword + '*', order: 'name.asc', limit: '30' });
      return res.status(200).json({ source: 'fore-cache', outlets: outlets.map(o => ({ ...o, city: o.address || '', is_open: null, open_status: '' })) });
    }
    const [master, storeMenu] = await Promise.all([
      rows('menu_items', { select: 'product_code,name,categories,image_url,regular_price,large_price', brand: 'eq.fore', is_available: 'eq.true', product_code: 'not.is.null', order: 'id.asc', limit: '1000' }),
      rows('store_menus', { select: 'product_code,is_sold_out,regular_price,large_price', store_code: 'eq.' + code, limit: '1000' }),
    ]);
    if (!master.length || !storeMenu.length) throw new Error('Katalog outlet Fore belum tersedia');
    return res.status(200).json({ master, storeMenu, source: 'fore-cache' });
  } catch {
    return res.status(503).json({ error: 'Menu atau outlet Fore belum bisa dimuat. Coba lagi.' });
  }
}
