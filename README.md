# Paket Lengkap Buku Induk Siswa SD Global Mandiri Patrol (v2.4)

Pembaruan v2.4 mencakup:
1. **Penomoran Otomatis (`renumberNoUrut_`)** — Setiap kali siswa dihapus atau dipindahkan angkatannya, `no_urut` dirapikan ulang otomatis.
2. **Upload Pas Foto Langsung** — Tombol **Upload Foto** di modal Tambah & Edit langsung mengunggah file gambar ke folder `FOTO_BUKU_INDUK_SD_GMP` di Google Drive.
3. **Backup Terjadwal Mingguan Otomatis** — Jalankan fungsi `installAutoBackupTrigger()` satu kali di editor Google Apps Script untuk mengaktifkan backup otomatis setiap hari Minggu pukul 02.00 WIB.
4. **Kop Surat Bergambar** — Masukkan URL Logo Yayasan (kiri) dan Logo Sekolah (kanan) di tombol **Identitas & Kop**.
5. **Pindah Angkatan Aman** — Tombol **Pindah Angkatan** di modal Edit memindahkan data siswa antar-tab angkatan secara otomatis.
6. **Nilai, Kehadiran & Prestasi Per Semester (S1 & S2)** — Input tab **Semester 1 (Ganjil)** dan **Semester 2 (Genap)** untuk Kelas I–VI, otomatis tercetak dalam 12 kolom S1/S2 di `detail.html` dan `batch.html`. Data v2.3 lama tetap terbaca otomatis sebagai Semester 1.

## Cara Update dari v2.3
1. Timpa `Code.gs` di Apps Script, lalu **Deploy → Manage deployments → Edit (pensil) → New version → Deploy**.
2. Opsional: jalankan `installAutoBackupTrigger()` satu kali dari editor Apps Script untuk backup otomatis mingguan.
3. Timpa file di repositori GitHub Anda (kecuali `Code.gs` dan `README.md`), dan pastikan `apiUrl` di `_layouts/default.html` sudah sesuai.
