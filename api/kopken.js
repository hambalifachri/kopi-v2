import {readSplashCatalog} from '../server/splash-catalog.js';
import {readJulsCache} from '../server/juls-catalog-cache.js';
import productCodes from '../server/kopken-product-codes.json' with { type: 'json' };
// Public browser API used by Dibeliin; outlet reference prices never replace our selling prices.
const BASE = 'https://db.akzara.id';
const PUBLIC_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InpubWtqbHh2d3N3cW9iZmxldXB1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njg4Mjc2NjksImV4cCI6MjA4NDQwMzY2OX0.3an86_X5-KwdVcE9jIOP2v-mJiQQe_UV55uYV0AuIXk";
const FALLBACK = 'https://fhtangtfrbpixfjuspta.supabase.co/functions/v1/kopken-catalog';
const SOURCE = 'catalog-provider';
const headers = { apikey: PUBLIC_KEY, Authorization: 'Bearer '+PUBLIC_KEY };
export async function rows(table, params) {
  const response = await fetch(BASE+'/rest/v1/'+table+'?'+new URLSearchParams(params), {headers,signal:AbortSignal.timeout(6500)});
  if (!response.ok) throw new Error('Source unavailable');
  const data=await response.json();if(!Array.isArray(data))throw new Error('Invalid source');return data;
}
function outletRow(o) {
  return {code:o.code,name:o.name,address:o.address||'',isOpen:typeof o.is_open==='boolean'?o.is_open:null,openStatus:o.open_status||''};
}
export function normalizeMenu(catalog, stock, code) {
  if(!stock.length)throw new Error('No outlet inventory');
  const byCode=new Map(stock.map(p=>[String(p.product_code),p]));const groups=new Map();
  for(const p of catalog){const inventory=byCode.get(String(p.product_code));if(!inventory||!p.name)continue;
    for(const name of Array.isArray(p.categories)&&p.categories.length?p.categories:['Food']){
      if(!groups.has(name))groups.set(name,[]);
      groups.get(name).push({id:p.product_code,name:p.name,brand:'Kopi Kenangan',image:p.image_url,
        catalog_only:true,is_sold_out:inventory.is_sold_out===true,
        outlet_regular_price: Number(inventory.regular_price) || undefined,
        outlet_large_price: Number(inventory.large_price) || undefined});
    }
  }
  if(!groups.size)throw new Error('Incomplete outlet catalog');
  return {outletCode:code,source:SOURCE,checkedAt:new Date().toISOString(),payload:{data:{menu_groups:[...groups].map(([group_name,menu_products])=>({group_name,menu_products}))}}};
}
const KLIK_KOPI_BASE = "https://jasdorin-byklikkopi.vercel.app";
let catalogSession = null;

