// ==========================================
// KONEKSI DINAMIS SUPABASE (MINIMAL ORDER)
// ==========================================
// URL sudah dibersihkan (tanpa /rest/v1/)
const MY_SUPABASE_URL = "https://fhtangtfrbpixfjuspta.supabase.co";
const MY_SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZodGFuZ3RmcmJwaXhmanVzcHRhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc2NDU4MDMsImV4cCI6MjExMzIyMTgwM30.MirdxxQARtU2mJYKoapEE7GeHImhs4GD5D4ps6yuX9M";

// Variabel bawaan
let kopkenMinimumEnabled = false;
let kopkenMax3ItemsEnabled = false;
let kopkenMinimumOfficialTotal = 50000;
let allStoresClosed = false;
let globalStoreClosedMessage = "Maaf, semua toko sedang tutup sementara. Silakan kembali lagi nanti.";
let kopkenStoreClosed = false;
let tomoroStoreClosed = false;
let foreStoreClosed = false;
let jumatanClosedEnabled = true;
let jumatanStartTime = "12:00";
let jumatanEndTime = "13:00";
let jumatanClosedMessage = "Maaf, toko sedang istirahat untuk ibadah Sholat Jumat dan akan buka kembali pukul 13:00 WIB.";
let storeSettingsClient = null;
let storeSettingsReady = false;

async function fetchStoreSettings(requireFresh = false) {
  try {
    // Pastikan library dari HTML sudah terbaca
    if (!window.supabase) throw new Error("Pemeriksaan aturan pesanan belum siap. Muat ulang halaman lalu coba lagi sebelum transfer."); 
    
    // Buat client khusus untuk membaca settingan
    if (!storeSettingsClient) {
      storeSettingsClient = window.supabase.createClient(MY_SUPABASE_URL, MY_SUPABASE_ANON_KEY, { auth: { persistSession: false }, global: { fetch: (url, options = {}) => fetch(url, { ...options, cache: "no-store", signal: AbortSignal.timeout(10000) }) } });
    }
    
    // Read one settings snapshot. Missing optional columns use their defaults.
    const { data, error } = await storeSettingsClient.from('app_settings').select('*').limit(1);
    if (error || !Array.isArray(data) || !data.length) {
      throw new Error("Aturan pesanan belum dapat diperiksa. Periksa koneksi lalu coba lagi sebelum transfer.");
    }
    if (data && data.length > 0) {
      const settings = data[0];
      if (typeof settings.kopken_minimum_enabled !== "boolean"
          || !Number.isFinite(Number(settings.kopken_minimum_official_total))
          || Number(settings.kopken_minimum_official_total) <= 0) {
        throw new Error("Aturan pesanan belum valid. Hubungi admin sebelum transfer.");
      }
      const minimum70Enabled = settings.kopken_minimum_70000_enabled === true;
      const minimumEnabled = minimum70Enabled || settings.kopken_minimum_enabled;
      const max3ItemsEnabled = settings.kopken_max_3_items_enabled === true;
      const configuredTotal = minimum70Enabled ? 70000 : Number(settings.kopken_minimum_official_total);
      const batchRulesChanged = !storeSettingsReady
        || minimumEnabled !== kopkenMinimumEnabled
        || max3ItemsEnabled !== kopkenMax3ItemsEnabled
        || configuredTotal !== kopkenMinimumOfficialTotal;
      const previousClosedState = allStoresClosed;
      kopkenMinimumEnabled = minimumEnabled;
      kopkenMax3ItemsEnabled = max3ItemsEnabled;
      kopkenMinimumOfficialTotal = configuredTotal;
      storeSettingsReady = true;
      allStoresClosed = settings.all_stores_closed === true;
      globalStoreClosedMessage = String(settings.store_closed_message || globalStoreClosedMessage).trim();
      kopkenStoreClosed = settings.kopken_store_closed === true;
      tomoroStoreClosed = settings.tomoro_store_closed === true;
      foreStoreClosed = settings.fore_store_closed === true;
      jumatanClosedEnabled = settings.jumatan_closed_enabled !== false;
      jumatanStartTime = String(settings.jumatan_start_time || jumatanStartTime).slice(0, 5);
      jumatanEndTime = String(settings.jumatan_end_time || jumatanEndTime).slice(0, 5);
      jumatanClosedMessage = String(settings.jumatan_closed_message || jumatanClosedMessage).trim();
      updatePromoLabelVisibility();
      if (batchRulesChanged && cart.size && getCartBrandId() === "kopi-kenangan") renderCart();
      if (previousClosedState !== allStoresClosed && typeof renderMenu === "function") renderMenu();
      const kopkenMinOrder = kopkenMinimumEnabled ? "aktif" : "nonaktif";
      console.log("⚡ Aturan minimal order hari ini dari Supabase:", kopkenMinOrder);
    }
    return true;
  } catch (error) {
    console.warn("Gagal memuat aturan pesanan:", error.message);
    if (requireFresh) throw error;
    return false;
  }
}

// Jalankan saat web dibuka
fetchStoreSettings();
setInterval(fetchStoreSettings, 30000);

// ==========================================
// (Lanjut ke kode Anda di bawahnya...)
// ==========================================

// ==========================================
// PENGATURAN STATUS TOKO (BUKA / TUTUP)
// ==========================================
const storeConfig = STORE_CONFIG_DATA;

function checkStoreStatus(brandId) {
  if (window.ADMIN_CATALOG_MODE === true || window.CHECKOUT_SERVICE_MODE === true) return { closed: false };
  const now = getJakartaDate();
  const day = now.getDay(); 
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  
  const waLink = "<br><br><a href='https://wa.me/6285712342606?text=Halo%20admin%20kopi.fachrindah,%20saya%20mau%20tanya-tanya%20dulu%20dong.' target='_blank' class='wa-direct-btn'>Chat WhatsApp Admin</a>";

  if (allStoresClosed) {
    return { closed: true, scope: "all", message: globalStoreClosedMessage + waLink };
  }

  const closedFromDatabase = (brandId === "kopi-kenangan" && kopkenStoreClosed)
    || (brandId === "tomoro" && tomoroStoreClosed)
    || (brandId === "fore" && foreStoreClosed);
  if (closedFromDatabase) {
    return { closed: true, scope: "brand", message: storeConfig.manualClosedMessage + waLink };
  }

  // 1. Cek penutupan spesifik per brand
  if (brandId === 'kopi-kenangan' && storeConfig.isKopkenClosed) {
    return { closed: true, scope: "brand", message: storeConfig.manualClosedMessage + waLink };
  }
  if (brandId === 'fore' && storeConfig.isForeClosed) {
    return { closed: true, scope: "brand", message: storeConfig.manualClosedMessage + waLink };
  }

  // 2. Jadwal Jumat dari Supabase (berlaku untuk semua brand)
  const jumatanStartMinutes = timeToMinutes(jumatanStartTime);
  const jumatanEndMinutes = timeToMinutes(jumatanEndTime);
  if (jumatanClosedEnabled && day === 5 && currentMinutes >= jumatanStartMinutes && currentMinutes < jumatanEndMinutes) {
    return { closed: true, scope: "all", message: jumatanClosedMessage + waLink };
  }

  return { closed: false };
}

function getStoreClosedTitle(store, brandId = activeBrandId) {
  return store.scope === "all"
    ? "SEMUA TOKO SEDANG TUTUP"
    : `${getBrandById(brandId).label.toUpperCase()} SEDANG TUTUP`;
}

function getJakartaDate() {
  const waktuJakarta = new Date().toLocaleString("en-US", { timeZone: "Asia/Jakarta" });
  return new Date(waktuJakarta);
}

function timeToMinutes(time) {
  const [hour, minute] = String(time).split(":").map(Number);
  return hour * 60 + minute;
}

function isScheduleActive(schedule, now = getJakartaDate()) {
  const day = now.getDay();
  if (schedule.days && !schedule.days.includes(day)) return false;

  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const startMinutes = timeToMinutes(schedule.start);
  const endMinutes = timeToMinutes(schedule.end);

  if (startMinutes <= endMinutes) {
    return currentMinutes >= startMinutes && currentMinutes < endMinutes;
  }

  return currentMinutes >= startMinutes || currentMinutes < endMinutes;
}

function getActiveSizeBlock(item, size, now = getJakartaDate()) {
  if (!item.sizeBlocks) return null;
  return item.sizeBlocks.find((block) => block.size === size && isScheduleActive(block, now)) || null;
}

function getActiveSizeBlockNotes(item, now = getJakartaDate()) {
  if (!item.sizeBlocks) return [];
  return item.sizeBlocks
    .filter((block) => isScheduleActive(block, now))
    .map((block) => `${block.size} tidak tersedia ${block.label || ""}`.trim());
}

const BRANDS = BRANDS_DATA;
const menuItems = MENU_ITEMS_DATA;
const productImages = PRODUCT_IMAGES_DATA;
const BRAND_STORAGE_KEY = "kopiFachrindahPreferredBrand";
const RESELLER_CREDENTIALS_KEY = "kopiFachrindahResellerCredentials";
const CUSTOMER_IDENTITY_KEY = "kopiFachrindahCustomerIdentity";
const MANUAL_OUTLETS_KEY = "kopiFachrindahManualOutlets";
const RESELLER_DISCOUNT = 1000;
const savedBrandId = localStorage.getItem(BRAND_STORAGE_KEY);
let activeBrandId = BRANDS.some((brand) => !brand.hidden && brand.id === savedBrandId)
  ? savedBrandId
  : (BRANDS[0]?.id || "kopi-kenangan");
let resellerSession = null;
let manualBrandOutlets = {};
try {
  manualBrandOutlets = JSON.parse(localStorage.getItem(MANUAL_OUTLETS_KEY) || "{}") || {};
} catch (error) {
  localStorage.removeItem(MANUAL_OUTLETS_KEY);
}

function slugifyAssetName(value) {
  return String(value)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function getAutoImageFileName(item) {
  return `${item.brand}-${slugifyAssetName(item.name)}.jpg`;
}

function resolveMenuImage(item) {
  // 1. Jika ada link gambar manual di menu-data.js, gunakan itu
  if (item.image) return item.image;
  
  // 2. Jika ada pemetaan di PRODUCT_IMAGES_DATA (jika nanti Anda isi), gunakan itu
  if (typeof productImages !== 'undefined' && productImages[item.id]) {
      return `assets/menu/${productImages[item.id]}`;
  }
  
  // 3. PAKSA OTOMATIS: Gunakan brand dan nama menu untuk mencari gambar
  // Contoh: tomoro-caffe-latte.jpg
  return `assets/menu/${getAutoImageFileName(item)}`;
}

menuItems.forEach((item) => {
  item.brand = item.brand || "kopi-kenangan";
  item.image = resolveMenuImage(item);
});

const originalKopkenMenuItems = menuItems.filter(item => item.brand === "kopi-kenangan").map(item => ({ ...item }));

const cart = new Map();
let pendingItemId = "";
let proofPreviewUrl = "";
let supabaseClient = null;
let latestOrderReceipt = null;

let selectedOptions = {};
let bundleSelectionConstraints = {};
let configuredQuantity = 1;

const rupiah = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

const brandTabs = document.querySelector("#brandTabs");
const categoryNav = document.querySelector("#categoryNav");
const catalogContainer = document.querySelector("#catalogContainer");
const menuSearch = document.querySelector("#menuSearch");
const clearSearch = document.querySelector("#clearSearch");
const searchStatus = document.querySelector("#searchStatus");
const mainCartItems = document.querySelector("#cartItems");
const modalCartItems = document.querySelector("#modalCartItems");
const subtotalEl = document.querySelector("#modalSubtotal");
const grandTotalEl = document.querySelector("#modalGrandTotal");
const checkoutSummary = document.querySelector("#checkoutSummary");
const clearCartButton = document.querySelector("#modalClearCart");
const orderForm = document.querySelector("#modalOrderForm");
const takeawayPlasticInput = document.querySelector('#kopkenTakeawayOption input[name="takeawayPlastic"]');
const reviewForm = document.querySelector("#reviewForm");
const brandTitle = document.querySelector("#brandTitle");
const brandSubtitle = document.querySelector("#brandSubtitle");
const brandSummary = document.querySelector("#brandSummary");
const reviewsGrid = document.querySelector("#reviewsGrid");
const testimonialGallery = document.querySelector("#testimonialGallery");
const backToTop = document.querySelector("#backToTop");
const openCartButton = document.querySelector("#openCartButton");
const openCartCount = document.querySelector("#openCartCount");
const openCartTotal = document.querySelector("#openCartTotal");
const headerCartButton = document.querySelector("#headerCartButton");
const headerCartCount = document.querySelector("#headerCartCount");
const adminLogoTrigger = document.querySelector("#adminLogoTrigger");
const headerGuideButton = document.querySelector("#headerGuideButton");
const headerTestimonialButton = document.querySelector("#headerTestimonialButton");
const menuModeTabs = document.querySelector("#menuModeTabs");
const bundleTabs = document.querySelector("#bundleTabs");
const sortSelect = document.querySelector("#sortSelect");
const outletPanel = document.querySelector("#outletPanel");
const selectedOutletName = document.querySelector("#selectedOutletName");
const kopkenOutletSearchBox = document.querySelector("#kopkenOutletSearchBox");
const manualBrandOutletControls = document.querySelector("#manualBrandOutletControls");
const manualBrandOutletInput = document.querySelector("#manualBrandOutletInput");
const manualBrandOutletLabel = document.querySelector("#manualBrandOutletLabel");
const manualBrandOutletHint = document.querySelector("#manualBrandOutletHint");
const findManualOutletLink = document.querySelector("#findManualOutletLink");
const wifiPasswordBar = document.querySelector("#wifiPasswordBar");
const wifiPasswordText = document.querySelector("#wifiPasswordText");
const wifiDateLabel = document.querySelector("#wifiDateLabel");
const copyWifiButton = document.querySelector("#copyWifiButton");
const wifiChevron = document.querySelector("#wifiChevron");
const wifiDetailPanel = document.querySelector("#wifiDetailPanel");
const orderModal = document.querySelector("#orderModal");
const modalTitle = document.querySelector("#modalItemName");
const modalCustomize = document.querySelector("#modalCustomize");
const modalCartStage = document.querySelector("#modalCartStage");
const modalCheckoutStage = document.querySelector("#modalCheckoutStage");
const modalOptions = document.querySelector("#modalOptions");
const closeOrderModalButton = document.querySelector("#closeOrderModal");
const continueShoppingButton = document.querySelector("#continueShopping");
const goCheckoutButton = document.querySelector("#goCheckout");
const backToCartButton = document.querySelector("#backToCart");
const paymentProofInput = document.querySelector("#modalPaymentProof");
const manualProofInput = document.querySelector("#manualPaymentProof");
const proofPreview = document.querySelector("#proofPreview");
const selectedDrink = document.querySelector("#selectedDrink");
const itemNoteInput = document.querySelector("#itemNote");
const itemNoteField = document.querySelector(".item-note-field");
const addConfiguredItemButton = document.querySelector("#addConfiguredItem");
const configuredQtyDecreaseButton = document.querySelector("#configuredQtyDecrease");
const configuredQtyIncreaseButton = document.querySelector("#configuredQtyIncrease");
const configuredQtyValue = document.querySelector("#configuredQtyValue");
const configuredQtyTotal = document.querySelector("#configuredQtyTotal");
const brandChooserModal = document.querySelector("#brandChooserModal");
const resellerModal = document.querySelector("#resellerModal");
const resellerAccessButton = document.querySelector("#resellerAccessButton");
const resellerLoginForm = document.querySelector("#resellerLoginForm");
const resellerLoginStatus = document.querySelector("#resellerLoginStatus");
const resellerStatusBar = document.querySelector("#resellerStatusBar");
const resellerStatusText = document.querySelector("#resellerStatusText");
const customerEmailField = document.querySelector("#customerEmailField");
const customerEmailInput = document.querySelector("#modalCustomerEmail");
const submitOrderButton = document.querySelector("#submitOrderButton");
const orderReceiptModal = document.querySelector("#orderReceiptModal");
const orderReceiptContent = document.querySelector("#orderReceiptContent");
const continueOrderWhatsapp = document.querySelector("#continueOrderWhatsapp");

const fallbackTestimonialImages = Array.from({ length: 52 }, (_, index) => `assets/ss-wa-${index + 2}.jpg`);
const TAKEAWAY_PLASTIC_FEE = 1000;
const WIFI_PASSWORDS = [
  "TemanKenangan#01", "SelaluSeru@02", "WorkFromKenangan+03", "SahabatSetia=4", "PaduanPas!05",
  "AndalanMantan#06", "NyantaiNgopi@07", "KenanganNyaman+08", "SepenuhHati=09", "AsliAsik!10",
  "KopiKenanganMantan#11", "CafeMaltLatte@12", "SparksAmericano+13", "KenanganFrappe=14", "SusuGrassJelly!15",
  "AdamAyam#16", "FriendChip@17", "CoklatKlasik+18", "SaudiSpicy=19", "ChiMateNikmat!20",
  "ColorpopBubble#21", "TwinsTumbler@22", "CuteCapybara+23", "BaliKintamani=24", "JuwaraBeans!25",
  "SelfRewardDulu#26", "WorkLifeNgopi@27", "SetegukEspresso+28", "JajanKenangan=29", "SehidupSehati!30",
  "KopiFavoritmu#31",
];
let activeMenuMode = "single";
let activeSortMode = "default";

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;",
  }[char]));
}

function getBrandById(brandId) {
  return BRANDS.find((brand) => brand.id === brandId) || BRANDS[0];
}

function getActiveBrand() {
  return getBrandById(activeBrandId);
}

function getActiveCategories() {
  return getActiveBrand().categories || [];
}

function getTodayWifiPassword() {
  const day = Math.min(new Date().getDate(), 31);
  return WIFI_PASSWORDS[day - 1] || WIFI_PASSWORDS[30];
}

function renderWifiPassword() {
  const today = Math.min(new Date().getDate(), 31);
  if (wifiPasswordText) wifiPasswordText.textContent = getTodayWifiPassword();
  if (wifiDateLabel) wifiDateLabel.textContent = String(today).padStart(2, "0");
}

function renderWifiDetailPanel() {
  if (!wifiDetailPanel) return;
  const today = Math.min(new Date().getDate(), 31);
  wifiDetailPanel.innerHTML = `
    <div class="wifi-detail-title">Semua Password WiFi per tanggal</div>
    <div class="wifi-password-grid">
      ${WIFI_PASSWORDS.map((password, index) => {
        const day = index + 1;
        const isToday = day === today;
        return `<button class="wifi-password-item ${isToday ? "active" : ""}" type="button" data-wifi-password="${escapeHtml(password)}">
          <span>${String(day).padStart(2, "0")}</span>
          <strong>${escapeHtml(password)}</strong>
        </button>`;
      }).join("")}
    </div>`;
}

function toggleWifiDetail() {
  if (!wifiDetailPanel) return;
  const shouldOpen = wifiDetailPanel.hidden;
  if (shouldOpen && !wifiDetailPanel.innerHTML.trim()) renderWifiDetailPanel();
  wifiDetailPanel.hidden = !shouldOpen;
  if (wifiPasswordBar) wifiPasswordBar.setAttribute("aria-expanded", String(shouldOpen));
  if (wifiChevron) wifiChevron.classList.toggle("open", shouldOpen);
}

async function copyTextToClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.style.cssText = "position:fixed;left:-999px;top:0;opacity:0;";
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();
  document.execCommand("copy");
  document.body.removeChild(textarea);
}

async function copyWifiPassword(password = getTodayWifiPassword()) {
  try {
    await copyTextToClipboard(password);
    if (copyWifiButton) {
      copyWifiButton.textContent = "Tersalin";
      setTimeout(() => { copyWifiButton.textContent = "Salin"; }, 1400);
    }
  } catch (error) {
    alert(`Password WiFi: ${password}`);
  }
}

function syncOutletPanelVisibility() {
  if (!outletPanel) return;
  const isKopken = activeBrandId === "kopi-kenangan";
  const outletName = getSelectedOutletNameForBrand(activeBrandId);
  const hasSelectedOutlet = outletName && outletName !== "Belum dipilih";
  const addressFields = [
    document.getElementById("customerAddress"),
    document.getElementById("modalCustomerAddress"),
  ];

  outletPanel.hidden = false;
  if (selectedOutletName) selectedOutletName.textContent = outletName || "Belum dipilih";
  if (kopkenOutletSearchBox) kopkenOutletSearchBox.hidden = !isKopken;
  const outletHint = document.getElementById("outletSearchHint");
  if (outletHint) outletHint.hidden = !isKopken;
  if (manualBrandOutletControls) manualBrandOutletControls.hidden = isKopken;
  if (manualBrandOutletInput && !isKopken) {
    if (document.activeElement !== manualBrandOutletInput) manualBrandOutletInput.value = outletName;
    manualBrandOutletInput.placeholder = `Contoh: ${getActiveBrand().label} Grand Indonesia`;
  }
  if (manualBrandOutletLabel && !isKopken) manualBrandOutletLabel.textContent = getActiveBrand().label;
  if (findManualOutletLink && !isKopken) {
    findManualOutletLink.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${getActiveBrand().label} outlet`)}`;
  }

  if (!isKopken) {
    const outletResults = document.getElementById("outletResults");
    if (outletResults) outletResults.hidden = true;
    if (wifiDetailPanel) wifiDetailPanel.hidden = true;
    if (wifiPasswordBar) {
      wifiPasswordBar.hidden = true;
      wifiPasswordBar.setAttribute("aria-expanded", "false");
    }
    if (wifiChevron) wifiChevron.classList.remove("open");
    addressFields.forEach((field) => {
      if (field && hasSelectedOutlet) field.value = outletName;
    });
    syncCheckoutOutletField();
    return;
  }

  if (wifiPasswordBar) wifiPasswordBar.hidden = false;
  addressFields.forEach((field) => {
    if (field && hasSelectedOutlet && !field.value.trim()) field.value = outletName;
  });
  syncCheckoutOutletField();
  renderWifiPassword();
}

