// Public catalogue adapter. Credentials remain on the hosting server.
const ORIGIN = 'https://kopienakeuun.com';
const SOURCE = 'kopienakeuun';
const cache = new Map();
const pending = new Map();
let accountCache;

export function isConfigured(env = process.env) {
  return Boolean(env.KOPIENAKEUUN_API_KEY);
}

function validCode(code) {
  if (!/^[a-zA-Z0-9._-]{2,80}$/.test(code || '')) throw Error('Kode outlet tidak valid');
}

function positive(value) {
  return value != null && Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : undefined;
}

async function memo(key, task, ttl = 45000) {
  const saved = cache.get(key);
  if (saved?.until > Date.now()) return saved.value;
  if (pending.has(key)) return pending.get(key);
  const request = task().then(value => {
    if (cache.size >= 128) cache.delete(cache.keys().next().value);
    cache.set(key, {value, until: Date.now() + ttl});
    return value;
  }).finally(() => pending.delete(key));
  pending.set(key, request);
  return request;
}

async function call(path, body, env, fetcher) {
  if (!isConfigured(env)) throw Error('Sumber katalog belum dikonfigurasi');
  const response = await fetcher(ORIGIN + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {'X-API-Key': env.KOPIENAKEUUN_API_KEY, 'Content-Type': 'application/json', Accept: 'application/json'},
    ...(body === undefined ? {} : {body: JSON.stringify(body)}),
    redirect: 'error', signal: AbortSignal.timeout(9000),
  });
  if (!response.ok) throw Error('Sumber katalog tidak tersedia');
  const result = await response.json();
  if (result?.ok !== true) throw Error('Sumber katalog belum mengonfirmasi hasil');
  return result;
}

async function account(env, fetcher) {
  const configured = Number(env.KOPIENAKEUUN_ACCOUNT_ID);
  if (Number.isSafeInteger(configured) && configured > 0) return configured;
  if (accountCache?.until > Date.now() && accountCache.key === env.KOPIENAKEUUN_API_KEY) return accountCache.id;
  const result = await call('/api/v1/accounts', undefined, env, fetcher);
  const accounts = (result.accounts || []).filter(item =>
    Number.isSafeInteger(Number(item.account_id ?? item.id)) && Number(item.account_id ?? item.id) > 0 &&
    (!item.status || item.status === 'ACTIVE'));
  if (!accounts.length) throw Error('Akun pembaca menu belum tersedia');
  const id = Number(accounts[0].account_id ?? accounts[0].id);
  accountCache = {id, key: env.KOPIENAKEUUN_API_KEY, until: Date.now() + 300000};
  return id;
}

export function normalizeOutlets(result) {
  if (!Array.isArray(result.outlets)) throw Error('Schema outlet belum cocok');
  return {source: SOURCE, page: 1, hasMore: false, outlets: result.outlets
    .filter(item => item.store_code && item.name)
    .map(item => ({code: String(item.store_code), name: String(item.name), address: String(item.address || ''),
      openTime: typeof item.open === 'string' ? item.open : '',
      closeTime: typeof item.close === 'string' ? item.close : '',
      // Operating hours are not a live availability check.
      isOpen: typeof item.is_open === 'boolean' ? item.is_open : null,
      openStatus: typeof item.open_status === 'string' ? item.open_status : ''}))};
}

export function skuSizing(product) {
  const skus = Array.isArray(product.skus) ? product.skus : [];
  const regular = skus.filter(sku => /^(regular|reguler)$/i.test(String(sku.name || '').trim()));
  const large = skus.filter(sku => /^large$/i.test(String(sku.name || '').trim()));
  if (regular.length !== 1 || large.length !== 1 || regular[0].available !== true || large[0].available !== true) return null;
  const explicitRegular = positive(regular[0].orig_price), explicitLarge = positive(large[0].orig_price);
  let base, total;
  if (explicitRegular && explicitLarge) { base = explicitRegular; total = explicitLarge; }
  else if (!explicitRegular && !explicitLarge && positive(regular[0].price) === positive(product.orig_price || product.price)) {
    base = positive(regular[0].price); total = positive(large[0].price);
  }
  if (!base || !total || total < base) return null;
  return {largeAvailable: true, largeSurcharge: total-base, regularOfficialPrice: base, largeOfficialPrice: total};
}

export function normalizeMenu(result, code) {
  if (result.store_code !== code || !Array.isArray(result.groups)) throw Error('Menu tidak cocok dengan outlet');
  const groups = result.groups.map(group => ({group_name: String(group.group_name || ''),
    menu_products: (group.products || []).filter(product => product.product_code && product.name).map(product => {
      const sizing = skuSizing(product);
      return {id: String(product.product_code), name: String(product.name), image: product.image || null,
        brand: 'Kopi Kenangan', catalog_only: true, is_sold_out: product.sold_out === true,
        is_combo_v2: product.is_combo === true, api_large_sizing: true,
        options_product_id: String(product.product_code),
        outlet_regular_price: positive(product.orig_price) || positive(product.price),
        ...(sizing ? {outlet_large_price: sizing.largeOfficialPrice} : {})};
    })})).filter(group => group.menu_products.length);
  if (!groups.length) throw Error('Menu outlet kosong');
  return {outletCode: code, source: SOURCE, checkedAt: new Date().toISOString(),
    payload: {data: {menu_groups: groups}}};
}

export async function readCatalog(params, {env = process.env, fetcher = fetch} = {}) {
  const action = params.get('action');
  const cacheScope = env.KOPIENAKEUUN_API_KEY || '';
  if (action === 'outlets') {
    const keyword = (params.get('keyword') || '').trim().slice(0, 100);
    if (keyword.length < 3) return {source: SOURCE, outlets: [], hasMore: false};
    return memo(cacheScope + ':outlets:' + keyword.toLowerCase(), async () =>
      normalizeOutlets(await call('/api/v1/outlets', {name: keyword}, env, fetcher)), 30000);
  }
  const code = params.get('outletCode');
  validCode(code);
  if (!['live-menu', 'size-options'].includes(action)) throw Error('Action tidak tersedia pada sumber katalog');
  const data = await memo(cacheScope + ':menu:' + code, async () =>
    call('/api/v1/menu', {account_id: await account(env, fetcher), store_code: code}, env, fetcher));
  if (action === 'live-menu') return normalizeMenu(data, code);
  if (data.store_code !== code) throw Error('Ukuran berasal dari outlet berbeda');
  const productId = params.get('productId');
  const product = data.groups?.flatMap(group => group.products || []).find(item => String(item.product_code) === productId);
  const sizing = product && skuSizing(product);
  if (!sizing) throw Error('Metadata ukuran belum lengkap');
  return {outletCode: code, productId, source: SOURCE, ...sizing};
}
