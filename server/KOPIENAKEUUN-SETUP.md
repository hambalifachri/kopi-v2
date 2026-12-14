# Sambungan katalog Kopienakeuun

API ini hanya untuk membaca outlet, menu dan gambar. Worker order otomatis adalah
program terpisah. Tidak ada pembelian, registrasi, sinkron keranjang atau checkout
melalui jalur katalog ini.

Tambahkan secret server `KOPIENAKEUUN_API_KEY` pada hosting Vercel, lalu deploy ulang.
Opsional `KOPIENAKEUUN_ACCOUNT_ID` untuk menentukan akun pembaca menu; jika tidak
diisi, server membaca akun ACTIVE milik key melalui API resmi tanpa membuka PIN.
Jangan gunakan prefix `NEXT_PUBLIC_` dan jangan letakkan key pada HTML/JavaScript
browser. Persetujuan pengguna diperlukan sebelum memindahkan key yang sebelumnya
hanya diizinkan tersimpan lokal ke hosting.

Jika key belum disetel, sumber katalog lama tetap dipakai. Jika sumber baru gagal,
jalur fallback yang sudah ada dipertahankan. Cache server pendek dan coalescing
mencegah banyak pengguna mengirim permintaan menu identik bersamaan.

Endpoint yang dipakai adalah GET `/api/v1/accounts`, POST `/api/v1/outlets`, dan
POST `/api/v1/menu`. Ketiganya terbukti merespons HTTP 200 pada pengujian lokal
dengan key pengguna. Query menu harus memakai store_code hasil API, bukan kode
yang dibuat dari nama outlet.

Harga normal outlet diteruskan sebagai `outlet_regular_price`; rumus harga jual
frontend tetap harga normal / 2 + 3500. Tambahan ukuran, topping, addon, beans,
milk, dan aturan reseller tetap mengikuti jalur perhitungan yang sudah ada.

Respons contoh outlet nyata memiliki `skus: []`. Ini bukan bukti bahwa Large tidak
tersedia. Jika metadata ukuran belum lengkap, pemeriksaan ukuran lama tetap dicoba.
Metadata SKU yang lengkap dan harganya cocok dapat dipakai untuk selisih Large.
Jam buka/tutup tidak diklaim sebagai status live; pemeriksaan status yang sudah
ada tetap digunakan karena API menu/outlet ini belum memberikan status pickup live.
