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

   Isi `JWT_SECRET` di `backend/.env`. Koneksi database ada di `backend/config/config.json` (bagian `development`), sesuaikan username dan password PostgreSQL kamu.

3. Buat database, tabel, dan data awal:

   ```bash
   npm run db:setup
   ```

4. Jalankan backend dan frontend di dua terminal:

   ```bash
   npm run dev:backend
   ```

   ```bash
   npm run dev:frontend
   ```

5. Buka http://localhost:5173

Akun awal (admin) ada di `backend/data/users.json`.

## Konfigurasi

| Variabel | File | Fungsi |
|---|---|---|
| `PORT` | `backend/.env` | Port backend (default 3000) |
| `JWT_SECRET` | `backend/.env` | Kunci penanda tanda tangan token login |
| `VITE_API_URL` | `frontend/.env` | Alamat backend yang dipanggil frontend |

## Catatan

- Password database di `backend/config/config.json` masih tertulis langsung di kode. Sebaiknya dipindah ke `.env` sebelum repo ini dipublikasikan.