async function newCatalogSession() {
  const response = await fetch(KLIK_KOPI_BASE + "/api/kopken/session", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error("Sesi sumber katalog gagal");
  const cookie = response.headers.getSetCookie().map(value => value.split(";")[0]).join("; ");
  if (!cookie) throw new Error("Sesi katalog tidak tersedia");
  return { cookie, expiresAt: Date.now() + 10 * 60 * 1000 };
}

async function klikKopi(path) {
  if (!catalogSession) catalogSession = newCatalogSession().catch(error => { catalogSession = null; throw error; });
  let session = await catalogSession;
  if (session.expiresAt <= Date.now()) {
    catalogSession = newCatalogSession().catch(error => { catalogSession = null; throw error; });
    session = await catalogSession;
  }
  const request = () => fetch(KLIK_KOPI_BASE + "/api/kopken/" + path, {
    headers: { Accept: "application/json", Cookie: session.cookie },
    cache: "no-store", signal: AbortSignal.timeout(12000),
  });
  let response = await request();
  if (response.status === 401) {
    catalogSession = newCatalogSession().catch(error => { catalogSession = null; throw error; });
    session = await catalogSession;
    response = await request();
  }
  if (!response.ok) throw new Error("Sumber katalog belum tersedia");
  return response.json();
}

function klikOutlet(outlet) {
  return { code: outlet.code, name: outlet.name, address: outlet.address || "",
    category: outlet.category || "", isOpen: null,
    openStatus: "" };
}

export function readLargeSizing(detail, code) {
  if (detail.storeCode && detail.storeCode !== code) throw new Error("Rincian ukuran berasal dari outlet berbeda");
  const size = detail.dimensions?.find(group => /^(size|cup-size)$/i.test(String(group.text || group.code).trim()));
  if (!Array.isArray(size?.values)) throw new Error("Rincian ukuran belum tersedia");
  const label = option => String(option.text || option.value || "").trim();
  const regular = size.values.find(option => /^(regular|reguler)$/i.test(label(option)));
  const large = size.values.find(option => /^large$/i.test(label(option)));
  if (!large) return { largeAvailable: false, largeSurcharge: null };
  if (!regular) throw new Error("Harga pembanding Regular belum tersedia");
  let surcharge;
  if (Array.isArray(detail.combinations) && detail.combinations.length) {
    const regularRows = detail.combinations.filter(row =>
      String(row.selectionKey).split(":").includes(`${size.code}-${regular.value}`));
    // Pair identical temperature, beans, milk and sugar, changing only size.
    const pair = regularRows.map(row => {
      const key = String(row.selectionKey).split(":").map(part =>
        part === `${size.code}-${regular.value}` ? `${size.code}-${large.value}` : part).join(":");
      const match = detail.combinations.find(candidate => candidate.selectionKey === key);
      return match ? { regular: row, large: match } : null;
    }).find(pair => pair && String(pair.regular.selectionKey).split(":").filter(Boolean).every(part => {
      const separator = part.indexOf("-");
      const group = part.slice(0, separator);
      return group === String(size.code) || detail.defaults?.[group] == null || String(detail.defaults[group]) === part.slice(separator + 1);
    }));
    if (!pair || pair.regular.origPrice == null || pair.large.origPrice == null) throw new Error("Harga kombinasi ukuran belum tersedia");
    surcharge = Number(pair.large.origPrice) - Number(pair.regular.origPrice);
  } else {
    if (large.addonPrice == null || regular.addonPrice == null) throw new Error("Harga ukuran belum tersedia");
    surcharge = Number(large.addonPrice) - Number(regular.addonPrice);
    if (surcharge === 0) throw new Error('Selisih ukuran kosong; periksa harga outlet');
  }
  if (!Number.isFinite(surcharge) || surcharge < 0) throw new Error("Harga ukuran belum valid");
  return { largeAvailable: true, largeSurcharge: surcharge };
}

async function primary(params) {
  const action = params.get("action");
  const source = "klik-kopi";
  if (action === "outlets") {
    const keyword = (params.get("keyword") || "").trim().slice(0, 100);
    if (keyword.length < 3) return { outlets: [], source };
    const data = await klikKopi("outlets?" + new URLSearchParams({ q: keyword }));
    if (!Array.isArray(data.outlets)) throw new Error("Daftar outlet tidak valid");
    return { outlets: data.outlets.filter(o => o.code && o.name).map(klikOutlet), source, page: 1, hasMore: false };
  }
  const code = params.get("outletCode") || "";
  if (!/^[a-zA-Z0-9._-]{2,80}$/.test(code)) throw new Error("Kode outlet tidak valid");
  if (action === "size-options") {
    const productId = params.get("productId") || "";
    if (!/^[a-zA-Z0-9._-]{1,100}$/.test(productId)) throw new Error("Kode produk tidak valid");
    const detail = await klikKopi("product-options?" + new URLSearchParams({ outletRef: code, productId, priceTier: "regular" }));
    if (String(detail.productId) !== productId) throw new Error("Rincian produk tidak cocok");
    return { outletCode: code, productId, source, ...readLargeSizing(detail, code) };
  }
  const data = await klikKopi("menu?" + new URLSearchParams({ outletRef: code, priceTier: "normal" }));
  if (!Array.isArray(data.menu) || data.storeCode && data.storeCode !== code) throw new Error("Menu outlet tidak valid");
  if (action === "status") {
    const status = data.isClosed === true || data.checkoutAllowed === false ? "closed"
      : data.isClosed === false && data.checkoutAllowed === true ? "open" : "unknown";
    return { outletCode: code, source, status,
      message: status === "open" ? "Outlet menerima pesanan" : status === "closed" ? "Outlet belum menerima pesanan" : "",
      checkedAt: new Date().toISOString() };
  }
  const groups = new Map();
  const aliases = { "Kopi": "Coffee", "Non-Kopi": "Non Coffee", "Frappe": "Kenangan Frappe", "Oatside": "Oatside Series" };
  for (const product of data.menu) {
    if (!product.id || !product.name) continue;
    const category = product.sourceCategory || product.category || "Food";
    const name = aliases[category] || category;
    for (const groupName of product.isNew === true ? ["Baru!", name] : [name]) {
    if (!groups.has(groupName)) groups.set(groupName, []);
    groups.get(groupName).push({ id: product.productCode || product.code || product.id,
      name: product.name, image: product.img, brand: "Kopi Kenangan",
      catalog_only: true, is_sold_out: product.isSoldOut === true,
      api_large_sizing: true, options_product_id: String(product.id),
      outlet_regular_price: Number(product.origPrice) || undefined });
    }
  }
  if (!groups.size) throw new Error("Menu kosong");
  return { outletCode: code, source, checkedAt: new Date().toISOString(),
    upstreamSource: data.source || "", stockFresh: data.stockFresh === true,
    payload: { data: { is_closed: data.isClosed, menu_groups: [...groups].map(([group_name,menu_products]) => ({group_name,menu_products})) } } };
}

async function readOutletStockSizing(code, productId) {
  const [catalog, stock] = await Promise.all([
    klikKopi("menu?" + new URLSearchParams({ outletRef: code, priceTier: "normal" })),
    rows("store_menus", {
      select: "product_code,regular_price,large_price",
      store_code: "eq." + code,
      limit: "1000",
    }),
  ]);
  if (catalog.storeCode !== code) throw new Error("Menu berasal dari outlet berbeda");
  const product = catalog.menu?.find(item => String(item.id) === productId);
  if (!product?.productCode || product.allowLarge !== true) throw new Error("Large belum terkonfirmasi");
  // Some catalogue responses replace official product codes with internal IDs.
  // The saved catalogue supplies identity only; prices still come from this outlet.
  const officialCode = productCodes[String(product.name || '').trim().replace(/\s+/g, ' ').toLowerCase()];
  const matches = stock.filter(row => [String(product.productCode), officialCode].includes(String(row.product_code)));
  const regular = Number(matches[0]?.regular_price);
  const large = Number(matches[0]?.large_price);
  if (matches.length !== 1 || !Number.isFinite(regular) || regular <= 0 ||
      regular !== Number(product.origPrice) || !Number.isFinite(large) || large < regular) {
    throw new Error("Harga ukuran outlet belum cocok");
  }
  return { outletCode: code, productId, source: SOURCE, largeAvailable: true, largeSurcharge: large - regular };
}

export function readVerifiedStockSizing(catalog, stock, code, productId) {
  if (catalog.outletCode !== code) throw new Error('Outlet ukuran tidak cocok');
  const product = catalog.payload?.data?.menu_groups?.flatMap(group => group.menu_products || [])
    .find(item => String(item.id) === productId);
  const matches = stock.filter(row => String(row.product_code) === productId);
  const regular = Number(matches[0]?.regular_price), large = Number(matches[0]?.large_price);
  if (!product || matches.length !== 1 || regular <= 0 || regular !== Number(product.outlet_regular_price) ||
      !Number.isFinite(large) || large <= regular) throw new Error('Harga ukuran outlet belum cocok');
  return {outletCode: code, productId, source: 'catalog-provider', largeAvailable: true, largeSurcharge: large - regular};
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method tidak didukung' });
  const params = new URL(req.url, 'https://local.invalid').searchParams;
  if (!['outlets', 'live-menu', 'status', 'size-options'].includes(params.get('action'))) return res.status(400).json({ error: 'Action tidak valid' });
  try { return res.status(200).json(await readJulsCache(params)); }
  catch { /* Existing providers remain available while the Juls cache is warming. */ }
  try {
    if(params.get('action')==='size-options'){
      const code=params.get('outletCode'),productId=params.get('productId');
      const [catalog,stock]=await Promise.all([readSplashCatalog(new URLSearchParams({action:'live-menu',outletCode:code})),rows('store_menus',{select:'product_code,regular_price,large_price',store_code:'eq.'+code,product_code:'eq.'+productId,limit:'2'})]);
      return res.status(200).json(readVerifiedStockSizing(catalog,stock,code,productId));
    }
    return res.status(200).json(await readSplashCatalog(params));
  } catch { /* Continue through the existing fallback sources. */ }
  try { return res.status(200).json(await primary(params)); }
  catch {
    try { return res.status(200).json(await cachedCatalog(params)); }
    catch { /* Keep the private project catalogue as the final fallback. */ }
    if (params.get('action') === 'size-options') {
      const code = params.get('outletCode') || '';
      const productId = params.get('productId') || '';
      if (!/^[a-zA-Z0-9._-]{2,80}$/.test(code) || !/^[a-zA-Z0-9._-]{1,100}$/.test(productId)) {
        return res.status(400).json({ error: 'Kode outlet atau produk tidak valid.' });
      }
      try {
        return res.status(200).json(await readOutletStockSizing(code, productId));
      } catch { /* Try the captured official prices below. */ }
      try {
        const headers = { Accept: 'application/json' };
        for (const key of ['apikey', 'authorization']) if (typeof req.headers?.[key] === 'string') headers[key] = req.headers[key];
        const response = await fetch(`${FALLBACK}?${new URLSearchParams({ action: 'menu', outletCode: code })}`, { headers, signal: AbortSignal.timeout(10000) });
        if (!response.ok) throw new Error('Ukuran tersimpan belum tersedia');
        const catalog = await response.json();
        const detail = catalog.payload?.official_size_options?.[productId];
        if (catalog.outletCode !== code || detail?.storeCode !== code || String(detail?.productId) !== productId) throw new Error('Ukuran tersimpan tidak cocok');
        return res.status(200).json({ outletCode: code, productId, source: 'vsphone-official-capture', capturedAt: detail.capturedAt, ...readLargeSizing(detail, code) });
      } catch {
        return res.status(503).json({ error: 'Harga ukuran belum bisa diperiksa. Coba lagi.' });
      }
    }
    try {
      const headers = { Accept: 'application/json' };
      for (const key of ['apikey', 'authorization']) if (typeof req.headers[key] === 'string') headers[key] = req.headers[key];
      const response = await fetch(`${FALLBACK}?${params}`, { headers, signal: AbortSignal.timeout(10000) });
      const body = await response.json();
      return res.status(response.status).json(body);
    } catch { return res.status(503).json({ error: 'Layanan outlet dan cadangan sementara tidak tersedia' }); }
  }
}

async function cachedCatalog(params) {
  const action = params.get('action');
  const code = params.get('outletCode') || '';
  if (action === 'outlets') {
    const keyword = (params.get('keyword') || '').replace(/([^\W\d_])(\d)/g, '$1 $2')
      .replace(/[^\p{L}\p{N}\s-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0,100);
    if (keyword.length < 3) return {source:'supabase-cache',outlets:[],hasMore:false};
    const words = keyword.split(' ').filter(word => word.length >= 3 && !/^(ruko|kopi|kenangan)$/i.test(word));
    for (const term of [...new Set([keyword,...words])]) {
      const found = await rows('outlets',{select:'code,name,address',brand:'eq.kenangan',
        or:`(name.ilike.*${term}*,address.ilike.*${term}*)`,order:'name.asc',limit:'30'});
      if (found.length) return {source:'supabase-cache',outlets:found.map(o=>({...o,isOpen:null,openStatus:''})),hasMore:false};
    }
    return {source:'supabase-cache',outlets:[],hasMore:false};
  }
  if (!/^[a-zA-Z0-9._-]{2,80}$/.test(code)) throw Error('Kode outlet tidak valid');
  if (action === 'status') {
    const found = await rows('outlets',{select:'code',brand:'eq.kenangan',code:'eq.'+code,limit:'1'});
    if (!found.length) throw Error('Outlet tidak ditemukan');
    return {outletCode:code,source:'supabase-cache',status:'unknown',
      message:'Sumber status live sedang tidak tersedia. Konfirmasi buka/tutup ke admin.',checkedAt:new Date().toISOString()};
  }
  const stock = await rows('store_menus',{select:'product_code,regular_price,large_price,is_sold_out',store_code:'eq.'+code,limit:'1000'});
  if (action === 'size-options') {
    const id=params.get('productId');
    const matched=stock.filter(p=>String(p.product_code)===id);
    const regular=Number(matched[0]?.regular_price),large=Number(matched[0]?.large_price);
    if(matched.length!==1 || !(regular>0) || !(large>regular))throw Error('Harga ukuran belum tersedia');
    return {outletCode:code,productId:id,source:'catalog-provider',largeAvailable:true,largeSurcharge:large-regular};
  }
  const products = await rows('menu_items',{select:'product_code,name,categories,image_url',brand:'eq.kenangan',product_code:'not.is.null',limit:'1000'});
  return {...normalizeMenu(products,stock,code),source:'supabase-cache'};
}

export async function refreshSourceMenu(brand,code) {
 if(!['tomoro'].includes(brand))throw Error('Invalid brand');
 try {await fetch(BASE+'/functions/v1/sync-'+brand+'-menu',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({store_code:code}),signal:AbortSignal.timeout(5000)});}catch{}
}