function getSelectedOutletNameForBrand(brandId) {
  if (brandId === "kopi-kenangan") {
    return getKopiKenanganOutletState().outletName || "";
  }
  const liveOutlet = window.brandOutletStates?.[brandId];
  if (liveOutlet?.outletName) {
    const address = String(liveOutlet.outletAddress || "").trim();
    return address ? `${liveOutlet.outletName} - ${address}` : liveOutlet.outletName;
  }
  return "";
}

function syncCheckoutNameFields(brandId) {
  const isFore = brandId === "fore";
  for (const [inputId, fieldId, noticeId] of [
    ["customerName", "customerNameField", "kopkenPickupNameNotice"],
    ["modalCustomerName", "modalCustomerNameField", "modalKopkenPickupNameNotice"],
  ]) {
    const input = document.getElementById(inputId);
    const field = document.getElementById(fieldId);
    const notice = document.getElementById(noticeId);
    if (input) {
      input.required = true;
      input.disabled = false;
      input.maxLength = isFore ? 13 : 16;
      input.placeholder = isFore ? "Nama (maks. 13 huruf)" : "Nama (maks. 16 karakter, huruf dan spasi)";
      if (isFore) {
        input.pattern = "\\p{L}{1,13}";
        input.title = "Isi 1 sampai 13 huruf saja.";
      } else {
        input.pattern = "[\\p{L} ]{1,16}";
        input.title = "Maksimal 16 karakter, hanya huruf dan spasi. Tanpa angka, emoji, atau simbol.";
      }
    }
    if (field) field.hidden = false;
    if (notice) notice.hidden = true;
  }
}

function syncCheckoutOutletField() {
  const field = document.getElementById("modalCustomerAddress");
  const manualTools = document.getElementById("manualOutletTools");
  const takeawayOption = document.getElementById("kopkenTakeawayOption");
  const orderBrandId = getCartBrandId() || activeBrandId;
  syncCheckoutNameFields(orderBrandId);
  refreshPickupTimeOptions();
  if (!field) return;
  const outletName = getSelectedOutletNameForBrand(orderBrandId);
  const hasOutlet = outletName && outletName !== "Belum dipilih";

  field.readOnly = Boolean(hasOutlet);
  field.setAttribute("aria-readonly", String(field.readOnly));
  if (hasOutlet) field.value = outletName;
  if (manualTools) manualTools.hidden = Boolean(hasOutlet);
  if (takeawayOption) {
    takeawayOption.hidden = orderBrandId !== "kopi-kenangan";
    if (takeawayOption.hidden) {
      const checkbox = takeawayOption.querySelector('input[name="takeawayPlastic"]');
      if (checkbox) checkbox.checked = false;
    }
  }
}

window.syncCheckoutOutletField = syncCheckoutOutletField;

function updateBrandHero() {
  const activeBrand = getActiveBrand();
  if (brandTitle) brandTitle.textContent = activeBrand.label;
  if (brandSubtitle) brandSubtitle.textContent = activeBrand.description;
  if (brandSummary) {
    brandSummary.innerHTML = `<strong>${escapeHtml(activeBrand.label)}</strong> · ${escapeHtml(activeBrand.description)}`;
  }
}

function getActiveMenuItems() {
  return menuItems.filter((item) => {
    if (item.brand !== activeBrandId) return false;
    if (isDisabledKopkenBundle(item)) return false;
    if (activeBrandId === "kopi-kenangan" && /(tiramisu|toffee|\bcreamy[\s-]+caramel[\s-]+latte\b)/i.test(String(item.name || ""))) return false;
    if (Array.isArray(item.outletCodes) && item.outletCodes.length > 0) {
      const outletCode = String(getKopiKenanganOutletState().outletCode || "");
      if (!item.outletCodes.includes(outletCode)) return false;
    }
    return true;
  });
}

function getKopiKenanganOutletState() {
  return window.kopiKenanganOutletState || {
    selected: false,
    menuLoaded: false,
    menuLoading: false,
    outletName: "",
    outletCategory: "",
  };
}

function shouldGateKopiKenanganMenu() {
  const outletState = getKopiKenanganOutletState();
  return activeBrandId === "kopi-kenangan"
    && (!outletState.menuLoaded || outletState.pickupStatus === "checking" || Boolean(window.getKopkenPickupBlock?.()));
}

function shouldGateManualBrandMenu() {
  if (activeBrandId === "kopi-kenangan") return false;
  const state = window.brandOutletStates?.[activeBrandId];
  return Boolean(state?.menuLoading) || !getSelectedOutletNameForBrand(activeBrandId)
    || (activeBrandId === "tomoro" && !state?.menuLoaded);
}

function getManualBrandGateMessage() {
  const state = window.brandOutletStates?.[activeBrandId];
  if (state?.menuLoading) {
    return {
      title: "Sedang memuat menu outlet...",
      body: `Menu ${getActiveBrand().label} sedang disesuaikan dengan outlet pilihan.`,
      status: "Sedang memuat menu outlet.",
    };
  }
  if (activeBrandId === "tomoro" && state?.menuError) {
    return { title: "Menu Tomoro belum tersedia", body: state.menuError, status: "Menu belum tersedia untuk outlet ini." };
  }
  return {
    title: `Pilih outlet ${getActiveBrand().label} dulu`,
    body: "Cari nama atau kota, lalu pilih outlet dari hasil pencarian agar menu dan stoknya sesuai.",
    status: `Pilih outlet ${getActiveBrand().label} untuk melihat menu.`,
  };
}

function getKopiKenanganGateMessage() {
  const outletState = getKopiKenanganOutletState();
  const blocked = window.getKopkenPickupBlock?.();
  if (blocked) return { title: blocked, body: "Pilih outlet lain dari hasil pencarian untuk melanjutkan.", status: blocked };
  if (outletState.pickupStatus === "checking") {
    return { title: "Sedang cek status outlet…", body: "Tunggu sebentar sebelum memilih menu.", status: "Memeriksa status outlet." };
  }
  if (outletState.menuLoading) {
    return {
      title: "Sedang memuat menu outlet...",
      body: "Tunggu sebentar, menu Kopi Kenangan sedang diambil dari API outlet yang dipilih.",
      status: "Sedang memuat menu outlet.",
    };
  }
  if (outletState.selected) {
    return {
      title: "Menu outlet belum tersedia",
      body: "Coba pilih outlet ulang dari hasil pencarian supaya menu Kopi Kenangan dimuat dari API.",
      status: "Menu outlet belum siap. Pilih outlet ulang untuk memuat menu.",
    };
  }
  return {
    title: "Pilih outlet dulu",
    body: "Menu Kopi Kenangan akan tampil setelah kamu memilih outlet dari hasil pencarian. Menu lokal bawaan disembunyikan agar hanya menu API outlet yang dipakai.",
    status: "Pilih outlet Kopi Kenangan untuk melihat menu API outlet.",
  };
}

function renderBrandTabs() {
  if (!brandTabs) return;
  const visibleBrands = BRANDS.filter((brand) => !brand.hidden && (window.CHECKOUT_SERVICE_MODE !== true || window.CHECKOUT_SERVICE_BRANDS.includes(brand.id)));
  if (visibleBrands.length === 0) {
    brandTabs.innerHTML = "";
    return;
  }
  if (!visibleBrands.some((brand) => brand.id === activeBrandId)) {
    activeBrandId = visibleBrands[0].id;
  }
  brandTabs.innerHTML = visibleBrands.map((brand) => {
    const isActive = brand.id === activeBrandId;
    return `<button class="brand-tab ${isActive ? "active" : ""}" type="button" data-brand="${brand.id}" style="--brand-accent: ${brand.accent}">
      <strong>${escapeHtml(brand.shortLabel)}</strong>
      <span>${escapeHtml(brand.description)}</span>
    </button>`;
  }).join("");
  updatePromoLabelVisibility();
}

function getCartBrandId() {
  const firstItem = cart.values().next().value;
  return firstItem ? firstItem.brand : "";
}

function getCartBrandName() {
  const brandId = getCartBrandId();
  return brandId ? getBrandById(brandId).label : "";
}

function canAddBrandToCart(item, shouldAlert = true) {
  const cartBrandId = getCartBrandId();
  if (!cartBrandId || cartBrandId === item.brand) return true;
  if (shouldAlert) {
    alert("Maaf, pesanan dari brand berbeda tidak bisa digabung. Selesaikan pesanan sebelumnya atau kosongkan keranjang terlebih dahulu.");
  }
  return false;
}

function getMenuPriceValue(item, ...keys) {
  for (const key of keys) {
    const value = Number(item[key]);
    if (Number.isFinite(value) && value > 0) return value;
  }
  return undefined;
}

function getKopkenPremiumOutletOfficialSurcharge(item) {
  if (item?.brand !== "kopi-kenangan") return 0;
  const outletState = getKopiKenanganOutletState();
  const category = String(outletState.outletCategory || "").trim().toLowerCase();
  const outletCode = String(outletState.outletCode || "").trim().toUpperCase();
  const outletName = String(outletState.outletName || "").trim().toLowerCase();
  const usesPremiumPricing = category === "rest area"
    || outletCode === "KK.JKT.STBDIJAKSEL"
    || outletName.includes("setiabudi jakarta selatan");
  return usesPremiumPricing ? 3000 : 0;
}

function getOfficialItemPrice(item, excludeVoucherExtras = false, pricingSource = null) {
  const savedLargePrice = getMenuPriceValue(item, excludeVoucherExtras ? "voucherEligiblePrice" : "officialPrice");
  if (!pricingSource && String(item.options?.size || "").toLowerCase() === "large" && savedLargePrice) return savedLargePrice;
  const sourceItem = pricingSource || menuItems.find((menuItem) => menuItem.id === item.id) || item;
  if (item.dynamicOutletBundle) {
    const bundleItem = item.bundleOptionGroups
      ? { ...item, options: item.bundleOptionGroups }
      : sourceItem;
    const selectedWithoutOutletPrice = Array.isArray(bundleItem.options)
      ? bundleItem.options.filter(group => group.options.some(option => option.value === item.options?.[group.key] && !option.hasOutletOfficialPrice)).length
      : 0;
    return getDynamicBundleOfficialTotal(bundleItem, item.options || {})
      + (getKopkenPremiumOutletOfficialSurcharge(sourceItem) * selectedWithoutOutletPrice);
  }

  let officialPrice = getMenuPriceValue(sourceItem, "oldPrice", "origPrice", "orig_price", "price") || item.price;
  const selectedSize = String(item.options?.size || item.options?.cupSize || "").toLowerCase();
  const regularSellingPrice = getMenuPriceValue(sourceItem, "regularSellingPrice", "price") || 0;

  if (selectedSize === "large" && !sourceItem.noRegular) {
    const explicitLargeOfficialPrice = getMenuPriceValue(
      sourceItem,
      "oldLargePrice",
      "largeOldPrice",
      "largeOrigPrice",
      "large_orig_price"
    );
    const largeSellingPrice = getMenuPriceValue(sourceItem, "largePrice", "largeprice", "large_price");
    officialPrice = explicitLargeOfficialPrice
      || officialPrice + Math.max(0, (largeSellingPrice || regularSellingPrice) - regularSellingPrice);
  } else if (selectedSize === "jumbo") {
    const explicitJumboOfficialPrice = getMenuPriceValue(
      sourceItem,
      "oldJumboPrice",
      "jumboOldPrice",
      "jumboOrigPrice",
      "jumbo_orig_price"
    );
    const jumboSellingPrice = getMenuPriceValue(sourceItem, "jumboPrice", "jumboprice", "jumbo_price");
    const baseSizeSellingPrice = sourceItem.noRegular
      ? getMenuPriceValue(sourceItem, "largePrice", "largeprice", "large_price") || regularSellingPrice
      : regularSellingPrice;
    officialPrice = explicitJumboOfficialPrice
      || officialPrice + Math.max(0, (jumboSellingPrice || baseSizeSellingPrice) - baseSizeSellingPrice);
  }

  getItemOptionGroups(sourceItem).forEach((group) => {
    if (excludeVoucherExtras && /^(toppings?|addons?)$/.test(String(group.key).toLowerCase().replace(/[^a-z]/g, ""))) return;
    const selectedOption = group.options.find((option) => option.value === item.options?.[group.key]);
    if (typeof selectedOption?.priceDelta === "number") officialPrice += selectedOption.priceDelta;
  });

  const alreadyOutletPrice = sourceItem.hasOutletOfficialPrice || (selectedSize === "large" && sourceItem.hasOutletLargePrice);
  return officialPrice + (alreadyOutletPrice ? 0 : getKopkenPremiumOutletOfficialSurcharge(sourceItem));
}

function getOfficialCartTotal() {
  return [...cart.values()].reduce((total, item) => total + (getOfficialItemPrice(item) * item.qty), 0);
}

function getDynamicBundleOfficialTotal(item, selections) {
  if (!item.dynamicOutletBundle || !Array.isArray(item.options)) return 0;
  return item.options.reduce((total, group) => {
    const selectedOption = group.options.find((option) => option.value === selections[group.key]);
    return total + (Number(selectedOption?.officialPrice) || 0);
  }, 0);
}

function findDynamicBundleExactSelection(item, requiredSelections = {}) {
  if (!item.dynamicOutletBundle || !Array.isArray(item.options)) return false;
  const menuGroups = item.options.filter((group) => group.options.some((option) => Number(option.officialPrice) > 0));
  const target = Number(item.bundleMinimum) || 0;
  let matchedSelections = null;

  function findMatch(groupIndex, total, candidate) {
    if (matchedSelections || total > target) return;
    if (groupIndex >= menuGroups.length) {
      if (total === target) matchedSelections = candidate;
      return;
    }

    const group = menuGroups[groupIndex];
    const requiredValue = requiredSelections[group.key];
    const options = requiredValue
      ? group.options.filter((option) => option.value === requiredValue)
      : group.options;
    options.forEach((option) => {
      findMatch(groupIndex + 1, total + Number(option.officialPrice || 0), {
        ...candidate,
        [group.key]: option.value,
      });
    });
  }

  findMatch(0, 0, {});
  return matchedSelections;
}

function reconcileDynamicBundleSelections(item, fixedKey) {
  const fixedValue = selectedOptions[fixedKey];
  const requiredSelections = { ...bundleSelectionConstraints, [fixedKey]: fixedValue };
  const matchedSelections = findDynamicBundleExactSelection(item, requiredSelections);
  if (!matchedSelections) return false;
  Object.assign(selectedOptions, matchedSelections);
  bundleSelectionConstraints = requiredSelections;
  return true;
}

function isDynamicBundleOptionDisabled(item, group, option) {
  if (!item.dynamicOutletBundle || !Number(option.officialPrice)) return false;
  const requiredSelections = { ...bundleSelectionConstraints, [group.key]: option.value };
  return !findDynamicBundleExactSelection(item, requiredSelections);
}

function getKenanganOptionGroups(item) {
  const activeLargeBlock = getActiveSizeBlock(item, "Large")
  const regularPrice = getMenuPriceValue(item, "price") || 0;
  const largePrice = getMenuPriceValue(item, "largePrice", "largeprice", "large_price");
  const sizeOptions = [];

  if (!item.noRegular) {
    sizeOptions.push({ value: "Regular", label: "Regular", price: regularPrice });
  }
  if (largePrice && !activeLargeBlock) {
    sizeOptions.push({ value: "Large", label: "Large", price: largePrice });
  }

  const groups = [
    {
      key: "temperature",
      label: "Temperature",
      options: item.noHot
        ? [{ value: "Ice", label: "Ice", icon: "ice" }]
        : [
            { value: "Ice", label: "Ice", icon: "ice" },
            { value: "Hot", label: "Hot", icon: "hot" },
          ],
    },
  ];

  if (sizeOptions.length > 1 || item.noRegular) {
    groups.push({ key: "size", label: "Size", options: sizeOptions });
  }

  if (item.allowBeans) {
    groups.push({
      key: "beans",
      label: "Biji Kopi (Beans)",
      options: [
        { value: "Kenangan Blend", label: "Kenangan Blend" },
        { value: "Juwara Beans", label: "Juwara Beans", priceDelta: 3000 },
      ].filter((option) => !(item.omitBeanValues || []).includes(option.value)),
    });
  }

  if (item.allowOatside) {
    groups.push({
      key: "milk",
      label: "Pilihan Susu (Milk)",
      options: [
        { value: "Milk", label: "Fresh Milk" },
        { value: "Oatside", label: "Oatside", priceDelta: 3000 },
      ],
    });
  }

  groups.push({
    key: "sugar",
    label: "Sugar Level",
    options: item.noSugar
      ? [
          { value: "Normal Sugar", label: "Normal Sugar" },
          { value: "Less Sugar", label: "Less Sugar" },
        ]
      : [
          { value: "Normal Sugar", label: "Normal Sugar" },
          { value: "Less Sugar", label: "Less Sugar" },
          { value: "No Sugar", label: "No Sugar" },
        ],
  });

  groups.push({
    key: "ice",
    label: "Ice Level",
    hiddenValue: "No Ice",
    dependsOn: { key: "temperature", value: "Ice" },
    options: item.onlyNormalIce 
      ? [
          { value: "Normal Ice", label: "Normal Ice" }
        ]
      : [
          { value: "Normal Ice", label: "Normal Ice" },
          { value: "Less Ice", label: "Less Ice" },
          { value: "No Ice", label: "No Ice" },
        ],
  });

  // 👇 KOTAK 1: KHUSUS TOPPING (+6000) 👇
  if (item.frappeWhippedCreamOnly) {
    groups.push({
      key: "whippedCream",
      label: "Whipped Cream",
      layout: "stacked",
      defaultValue: item.defaultWhippedCream || "Whipped Cream Vanilla",
      options: [
        { value: "Whipped Cream Vanilla", label: "Whipped Cream Vanilla" },
        { value: "Whipped Cream Chocolate", label: "Whipped Cream Chocolate" },
        { value: "No Whipped Cream", label: "No Whipped Cream" },
      ],
    });
  } else if (!item.noTopping) {
    groups.push({
      key: "topping",
      label: "Topping",
      options: [
        { value: "Tanpa Topping", label: "Tanpa Topping" },
        { value: "Espresso Shot Kenangan Blend", label: "Espresso Shot Kenangan Blend", priceDelta: 6000 },
        { value: "Espresso Shot Juwara Beans", label: "Espresso Shot Juwara Beans", priceDelta: 6000 },
        { value: "Golden Boba", label: "Golden Boba (Habis)", priceDelta: 6000, disabled: true },
        { value: "Grass Jelly", label: "Grass Jelly", priceDelta: 6000 },
        { value: "Oreo", label: "Oreo", priceDelta: 6000 },
        { value: "Whipped Cream Chocolate", label: "Whipped Cream Chocolate", priceDelta: 6000 },
        { value: "Whipped Cream Vanilla", label: "Whipped Cream Vanilla", priceDelta: 6000 },
        { value: "Caramel Crumble", label: "Caramel Crumble", priceDelta: 6000 },
        { value: "Gula Aren", label: "Gula Aren", priceDelta: 6000 }
      ],
    });
  }

  // 👇 KOTAK 2: KHUSUS ADD ON (+6000) 👇
  if (!item.frappeWhippedCreamOnly && !item.noAddon) {
    groups.push({
      key: "addon",
      label: "Add On",
      options: [
        { value: "Tanpa Add On", label: "Tanpa Add On" },
        { value: "Vanilla Syrup", label: "Vanilla Syrup", priceDelta: 6000 },
        { value: "Hazelnut Syrup", label: "Hazelnut Syrup", priceDelta: 6000 },
        { value: "Caramel Syrup", label: "Caramel Syrup", priceDelta: 6000 },
        { value: "Salted Caramel Sauce", label: "Salted Caramel Sauce", priceDelta: 6000 },
        { value: "Choco Sauce", label: "Choco Sauce", priceDelta: 6000 },
        { value: "Butterscotch Sauce", label: "Butterscotch Sauce", priceDelta: 6000 }
      ],
    });
  }

  return groups;
} 

function cloneOptionGroups(groups) {
  return (groups || []).map((group) => ({
    ...group,
    options: (group.options || []).map((option) => ({ ...option })),
  }));
}

function isRegularOnlyKopkenItem(item) {
  const name = String(item.name || "").trim().replace(/\s+/g, " ").toLowerCase();
  return (item.brand || "kopi-kenangan") === "kopi-kenangan"
    && ["babyccino", "butterscotch sea salt crumble"].includes(name);
}

function getItemOptionGroups(item) {
  let groups = getUnrestrictedItemOptionGroups(item);
  if (item.brand === "kopi-kenangan" && String(item.name || "").trim().replace(/\s+/g, " ").toLowerCase() === "og thai tea") {
    groups = groups.map(group => group.key === "sugar"
      ? { ...group, options: group.options.filter(option => String(option.value).toLowerCase() !== "no sugar") }
      : group);
  }
  if (!isRegularOnlyKopkenItem(item)) return groups;
  return groups.map(group => group.key === "size"
    ? { ...group, options: group.options.filter(option => String(option.value).toLowerCase() !== "large") }
    : group).filter(group => group.options.length);
}

