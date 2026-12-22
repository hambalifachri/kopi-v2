const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

const KOPKEN_API_BASE = "https://apps.kopikenangan.com/kk-api-kopikenangan";

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

function kopkenHeaders(env, path) {
  const isMenuRequest = path.includes("/api/product/");
  return {
    accept: "application/json",
    "accept-language": "id-ID,id;q=0.9",
    appid: "kopikenangan",
    appsflyer_id: isMenuRequest ? (env.KOPKEN_MENU_APPSFLYER_ID || env.KOPKEN_APPSFLYER_ID) : env.KOPKEN_APPSFLYER_ID,
    authorization: isMenuRequest ? (env.KOPKEN_MENU_AUTHORIZATION || env.KOPKEN_AUTHORIZATION) : env.KOPKEN_AUTHORIZATION,
    clsignature: isMenuRequest ? (env.KOPKEN_MENU_CLSIGNATURE || env.KOPKEN_CLSIGNATURE) : env.KOPKEN_CLSIGNATURE,
    "content-type": "application/json",
    deviceid: isMenuRequest ? (env.KOPKEN_MENU_DEVICE_ID || env.KOPKEN_DEVICE_ID) : env.KOPKEN_DEVICE_ID,
    devicetype: "Android",
    gopay_v2: "true",
    gopay_v3: "true",
    islogin: "true",
    language: "id",
    sign_version: env.KOPKEN_SIGN_VERSION || "256",
    supportsharebuy: "true",
    timezone: "25200",
    "user-agent": isMenuRequest ? (env.KOPKEN_MENU_USER_AGENT || env.KOPKEN_USER_AGENT || "Dart/3.12 (dart:io)") : (env.KOPKEN_USER_AGENT || "Dart/3.12 (dart:io)"),
    version: isMenuRequest ? (env.KOPKEN_MENU_VERSION || env.KOPKEN_VERSION || "126.08.13") : (env.KOPKEN_VERSION || "126.08.13"),
    versioncode: isMenuRequest ? (env.KOPKEN_MENU_VERSION_CODE || env.KOPKEN_VERSION_CODE || "378") : (env.KOPKEN_VERSION_CODE || "378"),
    wtoken: isMenuRequest ? (env.KOPKEN_MENU_WTOKEN || env.KOPKEN_WTOKEN) : env.KOPKEN_WTOKEN,
  };
}

async function fetchKopken(path, body, env) {
  const requiredConfig = [
    "KOPKEN_WTOKEN",
    "KOPKEN_CLSIGNATURE",
    "KOPKEN_AUTHORIZATION",
    "KOPKEN_APPSFLYER_ID",
    "KOPKEN_DEVICE_ID",
  ];
  const missingConfig = requiredConfig.filter((name) => !env[name]);
  if (missingConfig.length) {
    throw new Error(`Konfigurasi API belum lengkap: ${missingConfig.join(", ")}`);
  }

  const response = await fetch(`${KOPKEN_API_BASE}${path}`, {
    method: "POST",
    headers: kopkenHeaders(env, path),
    body: JSON.stringify(body),
  });
  const contentType = response.headers.get("content-type") || "";
  const text = await response.text();

  if (!response.ok || !contentType.includes("application/json")) {
    const preview = text.replace(/\s+/g, " ").slice(0, 180);
    throw new Error(`API Kopi Kenangan gagal (${response.status}, ${contentType || "tanpa content-type"}): ${preview}`);
  }

  const result = JSON.parse(text);
  if (result?.error_code != null && result.error_code !== 0) throw new Error("Sumber resmi menolak permintaan; periksa sesi API yang dikonfigurasi.");
  return result;
}

async function searchOutlets(url, env) {
  const keyword = (url.searchParams.get("keyword") || "").trim();
  if (keyword.length < 3) return jsonResponse({ outlets: [], total: 0, page: 1, hasMore: false });

  const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
  const raw = await fetchKopken("/api/store/query_pageable_store", {
    fuzzy_name: keyword,
    lat: Number(url.searchParams.get("lat")) || -6.2074218,
    lng: Number(url.searchParams.get("lng")) || 106.7342224,
    deliverable: 0,
    order_type: [],
    page: { page_index: page, page_size: 10 },
    brand_codes: [],
    disable_delivery_distance_limit: true,
  }, env);

  const stores = Array.isArray(raw?.data?.store) ? raw.data.store : [];
  const outlets = stores
    .filter((store) => store?.code && store?.name && store.brand_and_image?.some((brand) => brand.brand_code === 1))
    .map((store) => ({
      code: store.code,
      name: `Kopi Kenangan - ${store.name}`,
      address: store.address || "",
      city: store.area || "",
      category: store.category || "",
      lat: Number(store.latitude) || null,
      lng: Number(store.longitude) || null,
      isOpen: store.is_open === false ? false : store.is_open === true && store.available === 1 && store.status === "Active" ? true : null,
      openStatus: store.open_status || (store.is_open === false ? "Outlet sedang tutup" : ""),
      openTime: store.open || "",
      closeTime: store.real_close_time || store.close || "",
      phone: store.phone || "",
    }));

  const total = Number(raw?.data?.total) || outlets.length;
  const pages = Number(raw?.data?.pages) || 1;
  return jsonResponse({ outlets, total, page, hasMore: page < pages, source: "kopken-official", checkedAt: new Date().toISOString() });
}

