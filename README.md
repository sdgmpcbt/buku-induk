# Buku Induk Siswa — SD Global Mandiri Patrol (Versi Produksi)

Paket lengkap aplikasi web **Buku Induk Register Peserta Didik** berbasis **Jekyll (GitHub Pages)** dengan backend aman **Google Sheets + Google Apps Script (`Code.gs`)**.

## Langkah Deployment (5 Menit)

1. **Siapkan Database Google Sheets**
   - Buat Google Spreadsheet baru di akun sekolah (pastikan *private*).
   - Buka menu **Ekstensi > Apps Script**.
   - Salin seluruh isi file `backend/Code.gs` ke editor Apps Script.
   - Pilih fungsi **`setupDatabase`** lalu klik **Run (Jalankan)** dan berikan izin akses.
   - Buka tab **`PENGATURAN`** di Spreadsheet, lalu ganti `GANTI_PIN_ADMIN_DISINI` dan `GANTI_PIN_VIEWER_DISINI` dengan PIN rahasia sekolah.

2. **Deploy Web App**
   - Di Apps Script, klik **Deploy > New deployment > Web app**.
   - Execute as: **Me**
   - Who has access: **Anyone** (aman karena semua endpoint dilindungi verifikasi PIN server-side di tab `PENGATURAN`).
   - Salin **Web app URL** yang dihasilkan.

3. **Hubungkan ke Jekyll (GitHub Pages)**
   - Buka file `_layouts/default.html`.
   - Ganti nilai `apiUrl` pada `window.APP_CONFIG` dengan Web app URL dari langkah 2.
   - Unggah semua file (kecuali folder `backend/`) ke repositori GitHub Pages sekolah Anda.