function getUnrestrictedItemOptionGroups(item) {
  // Pastikan menu makanan langsung masuk keranjang, tapi Bundle tetap memunculkan pop-up
  if (isFoodItem(item)) return [];
  const omittedOptionKeys = new Set(Array.isArray(item.omitOptionKeys) ? item.omitOptionKeys : []);
  const keepOptionGroup = (group) => group.options && group.options.length && !omittedOptionKeys.has(group.key);

  // Jika di menu-data.js kita memasukkan kustomisasi "options" pada bundle, gunakan itu!
  const itemOptions = Array.isArray(item.options) ? cloneOptionGroups(item.options) : null;
  if (itemOptions) {
    const filteredOptions = itemOptions.filter(keepOptionGroup);
    const isKenangan = item.brand === "kopi-kenangan";
    const largePrice = getMenuPriceValue(item, "largePrice", "largeprice", "large_price");
    const hasSizeGroup = filteredOptions.some((group) => group.key === "size");

    // API/menu lama kadang membawa options tanpa grup ukuran, meski Large tersedia.
    if (isKenangan && largePrice && !hasSizeGroup && !item.noLarge) {
      const regularPrice = getMenuPriceValue(item, "price") || 0;
      filteredOptions.unshift({
        key: "size",
        label: "Size",
        options: [
          ...(item.noRegular ? [] : [{ value: "Regular", label: "Regular", price: regularPrice }]),
          { value: "Large", label: "Large", price: largePrice },
        ],
      });
    }
    return filteredOptions;
  }

  // Jika tidak ada options khusus, gunakan settingan bawaan brand
  const baseOptions = item.brand === "kopi-kenangan"
    ? getKenanganOptionGroups(item)
    : cloneOptionGroups(getBrandById(item.brand).defaultOptions);
    
  const addOns = Array.isArray(item.addOns) ? cloneOptionGroups(item.addOns) : [];
  return [...baseOptions, ...addOns].filter(keepOptionGroup);
}

function shouldShowOptionGroup(group, selections = selectedOptions) {
  if (!group.dependsOn) return true;
  return selections[group.dependsOn.key] === group.dependsOn.value;
}

function ensureSelectedOptions(item) {
  const groups = getItemOptionGroups(item);
  groups.forEach((group) => {
    const hasSelectedOption = group.options.some((option) => option.value === selectedOptions[group.key]);
    if (!hasSelectedOption && group.options[0]) {
      const defaultOption = group.options.find((option) => option.value === group.defaultValue) || group.options[0];
      selectedOptions[group.key] = defaultOption.value;
    }
  });
  groups.forEach((group) => {
    if (!shouldShowOptionGroup(group)) {
      if (group.hiddenValue) selectedOptions[group.key] = group.hiddenValue;
      else delete selectedOptions[group.key];
    }
  });
}

function getVisibleOptionGroups(item) {
  ensureSelectedOptions(item);
  return getItemOptionGroups(item).filter(group => shouldShowOptionGroup(group));
}

function getOptionPriceText(option, item) {
  if (window.CHECKOUT_SERVICE_MODE === true) return "";
  if (item.dynamicOutletBundle && option.priceDelta) return rupiah.format(option.priceDelta);
  if (option.priceDelta) return `+${rupiah.format(option.priceDelta)}`;
  if (option.price && option.price !== item.price) return rupiah.format(option.price);
  return "";
}

function optionIconHtml(option) {
  if (option.icon === "ice") return '<span class="option-cup ice-cup"></span>';
  if (option.icon === "hot") return '<span class="option-cup hot-cup"></span>';
  return "";
}

function renderDynamicOptions(item) {
  const groups = getVisibleOptionGroups(item);
  modalOptions.hidden = groups.length === 0;
  if (!groups.length) {
    modalOptions.innerHTML = "";
    return;
  }

  modalOptions.innerHTML = groups.map((group) => {
    const gridClass = group.layout === "stacked"
      ? "stacked"
      : group.options.length <= 1 ? "one" : group.options.length === 2 ? "two" : "three";
    return `<div class="option-group" data-option-group="${escapeHtml(group.key)}">
      <div class="option-heading">
        <strong>${escapeHtml(group.label)}</strong>
        <span>Select 1</span>
      </div>
      <div class="option-grid ${gridClass}">
        ${group.options.map((option) => {
          const isSelected = selectedOptions[group.key] === option.value;
          const isDisabled = option.disabled === true || isDynamicBundleOptionDisabled(item, group, option);
          const priceText = getOptionPriceText(option, item);
          return `<button class="option-card ${isSelected ? "selected" : ""}" type="button" data-option-group="${escapeHtml(group.key)}" data-option-value="${escapeHtml(option.value)}" ${isDisabled ? "disabled" : ""}>
            ${optionIconHtml(option)}
            <strong>${escapeHtml(option.label || option.value)}</strong>
            ${priceText ? `<span class="option-price">${escapeHtml(priceText)}</span>` : ""}
            ${group.layout === "stacked" ? '<span class="option-radio" aria-hidden="true"></span>' : ""}
          </button>`;
        }).join("")}
      </div>
    </div>`;
  }).join("");

  syncIceOptions();
}

function getCleanSelectedOptions(item) {
  const visibleGroups = getVisibleOptionGroups(item);
  return visibleGroups.reduce((result, group) => {
    if (selectedOptions[group.key]) result[group.key] = selectedOptions[group.key];
    return result;
  }, {});
}

function formatOptionKey(key) {
  return String(key).replace(/([A-Z])/g, " $1").replace(/^./, (char) => char.toUpperCase());
}

function menuVisual(item) {
  if (item.bundleImageUrls && item.bundleImageUrls.length > 0) {
    const collageClass = `items-${item.bundleImageUrls.length}`;
    return `<div class="photo-frame bundle-collage ${collageClass}">
      ${item.bundleImageUrls.map((img) => `<img src="${escapeHtml(img)}" alt="${escapeHtml(item.name)}" loading="lazy" onerror="this.remove();" />`).join('')}
    </div>`;
  }

  // KHUSUS UNTUK MENU BUNDLE (KOLASE FOTO)
  if (item.bundleImages && item.bundleImages.length > 0) {
    const collageClass = `items-${item.bundleImages.length}`;
    return `<div class="photo-frame bundle-collage ${collageClass}">
      ${item.bundleImages.map(img => `<img src="assets/menu/${img}" alt="Bundle Item" loading="lazy" />`).join('')}
    </div>`;
  }
  
  // UNTUK MENU SATUAN BIASA
  if (item.image) {
    return `<div class="photo-frame ${item.kind || "drink"}" data-fallback="Foto belum tersedia"><img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}" loading="lazy" onerror="this.parentElement.classList.add('no-image'); this.remove();" /></div>`;
  }
  
  // UNTUK MENU YANG TIDAK ADA FOTONYA (MENGGUNAKAN GAMBAR CSS)
  const style = `--cup-color: ${item.color || "#a84e1e"}; --foam-color: ${item.foam || "#fff2df"}; --drizzle-color: ${item.drizzle || "#ffffff"}`;
  const kind = item.kind || "drink";
  return `<div class="menu-visual ${kind}" style="${style}" aria-hidden="true"><i></i><i></i><i></i><b></b><span class="foam"></span><span class="drizzle"></span><span class="heart"></span></div>`;
}

// Ganti fungsi menuCard lama dengan ini:
function menuCard(item) {
  // Pengecekan status toko sekarang MENGGUNAKAN brand item tersebut
  const store = checkStoreStatus(item.brand);
  
  let currentlySoldOut = item.isSoldOut === true || item.syncPending === true || store.closed;
  let unlockMessage = "";

  if (store.closed) {
    unlockMessage = `<span class="unlock-time">TOKO TUTUP</span>`;
  } else if (item.soldOutUntil) {
    const unlockTime = new Date(item.soldOutUntil).getTime();
    const now = new Date().getTime();
    if (now < unlockTime) {
      currentlySoldOut = true;
      const timeObj = new Date(unlockTime);
      const jam = timeObj.getHours().toString().padStart(2, '0');
      const menit = timeObj.getMinutes().toString().padStart(2, '0');
      unlockMessage = `<span class="unlock-time">Buka jam ${jam}:${menit}</span>`;
    }
  }

  const soldOutClass = item.syncPending ? "sync-pending" : (currentlySoldOut ? "sold-out" : "");
  const bestSellerClass = item.isBestSeller ? "best-seller" : "";
  const brandClass = item.brand ? `brand-${item.brand}` : "";
  const itemBrand = getBrandById(item.brand);
  const sizeBlockNotes = getActiveSizeBlockNotes(item);
  const sizeBlockHtml = sizeBlockNotes.length ? `<span class="sale-note">${sizeBlockNotes.join(" · ")}</span>` : "";
  const displayPrice = getDisplayPrice(item);
  const displayOldPrice = Number(item.oldPrice || 0) + (item.hasOutletOfficialPrice ? 0 : getKopkenPremiumOutletOfficialSurcharge(item));
  const resellerBadge = isResellerEligible(item) ? `<span class="reseller-price-badge">Reseller hemat ${rupiah.format(RESELLER_DISCOUNT)}</span>` : "";
  
  const buttonText = store.closed ? "Tutup" : (item.syncPending ? "Menunggu sync" : (currentlySoldOut ? "Habis" : "Tambah"));
  const buttonHtml = item.syncPending || (currentlySoldOut && window.ADMIN_CATALOG_MODE !== true)
    ? `<button class="add-button" type="button" disabled>${buttonText}</button>`
    : `<button class="add-button" type="button" data-id="${escapeHtml(item.id)}">${window.ADMIN_CATALOG_MODE === true ? "Lihat harga & pilihan" : "Tambah"}</button>`;

return `<article class="menu-card ${item.isNew ? "new" : ""} ${bestSellerClass} ${soldOutClass} ${brandClass}" data-menu-id="${escapeHtml(item.id)}">
    ${menuVisual(item)}
    ${unlockMessage}
    <span class="menu-brand" style="--brand-accent: ${itemBrand.accent}">${escapeHtml(itemBrand.shortLabel)}</span>
    
    <!-- 👇 BUNGKUSAN FINAL (MENGHANCURKAN KUNCIAN TINGGI H3) 👇 -->
    <div style="margin-bottom: auto; display: flex; flex-direction: column; gap: 4px; align-items: center; width: 100%;">
      <h3 style="margin: 0 !important; padding: 0 !important; height: auto !important; min-height: 0 !important; line-height: 1.2 !important;">${escapeHtml(item.name)}</h3>
      ${item.desc ? `<span style="color: #777; font-size: 0.75rem; font-weight: 600; line-height: 1.3; text-align: center; max-width: 95%; margin: 0 !important;">${escapeHtml(item.desc)}</span>` : ""}
    </div>
    <!-- 👆 SAMPAI SINI 👆 -->
    
    ${item.oldPrice ? `<span class="old-price">${rupiah.format(displayOldPrice)}</span>` : ""}
    <span class="price">${rupiah.format(displayPrice)}</span>
    ${resellerBadge}
    ${sizeBlockHtml}
    ${buttonHtml}
  </article>`;
}

function normalizeText(value) { return String(value).toLowerCase().trim(); }

function getItemGroups(item) {
  return Array.isArray(item.group) ? item.group : [item.group].filter(Boolean);
}

function sortOrderItemsByCatalog(items, brandId = getCartBrandId()) {
  const brand = getBrandById(brandId);
  const categoryIds = (brand.categories || [])
    .map((category) => category.id)
    .filter((categoryId) => brandId !== "kopi-kenangan" || !String(categoryId).startsWith("promo-"));
  return items
    .map((item, originalIndex) => {
      const catalogIndex = menuItems.findIndex((catalogItem) => (
        (item.id && catalogItem.id === item.id)
        || (catalogItem.name === item.name && (catalogItem.brand || "kopi-kenangan") === brandId)
      ));
      const catalogItem = catalogIndex >= 0 ? menuItems[catalogIndex] : item;
      const groups = [...new Set([...getItemGroups(catalogItem), ...getItemGroups(item)])];
      if (brandId === "kopi-kenangan" && (catalogItem.isNew === true || item.isNew === true) && !groups.includes("baru")) groups.unshift("baru");
      const matchedCategory = categoryIds.findIndex((categoryId) => groups.includes(categoryId));
      return {
        item,
        originalIndex,
        categoryIndex: matchedCategory >= 0 ? matchedCategory : Number.MAX_SAFE_INTEGER,
        catalogIndex: catalogIndex >= 0 ? catalogIndex : Number.MAX_SAFE_INTEGER,
      };
    })
    .sort((first, second) => (
      first.categoryIndex - second.categoryIndex
      || first.catalogIndex - second.catalogIndex
      || first.originalIndex - second.originalIndex
    ))
    .map(({ item }) => item);
}

function isPromoItem(item) {
  return getItemGroups(item).some((group) => String(group).toLowerCase().includes("promo")) || Boolean(item.bundleImages?.length);
}

function isDisabledKopkenBundle(item) {
  return (item.brand || "kopi-kenangan") === "kopi-kenangan"
    && (isPromoItem(item) || item.dynamicOutletBundle === true || String(item.id || "").startsWith("bundle-"));
}

function isResellerActive() {
  return Boolean(resellerSession && new Date(resellerSession.expiresAt).getTime() > Date.now());
}

function isResellerEligible(item) {
  return isResellerActive() && item.brand === "kopi-kenangan" && !isPromoItem(item);
}

function getKopkenPremiumOutletPromoSurcharge(item, options = {}) {
  if (getKopkenPremiumOutletOfficialSurcharge(item) === 0) return 0;
  if (!item.dynamicOutletBundle) {
    const size = String(options.size || "Regular").toLowerCase();
    if ((size === "regular" && item.outletSellingPrice) || (size === "large" && item.outletLargeSellingPrice)) return 0;
    return 1500;
  }
  const groups = Array.isArray(item.options) ? item.options : [];
  const selected = groups.map(group => group.options.find(option => option.value === options[group.key]) || group.options[0]);
  return selected.length ? 1500 * selected.filter(option => !option?.outletSellingPrice).length : 1500;
}

function getDisplayPrice(item) {
  return Math.max(0, item.price + getKopkenPremiumOutletPromoSurcharge(item) - (isResellerEligible(item) ? RESELLER_DISCOUNT : 0));
}

function getModeItems(items) {
  if (isResellerActive() && activeBrandId === "kopi-kenangan") return items.filter((item) => !isPromoItem(item));
  const hasPromo = items.some(isPromoItem);
  if (activeMenuMode === "bundle" && hasPromo) return items.filter(isPromoItem);
  if (activeMenuMode === "single" && hasPromo) return items.filter((item) => !isPromoItem(item));
  return items;
}

function sortMenuItems(items, categoryId) {
  const sorted = [...items];
  if (activeSortMode === "price-asc") {
    return sorted.sort((a, b) => a.price - b.price || a.name.localeCompare(b.name));
  }
  if (activeSortMode === "price-desc") {
    return sorted.sort((a, b) => b.price - a.price || a.name.localeCompare(b.name));
  }
  if (activeBrandId === "kopi-kenangan" && categoryId === "food") {
    const rank = item => item.kopkenCategoryOrder?.food ?? Number.MAX_SAFE_INTEGER;
    return sorted.sort((a, b) => rank(a) - rank(b));
  }
  return sorted.sort((a, b) => (window.menuSalesScore?.(b) || 0) - (window.menuSalesScore?.(a) || 0)
    || (b.isBestSeller === true ? 1 : 0) - (a.isBestSeller === true ? 1 : 0));
}

function syncMenuControls(activeItems) {
  const hasPromo = activeItems.some(isPromoItem);
  const bundlesBlocked = isResellerActive() && activeBrandId === "kopi-kenangan";
  if (bundlesBlocked) activeMenuMode = "single";
  if (activeMenuMode === "bundle" && !hasPromo) activeMenuMode = "single";

  if (menuModeTabs) {
    menuModeTabs.querySelectorAll("[data-menu-mode]").forEach((button) => {
      const isActive = button.dataset.menuMode === activeMenuMode;
      button.classList.toggle("active", isActive);
      if (button.dataset.menuMode === "bundle") button.disabled = !hasPromo || bundlesBlocked;
    });
  }

  if (!bundleTabs) return;
  const activeBrand = getActiveBrand();
  const promoCategories = (activeBrand.categories || []).filter((category) => {
    return activeItems.some((item) => isPromoItem(item) && getItemGroups(item).includes(category.id));
  });
  bundleTabs.hidden = activeMenuMode !== "bundle" || promoCategories.length === 0;
  bundleTabs.innerHTML = promoCategories
    .map((category) => `<a href="#${category.id}">${escapeHtml(category.title)}</a>`)
    .join("");
}

// FITUR PENYIMPANAN KERANJANG (ANTI-REFRESH)
function saveCartToStorage() {
  if (window.CHECKOUT_SERVICE_MODE === true) { sessionStorage.setItem("kopiFachrindahCheckoutServiceCart", JSON.stringify(Array.from(cart.entries()))); return; }
  (window.ADMIN_CATALOG_MODE === true ? sessionStorage : localStorage).setItem(window.ADMIN_CATALOG_MODE === true ? 'kopiFachrindahAdminCart' : 'kopiFachrindahCart', JSON.stringify(Array.from(cart.entries())));
}

function loadCartFromStorage() {
  const saved = window.CHECKOUT_SERVICE_MODE === true ? sessionStorage.getItem('kopiFachrindahCheckoutServiceCart') : (window.ADMIN_CATALOG_MODE === true ? sessionStorage : localStorage).getItem(window.ADMIN_CATALOG_MODE === true ? 'kopiFachrindahAdminCart' : 'kopiFachrindahCart');
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      parsed.forEach(([key, item]) => {
        if (!supportsItemNotes(item)) {
          const cleanKey = `${item.id}|${JSON.stringify(item.options || {})}|`;
          const existing = cart.get(cleanKey);
          cart.set(cleanKey, {
            ...item,
            cartKey: cleanKey,
            note: "",
            qty: Number(item.qty || 0) + Number(existing?.qty || 0),
          });
          return;
        }
        cart.set(key, item);
      });
      saveCartToStorage();
      renderCart();
    } catch(e) {}
  }
}

// Tambahkan pemanggilan saveCartToStorage() ke dalam aksi keranjang
const originalAddItem = addItem;
addItem = function(...args) { originalAddItem(...args); saveCartToStorage(); };

const originalUpdateQuantity = updateQuantity;
updateQuantity = function(cartKey, direction) { originalUpdateQuantity(cartKey, direction); saveCartToStorage(); };

clearCartButton.addEventListener("click", () => { cart.clear(); saveCartToStorage(); renderCart(); });

// Restore saved data without blocking the customer from starting an order.
(function restoreSavedOrderData() {
  if (typeof loadCartFromStorage === "function") loadCartFromStorage();
  if (typeof loadBiodataFromStorage === "function") loadBiodataFromStorage();
})();

function renderMenuLegacy(query = "") {
  renderBrandTabs();
  updateBrandHero();
  const store = checkStoreStatus();
  const bannerHtml = store.closed ? `<div class="store-closed-banner"><strong>${getStoreClosedTitle(store)}</strong><p>${store.message}</p></div>` : "";
  const normalizedQuery = normalizeText(query);
  const activeBrand = getActiveBrand();
  const activeCategories = getActiveCategories();
  const activeItems = getActiveMenuItems();
  
  // 1. Tambahkan menu "Best Seller" di awal navigasi kategori
  categoryNav.innerHTML = `<a href="#best-seller">🔥 Best Seller</a>` + 
                          activeCategories.map((category) => `<a href="#${category.id}">${escapeHtml(category.title)}</a>`).join("");

  let htmlOutput = bannerHtml;
  let foundItems = new Set(); 

  // 2. Buat bagian khusus Best Seller di paling atas
  const bestSellers = activeItems.filter((item) => {
    if (!item.isBestSeller) return false;
    if (!normalizedQuery) return true;
    return normalizeText(item.name).includes(normalizedQuery);
  });

  if (bestSellers.length > 0) {
    bestSellers.forEach(item => foundItems.add(item.id));
    htmlOutput += `
    <section class="catalog-section" id="best-seller">
      <h2>🔥 Best Seller</h2>
      <div class="menu-grid">${bestSellers.map(menuCard).join("")}</div>
    </section>`;
  }

  // 3. Render kategori lain di bawahnya dengan logika Group Ganda (Array)
  htmlOutput += activeCategories.map((category) => {
    const categoryMatches = normalizeText(category.title).includes(normalizedQuery);
    
    const items = activeItems.filter((item) => {
      // LOGIKA BARU: Cek apakah item.group adalah array ATAU string tunggal
      const itemGroups = Array.isArray(item.group) ? item.group : [item.group];
      
      // Jika kategori tidak ada dalam daftar group item, skip
      if (!itemGroups.includes(category.id)) return false;
      
      // Filter pencarian
      if (!normalizedQuery) return true;
      return categoryMatches || normalizeText(item.name).includes(normalizedQuery);
    });

    // Urutkan item: yang Best Seller ditaruh di depan pada masing-masing kategori
    items.sort((a, b) => (b.isBestSeller === true ? 1 : 0) - (a.isBestSeller === true ? 1 : 0));

    if (items.length === 0) return "";
    items.forEach(item => foundItems.add(item.id));
    
    return `<section class="catalog-section" id="${category.id}">
      <h2>${escapeHtml(category.title)}</h2>
      <div class="menu-grid">${items.map(menuCard).join("")}</div>
    </section>`;
  }).join("");

  catalogContainer.innerHTML = htmlOutput;

  // 4. Update status teks pencarian
  if (normalizedQuery && foundItems.size === 0) {
    catalogContainer.innerHTML = '<p class="no-results">Menu tidak ditemukan. Coba kata lain.</p>';
  }
  
  searchStatus.textContent = normalizedQuery ? 
    `${foundItems.size} menu ${activeBrand.shortLabel} ditemukan untuk "${query}".` : 
    `${activeItems.length} menu ${activeBrand.shortLabel} tersedia.`;
}

