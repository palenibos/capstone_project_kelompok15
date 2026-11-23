# RestoApp

Aplikasi pemesanan menu restoran. Satu repo berisi dua aplikasi:

| Folder | Isi | Teknologi | Port |
|---|---|---|---|
| `backend/` | REST API (menu, kategori, login) | Node.js, Express, Sequelize, PostgreSQL | 3000 |
| `frontend/` | Tampilan pelanggan | React, Vite, Tailwind | 5173 |

Riwayat commit kedua project lama (`js-backend-2026` dan `introduction-fe-react`) tetap tersimpan di repo ini.

## Prasyarat

- Node.js 20 atau lebih baru
- PostgreSQL yang sedang berjalan

## Cara menjalankan

1. Pasang dependensi dua folder sekaligus:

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

4. Jalankan backend dan frontend di dua terminal:

   ```bash
   npm run dev:backend
   ```

   ```bash
   npm run dev:frontend
   ```

5. Buka http://localhost:5173

Akun awal ada di `backend/data/users.json`.

## Pengujian

```bash
npm test
```

Tes backend memakai database terpisah (`<DB_NAME>_test`) yang dibuat ulang setiap kali tes dijalankan, jadi data development tidak tersentuh.

## Konfigurasi

| Variabel | File | Fungsi |
|---|---|---|
| `PORT` | `backend/.env` | Port backend (default 3000) |
| `JWT_SECRET` | `backend/.env` | Kunci untuk menandatangani token login |
| `DB_USERNAME`, `DB_PASSWORD`, `DB_NAME`, `DB_HOST`, `DB_PORT` | `backend/.env` | Koneksi PostgreSQL (default nama database `kosan_mantan_db`) |
| `VITE_API_URL` | `frontend/.env` | Alamat backend yang dipanggil frontend |
