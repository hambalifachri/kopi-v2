/* Shared menu/outlet controls, separate cart and WhatsApp-only request flow. */
window.checkoutService = {
  voucher(kind) {
    return {no_minimum:{label:'Tanpa minimal',fee:5500},minimum_50000:{label:'Minimal Rp50.000',fee:4000},minimum_70000:{label:'Minimal Rp70.000',fee:3000}}[kind] || null;
  },
  getBatches(entries = [...cart.values()]) {
    return entries.length ? buildStoredOrderBatches(entries) : [];
  },
  feeSummary(batches) {
    if (!batches.length) return '';
    return '<section class="service-fees"><h3>Rincian fee jasa</h3>' + batches.map(batch => {
      const voucher = this.voucher(batch.voucherKind);
      if (!voucher) throw Error('Jenis voucher belum tersedia.');
      return '<p>Bagian ' + batch.number + ' · ' + escapeHtml(voucher.label) + '<strong>' + rupiah.format(voucher.fee) + '</strong></p>';
    }).join('') + '<p><b>Total fee jasa</b><strong>' + rupiah.format(batches.reduce((sum,batch) => sum + this.voucher(batch.voucherKind).fee,0)) + '</strong></p><small>Ini fee jasa saja. Pembayaran menu setelah voucher dikonfirmasi admin.</small></section>';
  },
  renderCart() {
    saveCartToStorage();
    const entries = [...cart.values()];
    const html = entries.length ? entries.map(item => {
      const options = formatOptions(item.options);
      return `<div class="cart-line"><div><h3>${escapeHtml(item.name)}</h3>${options ? '<small class="cart-options">' + escapeHtml(options) + '</small>' : ''}${item.note ? '<small class="cart-item-note">Catatan: ' + escapeHtml(item.note) + '</small>' : ''}</div><div class="quantity"><button class="qty-button" type="button" data-action="decrease" data-id="${encodeURIComponent(item.cartKey)}">−</button><strong>${item.qty}</strong><button class="qty-button" type="button" data-action="increase" data-id="${encodeURIComponent(item.cartKey)}">+</button></div></div>`;
    }).join('') : '<p class="empty">Pilih menu untuk jasa checkout.</p>';
    const feeHtml = this.feeSummary(this.getBatches(entries));
    if (modalCartItems) modalCartItems.innerHTML = html + feeHtml;
    if (mainCartItems) mainCartItems.innerHTML = html + feeHtml;
    const totalQty = getCartQuantity();
    openCartButton.hidden = totalQty === 0;
    document.body.classList.toggle('cart-has-items', totalQty > 0);
    openCartCount.textContent = totalQty + ' menu';
    openCartTotal.textContent = '';
    if (headerCartCount) headerCartCount.textContent = String(totalQty);
    goCheckoutButton.textContent = 'Lanjut Isi Detail';
    continueShoppingButton.textContent = 'Tambah Menu';
    const next = document.querySelector('#cartNextStep');
    if (next) next.textContent = 'Rincian menu, voucher, dan fee jasa akan disiapkan untuk WhatsApp admin.';
  },
  getOutlet() {
    return getCartBrandId() === 'kopi-kenangan' ? getKopiKenanganOutletState() : window.brandOutletStates?.[getCartBrandId()];
  },
  openDetails() {
    if (!cart.size) { alert('Pilih menu terlebih dahulu.'); return; }
    const outlet = this.getOutlet();
    if (!outlet?.outletCode || !outlet?.outletName) { alert('Pilih outlet dari hasil pencarian terlebih dahulu.'); return; }
    const dialog = document.getElementById('checkoutServiceDetails');
    dialog.querySelector('[data-service-outlet]').textContent = outlet.outletName;
    const name = dialog.querySelector('[name="customerName"]');
    name.maxLength = getCartBrandId() === 'fore' ? 13 : 16;
    name.pattern = getCartBrandId() === 'fore' ? '[\\p{L}]{1,13}' : '[\\p{L} ]{1,16}';
    dialog.querySelector('[data-service-result]').hidden = true;
    dialog.querySelector('[data-service-fees]').innerHTML = this.feeSummary(this.getBatches());
    refreshPickupTimeOptions();
    dialog.showModal();
  },
  buildMessage({ name, pickup, plastic, note }, batches, outlet) {
    const lines = ['*JASA CHECKOUT — KHUSUS JASDOR*', '', '*Brand:* ' + getCartBrandName(), '*Nama:* ' + name,
      '*Outlet:* ' + outlet.outletName, '*Kode Outlet:* ' + outlet.outletCode,
      '*Alamat:* ' + (outlet.outletAddress || '-'), '*Pickup:* ' + pickup, '*Plastik:* ' + (plastic ? 'Ya' : 'Tidak'), '', '*DAFTAR MENU*'];
    batches.forEach(batch => {
      const voucher = this.voucher(batch.voucherKind);
      if (!voucher) throw Error('Jenis voucher belum tersedia.');
      lines.push('', '*BAGIAN ' + batch.number + '*', '*Voucher:* ' + voucher.label, '*Fee jasa:* ' + rupiah.format(voucher.fee));
      batch.items.forEach((item,index) => {
        lines.push('', (index + 1) + '. *' + item.qty + 'x ' + item.name + '*');
        for (const [key,value] of Object.entries(item.options || {})) {
          const label = {temperature:'Temperature',size:'Size',cupSize:'Size',beans:'Beans',milk:'Milk',sugar:'Sugar',sweetness:'Sugar',ice:'Ice',topping:'Topping',addon:'Addon'}[key] || key;
          lines.push('   • ' + label + ': ' + value);
        }
        if (item.note) lines.push('   Catatan: ' + item.note);
      });
    });
    lines.push('', '*TOTAL FEE JASA:* ' + rupiah.format(batches.reduce((sum,batch) => sum + this.voucher(batch.voucherKind).fee,0)));
    if (note) lines.push('', '*Catatan pesanan:* ' + note);
    lines.push('', 'Total fee di atas belum termasuk pembayaran menu setelah voucher. Mohon konfirmasi ketersediaan dan pembayaran sebelum diproses.', 'Ini permintaan jasa checkout. Status pembayaran belum diverifikasi admin.');
    return lines.join('\n');
  },
  init() {
    document.title = 'Jasa Checkout | kopi.fachrindah';
    document.querySelectorAll('#sortSelect option[value^="price-"]').forEach(option => option.remove());
    document.querySelector('.reviews-section')?.remove();
    const intro = document.querySelector('.price-disclaimer');
    if (intro) { intro.className = 'service-intro'; intro.innerHTML = '<h1>Jasa Checkout untuk Jasdor</h1><p>Khusus rekan jasdor yang sedang gangguan. Pilih outlet dan menu; rincian voucher serta fee disiapkan otomatis.</p><p>Fee per bagian: tanpa minimal <b>Rp5.500</b> · minimal 50rb <b>Rp4.000</b> · minimal 70rb <b>Rp3.000</b>. Harga menu tidak ditampilkan.</p>'; }
    const dialog = document.createElement('dialog');
    dialog.id = 'checkoutServiceDetails'; dialog.className = 'service-details';
    dialog.innerHTML = '<form><h2>Detail Jasa Checkout</h2><p data-service-outlet></p><p>Khusus rekan jasdor. Pembayaran menu setelah voucher dikonfirmasi admin.</p><div data-service-fees></div><label>Nama<input name="customerName" required maxlength="16" autocomplete="name" placeholder="Huruf dan spasi saja"></label><label><span data-pickup-zone>Waktu pickup</span><select name="pickupTime" required><option>Sekarang</option></select></label><label>Plastik<select name="plastic"><option value="no">Tidak</option><option value="yes">Ya</option></select></label><label>Catatan pesanan<textarea name="requestNote" maxlength="500" placeholder="Opsional"></textarea></label><section class="service-qris" aria-label="Pembayaran QRIS jasa checkout"><h3>Pembayaran QRIS</h3><p>Transfer setelah admin mengonfirmasi total pembayaran. Total fee jasa belum termasuk pembayaran menu setelah voucher.</p><label>Pilih QRIS<select data-service-qris-choice><option value="1">QRIS 1 — Kukusan.Fachrindah</option><option value="2">QRIS 2 — Kopi.Fachrindah</option></select></label><img data-service-qris-image src="assets/qris-kopi-fachrindah.jpeg?v=20260728" alt="QRIS 1 Kukusan.Fachrindah"><a data-service-qris-download href="assets/qris-kopi-fachrindah.jpeg?v=20260728" download="qris-kopi-fachrindah.jpeg" target="_blank" rel="noopener">Buka / simpan QRIS</a><p>Setelah transfer, kirim foto bukti pembayaran bersama rincian pesanan ke WhatsApp admin. Pembayaran diverifikasi oleh admin.</p></section><p role="alert" data-service-error></p><div class="service-actions"><button type="button" class="secondary-button" data-service-close>Kembali</button><button type="submit" class="send-button">Siapkan Rincian WhatsApp</button></div><div data-service-result hidden><h3>Rincian siap dikirim</h3><p>Tekan tombol berikut, lalu kirim pesannya di WhatsApp. Permintaan belum masuk ke admin sebelum pesan dikirim.</p><textarea readonly aria-label="Rincian permintaan jasa checkout"></textarea><div class="service-actions"><button class="secondary-button" type="button" data-service-copy>Salin Rincian</button><a class="send-button" target="_blank" rel="noopener noreferrer" data-service-whatsapp>Buka WhatsApp Admin</a></div></div></form>';
    document.body.append(dialog);
    dialog.querySelector('[data-service-qris-choice]').addEventListener('change', event => {
      const second = event.target.value === '2';
      const url = second ? 'assets/qris-kopi-fachrindah12.jpeg?v=20261106' : 'assets/qris-kopi-fachrindah.jpeg?v=20260728';
      const image = dialog.querySelector('[data-service-qris-image]');
      image.src = url;
      image.alt = second ? 'QRIS 2 Kopi.Fachrindah' : 'QRIS 1 Kukusan.Fachrindah';
      const link = dialog.querySelector('[data-service-qris-download]');
      link.href = url;
      link.download = second ? 'qris-kopi-fachrindah12.jpeg' : 'qris-kopi-fachrindah.jpeg';
    });
    dialog.querySelector('[data-service-close]').addEventListener('click', () => dialog.close());
    dialog.querySelector('form').addEventListener('submit', event => {
      event.preventDefault();
      const error = dialog.querySelector('[data-service-error]'); error.textContent = '';
      try {
        const data = new FormData(event.target), brand = getCartBrandId();
        if (!cart.size) throw Error('Keranjang kosong. Pilih menu terlebih dahulu.');
        const name = getOrderCustomerName(data, brand), pickup = getOrderPickupTime(data), outlet = this.getOutlet();
        if (!outlet?.outletCode || !outlet?.outletName) throw Error('Pilih outlet terlebih dahulu.');
        const message = this.buildMessage({name,pickup,plastic:data.get('plastic')==='yes',note:String(data.get('requestNote') || '').trim()},this.getBatches(),outlet);
        const result = dialog.querySelector('[data-service-result]');
        result.querySelector('textarea').value = message;
        result.querySelector('[data-service-whatsapp]').href = buildWhatsappLinks('', encodeURIComponent(message)).waMeUrl;
        result.hidden = false;
        result.scrollIntoView({block:'nearest'});
      } catch (cause) { error.textContent = cause.message || 'Rincian belum dapat disiapkan.'; }
    });
    dialog.querySelector('[data-service-copy]').addEventListener('click', async event => {
      const field = dialog.querySelector('[data-service-result] textarea');
      try { await navigator.clipboard.writeText(field.value); event.target.textContent = 'Tersalin'; }
      catch { field.focus(); field.select(); }
    });
  }
};
document.addEventListener('DOMContentLoaded', () => window.checkoutService.init(), {once:true});
