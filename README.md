# Paket Siap Timpa — Buku Induk SD v2.3

Paket ini berisi file lengkap **tinggal timpa** untuk pembaruan **v2.3 (Kelola Mata Pelajaran Dinamis)**.

## Struktur File
* `Code.gs` — File lengkap backend Google Apps Script (siap timpa seluruhnya).
* `assets/js/app.js` — File lengkap JavaScript pengelola `MAPEL_LIST` dinamis (siap timpa).
* `index.html` — Halaman siap pakai untuk menguji & mengelola mata pelajaran langsung dari browser (siap timpa atau salin bagian `#section-kelola-mapel` ke tab Pengaturan).

## Langkah Cepat
1. **Google Apps Script:** Timpa seluruh isi `Code.gs` → Simpan → **Deploy → Manage deployments → Edit → New version → Deploy**.
2. **GitHub (`sdgmpcbt/buku-induk`):** Upload/timpa **`assets/js/app.js`** dan **`index.html`** (pastikan `window.API_URL` diisi dengan URL Web App Apps Script Anda).
3. Buka web dan tekan **`Ctrl + F5`**, lalu kelola mata pelajaran langsung dari dashboard.