function renderMenu(query = "") {
  renderBrandTabs();
  updateBrandHero();
  syncOutletPanelVisibility();

  const store = checkStoreStatus(activeBrandId);
  const bannerHtml = store.closed
    ? `<div class="store-closed-banner"><strong>${getStoreClosedTitle(store, activeBrandId)}</strong><p>${store.message}</p></div>`
    : "";
  const normalizedQuery = normalizeText(query);
  const activeBrand = getActiveBrand();
  const activeCategories = getActiveCategories();
  const activeItems = getActiveMenuItems();

  if (shouldGateKopiKenanganMenu()) {
    const gateMessage = getKopiKenanganGateMessage();
    syncMenuControls([]);
    if (bundleTabs) {
      bundleTabs.hidden = true;
      bundleTabs.innerHTML = "";
    }
    categoryNav.innerHTML = "";
    catalogContainer.innerHTML = `${bannerHtml}
      <div class="no-results outlet-required-message">
        <strong>${escapeHtml(gateMessage.title)}</strong>
        <span>${escapeHtml(gateMessage.body)}</span>
      </div>`;
    searchStatus.textContent = gateMessage.status;
    return;
  }

  if (shouldGateManualBrandMenu()) {
    const gateMessage = getManualBrandGateMessage();
    syncMenuControls([]);
    if (bundleTabs) {
      bundleTabs.hidden = true;
      bundleTabs.innerHTML = "";
    }
    categoryNav.innerHTML = "";
    catalogContainer.innerHTML = `${bannerHtml}
      <div class="no-results outlet-required-message">
        <strong>${escapeHtml(gateMessage.title)}</strong>
        <span>${escapeHtml(gateMessage.body)}</span>
      </div>`;
    searchStatus.textContent = gateMessage.status;
    return;
  }

  syncMenuControls(activeItems);
  const modeItems = getModeItems(activeItems);
  const visibleCategories = activeCategories.filter((category) => {
    return modeItems.some((item) => getItemGroups(item).includes(category.id));
  });

  categoryNav.innerHTML = [
    `<a href="#best-seller">Best Seller</a>`,
    ...visibleCategories.map((category) => `<a href="#${category.id}">${escapeHtml(category.title)}</a>`),
  ].join("");

  let htmlOutput = bannerHtml;
  const foundItems = new Set();

  const rankedItems = typeof window.rankedBestSellers === "function"
    ? window.rankedBestSellers(modeItems) : modeItems.filter(item => item.isBestSeller);
  const bestSellers = rankedItems.filter((item) => {
    if (!normalizedQuery) return true;
    return normalizeText(item.name).includes(normalizedQuery);
  });

  if (bestSellers.length > 0) {
    bestSellers.forEach((item) => foundItems.add(item.id));
    htmlOutput += `
    <section class="catalog-section" id="best-seller">
      <h2>Best Seller</h2>
      <div class="menu-grid">${bestSellers.map(menuCard).join("")}</div>
    </section>`;
  }

  const categoryItems = new Set();
  htmlOutput += visibleCategories.map((category) => {
    const categoryMatches = normalizeText(category.title).includes(normalizedQuery);
    const items = sortMenuItems(modeItems.filter((item) => {
      if (category.id !== "baru" && categoryItems.has(item.id)) return false;
      if (!getItemGroups(item).includes(category.id)) return false;
      if (!normalizedQuery) return true;
      return categoryMatches || normalizeText(item.name).includes(normalizedQuery);
    }), category.id);

    if (items.length === 0) return "";
    items.forEach((item) => {
      foundItems.add(item.id);
      if (category.id !== "baru") categoryItems.add(item.id);
    });

    return `<section class="catalog-section" id="${category.id}">
      <h2>${escapeHtml(category.title)}</h2>
      <div class="menu-grid">${items.map(menuCard).join("")}</div>
    </section>`;
  }).join("");

  if (normalizedQuery && foundItems.size === 0) {
    htmlOutput = '<p class="no-results">Menu tidak ditemukan. Coba kata lain.</p>';
  }

  catalogContainer.innerHTML = htmlOutput;
  searchStatus.textContent = normalizedQuery
    ? `${foundItems.size} menu ${activeBrand.shortLabel} ditemukan untuk "${query}".`
    : `${modeItems.length} menu ${activeBrand.shortLabel} tersedia.`;
}

function renderCart() {
  if (window.CHECKOUT_SERVICE_MODE === true) return window.checkoutService.renderCart();
  const entries = [...cart.values()];
  const subtotal = entries.reduce((total, item) => total + item.price * item.qty, 0);
  const serviceFee = getServiceFee();
  const takeawayPlasticFee = getTakeawayPlasticFee();
  const grandTotal = subtotal + serviceFee + takeawayPlasticFee;

  let targetCartHtml = entries.length === 0
    ? '<p class="empty">Pilih menu dari price list untuk mulai order.</p>'
    : entries.map((item) => {
        const optionsText = formatOptions(item.options);
        const itemNoteText = item.note ? `<small class="cart-item-note">Catatan: ${escapeHtml(item.note)}</small>` : "";
        const safeCartKey = encodeURIComponent(item.cartKey);
        return `<div class="cart-line"><div><h3>${escapeHtml(item.name)}</h3><span>${rupiah.format(item.price)} x ${item.qty}</span>${optionsText ? `<small class="cart-options">${optionsText}</small>` : ""}${itemNoteText}</div><div class="quantity"><button class="qty-button" type="button" data-action="decrease" data-id="${safeCartKey}">-</button><strong>${item.qty}</strong><button class="qty-button" type="button" data-action="increase" data-id="${safeCartKey}">+</button></div></div>`;
      }).join("");

  // Tambahkan baris biaya layanan ke dalam modal jika ada
  if (serviceFee > 0) {
    targetCartHtml += `<div class="cart-line" style="border-top: 1px dashed #ccc; margin-top: 10px; padding-top: 10px;">
      <div><strong>Biaya Layanan (Order < 2)</strong></div>
      <div><strong>${rupiah.format(serviceFee)}</strong></div>
    </div>`;
  }

  const batchGuidance = getKopkenBatchGuidance();
  const guidanceHtml = batchGuidance.text ? renderKopkenBatchGuidance(batchGuidance) : "";
  const blocked = Boolean(batchGuidance.error);
  const batchNotice = document.querySelector("#modalCartBatchNotice");
  if (batchNotice) batchNotice.innerHTML = blocked ? guidanceHtml : "";
  if (!blocked || !batchNotice) targetCartHtml += guidanceHtml;
  if (modalCartItems) modalCartItems.innerHTML = targetCartHtml;
  if (mainCartItems) mainCartItems.innerHTML = (blocked && batchNotice ? guidanceHtml : "") + targetCartHtml;
  continueShoppingButton.textContent = blocked ? "Tambah Menu" : "Tambah Pesanan Lagi";
  goCheckoutButton.textContent = blocked ? "Cek Syarat Bayar" : "Selesai, Bayar QRIS";
  const nextStep = document.querySelector("#cartNextStep");
  if (nextStep) nextStep.textContent = blocked
    ? "Tambah menu atau ubah jumlah barang. Keranjang akan membagi pesanan ulang otomatis."
    : "Pesanan sudah masuk keranjang. Mau tambah pesanan lagi atau selesai?";

  subtotalEl.textContent = rupiah.format(subtotal);
  grandTotalEl.textContent = rupiah.format(grandTotal); // Gunakan grandTotal
  
  const totalQty = entries.reduce((total, item) => total + item.qty, 0);
  openCartButton.hidden = totalQty === 0;
  document.body.classList.toggle("cart-has-items", totalQty > 0);
  openCartCount.textContent = `${totalQty} menu`;
  openCartTotal.textContent = rupiah.format(grandTotal);
  if (headerCartCount) headerCartCount.textContent = String(totalQty);
  renderCheckoutSummary(entries, subtotal, serviceFee, takeawayPlasticFee, grandTotal);
}

function renderCheckoutSummary(entries, subtotal, serviceFee, takeawayPlasticFee, grandTotal) {
  if (!checkoutSummary) return;
  if (entries.length === 0) {
    checkoutSummary.innerHTML = '<p class="empty">Keranjang masih kosong.</p>';
    return;
  }
  let html = `<div class="checkout-lines">${entries.map((item) => {
    const itemNoteText = item.note ? `<small>Catatan: ${escapeHtml(item.note)}</small>` : "";
    return `<div><span>${escapeHtml(item.name)} x${item.qty}</span><strong>${rupiah.format(item.price * item.qty)}</strong>${itemNoteText}</div>`;
  }).join("")}</div>`;

  if (serviceFee > 0) {
    html += `<div><span>Biaya Layanan</span><strong>${rupiah.format(serviceFee)}</strong></div>`;
  }
  if (takeawayPlasticFee > 0) {
    html += `<div><span>Plastik Take Away</span><strong>${rupiah.format(takeawayPlasticFee)}</strong></div>`;
  }

  html += `<div class="checkout-total"><span>Total bayar</span><strong>${rupiah.format(grandTotal)}</strong></div>`;
  checkoutSummary.innerHTML = html;
}

function formatOptions(options) {
  if (!options || Object.keys(options).length === 0) return "";
  return Object.entries(options)
    .filter(([, value]) => Boolean(value))
    .map(([key, value]) => `${formatOptionKey(key)}: ${value}`)
    .join(" / ");
}