async function loadOutletStatus(url, env) {
  const code = url.searchParams.get('outletCode') || url.searchParams.get('store_code') || '';
  if (!/^[a-zA-Z0-9._-]{2,80}$/.test(code)) return jsonResponse({ok:false,error:'Kode outlet tidak valid'},400);
  const keyword = (url.searchParams.get('outletName') || url.searchParams.get('keyword') || code).trim();
  for (let page=1; page<=5; page++) {
    const search = new URL(url);search.searchParams.set('keyword',keyword);search.searchParams.set('page',String(page));
    const response = await searchOutlets(search,env);const result = await response.json();
    const outlet = result.outlets.find(outlet => outlet.code === code);
    if (outlet) return jsonResponse({outletCode:code,source:'kopken-official',
      status:outlet.isOpen === true ? 'open' : outlet.isOpen === false ? 'closed' : 'unknown',
      message:outlet.openStatus,checkedAt:new Date().toISOString()});
    if (!result.hasMore) break;
  }
  return jsonResponse({outletCode:code,source:'kopken-official',status:'unknown',message:'Identitas outlet belum ditemukan pada hasil sumber resmi.',checkedAt:new Date().toISOString()});
}

export function normalizeMenuResponse(raw, outletCode, accountId = null) {
  if (raw?.ok === false || (raw?.error_code != null && raw.error_code !== 0)) throw new Error('Sumber menu melaporkan kegagalan');
  const sourceCode = raw?.store_code || raw?.data?.store_code;
  if (sourceCode && sourceCode !== outletCode) throw new Error('Menu berasal dari outlet berbeda');
  const sourceGroups = raw?.groups ?? raw?.data?.menu_groups;
  if (!Array.isArray(sourceGroups)) throw new Error('Struktur grup menu belum dikenali');
  const price = value => value != null && value !== '' && Number.isFinite(Number(value)) && Number(value) >= 0 ? Number(value) : null;
  const groups = sourceGroups.map(group => ({
    group_code: String(group.group_code || ''),
    group_name: String(group.group_name || ''),
    products: (group.products || group.menu_products || []).map(product => ({
      product_code: String(product.product_code || product.id || ''),
      name: String(product.name || product.title || ''),
      desc: String(product.desc || product.description || ''),
      image: product.image || product.image_url || null,
      price: price(product.price),
      orig_price: price(product.orig_price),
      sold_out: product.sold_out === true || product.is_sold_out === true,
      is_combo: product.is_combo === true || product.is_combo_v2 === true,
      skus: (Array.isArray(product.skus) ? product.skus : []).map(sku => ({
        sku: String(sku.sku || ''), name: String(sku.name || ''), price: price(sku.price),
        available: typeof sku.available === 'boolean' ? sku.available : null,
      })),
    })).filter(product => product.product_code && product.name),
  }));
  const id = Number(accountId);
  return {ok:true,account_id:Number.isSafeInteger(id) && id > 0 ? id : null,
    store_code:outletCode,jumlah_grup:groups.length,groups};
}

async function loadMenu(url, env, body = null) {
  const normalized = ['/menu', '/api/v1/menu'].includes(url.pathname);
  const outletCode = body?.store_code || url.searchParams.get("store_code") || url.searchParams.get("outletCode") || (normalized ? '' : 'JKT.RKMRYSN');
  if (!/^[a-zA-Z0-9._-]{2,80}$/.test(outletCode)) return jsonResponse({ok:false,error:'store_code wajib dan harus valid'},400);
  const raw = await fetchKopken("/api/product/query_product_menu", {
    store_code: outletCode,
    voucher_code: null,
    product_without_promo: true,
    display_combo_v2: true,
    for_shipping: false,
    display_merchandise_product: true,
    display_mix_match_optional: true,
    support_discount_percentage: true,
  }, env);
  return jsonResponse(normalized ? normalizeMenuResponse(raw, outletCode, env.KOPKEN_ACCOUNT_ID) : raw);
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { headers: CORS_HEADERS });
    const url = new URL(request.url);
    const isMenuPost = request.method === 'POST' && ['/menu','/api/v1/menu'].includes(url.pathname);
    if (request.method !== "GET" && !isMenuPost) return jsonResponse({ ok:false,error: "Method tidak didukung" }, 405);

    try {
      let body = null;
      if (isMenuPost) {
        try { body = await request.json(); } catch { return jsonResponse({ok:false,error:'Body harus berupa JSON yang valid'},400); }
      }
      if (url.pathname === '/outlets') return await searchOutlets(url,env);
      if (url.pathname === '/status') return await loadOutletStatus(url,env);
      if (['/','/menu','/api/v1/menu'].includes(url.pathname)) return await loadMenu(url,env,body);
      return jsonResponse({ok:false,error:'Endpoint tidak ditemukan'},404);
    } catch (error) {
      return jsonResponse({ ok:false,error: error.message || "API sedang tidak tersedia" }, 502);
    }
  },
};
