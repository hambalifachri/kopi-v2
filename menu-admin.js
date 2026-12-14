/* Reuse customer catalogue, checkout and WhatsApp formatting with admin access. */
(() => {
  const config = window.KOPI_SUPABASE_CONFIG;
  const client = window.supabase.createClient(config.url, config.anonKey);
  const $ = selector => document.querySelector(selector);
  let generation = 0;

  function lock(message = '') {
    generation++;
    $('#catalogHost').replaceChildren();
    $('#catalogPanel').hidden = true;
    $('#loginPanel').hidden = false;
    $('#logoutButton').hidden = true;
    $('#refreshCatalog').hidden = true;
    $('#loginStatus').textContent = message;
  }

  async function verifyAdmin() {
    const { data, error } = await client.auth.getUser();
    if (error || !data?.user) throw new Error('Masuk dengan akun admin untuk melanjutkan.');
    // The existing orders SELECT policy is restricted to private.is_kopi_admin().
    // Ask only for the count, without downloading any customer information.
    const access = await client.from('orders').select('id', { head: true, count: 'exact' });
    if (access.error || !(access.count > 0)) throw new Error('Akun ini belum memiliki akses pesanan admin.');
  }
  window.requireAdminCatalogAccess = verifyAdmin;

  async function loadCatalog() {
    const request = ++generation;
    $('#catalogHost').replaceChildren();
    $('#catalogStatus').textContent = 'Memuat menu dan harga…';
    try {
      await verifyAdmin();
      if (request !== generation) return;
      $('#loginPanel').hidden = true;
      $('#catalogPanel').hidden = false;
      $('#logoutButton').hidden = false;
      $('#refreshCatalog').hidden = false;
      const response = await fetch('index.html', { cache: 'no-store', signal: AbortSignal.timeout(15000) });
      if (!response.ok) throw new Error('Menu belum bisa dimuat. Klik Muat Ulang Menu.');
      const html = await response.text();
      if (request !== generation) return;
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const base = doc.createElement('base');
      base.href = new URL('./', window.location.href).href;
      const mode = doc.createElement('script');
      mode.textContent = 'window.ADMIN_CATALOG_MODE = true; window.requireAdminCatalogAccess = () => window.parent.requireAdminCatalogAccess();';
      doc.head.prepend(base, mode);
      const style = doc.createElement('style');
      style.textContent = `
        .menu-card.sold-out, .menu-card.sold-out .add-button { pointer-events: auto !important; }
        #resellerAccessButton, #resellerModal, #resellerLoginForm,
        #brandChooserModal, #brandChooser, .floating-wa,
        #reviewForm, .site-footer { display: none !important; }
      `;
      doc.head.append(style);
      doc.querySelectorAll('noscript, .statcounter, script[src*="statcounter"]').forEach(node => node.remove());
      const whatsappLink = doc.querySelector('#continueOrderWhatsapp');
      if (whatsappLink) { whatsappLink.target = '_blank'; whatsappLink.rel = 'noopener'; }
      const frame = document.createElement('iframe');
      frame.title = 'Menu, harga dan pemesanan khusus admin';
      frame.srcdoc = '<!doctype html>\n' + doc.documentElement.outerHTML;
      $('#catalogHost').replaceChildren(frame);
      $('#catalogStatus').textContent = '';
    } catch (error) {
      if (request !== generation) return;
      lock(error.message || 'Koneksi bermasalah. Silakan coba lagi.');
    }
  }

  $('#loginForm').addEventListener('submit', async event => {
    event.preventDefault();
    const button = event.submitter || $('#loginForm button');
    button.disabled = true;
    $('#loginStatus').textContent = 'Memeriksa akun…';
    try {
      const { error } = await client.auth.signInWithPassword({ email: $('#adminEmail').value.trim(), password: $('#adminPassword').value });
      if (error) throw new Error('Email atau password tidak sesuai.');
      $('#adminPassword').value = '';
      await loadCatalog();
    } catch (error) { lock(error.message); }
    finally { button.disabled = false; }
  });
  $('#refreshCatalog').addEventListener('click', loadCatalog);
  $('#logoutButton').addEventListener('click', async () => { lock(); await client.auth.signOut(); });
  client.auth.onAuthStateChange(event => { if (event === 'SIGNED_OUT') lock('Sesi berakhir. Silakan masuk kembali.'); });
  loadCatalog();
})();