function getSupabaseConfig() { return window.KOPI_SUPABASE_CONFIG || {}; }
function isSupabaseConfigured() {
  const config = getSupabaseConfig();
  return Boolean(window.supabase && config.url && config.anonKey && !config.url.includes("ISI_SUPABASE"));
}
function getSupabaseClient() {
  if (!isSupabaseConfigured()) throw new Error("Supabase belum dikonfigurasi.");
  if (!supabaseClient) {
    const config = getSupabaseConfig();
    supabaseClient = window.supabase.createClient(config.url, config.anonKey, {
      auth: {
        storageKey: "kopi-public-order-anon",
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  }
  return supabaseClient;
}

function makeOrderId() { return `ORD-${new Date().toISOString().slice(0, 19).replace(/\D/g, "")}`; }
function normalizeFileName(fileName) {
  const ext = fileName.includes(".") ? fileName.split(".").pop().toLowerCase() : "jpg";
  return `bukti-transfer.${ext}`;
}

async function optimizePaymentProof(file) {
  if (!file?.type?.startsWith("image/") || file.type === "image/gif") return file;
  const bitmap = await createImageBitmap(file);
  const maxSide = 1600;
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.78));
  return blob ? new File([blob], normalizeFileName(file.name).replace(/\.[^.]+$/, ".jpg"), { type: "image/jpeg" }) : file;
}

async function uploadPaymentProof(file, orderId) {
  const client = getSupabaseClient();
  const config = getSupabaseConfig();
  const uploadFile = await optimizePaymentProof(file);
  const filePath = `${orderId}/${Date.now()}-${normalizeFileName(uploadFile.name)}`;
  const { data, error } = await client.storage.from(config.paymentProofBucket).upload(filePath, uploadFile, { cacheControl: "3600", contentType: uploadFile.type || "image/jpeg" });
  if (error) throw error;
  return client.storage.from(config.paymentProofBucket).getPublicUrl(data.path).data.publicUrl;
}

function getSelectedKopkenOutletSnapshot() {
  if (getCartBrandId() !== "kopi-kenangan") return null;
  const state = getKopiKenanganOutletState();
  return state.outletCode ? { code: state.outletCode, name: state.outletName, address: state.outletAddress || "" } : null;
}

function serializeStoredOrderItem(item, qty = item.qty) {
  const outlet = getSelectedKopkenOutletSnapshot();
  return {
    id: item.id,
    group: item.group,
    isNew: item.isNew === true || getItemGroups(item).includes("baru"),
    brand: getBrandById(item.brand).label,
    name: item.name,
    price: item.price,
    officialPrice: getOfficialItemPrice(item),
    voucherEligiblePrice: getOfficialItemPrice(item, true),
    qty,
    options: item.options,
    note: item.note || "",
    resellerDiscount: item.resellerDiscount || 0,
    cartKey: item.cartKey || item.id,
    ...(outlet ? { outlet } : {}),
  };
}

function buildStoredOrderBatches(entries) {
  if (getCartBrandId() !== "kopi-kenangan") {
    const items = entries.map((item) => serializeStoredOrderItem(item));
    return [{
      number: 1,
      officialTotal: items.reduce((sum, item) => sum + (item.officialPrice * item.qty), 0),
      sellingTotal: items.reduce((sum, item) => sum + (item.price * item.qty), 0),
      items,
    }];
  }

  const flattenedItems = entries.flatMap((item) => Array.from({ length: item.qty }, () => ({
    ...item,
    qty: 1,
    batchPrice: getOfficialItemPrice(item, true),
  })));

  return buildKopkenOrderBatches(flattenedItems).map((bucket, index) => {
    const groupedItems = [];
    bucket.forEach((item) => {
      const existing = groupedItems.find((candidate) => candidate.cartKey === item.cartKey);
      if (existing) existing.qty += 1;
      else groupedItems.push(serializeStoredOrderItem(item, 1));
    });
    return {
      number: index + 1,
      officialTotal: bucket.reduce((sum, item) => sum + getOfficialItemPrice(item), 0),
      voucherEligibleTotal: bucket.reduce((sum, item) => sum + item.batchPrice, 0),
      voucherKind: bucket.reduce((sum, item) => sum + item.batchPrice, 0) >= 70000 ? "minimum_70000"
        : bucket.reduce((sum, item) => sum + item.batchPrice, 0) >= 50000 ? "minimum_50000" : "no_minimum",
      sellingTotal: bucket.reduce((sum, item) => sum + item.price, 0),
      items: sortOrderItemsByCatalog(groupedItems, "kopi-kenangan"),
    };
  });
}

function getOrderCustomerName(formData, brandId) {
  const enteredName = String(formData.get("customerName") || "");
  if (brandId === "fore") {
    if (enteredName.length > 13 || !/^\p{L}+$/u.test(enteredName)) {
      throw new Error("Nama Fore wajib diisi dengan 1 sampai 13 huruf saja.");
    }
    return enteredName;
  }
  const customerName = enteredName.trim();
  if (!customerName || customerName.length > 16 || !/^[\p{L} ]+$/u.test(customerName)) throw new Error("Nama wajib diisi, maksimal 16 karakter dan hanya huruf serta spasi. Angka, emoji, dan simbol tidak diperbolehkan.");
  return customerName;
}

function getPickupTimeZone(outlet = null) {
  if (!outlet) {
    const brand = getCartBrandId() || activeBrandId;
    outlet = brand === 'kopi-kenangan' ? getKopiKenanganOutletState() : window.brandOutletStates?.[brand];
  }
  const explicit = String(outlet?.timeZone || outlet?.timezone || '');
  if (['Asia/Jakarta','Asia/Pontianak'].includes(explicit)) return {id:explicit,label:'WIB'};
  if (['Asia/Makassar','Asia/Ujung_Pandang'].includes(explicit)) return {id:'Asia/Makassar',label:'WITA'};
  if (explicit === 'Asia/Jayapura') return {id:explicit,label:'WIT'};
  const address = String(outlet?.outletAddress || outlet?.address || outlet?.city || '');
  const name = String(outlet?.outletName || outlet?.name || '');
  for (const text of [address, name]) {
    if (/\b(jakarta|bekasi|depok|bogor|tangerang|bandung|surabaya|semarang|yogyakarta|jawa|sumatera|sumatra|medan|palembang|lampung|pontianak|singkawang|kalimantan barat|palangkaraya|palangka raya|kalimantan tengah)\b/i.test(text)) return {id:'Asia/Jakarta',label:'WIB'};
    if (/\b(papua|jayapura|sorong|manokwari|timika|merauke|nabire|biak|maluku|ambon|ternate|tidore)\b/i.test(text)) return {id:'Asia/Jayapura',label:'WIT'};
    if (/\b(bali|denpasar|badung|gianyar|tabanan|buleleng|singaraja|lombok|mataram|sumbawa|bima|nusa tenggara|kupang|flores|sulawesi|makassar|gowa|maros|parepare|palu|kendari|manado|bitung|gorontalo|mamuju|toraja|palopo|balikpapan|samarinda|bontang|banjarmasin|banjarbaru|kalimantan selatan|kalimantan timur|kalimantan utara|tarakan|tanjung selor|berau)\b/i.test(text)) return {id:'Asia/Makassar',label:'WITA'};
  }
  return {id:'Asia/Jakarta',label:'WIB'};
}

function getAvailablePickupTimes(now = new Date(), zone = getPickupTimeZone()) {
  const parts = new Intl.DateTimeFormat('en-GB', {timeZone:zone.id,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now);
  const minutes = Number(parts.find(p => p.type === 'hour').value) * 60 + Number(parts.find(p => p.type === 'minute').value);
  const times = [];
  for (let slot = 360; slot <= 1410; slot += 15) {
    if (slot < minutes + 30) continue;
    times.push(String(Math.floor(slot / 60)).padStart(2,'0') + ':' + String(slot % 60).padStart(2,'0'));
  }
  return times;
}

function refreshPickupTimeOptions() {
  const zone = getPickupTimeZone();
  const times = getAvailablePickupTimes(new Date(), zone);
  document.querySelectorAll('select[name="pickupTime"]').forEach(select => {
    const selected = select.dataset.timeZone && select.dataset.timeZone !== zone.id ? 'Sekarang' : select.value || 'Sekarang';
    select.dataset.timeZone = zone.id;
    const label = select.parentElement.querySelector('[data-pickup-zone]');
    if (label) label.textContent = 'Waktu pickup (' + zone.label + ')';
    select.replaceChildren(new Option('Sekarang', 'Sekarang'), ...times.map(time => new Option(time + ' ' + zone.label, time)));
    if (selected !== 'Sekarang' && !times.includes(selected)) {
      const expired = new Option('Jadwal sudah lewat, pilih kembali', '', true, true);
      expired.disabled = true;
      select.prepend(expired);
    } else select.value = selected;
  });
}

function getOrderPickupTime(formData) {
  const time = String(formData.get('pickupTime') || '');
  if (time !== 'Sekarang' && !getAvailablePickupTimes().includes(time)) {
    refreshPickupTimeOptions();
    throw new Error('Jadwal pickup sudah tidak tersedia. Pilih waktu pickup kembali.');
  }
  return time === 'Sekarang' ? time : time + ' ' + getPickupTimeZone().label;
}

async function createOrderRecord(formData) {
  await fetchStoreSettings(true);
  // Live availability was verified before QRIS. A change after payment
  // must not remove purchased items or stop proof from being recorded.
  const limitError = getKopkenBatchGuidance().error;
  if (limitError) throw new Error(limitError);
  if ([...cart.values()].some((item) => String(item.options?.topping || "").toLowerCase() === "golden boba")) {
    throw new Error("Golden Boba sedang habis. Hapus atau ganti topping tersebut sebelum melanjutkan.");
  }
  const customerName = getOrderCustomerName(formData, getCartBrandId());
  const pickupTime = getOrderPickupTime(formData);
  const entries = [...cart.values()];
  const subtotal = entries.reduce((total, item) => total + item.price * item.qty, 0);
  const takeawayPlastic = getCartBrandId() === "kopi-kenangan" && formData.get("takeawayPlastic") === "yes";
  const takeawayPlasticFee = takeawayPlastic ? TAKEAWAY_PLASTIC_FEE : 0;
  const { file: proofFile, manual: manualProof } = getPaymentProofChoice(formData);
  const orderId = makeOrderId();
  const contactMethod = String(formData.get("contactMethod") || "whatsapp");
  const customerEmail = String(formData.get("customerEmail") || "").trim();
  const serviceFee = getServiceFee();
  const officialTotal = getOfficialCartTotal();
  const batches = buildStoredOrderBatches(entries);
  let proofUrl = "";
  let proofUploadError = "";

  if (proofFile) {
    try {
      proofUrl = await uploadPaymentProof(proofFile, orderId);
    } catch (error) {
      proofUploadError = error?.message || "Gagal upload bukti transfer.";
      console.error("Gagal upload bukti transfer:", error);
    }
  }

  return {
    id: orderId,
    createdAt: new Date().toISOString(),
    outlet: getSelectedKopkenOutletSnapshot(),
    customer: {
      name: customerName,
      phone: "",
      email: customerEmail,
      address: getSelectedKopkenOutletSnapshot()?.name || String(formData.get("customerAddress")).trim(),
      pickupTime,
    },
    contactMethod,
    note: [
      takeawayPlastic ? `Plastik Take Away: Ya (${rupiah.format(takeawayPlasticFee)})` : "",
      `Kontak: ${contactMethod === "email" ? `Email ${customerEmail}` : "Via chat WhatsApp"}`,
      manualProof ? "Bukti transfer akan dikirim manual lewat WhatsApp; belum diverifikasi" : "",
    ].filter(Boolean).join(" | "),
    takeawayPlastic,
    takeawayPlasticFee,
    brand: getCartBrandName() || getActiveBrand().label,
    items: entries.map((item) => serializeStoredOrderItem(item)),
    batches,
    subtotal,
    officialTotal,
    serviceFee,
    total: subtotal + serviceFee + takeawayPlasticFee,
    reseller: isResellerActive() ? { ...resellerSession, discountTotal: entries.reduce((sum, item) => sum + (item.resellerDiscount || 0) * item.qty, 0) } : null,
    proof: {
      url: proofUrl,
      name: proofFile ? proofFile.name : "",
      type: proofFile ? proofFile.type : "",
      size: proofFile ? proofFile.size : 0,
      uploadError: proofUploadError,
      manual: manualProof,
    }
  };
}

async function saveOrderToSupabase(order) {
  const client = getSupabaseClient();
  const config = getSupabaseConfig();
  const payload = {
    id: order.id, customer_name: order.customer.name, customer_phone: order.customer.phone || "-", customer_address: order.customer.address,
    note: order.note || null, items: order.items, subtotal: order.subtotal, payment_proof_name: order.proof.name,
    payment_proof_type: order.proof.type, payment_proof_size: order.proof.size, payment_proof_path: order.id, payment_proof_url: order.proof.url,
    reseller_code: order.reseller?.code || null, reseller_name: order.reseller?.name || null, reseller_discount: order.reseller?.discountTotal || 0,
    brand: order.brand, contact_method: order.contactMethod, customer_email: order.customer.email || null,
    company_name: null, company_division: null,
    pickup_time: order.customer.pickupTime || null, batches: order.batches, official_total: order.officialTotal,
    service_fee: order.serviceFee, takeaway_plastic_fee: order.takeawayPlasticFee, total: order.total, status: "new"
  };
  const { error } = await client.from(config.ordersTable).insert(payload);
  if (error) throw error;
}

function isFoodItem(item) { 
  const foodGroups = new Set(["food", "chef-martin", "kenangan-toast", "fore-deli", "cerita-roti", "bakery", "boulangerie", "spicy-saudi", "snack"]);
  return getItemGroups(item).some((group) => foodGroups.has(String(group).toLowerCase()))
    || ["food", "toast", "cookie"].includes(String(item.kind || "").toLowerCase());
}

function supportsItemNotes(item) {
  return !["tomoro", "fore"].includes(String(item?.brand || "").toLowerCase());
}

function resetSelectedOptions(item) {
  selectedOptions = {};
  bundleSelectionConstraints = {};
  ensureSelectedOptions(item);
  renderDynamicOptions(item);
}

function openOrderModal() {
  orderModal.classList.add("open");
  orderModal.setAttribute("aria-hidden", "false");
  document.body.classList.add("modal-open");
}

function closeOrderModal() {
  productOptionRequestId++;
  orderModal.classList.remove("open");
  orderModal.setAttribute("aria-hidden", "true");
  document.body.classList.remove("modal-open");
  pendingItemId = "";
}

function setModalStage(stage) {
  orderModal.querySelector('.modal-card').classList.toggle('is-customizing', stage === 'customize');
  if (stage === "checkout") syncCheckoutOutletField();
  modalCustomize.hidden = stage !== "customize";
  if (stage === "customize") modalCustomize.querySelector('.modal-customize-fields').scrollTop = 0;
  modalCartStage.hidden = stage !== "cart";
  modalCheckoutStage.hidden = stage !== "checkout";
}

function calculateItemPrice(item, options) {
  let price = item.dynamicOutletBundle ? -(Number(item.bundleDiscount) || 0) : item.price;
  getItemOptionGroups(item).forEach((group) => {
    const selectedValue = options[group.key];
    const selectedOption = group.options.find((option) => option.value === selectedValue);
    if (!selectedOption) return;
    if (typeof selectedOption.price === "number") price = selectedOption.price;
    if (typeof selectedOption.priceDelta === "number") price += selectedOption.priceDelta;
  });
  return Math.max(0, price + getKopkenPremiumOutletPromoSurcharge(item, options) - (isResellerEligible(item) ? RESELLER_DISCOUNT : 0));
}

function updateModalLivePrice(item) {
  const calculatedPrice = calculateItemPrice(item, selectedOptions);
  const priceEl = document.getElementById("modalItemPrice");
  const bundleOfficialTotal = getDynamicBundleOfficialTotal(item, selectedOptions);
  const displayedBundleOfficialTotal = item.dynamicOutletBundle
    ? getOfficialItemPrice({ ...item, options: selectedOptions })
    : bundleOfficialTotal;
  if (priceEl) {
    priceEl.textContent = item.dynamicOutletBundle
      ? `${rupiah.format(calculatedPrice)} | Harga outlet ${rupiah.format(displayedBundleOfficialTotal)}`
      : rupiah.format(calculatedPrice);
  }
  if (item.dynamicOutletBundle) {
    addConfiguredItemButton.disabled = bundleOfficialTotal !== item.bundleMinimum;
  }
  updateConfiguredQuantityDisplay(calculatedPrice);
}

function updateConfiguredQuantityDisplay(unitPrice) {
  if (configuredQtyValue) configuredQtyValue.textContent = String(configuredQuantity);
  if (configuredQtyTotal) configuredQtyTotal.textContent = rupiah.format(unitPrice * configuredQuantity);
  if (configuredQtyDecreaseButton) configuredQtyDecreaseButton.disabled = configuredQuantity <= 1;
  if (addConfiguredItemButton) {
    addConfiguredItemButton.textContent = configuredQuantity === 1
      ? "Tambahkan ke Keranjang"
      : `Tambahkan ${configuredQuantity} ke Keranjang`;
  }
}

function syncIceOptions() {
  const iceGroup = document.querySelector('[data-option-group="ice"]');
  if (!iceGroup) return;
  const iceButtons = iceGroup.querySelectorAll("[data-option-value]");
  
  if (selectedOptions.temperature === "Hot") {
    selectedOptions.ice = "No Ice";
    iceGroup.style.display = "none"; 
    iceButtons.forEach(btn => {
      btn.classList.toggle("selected", btn.dataset.optionValue === "No Ice");
    });
  } else {
    iceGroup.style.display = "block"; 
    iceButtons.forEach(btn => btn.disabled = false);
  }
}

let productOptionRequestId = 0;

async function selectItemForOptions(id) {
  let sizeCheckError = "";
  const item = menuItems.find((menuItem) => menuItem.id === id);
  if (!item) return;
  if (item.brand === "kopi-kenangan" && window.getKopkenPickupBlock?.()) return;
  if (item.syncPending) return;
  if (isResellerActive() && isPromoItem(item)) {
    alert("Bundle tidak tersedia untuk akun reseller.");
    return;
  }

  if (!canAddBrandToCart(item)) return;

  const requestId = ++productOptionRequestId;
  if (item.apiLargeSizing && !isFoodItem(item) && !item.noRegular && !item.largeSizeRestricted) {
    pendingItemId = "";
    modalTitle.textContent = item.name;
    selectedDrink.textContent = "Memeriksa harga ukuran...";
    modalOptions.innerHTML = "";
    addConfiguredItemButton.disabled = true;
    openOrderModal();
    setModalStage("customize");
    try { await window.ensureKopkenLargePrice(item); }
    catch (error) {
      if (requestId !== productOptionRequestId) return;
      item.noLarge = true;
      item.largePrice = undefined;
      sizeCheckError = "Harga Large belum tersedia. Regular dapat dipilih; buka ulang menu untuk mencoba pengecekan lagi.";
    }
    if (requestId !== productOptionRequestId) return;
  }
  pendingItemId = id;
  configuredQuantity = 1;
  resetSelectedOptions(item);
  if (itemNoteInput) itemNoteInput.value = "";
  const itemSupportsNotes = supportsItemNotes(item);
  if (itemNoteField) itemNoteField.hidden = !itemSupportsNotes;

  const isFood = isFoodItem(item);
  const isBundle = item.group && item.group.includes("promo");
  const itemBrand = getBrandById(item.brand);

  modalTitle.textContent = item.name;
  addConfiguredItemButton.disabled = false;
  selectedDrink.innerHTML = `
    <span>${escapeHtml(itemBrand.label)}</span>
    <strong id="modalProductTitleName">${escapeHtml(item.name)}</strong>
    <span id="modalItemPrice" style="font-size: 1.1rem; color: #d35c19; font-weight: 800; display: block; margin-top: 4px;">Rp0</span>
    <small>${isBundle ? "Tulis request paket ini di catatan item." : (!itemSupportsNotes ? "Sesuaikan pilihan menu sebelum ditambahkan." : (isFood ? "Tambahkan catatan item jika perlu." : "Sesuaikan rasa dan catatan item kamu di bawah ini."))}</small>
  `;

  renderDynamicOptions(item);
  if (sizeCheckError) {
    const notice = document.createElement("p");
    notice.setAttribute("role", "status");
    notice.textContent = sizeCheckError;
    selectedDrink.appendChild(notice);
  }
  updateModalLivePrice(item);
  openOrderModal();
  setModalStage("customize");
}

function checkKopkenItemLimit() {
  if (window.CHECKOUT_SERVICE_MODE === true) return "";
  // Quantity limits apply to automatic batches, never to the entire cart.
  return "";
}

function renderKopkenBatchGuidance(guidance) {
  if (!guidance.batches) return `<p role="status">${escapeHtml(guidance.error || guidance.text)}</p>`;
  const rows = guidance.batches.map(batch => {
    const qty = batch.items.reduce((sum, item) => sum + item.qty, 0);
    const total = batch.voucherEligibleTotal;
    const short = kopkenMinimumEnabled && total < kopkenMinimumOfficialTotal;
    const over = kopkenMinimumEnabled && total > 78000;
    const note = short
      ? `Bagian ${batch.number} kurang ${rupiah.format(kopkenMinimumOfficialTotal - total)}. Tambah menu sesuai harga asli outlet.`
      : over ? `Bagian ${batch.number} lebih dari Rp78.000. Kurangi atau ganti menu.` : "Sudah memenuhi syarat";
    return `<div style="padding:10px 0;border-top:1px solid #eaded5">
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:4px 12px;font-size:14px"><strong>Bagian ${batch.number} · ${qty} barang</strong><strong>${rupiah.format(total)}</strong></div>
      <p style="margin:5px 0 0;font-size:14px;font-weight:700;line-height:1.5;color:${short || over ? '#a32921' : '#416449'}">${escapeHtml(note)}</p>
    </div>`;
  }).join("");
  return `<section class="cart-batch-guidance" role="status" style="margin:18px 0;padding:14px 16px;background:#faf5f0;border:1px solid #eaded5;border-radius:12px">
    <strong style="display:block;font-size:16px">${guidance.error ? "Belum bisa bayar" : "Pembagian pesanan"}</strong>
    <p style="margin:4px 0 10px;font-size:13px;line-height:1.5;color:#78665b">${kopkenMinimumEnabled ? `Tiap bagian harus ${rupiah.format(kopkenMinimumOfficialTotal)}–Rp78.000. ` : ""}Hitung dari harga asli outlet, sebelum diskon dan tanpa topping/addon.</p>
    ${kopkenMax3ItemsEnabled ? '<p style="margin:0 0 10px;font-size:13px">Pesanan yang muat satu bagian tetap digabung. Untuk beberapa bagian: maksimal 3 barang per bagian; boleh lebih untuk mencapai minimum.</p>' : ''}
    ${rows}
  </section>`;
}

function getKopkenBatchGuidance() {
  if (getCartBrandId() !== "kopi-kenangan" || !cart.size) return { text: "", error: "" };
  if ([...cart.values()].some(isDisabledKopkenBundle)) {
    const error = "Pesanan Kopi Kenangan belum bisa dilanjutkan. Menu bundling sudah tidak tersedia. Hapus paket dari keranjang lalu pilih menu satuan.";
    return { text: error, error };
  }
  const invalidSize = [...cart.values()].find(item => isRegularOnlyKopkenItem(item)
    && String(item.options?.size || "").toLowerCase() === "large");
  if (invalidSize) {
    const error = `Pesanan Kopi Kenangan belum bisa dilanjutkan. ${invalidSize.name} hanya tersedia Regular. Hapus item Large dari keranjang lalu tambahkan kembali.`;
    return { text: error, error };
  }
  try {
    const batches = buildStoredOrderBatches([...cart.values()]);
    const minimum = kopkenMinimumOfficialTotal;
    const summaries = batches.map(batch => `Bagian ${batch.number}: ${batch.items.reduce((sum, item) => sum + item.qty, 0)} barang — ${rupiah.format(batch.voucherEligibleTotal)}`);
    const invalid = kopkenMinimumEnabled ? batches.filter(batch => batch.voucherEligibleTotal < minimum || batch.voucherEligibleTotal > 78000) : [];
    const details = invalid.map(batch => batch.voucherEligibleTotal < minimum
      ? `Bagian ${batch.number} masih ${rupiah.format(batch.voucherEligibleTotal)}: tambah barang senilai minimal ${rupiah.format(minimum - batch.voucherEligibleTotal)} berdasarkan harga outlet, atau kurangi barang bagian tersebut.`
      : `Bagian ${batch.number} melebihi Rp78.000. Ganti pilihan menu agar dapat dibagi ke rentang minimum sampai Rp78.000.`);
    const error = details.length ? "Pesanan Kopi Kenangan belum bisa dilanjutkan. " + details.join(" ") + " Sistem akan menyusun ulang otomatis; penambahan tetap harus cocok dengan batas tiap bagian." : "";
    return { text: "Pilih menu seperti biasa; pesanan dibagi otomatis. Harga dasar berikut tidak termasuk topping/addon. " + summaries.join("; ") + (error ? " " + error : ""), error, batches };
  } catch (error) {
    return { text: error.message, error: error.message };
  }
}

function addItem(id, note = "", quantity = 1) {
  const item = menuItems.find((menuItem) => menuItem.id === id);
  if (!item) return;
  if (isDisabledKopkenBundle(item)) return;
  if (item.brand === "kopi-kenangan" && window.getKopkenPickupBlock?.()) return;
  if (item.syncPending) return;
  if (!canAddBrandToCart(item)) return;
  const options = isFoodItem(item) ? {} : getCleanSelectedOptions(item);
  const limitError = checkKopkenItemLimit(item.brand, quantity, getOfficialItemPrice({ ...item, options }, true));
  if (limitError) { alert(limitError); return; }
  const itemNote = supportsItemNotes(item) ? String(note || "").trim() : "";
  const calculatedPrice = calculateItemPrice(item, options); // Kalkulasi ulang harga
  const cartKey = `${id}|${JSON.stringify(options)}|${itemNote}`;
  const current = cart.get(cartKey);

  cart.set(cartKey, {
    ...item,
    price: calculatedPrice, // Pakai harga hasil hitungan
    regularSellingPrice: item.price,
    ...(String(options.size || "").toLowerCase() === "large" ? {
      officialPrice: getOfficialItemPrice({ ...item, options }, false, item),
      voucherEligiblePrice: getOfficialItemPrice({ ...item, options }, true, item),
    } : {}),
    cartKey,
    options,
    bundleOptionGroups: item.dynamicOutletBundle ? cloneOptionGroups(item.options) : undefined,
    resellerDiscount: isResellerEligible(item) ? RESELLER_DISCOUNT : 0,
    note: itemNote,
    qty: current ? current.qty + quantity : quantity
  });
  renderCart();
}

function updateQuantity(cartKey, direction) {
  const current = cart.get(cartKey);
  if (!current) return;
  const limitError = direction === "increase" ? checkKopkenItemLimit(current.brand, 1, getOfficialItemPrice(current, true)) : "";
  if (limitError) { alert(limitError); return; }
  const nextQty = direction === "increase" ? current.qty + 1 : current.qty - 1;
  if (nextQty <= 0) cart.delete(cartKey);
  else cart.set(cartKey, { ...current, qty: nextQty });
  renderCart();
}

// FUNGSI BARU: Khusus merapikan opsi di WhatsApp agar tidak menyamping
function formatOptionsForWA(options) {
  if (!options || Object.keys(options).length === 0) return "";
  const entries = Object.entries(options).filter(([, value]) => Boolean(value));
  if (entries.length === 0) return "";
  
  return entries.map(([key, value], index) => {
    const isLast = index === entries.length - 1;
    const prefix = isLast ? "└" : "├"; // Garis cabang agar mudah dibaca
    return `   ${prefix} ${formatOptionKey(key)}: ${value}`;
  }).join("\n");
}

function formatItemNoteForWA(note) {
  const cleanNote = String(note || "").trim();
  return cleanNote ? `\n   Catatan: ${cleanNote}` : "";
}

function formatDynamicBundleForWA(item) {
  const options = item.options || {};
  const drinkIndexes = [1, 2].filter((index) => options[`minuman${index}`]);
  const lines = ["   *ISI BUNDLE:*", ""];

  drinkIndexes.forEach((index) => {
    lines.push(`   *MINUMAN ${index}*`);
    lines.push(`   - Menu: ${options[`minuman${index}`]}`);
    lines.push(`   - Suhu: ${options[`suhuMinuman${index}`] || "-"}`);
    lines.push(`   - Es: ${options[`esMinuman${index}`] || "-"}`);
    lines.push(`   - Gula: ${options[`gulaMinuman${index}`] || "-"}`);
    lines.push("");
  });

  lines.push("   *MAKANAN*");
  lines.push(`   - Menu: ${options.makanan || "-"}`);
  lines.push("");
  lines.push("   *HARGA PER BUNDLE*");
  lines.push(`   - Harga outlet: ${rupiah.format(getOfficialItemPrice(item))}`);
  lines.push(`   - Diskon bundle: -${rupiah.format(Number(item.bundleDiscount) || 0)}`);
  lines.push(`   - Harga bayar: *${rupiah.format(item.price)}*`);
  return lines.join("\n");
}

function formatOrderItemForWA(item, index) {
  const itemNote = supportsItemNotes(item) ? formatItemNoteForWA(item.note) : "";
  if (item.dynamicOutletBundle) {
    return `${index + 1}. *${item.qty}x ${item.name}*\n${formatDynamicBundleForWA(item)}${itemNote}`;
  }

  const ops = item.options && Object.keys(item.options).length > 0 ? `\n${formatOptionsForWA(item.options)}` : "";
  const baseResmi = getOfficialItemPrice(item);
  const resellerLine = item.resellerDiscount ? `\n   Potongan reseller: -${rupiah.format(item.resellerDiscount)} / item` : "";
  return `${index + 1}. *${item.qty}x ${item.name}* (~${rupiah.format(baseResmi)}~ *${rupiah.format(item.price)}*)${ops}${resellerLine}${itemNote}`;
}

function formatProofForWA(savedOrder) {
  if (savedOrder?.proof?.url) return savedOrder.proof.url;
  if (savedOrder?.proof?.manual) return "Akan dikirim manual di chat WhatsApp ini. Mohon lampirkan foto bukti transfer setelah pesan order terkirim; pembayaran belum diverifikasi.";

  const fileName = savedOrder?.proof?.name || "file bukti";
  return `${fileName} (upload otomatis gagal, customer diminta kirim bukti manual di chat ini)`;
}

const KOPKEN_BATCH_MIN_TOTAL = 50000;
const KOPKEN_BATCH_PREFERRED_MAX_TOTAL = 65000;
const KOPKEN_BATCH_MAX_TOTAL = 78000;
const KOPKEN_BATCH_TARGET_MAXIMUMS = [60000, 61000, 62000, 63000, 64000, 65000];

function findValidKopkenBatchPartition(items, batchCount, maximumTotal, preferredCount = 0, searchBudget = { remaining: 50000 }) {
  const limits = Array.from({ length: batchCount }, (_, index) => index < preferredCount ? 60000 : maximumTotal);
  const sortedItems = [...items].sort((a, b) => b.batchPrice - a.batchPrice);
  const buckets = Array.from({ length: batchCount }, () => []);
  const totals = Array(batchCount).fill(0);
  const failedStates = new Set();


  function assignItem(itemIndex) {
    if (--searchBudget.remaining < 0) return false;
    if (itemIndex === sortedItems.length) {
      return totals.every((total, index) => total >= KOPKEN_BATCH_MIN_TOTAL && total <= limits[index]);
    }

    const remainingTotal = sortedItems
      .slice(itemIndex)
      .reduce((total, item) => total + item.batchPrice, 0);
    const totalDeficit = totals.reduce((total, value) => total + Math.max(0, KOPKEN_BATCH_MIN_TOTAL - value), 0);
    const totalCapacity = totals.reduce((total, value, index) => total + (limits[index] - value), 0);
    if (remainingTotal < totalDeficit || remainingTotal > totalCapacity) return false;

    const stateKey = `${itemIndex}|${totals.map((value,index) => value + ":" + limits[index]).sort().join(",")}`;
    if (failedStates.has(stateKey)) return false;

    const item = sortedItems[itemIndex];
    const candidateIndexes = totals
      .map((total, index) => ({ total, index }))
      .filter(({ total, index }) => total + item.batchPrice <= limits[index])
      .sort((a, b) => b.total - a.total);
    const attemptedTotals = new Set();

    for (const { total, index } of candidateIndexes) {
      if (attemptedTotals.has(total + ":" + limits[index])) continue;
      attemptedTotals.add(total + ":" + limits[index]);
      buckets[index].push(item);
      totals[index] += item.batchPrice;
      if (assignItem(itemIndex + 1)) return true;
      totals[index] -= item.batchPrice;
      buckets[index].pop();
    }

    failedStates.add(stateKey);
    return false;
  }

  return assignItem(0) ? buckets.filter((bucket) => bucket.length > 0) : null;
}

function getKopkenBatchScore(buckets) {
  const totals = buckets.map((bucket) => bucket.reduce((sum, item) => sum + item.batchPrice, 0));
  return {
    underfilled: totals.filter((total) => total < KOPKEN_BATCH_MIN_TOTAL).length,
    deficit: totals.reduce((sum, total) => sum + Math.max(0, KOPKEN_BATCH_MIN_TOTAL - total), 0),
  };
}

function isBetterKopkenBatchScore(candidate, current) {
  return candidate.underfilled < current.underfilled
    || (candidate.underfilled === current.underfilled && candidate.deficit < current.deficit);
}

function buildKopkenBatchFallback(items) {
  const buckets = [];
  [...items]
    .sort((a, b) => b.batchPrice - a.batchPrice)
    .forEach((item) => {
      const target = buckets
        .map((bucket, index) => ({
          index,
          total: bucket.reduce((sum, current) => sum + current.batchPrice, 0),
        }))
        .filter(({ total }) => total + item.batchPrice <= KOPKEN_BATCH_MAX_TOTAL)
        .sort((a, b) => b.total - a.total)[0];

      if (target) buckets[target.index].push(item);
      else buckets.push([item]);
    });

  let improved = true;
  while (improved) {
    improved = false;
    const currentScore = getKopkenBatchScore(buckets);

    for (let fromIndex = 0; fromIndex < buckets.length && !improved; fromIndex += 1) {
      for (let itemIndex = 0; itemIndex < buckets[fromIndex].length && !improved; itemIndex += 1) {
        for (let toIndex = 0; toIndex < buckets.length; toIndex += 1) {
          if (fromIndex === toIndex) continue;
          const item = buckets[fromIndex][itemIndex];
          const targetTotal = buckets[toIndex].reduce((sum, current) => sum + current.batchPrice, 0);
          if (targetTotal + item.batchPrice > KOPKEN_BATCH_MAX_TOTAL) continue;

          buckets[fromIndex].splice(itemIndex, 1);
          buckets[toIndex].push(item);
          const candidateBuckets = buckets.filter((bucket) => bucket.length > 0);
          if (isBetterKopkenBatchScore(getKopkenBatchScore(candidateBuckets), currentScore)) {
            buckets.splice(0, buckets.length, ...candidateBuckets);
            improved = true;
            break;
          }
          buckets[toIndex].pop();
          buckets[fromIndex].splice(itemIndex, 0, item);
        }
      }
    }
  }

  return buckets.filter((bucket) => bucket.length > 0);
}

function findPreferredKopkenBatchPartition(items, batchCount) {
  const sortedItems = [...items].sort((a, b) => b.batchPrice - a.batchPrice);
  const buckets = Array.from({ length: batchCount }, () => []);
  const totals = Array(batchCount).fill(0);
  let bestPartition = null;
  let bestScore = null;

  function scorePartition() {
    const activeTotals = totals.filter((total) => total > 0);
    const preferredCount = activeTotals.filter((total) => total >= KOPKEN_BATCH_MIN_TOTAL && total <= KOPKEN_BATCH_PREFERRED_MAX_TOTAL).length;
    const overflow = activeTotals.reduce((sum, total) => sum + Math.max(0, total - KOPKEN_BATCH_PREFERRED_MAX_TOTAL), 0);
    const underfilled = activeTotals.filter((total) => total < KOPKEN_BATCH_MIN_TOTAL).length;
    return { preferredCount, overflow, underfilled };
  }

  function isBetterScore(candidate, current) {
    return !current
      || candidate.preferredCount > current.preferredCount
      || (candidate.preferredCount === current.preferredCount && candidate.overflow < current.overflow)
      || (candidate.preferredCount === current.preferredCount && candidate.overflow === current.overflow && candidate.underfilled < current.underfilled);
  }

  function assignItem(itemIndex) {
    if (itemIndex === sortedItems.length) {
      const activeBuckets = buckets.filter((bucket) => bucket.length > 0);
      const underfilled = totals.filter((total) => total > 0 && total < KOPKEN_BATCH_MIN_TOTAL).length;
      if (activeBuckets.length !== batchCount || underfilled > 1) return;

      const candidateScore = scorePartition();
      if (isBetterScore(candidateScore, bestScore)) {
        bestScore = candidateScore;
        bestPartition = activeBuckets.map((bucket) => [...bucket]);
      }
      return;
    }

    const item = sortedItems[itemIndex];
    const attemptedTotals = new Set();
    for (let index = 0; index < buckets.length; index += 1) {
      if (totals[index] + item.batchPrice > KOPKEN_BATCH_MAX_TOTAL || attemptedTotals.has(totals[index])) continue;
      attemptedTotals.add(totals[index]);
      buckets[index].push(item);
      totals[index] += item.batchPrice;
      assignItem(itemIndex + 1);
      totals[index] -= item.batchPrice;
      buckets[index].pop();
    }
  }

  assignItem(0);
  return bestPartition;
}

function findBestKopkenBatch(items, maximumTotal) {
  const sums = new Map([[0, []]]);

  items.forEach((item, index) => {
    [...sums.entries()].forEach(([total, indexes]) => {
      const nextTotal = total + item.batchPrice;
      if (nextTotal <= maximumTotal && !sums.has(nextTotal)) sums.set(nextTotal, [...indexes, index]);
    });
  });

  const total = [...sums.keys()]
    .filter((value) => value >= KOPKEN_BATCH_MIN_TOTAL)
    .sort((a, b) => b - a)[0];
  return total === undefined ? null : { total, indexes: sums.get(total) };
}

function buildRuleBasedKopkenBatches(items) {
  const minimum = kopkenMinimumEnabled ? kopkenMinimumOfficialTotal : 50000;
  const maximum = kopkenMinimumEnabled ? 65000 : 71000;
  const sorted = [...items].sort((a, b) => b.batchPrice - a.batchPrice);
  const total = sorted.reduce((sum, item) => sum + item.batchPrice, 0);
  let targetMaximum = maximum;
  let preferredCount = 0;
  function canAppend(bucket, sum, item, limit = maximum) {
    return sum + item.batchPrice <= limit
      && (!kopkenMax3ItemsEnabled || bucket.length < 3 || sum < minimum);
  }
  // First try a complete partition meeting the minimum in every batch.
  // The shared budget keeps large carts responsive.
  let budget = 50000;
  if (sorted.length <= 40) {
    for (let count = Math.floor(total / minimum); count >= Math.ceil(total / maximum) && count > 0 && budget > 0; count--) {
      for (preferredCount = count; preferredCount >= 0; preferredCount--) {
        for (const cap of KOPKEN_BATCH_TARGET_MAXIMUMS) {
          targetMaximum = Math.min(maximum, cap);
          if (total > count * targetMaximum) continue;
          const buckets = Array.from({length: count}, () => []);
          const totals = Array(count).fill(0);
          const failed = new Set();
          function assign(index) {
            if (--budget < 0) return false;
            if (index === sorted.length) return totals.every(value => value >= minimum);
            const state = index + ':' + buckets.map((b,i) => `${totals[i]},${b.length},${i < preferredCount ? 60000 : targetMaximum}`).sort().join('|');
            if (failed.has(state)) return false;
            const seen = new Set();
            for (let i = 0; i < count; i++) {
              const signature = `${totals[i]},${buckets[i].length},${i < preferredCount ? 60000 : targetMaximum}`;
              if (seen.has(signature) || !canAppend(buckets[i], totals[i], sorted[index], i < preferredCount ? 60000 : targetMaximum)) continue;
              seen.add(signature);
              buckets[i].push(sorted[index]); totals[i] += sorted[index].batchPrice;
              if (assign(index + 1)) return true;
              totals[i] -= sorted[index].batchPrice; buckets[i].pop();
            }
            failed.add(state); return false;
          }
          if (assign(0)) return buckets;
        }
      }
    }
  }
  targetMaximum = maximum;
  preferredCount = 0;
  // Keep all items visible even when no complete arrangement was found.
  const buckets = [];
  for (const item of sorted) {
    const target = buckets.find(bucket => canAppend(bucket, bucket.reduce((sum, x) => sum + x.batchPrice, 0), item));
    if (target) target.push(item); else buckets.push([item]);
  }
  return buckets;
}

function buildKopkenOrderBatches(items) {
  if (items.some(item => !Number.isFinite(item.batchPrice) || item.batchPrice <= 0 || item.batchPrice > 78000)) {
    throw new Error("Harga asli satu item harus lebih dari Rp0 dan maksimal Rp78.000. Sesuaikan menu sebelum mengirim pesanan.");
  }
  if (!items.length) return [];
  const minimum = (typeof window === "undefined" || window.CHECKOUT_SERVICE_MODE !== true) && kopkenMinimumEnabled ? Math.max(50000, kopkenMinimumOfficialTotal) : 0;
  const sorted = [...items].sort((a,b) => b.batchPrice-a.batchPrice);
  const total = sorted.reduce((sum,item) => sum+item.batchPrice,0);
  // Keep the complete order together whenever one voucher can cover it.
  if (total <= 78000) return [[...items]];
  const canAppend = (bucket,sum,item,low,high) => sum+item.batchPrice <= high
    && (!kopkenMax3ItemsEnabled || bucket.length<3 || sum<Math.max(minimum,low>=70000?70000:50000));
  // Prefer most 70k batches, then most 50k batches, then most 50k-60k
  // batches. Equivalent plans use the least excess above voucher minimums.
  let budget = 60000;
  for (let count70=Math.min(items.length,Math.floor(total/70000));count70>=0 && budget>0;count70--) {
    for (let count50=minimum>69999?0:Math.min(items.length-count70,Math.floor((total-count70*70000)/50000));count50>=0 && budget>0;count50--) {
      for(let preferred50=count50;preferred50>=0 && budget>0;preferred50--) {
      const capacity50=preferred50*60000+(count50-preferred50)*69999;
      const leastSmall=Math.max(0,Math.ceil((total-count70*78000-capacity50)/49999));
      const mostSmall=minimum?0:items.length-count70-count50;
      for(let small=leastSmall;small<=mostSmall && budget>0;small++) {
        const limits=[...Array.from({length:count70},()=>[Math.max(70000,minimum),78000]),
          ...Array.from({length:count50},(_,i)=>[Math.max(50000,minimum),i<preferred50?60000:69999]),
          ...Array.from({length:small},()=>[1,49999])];
        if(!limits.length || limits.some(([lo,hi])=>lo>hi)
          || limits.reduce((s,x)=>s+x[0],0)>total) continue;
        const buckets=limits.map(()=>[]),sums=limits.map(()=>0),visited=new Set();
        let best=null,bestScore=null;
        function assign(index) {
          if(--budget<0)return false;
          if(index===sorted.length) {
            if(!sums.every((sum,i)=>sum>=limits[i][0]))return false;
            const score=[sums.slice(0,count70).reduce((a,b)=>a+b,0),
              sums.slice(count70,count70+count50).reduce((a,b)=>a+b,0)];
            if(!bestScore || score[0]<bestScore[0] || score[0]===bestScore[0] && score[1]<bestScore[1]) {
              bestScore=score;best=buckets.map(bucket=>[...bucket]);
            }
            return true;
          }
          const remaining=sorted.slice(index).reduce((s,item)=>s+item.batchPrice,0);
          if(remaining<sums.reduce((s,sum,i)=>s+Math.max(0,limits[i][0]-sum),0))return false;
          if(bestScore) {
            const lower70=sums.slice(0,count70).reduce((s,sum,i)=>s+Math.max(sum,limits[i][0]),0);
            const lower50=sums.slice(count70,count70+count50).reduce((s,sum,i)=>s+Math.max(sum,limits[count70+i][0]),0);
            if(lower70>bestScore[0] || lower70===bestScore[0] && lower50>=bestScore[1])return false;
          }
          const state=index+'|'+sums.map((sum,i)=>`${limits[i]},${sum},${buckets[i].length}`).sort().join('|');
          if(visited.has(state))return false;
          visited.add(state);
          const seen=new Set();
          for(let i=0;i<buckets.length && budget>0;i++) {
            const signature=`${limits[i]},${sums[i]},${buckets[i].length}`;
            if(seen.has(signature)||!canAppend(buckets[i],sums[i],sorted[index],...limits[i]))continue;
            seen.add(signature);buckets[i].push(sorted[index]);sums[i]+=sorted[index].batchPrice;
            assign(index+1);
            sums[i]-=sorted[index].batchPrice;buckets[i].pop();
          }
          return false;
        }
        assign(0);
        if(best)return best;
      }
      }
    }
  }
  // Bounded subset sums keep large carts responsive after the search budget.
  let remaining=[...sorted];const result=[];
  while(remaining.length) {
    let chosen=null;
    for(const [low,high] of [[70000,78000],[Math.max(50000,minimum),60000],[Math.max(60001,minimum),69999],[1,49999]]) {
      if(low>high)continue;
      const sums=new Map([[0,[]]]);
      remaining.forEach((item,index)=>{
        for(const [sum,indices] of [...sums]) {
          if(!canAppend(indices,sum,item,low,high))continue;
          const next=sum+item.batchPrice,old=sums.get(next);
          if(!old||old.length>indices.length+1)sums.set(next,[...indices,index]);
        }
      });
      const sum=[...sums.keys()].filter(s=>s>=low).sort((a,b)=>low>=50000?a-b:b-a)[0];
      if(sum!==undefined){chosen=new Set(sums.get(sum));break;}
    }
    if(!chosen)chosen=new Set([0]);
    result.push(remaining.filter((_,i)=>chosen.has(i)));
    remaining=remaining.filter((_,i)=>!chosen.has(i));
  }
  return result;
}

function buildWhatsappMessage(formData, savedOrder) {
  const entries = [...cart.values()];
  
  // 1. Hitung Subtotal Asli (Harga Resmi)
  const subtotalAsli = entries.reduce((total, item) => total + (getOfficialItemPrice(item) * item.qty), 0);
  
  const finalTotalBayar = entries.reduce((total, item) => total + (item.price * item.qty), 0);
  const brandName = getCartBrandName() || getActiveBrand().label;
  const isKopken = getCartBrandId() === 'kopi-kenangan';
  
  let orderLinesText = "";

  if (isKopken) {
    // Flatten item dengan menyertakan harga resmi (batchPrice)
    let flattenedItems = [];
    entries.forEach(item => {
      const baseBatch = getOfficialItemPrice(item, true);
      
      for (let i = 0; i < item.qty; i++) {
        flattenedItems.push({ ...item, qty: 1, batchPrice: baseBatch });
      }
    });

    // Prioritaskan voucher Rp70.000, lalu Rp50.000, lalu tanpa minimum.
    const buckets = buildKopkenOrderBatches(flattenedItems);

    orderLinesText = buckets.map((bucket, index) => {
      let groupedBucket = [];
      bucket.forEach(bItem => {
        let existing = groupedBucket.find(g => g.cartKey === bItem.cartKey);
        if (existing) { existing.qty += 1; } 
        else { groupedBucket.push({ ...bItem, qty: 1 }); }
      });

      let lines = sortOrderItemsByCatalog(groupedBucket, "kopi-kenangan").map((item, i) => {
        return formatOrderItemForWA(item, i);
      }).join("\n\n");

      const totalAsliBatch = bucket.reduce((sum, it) => sum + getOfficialItemPrice(it), 0);
      const voucherEligibleTotal = bucket.reduce((sum, it) => sum + it.batchPrice, 0);
      const totalBayarBatch = bucket.reduce((sum, it) => sum + it.price, 0);
      return `📦 *Order Batch ${index + 1}*\n${lines}\n\n_*Total Batch ${index + 1}: (~${rupiah.format(totalAsliBatch)}~ *${rupiah.format(totalBayarBatch)}*)*_\nDasar Voucher Batch ${index + 1}: ${rupiah.format(voucherEligibleTotal)} (tanpa topping/addon)`;
    }).join("\n\n-----------------------------------\n\n");
    
  } else {
    // Logika non-kopken tetap sama
    orderLinesText = sortOrderItemsByCatalog(entries, getCartBrandId()).map((item, index) => {
      return formatOrderItemForWA(item, index);
    }).join("\n\n");
  }

  // ... (Sisa kode untuk messageLines tetap sama) ...
  const serviceFee = getServiceFee();
  const takeawayPlasticFee = formData.get("takeawayPlastic") === "yes" ? TAKEAWAY_PLASTIC_FEE : 0;
  const totalFinal = finalTotalBayar + serviceFee + takeawayPlasticFee;
  const proofText = formatProofForWA(savedOrder);
  const messageLines = [
    "Halo admin kopi.fachrindah, ada pesanan *JASDOR* baru! 🚀", "", `*ID Order:* ${savedOrder.id}`, `*Brand:* ${brandName}`, `*Nama:* ${savedOrder.customer.name}`, `*Lokasi Outlet:* ${formData.get("customerAddress")}`, "", "🛒 *DAFTAR PESANAN:*", "===================================", orderLinesText, "===================================", `*Total Harga Asli Semua: ${rupiah.format(subtotalAsli)}*`, `*TOTAL BAYAR: ${rupiah.format(finalTotalBayar)}*`, "_Catatan: Jika harga outlet berbeda, mohon konfirmasi selisihnya terlebih dahulu._", "", `*Bukti Transfer:* ${proofText}`
  ];
  if (savedOrder.outlet) {
    const index = messageLines.findIndex(line => line.startsWith("*Lokasi Outlet:*"));
    messageLines[index] = "*Lokasi Outlet:* " + savedOrder.outlet.name;
    messageLines.splice(index + 1, 0, "*Kode Outlet:* " + savedOrder.outlet.code, "*Alamat Outlet:* " + savedOrder.outlet.address);
  }
  const customerContact = savedOrder.contactMethod === "email"
    ? `Email: ${savedOrder.customer.email}`
    : "Via chat WhatsApp";
  messageLines.splice(5, 0, `*Kontak Customer:* ${customerContact}`);
  messageLines.splice(6, 0, `*Jam Pickup:* ${savedOrder.customer.pickupTime || "-"}`);
  if (isKopken) {
    const takeawayText = takeawayPlasticFee > 0 ? `Ya (+${rupiah.format(takeawayPlasticFee)})` : "Tidak";
    messageLines.splice(7, 0, `*Plastik Take Away:* ${takeawayText}`);
  }
  if (savedOrder.reseller) {
    messageLines.splice(4, 0, "*Mode:* RESELLER", `*Kode Reseller:* ${savedOrder.reseller.code}`, `*Nama Reseller:* ${savedOrder.reseller.name}`);
    messageLines.push(`*Total Potongan Reseller: -${rupiah.format(savedOrder.reseller.discountTotal)}*`);
  }
  if (serviceFee > 0) messageLines.push(`*Biaya Layanan: ${rupiah.format(serviceFee)}*`);
  if (takeawayPlasticFee > 0) messageLines.push(`*Biaya Plastik Take Away: ${rupiah.format(takeawayPlasticFee)}*`);
  messageLines.push(`*TOTAL BAYAR: ${rupiah.format(totalFinal)}*`);
  return messageLines.join("\n");
}

function buildWhatsappLinks(adminPhone, encodedMessage) {
  adminPhone = "6285712342606"; // Fixed destination; never trust the editable form value.
  return { waMeUrl: `https://wa.me/${adminPhone}?text=${encodedMessage}`, appUrl: `whatsapp://send?phone=${adminPhone}&text=${encodedMessage}` };
}

function renderOrderReceipt(order, whatsappUrl = "") {
  if (!orderReceiptModal || !orderReceiptContent) return;
  const contactValue = order.contactMethod === "email" ? order.customer.email : "Via chat WhatsApp";
  const issuedAt = new Date(order.createdAt || Date.now()).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });
  orderReceiptContent.innerHTML = `
    <article class="receipt-sheet">
      <div class="receipt-brand-row">
        <div class="receipt-brand"><img class="receipt-brand-logo" src="assets/icon-192.png" alt="Logo kopi.fachrindah"><div><strong>kopi.fachrindah</strong><span>Jasa pemesanan minuman & makanan</span></div></div>
        <span class="receipt-document-label">Dokumen Transaksi<br>${escapeHtml(order.id)}</span>
      </div>
      <div class="receipt-title-row">
        <div><h2 id="orderReceiptTitle">Bukti Penggunaan Jasa Order</h2><p>Diterbitkan ${escapeHtml(issuedAt)} WIB</p></div>
        <span class="receipt-status">${order.saveError ? "PERLU DICEK" : "TERCATAT"}</span>
      </div>
      <div class="receipt-meta">
        <div><span>Pelanggan</span><strong>${escapeHtml(order.customer.name)}</strong></div>
        <div><span>Kontak</span><strong>${escapeHtml(contactValue || "-")}</strong></div>
        <div><span>Brand</span><strong>${escapeHtml(order.brand || "-")}</strong></div>
        <div><span>Outlet tujuan</span><strong>${escapeHtml(order.customer.address)}</strong></div>
        <div><span>Waktu pickup</span><strong>${escapeHtml(order.customer.pickupTime || "-")}</strong></div>
        <div><span>Metode pembayaran</span><strong>QRIS</strong></div>
      </div>
      <div class="receipt-items">
        ${order.items.map((item) => `<div class="receipt-item"><span><strong>${item.qty}x ${escapeHtml(item.name)}</strong>${formatOptions(item.options) ? `<small>${escapeHtml(formatOptions(item.options))}</small>` : ""}</span><strong>${rupiah.format(item.price * item.qty)}</strong></div>`).join("")}
      </div>
      <div class="receipt-totals">
        <div><span>Nilai pesanan</span><strong>${rupiah.format(order.subtotal)}</strong></div>
        ${order.serviceFee ? `<div><span>Biaya layanan</span><strong>${rupiah.format(order.serviceFee)}</strong></div>` : ""}
        ${order.takeawayPlasticFee ? `<div><span>Plastik take away</span><strong>${rupiah.format(order.takeawayPlasticFee)}</strong></div>` : ""}
        <div><span>Total bayar</span><strong>${rupiah.format(order.total)}</strong></div>
      </div>
      <p class="receipt-note">Dokumen ini diterbitkan oleh kopi.fachrindah sebagai bukti penggunaan jasa pemesanan untuk order tersebut. Struk pembelian dari outlet, jika diperlukan, merupakan dokumen terpisah.</p>
      <div class="receipt-footer"><span>kopi.fachrindah</span><span>Dokumen dibuat secara elektronik</span></div>
    </article>`;
  if (continueOrderWhatsapp) {
    continueOrderWhatsapp.hidden = !whatsappUrl;
    continueOrderWhatsapp.href = whatsappUrl || "#";
  }
  latestOrderReceipt = order;
  orderReceiptModal.hidden = false;
  document.body.classList.add("modal-open");
}

