(() => {
  const notices = [...document.querySelectorAll("[data-order-queue]")];
  if (!notices.length) return;
  let snapshot = null;
  let receivedAt = 0;
  let loading = false;
  let pending = null;
  let accepted = null;
  const pickupNotice = "Proses pesanan sedang lebih lama dari biasanya. Mohon bersabar dan tunggu konfirmasi admin sebelum datang ke outlet. Jadwal pickup mengikuti pilihan pada pesanan.";

  function cartBatchCount() {
    try {
      if (typeof cart === "undefined" || !cart.size || typeof getCartBrandId !== "function" || getCartBrandId() !== "kopi-kenangan") return 0;
      return buildStoredOrderBatches([...cart.values()]).length;
    } catch { return 0; }
  }

  function render() {
    const selectedBrand = typeof activeBrandId === "undefined" ? "kopi-kenangan" : activeBrandId;
    const cartBrand = typeof getCartBrandId === "function" ? getCartBrandId() : null;
    const current = snapshot && Date.now() - receivedAt < 90000 ? snapshot : null;
    const own = cartBatchCount();
    for (const notice of notices) {
      const brand = notice.classList.contains("order-queue--main") ? selectedBrand : cartBrand || selectedBrand;
      const visible = brand === "kopi-kenangan";
      notice.hidden = !visible;
      if (!visible) continue;
      const title = notice.querySelector("[data-queue-title]");
      const detail = notice.querySelector("[data-queue-detail]");
      if (!current) {
        title.textContent = loading ? "Memeriksa antrean..." : "Info antrean sementara belum tersedia";
        detail.textContent = pickupNotice;
      } else {
        title.textContent = current.batches > 0
          ? `Ada ${current.batches} batch dalam antrean`
          : "Antrean kosong";
        detail.textContent = own ? `Pesanan kamu: ${own} batch. ${pickupNotice}` : pickupNotice;
      }
    }
  }

  function refresh() {
    if (pending) return pending;
    if (document.visibilityState === "hidden") return Promise.resolve();
    pending = fetchSnapshot().finally(() => { pending = null; });
    return pending;
  }

  async function fetchSnapshot() {
    loading = true;
    render();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const config = window.KOPI_SUPABASE_CONFIG || {};
      const base = (config.url || "https://fhtangtfrbpixfjuspta.supabase.co").replace(/\/$/, "");
      const headers = config.anonKey ? { apikey: config.anonKey, Authorization: `Bearer ${config.anonKey}` } : {};
      const response = await fetch(`${base}/functions/v1/order-queue`, { headers, signal: controller.signal });
      if (!response.ok) throw new Error("Queue unavailable");
      const data = await response.json();
      if (!Number.isInteger(data.batches) || data.batches < 0 || data.mode !== "sequential") throw new Error("Invalid queue");
      snapshot = data;
      receivedAt = Date.now();
    } catch { /* Keep a recent estimate; never display zero for a failed request. */ }
    finally { clearTimeout(timer); loading = false; render(); }
  }

  window.confirmKopkenQueue = async function() {
    if (typeof getCartBrandId !== "function" || getCartBrandId() !== "kopi-kenangan") return true;
    if (!snapshot || Date.now() - receivedAt > 15000) await refresh();
    const current = snapshot && Date.now() - receivedAt < 90000 ? snapshot : null;
    const own = cartBatchCount();
    const signature = JSON.stringify([current?.batches, own]);
    if (accepted?.signature === signature && Date.now()-accepted.at < 60000) return true;
    if (current?.batches === 0) return true;
    const message = current
      ? `Saat ini ada ${current.batches} batch dalam antrean.\nPesanan kamu: ${own} batch.`
      : "Info antrean saat ini belum bisa diperiksa. Waktu tunggu belum dapat dipastikan.";
    const proceed = window.confirm(`${message}\n\n${pickupNotice}\n\nLanjutkan pesanan?`);
    if (proceed) accepted = {signature,at:Date.now()};
    return proceed;
  };

  document.querySelector("#brandTabs")?.addEventListener("click", () => setTimeout(render, 0));
  const observer = new MutationObserver(render);
  for (const id of ["cartItems", "modalCartItems"]) {
    const element = document.getElementById(id);
    if (element) observer.observe(element, { childList: true, subtree: true });
  }
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") refresh(); });
  setInterval(refresh, 30000);
  refresh();
})();
