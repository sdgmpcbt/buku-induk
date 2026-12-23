# Paket Lengkap Buku Induk Siswa SD Global Mandiri Patrol (v2.6)

Pembaruan v2.6:
1. **Mengganti Urutan Mata Pelajaran (`↑` / `↓`)** — Buka tombol **Kelola Mapel**, lalu geser urutan mapel ke atas/bawah. Urutan baru otomatis tersimpan di Google Sheets (`mapel_list`) dan langsung diterapkan ke modal Nilai, Template Impor Nilai CSV, `detail.html`, dan `batch.html`.
2. **Kolom Tambahan Standar Buku Induk Fisik** (disimpan aman di kolom ke-20 `extra_json` tanpa menggeser kolom lama):
   - Anak ke-, Jumlah Saudara Kandung, Kewarganegaraan, Bahasa di Rumah, Status Yatim/Piatu.
   - Data Jasmani/Kesehatan: Golongan Darah, Tinggi Badan (cm), Berat Badan (kg), Riwayat Penyakit.
   - Data Orang Tua & Wali: Pendidikan, Pekerjaan, Penghasilan Ayah & Ibu, serta Nama/Pekerjaan/Alamat Wali.
   - Tanggal Masuk/Diterima, Diterima di Kelas, dan Tanggal Keluar/Tamat.
3. **Keputusan Naik Kelas / Tinggal / Lulus** per kelas (Kelas I–VI) di modal **Nilai**.
4. **Buku Klaper Lengkap** — Menambahkan kolom **Tgl. Masuk**, **Tgl. Keluar**, **Status**, dan **Keterangan**.

## Cara Update dari v2.5
1. Timpa `Code.gs` di Apps Script, lalu **Deploy → Manage deployments → Edit (ikon pensil) → New version → Deploy**.
2. Timpa file di repositori GitHub Anda (kecuali `Code.gs` dan `README.md`), pastikan `apiUrl` di `_layouts/default.html` sudah sesuai URL Web App Anda.