function closeOrderReceiptModal() {
  if (orderReceiptModal) orderReceiptModal.hidden = true;
  document.body.classList.remove("modal-open", "receipt-print-mode");
}

function syncContactMethodFields() {
  const method = orderForm?.querySelector('input[name="contactMethod"]:checked')?.value || "whatsapp";
  const useEmail = method === "email";
  if (customerEmailField) customerEmailField.hidden = !useEmail;
  if (customerEmailInput) customerEmailInput.required = useEmail;
  if (submitOrderButton) submitOrderButton.textContent = useEmail
    ? "Simpan Order & Tampilkan Bukti"
    : "Simpan Order & Lanjut WhatsApp";
}

orderForm?.querySelectorAll('input[name="contactMethod"]').forEach((input) => {
  input.addEventListener("change", syncContactMethodFields);
});
document.querySelector("#closeOrderReceipt")?.addEventListener("click", closeOrderReceiptModal);
orderReceiptModal?.addEventListener("click", (event) => {
  if (event.target === orderReceiptModal) closeOrderReceiptModal();
});
function loadReceiptLogo() {
  return new Promise((resolve, reject) => {
    const logo = new Image();
    logo.onload = () => resolve(logo);
    logo.onerror = () => reject(new Error("Logo kopi.fachrindah gagal dimuat."));
    logo.src = "assets/icon-192.png";
  });
}

