# SIM Operasional Kosan Mantan Coffee

Sistem informasi operasional kedai kopi Kosan Mantan Coffee: pemesanan lewat website, kasir (POS), stok bahan baku, poin loyalty, presensi dan denda karyawan, laporan penjualan, serta prediksi menu dan forecasting penjualan. Satu repo berisi tiga aplikasi:

| Folder | Isi | Teknologi | Port |
|---|---|---|---|
| `backend/` | REST API, daftar endpoint ada di [`backend/README.md`](backend/README.md) | Node.js, Express, Sequelize, PostgreSQL | 3000 |
| `frontend/` | Website customer dan halaman internal (admin, kasir, staff operasional) | React, Vite, Tailwind | 5173 |
| `analytics/` | Prediksi menu, forecasting penjualan, evaluasi model | Python, FastAPI, pandas, scikit-learn | 8000 |

Anggota kelompok yang baru pertama kali menjalankan project ini bisa langsung mengikuti [`PANDUAN-UJI-COBA.md`](PANDUAN-UJI-COBA.md) (langkah menjalankan di Windows, akun uji coba, dan skenario uji akses). Cara meng-online-kan aplikasi ke Vercel ada di [`DEPLOY-VERCEL.md`](DEPLOY-VERCEL.md).

Project ini dikembangkan dari contoh aplikasi RestoApp. Riwayat commit kedua project lama (`js-backend-2026` dan `introduction-fe-react`) tetap tersimpan di repo ini.

## Prasyarat

- Node.js 20 atau lebih baru
- PostgreSQL yang sedang berjalan
- Python 3.10 atau lebih baru (untuk service analitik)

## Cara menjalankan

1. Pasang dependensi Node.js (folder utama, backend, dan frontend) sekaligus:

   ```bash
   npm run install:all
   ```

2. Siapkan environment:

   ```bash
   cp backend/.env.example backend/.env
   cp frontend/.env.example frontend/.env
   ```

   Isi `backend/.env`: `JWT_SECRET`, serta koneksi PostgreSQL (`DB_USERNAME`, `DB_PASSWORD`, `DB_NAME`, `DB_HOST`, `DB_PORT`). Pengguna PostgreSQL perlu hak membuat database.

3. Buat database, tabel, dan data contoh:

   ```bash
   npm run db:setup
   ```

   Untuk menghapus dan membuat ulang database dari awal:

   ```bash
   npm --prefix backend run db:reset
   ```

   Riwayat transaksi contoh diambil dari dataset publik Coffee Shop Sales (181 hari, berakhir di hari perintah ini dijalankan) karena data asli kafe tidak boleh disebarluaskan. Penjelasannya ada di [`backend/data/kaggle/README.md`](backend/data/kaggle/README.md). Jalankan ulang `db:reset` sebelum demo bila sudah lewat beberapa hari.

4. Pasang service analitik (cukup sekali). Service ini dipakai tombol "Perbarui" di dashboard dan pembaruan otomatis tiap malam. Dari folder `analytics` (Windows PowerShell):

   ```bash
   python -m venv .venv
   ```

   ```bash
   .venv\Scripts\pip install -r requirements-dev.txt
   ```

   Di Linux/macOS pakai `python3` dan `.venv/bin/pip`. Penjelasan lengkap ada di [`analytics/README.md`](analytics/README.md).

5. Jalankan backend, frontend, dan service analitik dengan satu perintah dari folder utama:

   ```bash
   npm run dev
   ```

   Ketiganya berjalan di satu terminal, dengan keluaran berlabel `[backend]`, `[frontend]`, dan `[analitik]`. Tekan Ctrl+C untuk menghentikan semuanya (bila Windows bertanya *Terminate batch job (Y/N)?*, jawab `Y`). Bila langkah 4 belum dilakukan, backend dan frontend tetap berjalan dan muncul petunjuk pemasangan analitik.

   Bila ingin menjalankannya terpisah di tiga terminal: `npm run dev:backend`, `npm run dev:frontend`, dan `npm run dev:analytics`.

6. Buka http://localhost:5173

Akun awal ada di `backend/data/users.json`, semuanya berpassword `password123`:

| Role | Email |
|---|---|
| Admin | admin@kosanmantan.id |
| Kasir | andi@kosanmantan.id, citra@kosanmantan.id |
| Staff operasional | budi@kosanmantan.id, dewi@kosanmantan.id, eko@kosanmantan.id |
| Customer | rizky@gmail.com, salsa@gmail.com, fajar@gmail.com, nadia@gmail.com, yoga@gmail.com |

Bila memperbarui kode tanpa `db:reset`, jalankan migrasi baru dengan `npm --prefix backend run db:migrate` (data tidak terhapus). Perubahan data contoh (misalnya daftar menu) baru masuk setelah `db:reset`.

## Pengujian

```bash
npm test
```

Tes backend memakai database terpisah (`<DB_NAME>_test`) yang dibuat ulang setiap kali tes dijalankan, jadi data development tidak tersentuh.

Tes service analitik dijalankan dari folder `analytics` (lihat [`analytics/README.md`](analytics/README.md#pengujian)).

## Konfigurasi

| Variabel | File | Fungsi |
|---|---|---|
| `PORT` | `backend/.env` | Port backend (default 3000) |
| `JWT_SECRET` | `backend/.env` | Kunci untuk menandatangani token login |
| `JWT_EXPIRES_IN` | `backend/.env` | Masa berlaku token login (default `1d`; contoh lain `12h`, `7d`) |
| `DB_USERNAME`, `DB_PASSWORD`, `DB_NAME`, `DB_HOST`, `DB_PORT` | `backend/.env` | Koneksi PostgreSQL (default nama database `kosan_mantan_db`) |
| `TRUST_PROXY` | `backend/.env` | Kosongkan bila backend diakses langsung. Bila di belakang reverse proxy (hosting), isi jumlah proxy (biasanya `1`) agar aturan absen dari WiFi kafe membaca IP asli perangkat. Jangan mengisi nilai yang lebih besar dari jumlah proxy sebenarnya, karena IP bisa dipalsukan lewat header `X-Forwarded-For` |
| `VITE_API_URL` | `frontend/.env` | Alamat backend yang dipanggil frontend |
| `ANALYTICS_URL` | `backend/.env` | Alamat service analitik (default `http://localhost:8000`) |
| `ANALYTICS_CRON` | `backend/.env` | Jadwal pembaruan model otomatis dalam WIB (default `30 0 * * *`, isi `off` untuk mematikan) |
| `ANALYTICS_TIMEOUT_MS` | `backend/.env` | Batas waktu menunggu service analitik (default 120000) |
| `DATABASE_URL` | `backend/.env` | Alamat lengkap database online (mis. Neon di Vercel). Bila diisi, `DB_*` diabaikan dan koneksi memakai SSL. Kosongkan di laptop |
| `ANALYTICS_TOKEN` | `backend/.env` dan service analitik | Kunci bersama backend dan service analitik saat di-hosting. Kosongkan di laptop |
| `CRON_SECRET` | `backend/.env` | Hanya di Vercel: kunci Cron Job yang memanggil pembaruan model tiap malam |
| `SUMBER_TRANSAKSI` | `backend/.env` | Sumber riwayat transaksi saat `db:setup`/`db:reset`: `kaggle` (default) atau `dummy` (data buatan, jumlah harinya diatur `SEED_DAYS`) |
