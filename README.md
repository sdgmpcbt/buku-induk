# Paket Lengkap Buku Induk Siswa SD Global Mandiri Patrol (v2.5)

Pembaruan v2.5 menambahkan fitur **Impor Nilai, Kehadiran & Prestasi Massal CSV** per Kelas (1–6) dan per Semester (S1/S2).

## Cara Menggunakan Impor Nilai CSV
1. Buka Dashboard, lalu klik tombol **Impor Nilai CSV**.
2. Pilih **Target Kelas (1–6)** dan **Target Semester (S1 / S2)**.
3. Klik **Unduh Template CSV Nilai** (otomatis terisi daftar siswa yang sedang tampil di angkatan aktif serta kolom mata pelajaran dari menu **Kelola Mapel**).
4. Isi nilai, ketidakhadiran (`sakit`, `izin`, `alpa`), dan `prestasi` di Excel, lalu simpan sebagai **CSV (UTF-8)**.
5. Unggah kembali file CSV tersebut dan klik **Mulai Impor Nilai**. Data kelas atau semester lain yang sudah tersimpan **tidak akan tertimpa**.

## Cara Update dari v2.4
1. Timpa `Code.gs` di Apps Script, lalu **Deploy → Manage deployments → Edit (ikon pensil) → New version → Deploy**.
2. Timpa file di repositori GitHub Anda (kecuali `Code.gs` dan `README.md`), pastikan `apiUrl` di `_layouts/default.html` sudah sesuai URL Web App Anda.