async function downloadOrderReceiptPdf(order) {
  const JsPdf = window.jspdf?.jsPDF;
  if (!JsPdf) throw new Error("Pembuat PDF belum selesai dimuat. Coba refresh halaman.");

  const receiptLogo = await loadReceiptLogo();
  const pdf = new JsPdf({ unit: "mm", format: "a4" });
  const left = 17;
  const right = 193;
  const width = right - left;
  const lineHeight = 5;
  let y = 18;

  function ensureSpace(height = lineHeight) {
    if (y + height <= 274) return;
    pdf.addPage();
    y = 18;
  }

  function addText(text, options = {}) {
    const size = options.size || 10;
    const style = options.bold ? "bold" : "normal";
    pdf.setFont("helvetica", style);
    pdf.setFontSize(size);
    const lines = pdf.splitTextToSize(String(text || "-"), options.width || width);
    ensureSpace(lines.length * lineHeight);
    pdf.setTextColor(...(options.color || [41, 38, 36]));
    pdf.text(lines, options.x ?? left, y, options.align ? { align: options.align } : undefined);
    y += lines.length * lineHeight;
  }

  pdf.addImage(receiptLogo, "PNG", left, y - 8, 15, 15);
  pdf.setTextColor(41, 38, 36);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(13);
  pdf.text("kopi.fachrindah", left + 19, y - 1);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.setTextColor(116, 108, 102);
  pdf.text("Jasa pemesanan minuman & makanan", left + 19, y + 4);
  pdf.setFont("helvetica", "bold");
  pdf.text("DOKUMEN TRANSAKSI", right, y - 1, { align: "right" });
  pdf.setFont("helvetica", "normal");
  pdf.text(order.id, right, y + 4, { align: "right" });
  y += 13;
  pdf.setDrawColor(41, 38, 36);
  pdf.setLineWidth(0.6);
  pdf.line(left, y, right, y);
  y += 12;

  addText("BUKTI PENGGUNAAN JASA ORDER", { size: 16, bold: true });
  addText(`Diterbitkan ${new Date(order.createdAt || Date.now()).toLocaleString("id-ID")} WIB`, { size: 8, color: [116, 108, 102] });
  y += 4;

  const infoRows = [
    ["Pelanggan", order.customer.name],
    ["Kontak", order.contactMethod === "email" ? order.customer.email : "Via chat WhatsApp"],
    ["Brand", order.brand || "-"],
    ["Outlet tujuan", order.customer.address],
    ["Waktu pickup", order.customer.pickupTime || "-"],
    ["Pembayaran", "QRIS"],
  ];
  infoRows.forEach(([label, value]) => {
    const valueLines = pdf.splitTextToSize(String(value || "-"), 125);
    ensureSpace(Math.max(6, valueLines.length * lineHeight));
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.setTextColor(116, 108, 102);
    pdf.text(label.toUpperCase(), left, y);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(9);
    pdf.setTextColor(41, 38, 36);
    pdf.text(valueLines, left + 42, y);
    y += Math.max(6, valueLines.length * lineHeight);
  });

  y += 5;
  ensureSpace(14);
  pdf.setFillColor(244, 242, 239);
  pdf.rect(left, y - 5, width, 9, "F");
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8);
  pdf.setTextColor(81, 75, 71);
  pdf.text("RINCIAN PESANAN", left + 3, y + 1);
  pdf.text("JUMLAH", right - 3, y + 1, { align: "right" });
  y += 10;

  order.items.forEach((item) => {
    const optionsText = formatOptions(item.options);
    const itemHeight = optionsText ? 14 : 9;
    ensureSpace(itemHeight);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(9);
    pdf.setTextColor(41, 38, 36);
    pdf.text(pdf.splitTextToSize(`${item.qty}x ${item.name}`, 120), left + 3, y);
    pdf.setFont("helvetica", "bold");
    pdf.text(rupiah.format(item.price * item.qty), right - 3, y, { align: "right" });
    if (optionsText) {
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7);
      pdf.setTextColor(116, 108, 102);
      pdf.text(pdf.splitTextToSize(optionsText, 135), left + 3, y + 5);
    }
    y += itemHeight;
    pdf.setDrawColor(225, 221, 217);
    pdf.setLineWidth(0.2);
    pdf.line(left, y - 3, right, y - 3);
  });

  y += 3;
  const totals = [
    ["Nilai pesanan", order.subtotal],
    ...(order.serviceFee ? [["Biaya layanan", order.serviceFee]] : []),
    ...(order.takeawayPlasticFee ? [["Plastik take away", order.takeawayPlasticFee]] : []),
  ];
  totals.forEach(([label, value]) => {
    ensureSpace(6);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);
    pdf.setTextColor(81, 75, 71);
    pdf.text(label, right - 62, y);
    pdf.setFont("helvetica", "bold");
    pdf.setTextColor(41, 38, 36);
    pdf.text(rupiah.format(value), right, y, { align: "right" });
    y += 6;
  });
  ensureSpace(14);
  pdf.setFillColor(41, 38, 36);
  pdf.roundedRect(right - 70, y - 5, 70, 12, 1.5, 1.5, "F");
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(10);
  pdf.setTextColor(255, 255, 255);
  pdf.text("TOTAL BAYAR", right - 66, y + 2);
  pdf.text(rupiah.format(order.total), right - 4, y + 2, { align: "right" });
  y += 18;

  addText("Dokumen ini diterbitkan oleh kopi.fachrindah sebagai bukti penggunaan jasa pemesanan untuk order tersebut. Struk pembelian dari outlet, jika diperlukan, merupakan dokumen terpisah.", { size: 8, color: [104, 97, 92] });
  y += 4;
  pdf.setDrawColor(217, 212, 207);
  pdf.line(left, y, right, y);
  y += 6;
  addText("kopi.fachrindah  |  Dokumen dibuat secara elektronik", { size: 7, color: [129, 120, 114] });
  const pdfBlob = pdf.output("blob");
  const pdfUrl = URL.createObjectURL(pdfBlob);
  const link = document.createElement("a");
  link.href = pdfUrl;
  link.target = "_blank";
  link.rel = "noopener";
  link.download = `Bukti-Jasa-Order-${order.id}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(pdfUrl), 60000);
}

document.querySelector("#printOrderReceipt")?.addEventListener("click", async () => {
  if (!latestOrderReceipt) return;
  try {
    await downloadOrderReceiptPdf(latestOrderReceipt);
  } catch (error) {
    console.error("PDF bukti jasa gagal dibuat:", error);
    alert(error?.message || "PDF gagal dibuat. Coba refresh halaman.");
  }
});
window.addEventListener("afterprint", () => document.body.classList.remove("receipt-print-mode"));
syncContactMethodFields();

window.addEventListener("load", () => {
  if (new URLSearchParams(window.location.search).get("receiptPreview") !== "1") return;
  renderOrderReceipt({
    id: "ORD-PREVIEW-20260812",
    createdAt: new Date().toISOString(),
    contactMethod: "email",
    brand: "Kopi Kenangan",
    customer: {
      name: "Customer Tester",
      email: "customer@example.com",
      phone: "",
      address: "Kopi Kenangan - Outlet Pilihan",
      pickupTime: "12:30",
    },
    items: [
      { name: "Kopi Kenangan Mantan", qty: 2, price: 14500, options: { size: "Regular", sugar: "Less Sugar", ice: "Normal Ice" } },
      { name: "Bambang Choco Cheese Toast", qty: 1, price: 11500, options: {} },
    ],
    subtotal: 40500,
    serviceFee: 0,
    takeawayPlasticFee: 1000,
    total: 41500,
  });
});

function isAndroidDevice() { return /Android/i.test(navigator.userAgent); }
function getCartQuantity() { return [...cart.values()].reduce((total, item) => total + item.qty, 0); }
function getPaymentProofFile() { return paymentProofInput.files && paymentProofInput.files[0] ? paymentProofInput.files[0] : null; }

function getPaymentProofChoice(formData) {
  const file = getPaymentProofFile();
  const manual = !file && formData.get("manualProof") === "yes";
  if (!file && !manual) throw new Error("Pilih bukti transfer, atau centang kirim bukti manual lewat WhatsApp jika tidak bisa upload.");
  if (manual && formData.get("contactMethod") === "email") throw new Error("Untuk mengirim bukti manual, pilih kontak WhatsApp terlebih dahulu.");
  return {file,manual};
}

function syncPaymentProofChoice() {
  const manual = Boolean(manualProofInput?.checked);
  paymentProofInput.required = !manual;
  const help = document.querySelector("#manualProofHelp");
  if (help) help.hidden = !manual;
}

manualProofInput?.addEventListener("change", () => {
  if (manualProofInput.checked) {
    const whatsapp = orderForm.querySelector('input[name="contactMethod"][value="whatsapp"]');
    if (whatsapp) whatsapp.checked = true;
    syncContactMethodFields();
  }
  updateProofPreview();
});
orderForm.addEventListener("reset", () => setTimeout(() => { syncPaymentProofChoice(); updateProofPreview(); },0));

function updateProofPreview() {
  syncPaymentProofChoice();
  const file = getPaymentProofFile();
  if (!file) { proofPreview.innerHTML = manualProofInput?.checked ? "<span>Bukti akan dikirim manual lewat WhatsApp setelah order tersimpan.</span>" : "<span>Belum ada bukti dipilih</span>"; return; }
  if (file.type.startsWith("image/")) {
    proofPreviewUrl = URL.createObjectURL(file);
    proofPreview.innerHTML = `<img src="${proofPreviewUrl}" alt="Preview" /><span>${file.name}</span>`;
  } else { proofPreview.innerHTML = `<span>${file.name}</span>`; }
}

function starsFromRating(rating) { return "★".repeat(Number(rating)) + "☆".repeat(5 - Number(rating)); }
function renderSavedReview(review) {
  const article = document.createElement("article");
  article.innerHTML = `<div class="stars">${starsFromRating(review.rating)}</div><p>"${review.text}"</p><strong>${review.name}</strong>`;
  reviewsGrid.prepend(article);
}

function renderTestimonials() {
  if (!testimonialGallery) return;
  
  // 1. Ambil daftar gambarnya
  const images = Array.isArray(window.TESTIMONIAL_IMAGES) && window.TESTIMONIAL_IMAGES.length
    ? window.TESTIMONIAL_IMAGES
    : fallbackTestimonialImages;

  // 2. PUTAR BALIK URUTANNYA (Dari yang paling akhir ke awal)
  const reversedImages = [...images].reverse();

  testimonialGallery.dataset.source = images === fallbackTestimonialImages ? "fallback" : "manifest";
  testimonialGallery.dataset.count = String(images.length);
  
  // 3. Render menggunakan gambar yang sudah diputar balik
  testimonialGallery.innerHTML = reversedImages.map((src, index) => (
    `<div class="testimonial-wrapper">
      <img src="${src}" alt="Testimoni WhatsApp ${index + 1}" loading="lazy" />
    </div>`
  )).join("");
}

function normalizeResellerPhone(value) {
  const digits = String(value || "").replace(/\D/g, "");
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  return digits;
}

function updateResellerUi() {
  const active = isResellerActive();
  resellerAccessButton?.classList.toggle("active", active);
  if (resellerAccessButton) resellerAccessButton.textContent = active ? "Reseller Aktif" : "Reseller";
  if (resellerStatusBar) resellerStatusBar.hidden = !active;
  if (resellerStatusText && active) {
    resellerStatusText.textContent = `${resellerSession.name} · berlaku sampai ${new Date(resellerSession.expiresAt).toLocaleDateString("id-ID")}`;
  }
}

function activateReseller(session, credentials, clearExistingCart = true) {
  resellerSession = session;
  localStorage.setItem(RESELLER_CREDENTIALS_KEY, JSON.stringify(credentials));
  activeBrandId = "kopi-kenangan";
  activeMenuMode = "single";
  localStorage.setItem(BRAND_STORAGE_KEY, activeBrandId);
  if (clearExistingCart) cart.clear();
  updateResellerUi();
  renderMenu();
  renderCart();
}

async function verifyResellerCredentials(codeValue, phoneValue) {
  const code = String(codeValue || "").trim().toUpperCase();
  const phone = normalizeResellerPhone(phoneValue);
  const hostname = window.location.hostname;
  const localHost = window.location.protocol !== "https:"
    || ["localhost", "127.0.0.1", "::1"].includes(hostname)
    || hostname.startsWith("192.168.")
    || hostname.startsWith("10.")
    || /^172\.(1[6-9]|2\d|3[01])\./.test(hostname);
  if (localHost && code === "LOCAL-RESELLER" && phone === "6281234567890") {
    return { code, name: "Reseller Lokal", phone, expiresAt: new Date(Date.now() + 30 * 86400000).toISOString() };
  }

  const { data, error } = await getSupabaseClient().rpc("verify_reseller_code", { p_code: code, p_phone: phone });
  if (error) throw error;
  const reseller = Array.isArray(data) ? data[0] : data;
  if (!reseller) throw new Error("Kode, WhatsApp, atau masa aktif reseller tidak valid.");
  return { code: reseller.code, name: reseller.name, phone: reseller.phone, expiresAt: reseller.expires_at };
}

async function restoreResellerSession() {
  if (window.ADMIN_CATALOG_MODE === true) return;
  try {
    const credentials = JSON.parse(localStorage.getItem(RESELLER_CREDENTIALS_KEY) || "null");
    if (!credentials?.code || !credentials?.phone) return;
    const session = await verifyResellerCredentials(credentials.code, credentials.phone);
    activateReseller(session, credentials, false);
  } catch (error) {
    localStorage.removeItem(RESELLER_CREDENTIALS_KEY);
    resellerSession = null;
    updateResellerUi();
  }
}

function closeResellerAccess() {
  if (resellerModal) resellerModal.hidden = true;
  document.body.classList.remove("modal-open");
}

if (resellerAccessButton) {
  resellerAccessButton.addEventListener("click", () => {
    if (resellerLoginStatus) resellerLoginStatus.textContent = "";
    resellerModal.hidden = false;
    document.body.classList.add("modal-open");
  });
}

document.querySelector("#closeResellerModal")?.addEventListener("click", closeResellerAccess);
resellerModal?.addEventListener("click", (event) => { if (event.target === resellerModal) closeResellerAccess(); });
document.querySelector("#resellerLogoutButton")?.addEventListener("click", () => {
  resellerSession = null;
  localStorage.removeItem(RESELLER_CREDENTIALS_KEY);
  cart.clear();
  updateResellerUi();
  renderMenu();
  renderCart();
});

resellerLoginForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const submitButton = resellerLoginForm.querySelector('button[type="submit"]');
  const code = document.querySelector("#resellerCodeInput").value;
  const phone = document.querySelector("#resellerPhoneInput").value;
  submitButton.disabled = true;
  resellerLoginStatus.textContent = "Memeriksa membership...";
  try {
    const session = await verifyResellerCredentials(code, phone);
    activateReseller(session, { code: session.code, phone: session.phone });
    closeResellerAccess();
  } catch (error) {
    resellerLoginStatus.textContent = error?.message || "Kode reseller tidak dapat diverifikasi.";
  } finally {
    submitButton.disabled = false;
  }
});

brandChooserModal?.addEventListener("click", (event) => {
  const button = event.target.closest("[data-choose-brand]");
  if (!button) return;
  activeBrandId = button.dataset.chooseBrand;
  localStorage.setItem(BRAND_STORAGE_KEY, activeBrandId);
  brandChooserModal.hidden = true;
  renderMenu();
});

function confirmManualBrandOutlet() {
  if (activeBrandId === "kopi-kenangan" || !manualBrandOutletInput) return;
  const keyword = manualBrandOutletInput.value.trim();
  if (keyword.length < 3) {
    alert("Ketik minimal 3 huruf untuk mencari outlet.");
    manualBrandOutletInput.focus();
    return;
  }
  window.searchLiveBrandOutlets?.(activeBrandId, keyword);
}

document.querySelector("#confirmManualOutlet")?.addEventListener("click", confirmManualBrandOutlet);
manualBrandOutletInput?.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    confirmManualBrandOutlet();
  }
});

document.querySelector("#outletClear")?.addEventListener("click", (event) => {
  if (activeBrandId === "kopi-kenangan") return;
  event.preventDefault();
  event.stopImmediatePropagation();
  delete manualBrandOutlets[activeBrandId];
  localStorage.setItem(MANUAL_OUTLETS_KEY, JSON.stringify(manualBrandOutlets));
  window.clearLiveBrandOutlet?.(activeBrandId);
  if (manualBrandOutletInput) manualBrandOutletInput.value = "";
  if (selectedOutletName) selectedOutletName.textContent = "Belum dipilih";
  renderMenu();
}, true);

modalOptions.addEventListener("click", (event) => {
  const button = event.target.closest("[data-option-value]");
  if (!button || button.disabled || !pendingItemId) return;

  const item = menuItems.find((menuItem) => menuItem.id === pendingItemId);
  if (!item) return;

  selectedOptions[button.dataset.optionGroup] = button.dataset.optionValue;
  const selectedGroup = item.options?.find((group) => group.key === button.dataset.optionGroup);
  if (item.dynamicOutletBundle && selectedGroup?.options.some((option) => Number(option.officialPrice) > 0)) {
    reconcileDynamicBundleSelections(item, button.dataset.optionGroup);
  }
  renderDynamicOptions(item);
  updateModalLivePrice(item);
});

configuredQtyDecreaseButton?.addEventListener("click", () => {
  if (configuredQuantity <= 1 || !pendingItemId) return;
  configuredQuantity -= 1;
  const item = menuItems.find((menuItem) => menuItem.id === pendingItemId);
  if (item) updateConfiguredQuantityDisplay(calculateItemPrice(item, selectedOptions));
});

configuredQtyIncreaseButton?.addEventListener("click", () => {
  if (!pendingItemId) return;
  configuredQuantity += 1;
  const item = menuItems.find((menuItem) => menuItem.id === pendingItemId);
  if (item) updateConfiguredQuantityDisplay(calculateItemPrice(item, selectedOptions));
});

if (brandTabs) {
  brandTabs.addEventListener("click", (event) => {
    const button = event.target.closest("[data-brand]");
    if (!button || button.dataset.brand === activeBrandId) return;
    activeBrandId = button.dataset.brand;
    localStorage.setItem(BRAND_STORAGE_KEY, activeBrandId);
    menuSearch.value = "";
    renderMenu();
  });
}

if (menuModeTabs) {
  menuModeTabs.addEventListener("click", (event) => {
    const button = event.target.closest("[data-menu-mode]");
    if (!button || button.disabled || button.dataset.menuMode === activeMenuMode) return;
    activeMenuMode = button.dataset.menuMode;
    renderMenu(menuSearch.value);
  });
}

if (sortSelect) {
  sortSelect.addEventListener("change", () => {
    activeSortMode = sortSelect.value;
    renderMenu(menuSearch.value);
  });
}

if (headerCartButton) {
  headerCartButton.addEventListener("click", () => {
    if (getCartQuantity() > 0) {
      openOrderModal();
      setModalStage("cart");
      return;
    }
    const searchPanel = document.querySelector(".search-panel");
    if (searchPanel) searchPanel.scrollIntoView({ behavior: "smooth", block: "start" });
  });
}

if (headerGuideButton) {
  headerGuideButton.addEventListener("click", () => {
    openTutorialModal();
  });
}

if (adminLogoTrigger) {
  let logoClickCount = 0;
  let logoClickTimer = null;
  adminLogoTrigger.addEventListener("click", () => {
    logoClickCount += 1;
    window.clearTimeout(logoClickTimer);
    if (logoClickCount >= 3) {
      window.location.assign("orders-admin.html");
      return;
    }
    logoClickTimer = window.setTimeout(() => { logoClickCount = 0; }, 1000);
  });
}

if (headerTestimonialButton) {
  headerTestimonialButton.addEventListener("click", () => {
    const reviews = document.querySelector(".reviews-section");
    if (reviews) reviews.scrollIntoView({ behavior: "smooth", block: "start" });
  });
}

if (copyWifiButton) {
  copyWifiButton.addEventListener("click", async (event) => {
    event.stopPropagation();
    await copyWifiPassword();
  });
}

if (wifiPasswordBar) {
  wifiPasswordBar.addEventListener("click", () => toggleWifiDetail());
  wifiPasswordBar.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      toggleWifiDetail();
    }
  });
}

if (wifiDetailPanel) {
  wifiDetailPanel.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-wifi-password]");
    if (!button) return;
    await copyWifiPassword(button.dataset.wifiPassword);
  });
}

document.addEventListener("click", (event) => {
  const closeTarget = event.target.closest("[data-close-modal]");
  if (closeTarget) { closeOrderModal(); return; }

  const btnGPS = event.target.closest("#btnGPS");
  if (btnGPS) {
    const searchCityInput = document.querySelector("#searchCityInput");
    const gpsStatus = document.querySelector("#gpsStatus");
    const queryCity = searchCityInput.value.trim();
    const mapsBrandName = getCartBrandName() || getActiveBrand().label;
    
    if (queryCity.length > 0) {
      gpsStatus.textContent = "Membuka Maps...";
      window.open("https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(`${queryCity} ${mapsBrandName}`), "_blank");
    } else {
      if (!navigator.geolocation) return;
      btnGPS.disabled = true;
      navigator.geolocation.getCurrentPosition((pos) => {
        window.open("https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(mapsBrandName) + "&center=" + pos.coords.latitude + "," + pos.coords.longitude + "&zoom=15", "_blank");
        btnGPS.disabled = false;
      }, () => { btnGPS.disabled = false; }, { timeout: 6000 });
    }
    return;
  }

  const addButton = event.target.closest(".add-button[data-id]");
  if (addButton) { selectItemForOptions(addButton.dataset.id); return; }

  const quantityButton = event.target.closest("[data-action]");
  if (quantityButton) {
    const cartKey = quantityButton.dataset.id ? decodeURIComponent(quantityButton.dataset.id) : "";
    updateQuantity(cartKey, quantityButton.dataset.action);
  }
});

addConfiguredItemButton.addEventListener("click", () => {
  if (!pendingItemId) return;
  const item = menuItems.find((menuItem) => menuItem.id === pendingItemId);
  if (!item) return;
  if (item.dynamicOutletBundle && getDynamicBundleOfficialTotal(item, selectedOptions) !== item.bundleMinimum) {
    alert(`Pilih kombinasi minuman dan makanan dengan total harga outlet tepat ${rupiah.format(item.bundleMinimum)}.`);
    return;
  }
  addItem(pendingItemId, itemNoteInput ? itemNoteInput.value : "", configuredQuantity);
  setModalStage("cart");
});

closeOrderModalButton.addEventListener("click", () => closeOrderModal());
continueShoppingButton.addEventListener("click", () => closeOrderModal());

// FIX: Memperbaiki aksi klik tombol "Selesai, Bayar QRIS"
// FIX: Memperbaiki aksi klik tombol "Selesai, Bayar QRIS" dengan pengecualian Bundling
// GEMBOK REAL-TIME: Memperbaiki aksi klik tombol "Selesai, Bayar QRIS" saat testing lokal
// Pada goCheckoutButton
goCheckoutButton.addEventListener("click", async () => {
  if (window.CHECKOUT_SERVICE_MODE === true) return window.checkoutService.openDetails();
  if (goCheckoutButton.disabled) return;
  goCheckoutButton.disabled = true;
  try {
    if (window.ADMIN_CATALOG_MODE === true) await window.requireAdminCatalogAccess();
    await fetchStoreSettings(true);
    if (getCartBrandId() === "kopi-kenangan") {
      if (typeof window.requireKopkenPickupOpen !== "function") throw new Error("Muat ulang halaman untuk memeriksa status outlet.");
      await window.requireKopkenPickupOpen();
      if (typeof window.validateKopkenCartAvailability !== "function") throw new Error("Muat ulang halaman untuk memperbarui pemeriksaan menu.");
      await window.validateKopkenCartAvailability();
    }
  } catch (error) {
    alert(error.message || "Menu outlet belum dapat diperiksa.");
    return;
  } finally { goCheckoutButton.disabled = false; }
  const cartBrandId = getCartBrandId();
  const store = checkStoreStatus(cartBrandId);
  
  if (store.closed) {
    const closedLabel = store.scope === "all" ? "Semua toko" : getBrandById(cartBrandId).label;
    alert(`${closedLabel} sedang tutup sementara. Silakan hubungi WhatsApp admin.`);
    return;
  }

  const totalQty = getCartQuantity();

  if (totalQty === 0) {
    alert("Keranjang masih kosong. Pilih menu dulu ya.");
    return;
  }

  const guidance = getKopkenBatchGuidance();
  if (guidance.error) {
    renderCart();
    const notice = document.querySelector("#modalCartBatchNotice");
    notice?.focus({ preventScroll: true });
    notice?.scrollIntoView({ block: "nearest" });
    return;
  }
  if (cartBrandId === "kopi-kenangan") {
    if (typeof window.confirmKopkenQueue !== "function") { alert("Muat ulang halaman untuk memeriksa antrean pesanan."); return; }
    if (!await window.confirmKopkenQueue()) return;
  }
  setModalStage("checkout");
});

backToCartButton.addEventListener("click", () => setModalStage("cart"));
openCartButton.addEventListener("click", () => { if (getCartQuantity() > 0) { openOrderModal(); setModalStage("cart"); } });

clearCartButton.addEventListener("click", () => { cart.clear(); renderCart(); });
menuSearch.addEventListener("input", () => renderMenu(menuSearch.value));
clearSearch.addEventListener("click", () => { menuSearch.value = ""; renderMenu(); });
paymentProofInput.addEventListener("change", () => updateProofPreview());
takeawayPlasticInput?.addEventListener("change", () => renderCart());

orderForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (window.CHECKOUT_SERVICE_MODE === true) return;
  const formData = new FormData(orderForm);
  const submitButton = orderForm.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  try {
    if (window.ADMIN_CATALOG_MODE === true) await window.requireAdminCatalogAccess();
    if (getCartBrandId() === "kopi-kenangan") {
      if (typeof window.confirmKopkenQueue !== "function") throw new Error("Muat ulang halaman untuk memeriksa antrean pesanan.");
      if (!await window.confirmKopkenQueue()) return;
    }
    const savedOrder = await createOrderRecord(formData);
    try {
      await saveOrderToSupabase(savedOrder);
    } catch (error) {
      if (savedOrder.brand === "Kopi Kenangan") {
        throw new Error("Pesanan belum berhasil disimpan. Keranjang tetap tersimpan. Periksa koneksi lalu coba lagi; jangan ulang pembayaran jika sudah transfer.");
      }
      savedOrder.saveError = error?.message || "Gagal menyimpan order ke Supabase.";
      console.error("Gagal menyimpan order ke Supabase:", error);
    }

    const message = encodeURIComponent(buildWhatsappMessage(formData, savedOrder));
    const links = buildWhatsappLinks(String(formData.get("adminPhone")).replace(/\D/g, ""), message);

    if (savedOrder.proof.uploadError || savedOrder.saveError) {
      console.warn("Penyimpanan otomatis bermasalah; alur order dilanjutkan.", {
        proofError: savedOrder.proof.uploadError || "",
        saveError: savedOrder.saveError || "",
      });
    }

    // 1. Bersihkan keranjang
    cart.clear(); 
    saveCartToStorage(); 
    
    // Simpan identitas untuk repeat order, tetapi buang lokasi dan jam pickup lama.
    saveCustomerIdentity(savedOrder.customer.name);
    localStorage.removeItem('kopiFachrindahBiodata');
    
    orderForm.reset();
    loadCustomerIdentity();
    syncContactMethodFields();
    renderCart(); 
    closeOrderModal();
    renderOrderReceipt(savedOrder, savedOrder.contactMethod === "whatsapp" ? links.waMeUrl : "");
  } catch (error) { 
    console.error("Gagal menyiapkan order:", error);
    const reason = String(error?.message || "");
    const knownValidation = ["Aturan pesanan", "Pemeriksaan aturan pesanan", "Pesanan belum berhasil disimpan", "Pesanan Kopi Kenangan", "Nama pemesan wajib diisi", "Nama Fore wajib diisi", "Golden Boba sedang habis", "Harga asli satu item harus"];
    alert(knownValidation.some(prefix => reason.startsWith(prefix))
      ? reason
      : "Gagal menyiapkan order. Kirim tangkapan layar beserta menu, ukuran, dan topping ke admin. Jangan ulang pembayaran.");
  }
  finally { submitButton.disabled = false; }
});

if (reviewForm) {
  reviewForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const formData = new FormData(reviewForm);
    renderSavedReview({ name: formData.get("reviewName"), rating: formData.get("reviewRating"), text: formData.get("reviewText") });
    reviewForm.reset();
  });
}

backToTop.addEventListener("click", () => {
  const searchPanel = document.querySelector(".search-panel");
  const searchInput = document.getElementById("menuSearch");
  
  if (searchPanel && searchInput) {
    // 1. Geser layar dengan halus ke arah kotak pencarian
    searchPanel.scrollIntoView({ behavior: "smooth", block: "start" });
    
    // 2. Otomatis aktifkan kursor di dalam kotak pencarian setelah layar selesai bergeser
    setTimeout(() => {
      searchInput.focus({ preventScroll: true });
    }, 400); 
  } else {
    // Fallback/cadangan: jika kotak pencarian tidak ditemukan, kembali ke fungsi awal
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
});

renderTestimonials();
renderMenu();
renderCart();
updateResellerUi();
if (brandChooserModal && !savedBrandId && window.CHECKOUT_SERVICE_MODE !== true) brandChooserModal.hidden = false;
restoreResellerSession();

// ==========================================
// SATPAM KELILING (BACKGROUND CHECKER) Cerdas
// ==========================================
// Memori ingatan satpam saat website pertama kali dibuka
let statusTokoSebelumnya = checkStoreStatus(activeBrandId).closed;

setInterval(() => {
  const store = checkStoreStatus(activeBrandId);
  
  // SKENARIO 1: Toko harusnya TUTUP, tapi di ingatan satpam masih BUKA
  if (store.closed && statusTokoSebelumnya === false) {
    statusTokoSebelumnya = true; // Update ingatan satpam jadi "Tutup"
    const closedLabel = store.scope === "all" ? "Semua toko" : getActiveBrand().label;
    alert(`${closedLabel} sedang tutup sementara. Silakan cek informasi pada halaman menu.`);
    renderMenu(); // Tampilkan banner merah & kunci tombol
  } 
  
  // SKENARIO 2: Toko harusnya BUKA (Jam 13:00), tapi di ingatan satpam masih TUTUP
  else if (!store.closed && statusTokoSebelumnya === true) {
    statusTokoSebelumnya = false; // Update ingatan satpam jadi "Buka"
    alert("Toko sudah buka kembali! Silakan melanjutkan pesanan kamu.");
    renderMenu(); // Hilangkan banner merah & normalkan tombol
  }
}, 3000); // <-- Untuk testing biarkan 3000 (3 detik) dulu

// ==========================================
// PUSAT PANDUAN JASDOR & VIDEO CARA ORDER
// ==========================================
function openTutorialModal() {
  const tutorialModal = document.getElementById("tutorialModal");
  if (!tutorialModal) return;
  tutorialModal.classList.remove("hidden");
  tutorialModal.setAttribute("aria-hidden", "false");
  document.body.classList.add("tutorial-open");
  requestAnimationFrame(() => document.getElementById("closeTutorialModal")?.focus());
}

function closeTutorialGuide() {
  const tutorialModal = document.getElementById("tutorialModal");
  const tutorialVideo = document.getElementById("orderTutorialVideo");
  if (!tutorialModal) return;
  tutorialVideo?.pause();
  tutorialModal.classList.add("hidden");
  tutorialModal.setAttribute("aria-hidden", "true");
  document.body.classList.remove("tutorial-open");
}

function openJasdorInfo() {
  const infoModal = document.getElementById("infoModal");
  if (infoModal) infoModal.classList.remove("hidden");
}

function closeJasdorInfo() {
  const infoModal = document.getElementById("infoModal");
  if (infoModal) infoModal.classList.add("hidden");
}

document.addEventListener("DOMContentLoaded", () => {
  const btnJasdor = document.getElementById("btnJasdor");
  const btnCaraOrder = document.getElementById("btnCaraOrder");
  const infoModal = document.getElementById("infoModal");
  const tutorialModal = document.getElementById("tutorialModal");
  const closeInfoBtn = document.getElementById("closeInfoBtn");
  const closeTutorialButton = document.getElementById("closeTutorialModal");
  const guideStartOrderButton = document.getElementById("guideStartOrderButton");

  btnJasdor?.addEventListener("click", openJasdorInfo);
  btnCaraOrder?.addEventListener("click", openTutorialModal);
  closeInfoBtn?.addEventListener("click", closeJasdorInfo);
  closeTutorialButton?.addEventListener("click", closeTutorialGuide);

  infoModal?.addEventListener("click", (event) => {
    if (event.target === infoModal) closeJasdorInfo();
  });

  tutorialModal?.addEventListener("click", (event) => {
    if (event.target === tutorialModal) closeTutorialGuide();
  });

  guideStartOrderButton?.addEventListener("click", () => {
    closeTutorialGuide();
    document.querySelector(".search-panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (tutorialModal && !tutorialModal.classList.contains("hidden")) closeTutorialGuide();
    if (infoModal && !infoModal.classList.contains("hidden")) closeJasdorInfo();
  });
});

// ==========================================
// REGISTRASI SERVICE WORKER (MESIN PWA)
// ==========================================
if ('serviceWorker' in navigator && window.ADMIN_CATALOG_MODE !== true && window.CHECKOUT_SERVICE_MODE !== true) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js')
      .then(registration => {
        console.log('Mesin PWA berhasil jalan!', registration.scope);
      })
      .catch(error => {
        console.log('Mesin PWA gagal:', error);
      });
  });
}

// ==========================================
// MUNCULKAN TOMBOL INSTALL APLIKASI (PWA)
// ==========================================
let deferredPrompt;
const installAppContainer = document.getElementById('installAppContainer');
const btnInstallApp = document.getElementById('btnInstallApp');
const iosInstallModal = document.getElementById('iosInstallModal');
const closeIosInstallModalButton = document.getElementById('closeIosInstallModal');

function isIosDevice() {
  const userAgent = navigator.userAgent || navigator.vendor || window.opera;
  return /iphone|ipad|ipod/i.test(userAgent) && !window.MSStream;
}

function showIosInstallModal() {
  if (!iosInstallModal) return;
  iosInstallModal.classList.remove('hidden');
  document.body.classList.add('modal-open');
}

function closeIosInstallModal() {
  if (!iosInstallModal) return;
  iosInstallModal.classList.add('hidden');
  document.body.classList.remove('modal-open');
}

if (isIosDevice() && installAppContainer) {
  installAppContainer.classList.remove('hidden');
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  if (installAppContainer) {
    installAppContainer.classList.remove('hidden');
  }
});

if (btnInstallApp) {
  btnInstallApp.addEventListener('click', async () => {
    if (installAppContainer) {
      installAppContainer.classList.add('hidden');
    }

    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      console.log(`Pilihan user: ${outcome}`);
      deferredPrompt = null;
      return;
    }

    if (isIosDevice()) {
      showIosInstallModal();
      return;
    }

    alert('Perangkat Anda tidak mendukung install otomatis. Silakan buka menu browser dan pilih Add to Home Screen.');
  });
}

if (closeIosInstallModalButton) {
  closeIosInstallModalButton.addEventListener('click', closeIosInstallModal);
}

if (iosInstallModal) {
  iosInstallModal.addEventListener('click', (event) => {
    if (event.target === iosInstallModal) {
      closeIosInstallModal();
    }
  });
}

// ==========================================
// FITUR AUTO-SAVE BIODATA (ANTI-REFRESH FORM)
// ==========================================
const biodataFieldIds = [
  "modalCustomerName", 
  "modalCustomerEmail",
  "searchCityInput", 
  "modalCustomerAddress", 
  // Backup untuk form halaman utama (jika ada)
  "customerName", 
  "customerAddress"
];
function saveCustomerIdentity(name) {
  localStorage.setItem(CUSTOMER_IDENTITY_KEY, JSON.stringify({
    name: String(name || "").trim(),
  }));
}

function loadCustomerIdentity() {
  try {
    const identity = JSON.parse(localStorage.getItem(CUSTOMER_IDENTITY_KEY) || "null");
    if (!identity) return;
    ["modalCustomerName", "customerName"].forEach((id) => {
      const field = document.getElementById(id);
      if (field) field.value = identity.name || "";
    });
  } catch (error) {
    localStorage.removeItem(CUSTOMER_IDENTITY_KEY);
  }
}

function saveBiodataToStorage() {
  const savedData = {};
  biodataFieldIds.forEach(id => {
    const el = document.getElementById(id);
    if (el) savedData[id] = el.value;
  });
  localStorage.setItem('kopiFachrindahBiodata', JSON.stringify(savedData));
}

function loadBiodataFromStorage() {
  loadCustomerIdentity();
  const saved = localStorage.getItem('kopiFachrindahBiodata');
  if (saved) {
    try {
      const savedData = JSON.parse(saved);
      biodataFieldIds.forEach(id => {
        const el = document.getElementById(id);
        if (el && savedData[id]) {
          el.value = savedData[id];
        }
      });
    } catch(e) {}
  }
}

// Pasang sensor di setiap kolom: Setiap kali user mengetik, langsung di-save otomatis!
biodataFieldIds.forEach(id => {
  const el = document.getElementById(id);
  if (el) {
    el.addEventListener('input', saveBiodataToStorage);
  }
});

// Panggil fungsi load saat web pertama kali dimuat
document.addEventListener("DOMContentLoaded", () => {
  loadBiodataFromStorage();
});

// ==========================================
// FITUR PERINGATAN ANTI-REFRESH (MENCEGAH KELUAR TIDAK SENGAJA)
// ==========================================
window.addEventListener("beforeunload", function (event) {
  const proofInput = document.getElementById("modalPaymentProof");
  const hasFile = proofInput && proofInput.files && proofInput.files.length > 0;
  
  // Jika keranjang ada isinya ATAU pelanggan sudah mengupload bukti transfer
  if (cart.size > 0 || hasFile) {
    // Memunculkan pop-up peringatan bawaan browser
    event.preventDefault();
    event.returnValue = ""; 
  }
});

function getServiceFee() {
  const totalQty = getCartQuantity();
  const isKopken = getCartBrandId() === 'kopi-kenangan';
  
  // CEK APAKAH ADA MENU PROMO/BUNDLE DI KERANJANG
  const hasBundling = [...cart.values()].some(item => item.group && item.group.includes("promo"));
  
  // Jika brand Kopi Kenangan, pesan < 2 item, TIDAK ADA BUNDLING, dan keranjang tidak kosong
  // Biaya layanan berlaku satu kali untuk pesanan satu item.
  if (isKopken && totalQty > 0 && totalQty < 2 && !hasBundling) {
    return 4000;
  }
  return 0;
}

function getTakeawayPlasticFee() {
  return getCartBrandId() === "kopi-kenangan" && takeawayPlasticInput?.checked
    ? TAKEAWAY_PLASTIC_FEE
    : 0;
}

function updatePromoLabelVisibility() {
  const promoLabel = document.getElementById('promoLabel');
  if (!promoLabel) return;

  // Jika brand aktif adalah 'kopi-kenangan', tampilkan. Jika bukan (misal: 'fore'), sembunyikan total.
  if (activeBrandId === 'kopi-kenangan') {
    promoLabel.style.display = 'block'; 
    const promoMain = promoLabel.querySelector('.promo-main');
    if (promoMain && storeSettingsReady) {
      promoMain.textContent = kopkenMinimumEnabled
        ? `Kopi Kenangan: Minimal harga outlet ${rupiah.format(kopkenMinimumOfficialTotal)}`
        : 'Kopi Kenangan: Tanpa minimal order';
    }
  } else {
    promoLabel.style.display = 'none'; // Benar-benar hilang dari layout
  }
}

refreshPickupTimeOptions();
window.setInterval(refreshPickupTimeOptions, 30000);
window.addEventListener("focus", refreshPickupTimeOptions);
document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshPickupTimeOptions(); });
