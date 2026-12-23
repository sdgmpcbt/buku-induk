# Paket Lengkap Buku Induk Siswa SD Global Mandiri Patrol (v2.7)

Pembaruan lengkap v2.7:
1. **Template CSV Siswa Lengkap** — mencakup seluruh kolom tambahan standar Buku Induk fisik.
2. **Laporan Detail Baris Dilewati/Gagal** saat impor massal siswa maupun impor nilai CSV (menampilkan nomor baris, nama, dan alasan gagal/duplikat).
3. **Filter Status pada Buku Klaper & Cetak Massal** (`Aktif`, `Lulus`, `Mutasi Keluar`).
4. **Cetak Rekap Leger Nilai 1 Kelas (Landscape A4)** melalui halaman baru `leger.html` (tombol **Cetak Leger Nilai** di dashboard).
5. **Watermark / Tanda Arsip Digital** di footer cetak (tanggal, jam WIB, dan role pencetak).
6. **Pagination Tabel Dashboard** (25 / 50 / 100 / Semua siswa per halaman).
7. **Backup JSON 1-Klik** langsung ke komputer operator.
8. **Ubah PIN Akses (`PIN_ADMIN` / `PIN_VIEWER`)** langsung dari modal **Identitas & PIN** di Dashboard.

## Cara Update dari v2.6
1. Timpa isi `Code.gs` di Google Apps Script, lalu **Deploy → Manage deployments → Edit (ikon pensil) → New version → Deploy**.
2. Timpa semua file HTML/CSS/JS di repositori GitHub Anda (jangan unggah `Code.gs` dan `README.md`), dan pastikan `apiUrl` di `_layouts/default.html` tetap mengarah ke URL Web App Anda.
