# Backend SIM Operasional Kosan Mantan Coffee

REST API (Express 5, Sequelize 6, PostgreSQL). Cara memasang dan menjalankan ada di [README utama](../README.md).

## Aturan umum

- Login: `POST /login` dengan `{ "email": "...", "password": "..." }`. Kolom `email` boleh diisi email atau username.
- Endpoint selain bagian Publik memerlukan header `Authorization: Bearer <access_token>`. Token berlaku 1 hari (`JWT_EXPIRES_IN`).
- Role dan status akun dibaca ulang dari database di setiap permintaan, jadi perubahan role atau penonaktifan akun langsung berlaku.
- Semua galat dibalas JSON `{ "message": "..." }` berbahasa Indonesia: 400 data tidak valid, 401 belum login atau sesi berakhir, 403 role tidak berhak, 404 data tidak ditemukan.
- Waktu memakai WIB (Asia/Jakarta). Transaksi dihitung sebagai penjualan bila statusnya `diproses`, `siap_diambil`, atau `selesai`.

## Daftar endpoint

### Publik

| Method | Path | Keterangan |
|---|---|---|
| GET | `/categories` | Daftar kategori menu |
| GET | `/menu` | Daftar menu (`?kategori=`, `?cari=`) beserta status tersedia |
| GET | `/menu/terlaris` | Menu terlaris 7 hari terakhir |
| GET | `/menu/:id` | Detail menu |
| POST | `/login` | Login, membalas `access_token` dan data user |
| POST | `/register` | Daftar akun customer (nomor HP dibakukan ke 08xxxxxxxxxx dan harus unik) |

### Semua role yang login

| Method | Path | Keterangan |
|---|---|---|
| GET | `/me` | Data akun yang sedang login |

### Customer

| Method | Path | Keterangan |
|---|---|---|
| POST | `/pesanan` | Buat pesanan website (dibayar di kasir), boleh memakai kode voucher |
| GET | `/pesanan/saya` | Riwayat pesanan sendiri |
| GET | `/pesanan/:no` | Detail pesanan sendiri berdasarkan nomor transaksi |
| GET | `/poin/saya` | Saldo dan riwayat poin |
| GET | `/poin/reward` | Reward yang bisa ditukar |
| POST | `/poin/reward/:id/tukar` | Tukar poin menjadi voucher |
| GET | `/poin/voucher` | Voucher milik sendiri |

### Kasir

| Method | Path | Keterangan |
|---|---|---|
| POST | `/pos/transaksi` | Transaksi di kasir, langsung dibayar (tunai, QRIS, debit) |
| GET | `/pos/transaksi` | Transaksi per tanggal (`?tanggal=YYYY-MM-DD`, default hari ini; `?status=`) |
| GET | `/pos/pesanan-masuk` | Pesanan website yang menunggu pembayaran |
| POST | `/pos/transaksi/:id/bayar` | Bayar pesanan website |
| PATCH | `/pos/transaksi/:id/status` | Ubah status: diproses → siap_diambil → selesai, atau batalkan pesanan yang belum dibayar |
| GET | `/pos/transaksi/:id/struk` | Data struk |
| POST | `/pos/voucher/cek` | Cek kode voucher belanja atau tiket event beserta pemiliknya |
| POST | `/pos/voucher/tiket` | Tandai tiket event terpakai (hanya bisa sekali) |

### Kasir dan staff operasional

| Method | Path | Keterangan |
|---|---|---|
| POST | `/presensi/masuk` | Absen masuk (hanya dari jaringan WiFi kafe bila diatur admin) |
| POST | `/presensi/pulang` | Absen pulang |
| GET | `/presensi/saya` | Riwayat presensi dan denda sendiri |

### Staff operasional

| Method | Path | Keterangan |
|---|---|---|
| GET | `/stok` | Daftar bahan baku untuk dilaporkan |
| POST | `/stok/laporan` | Laporkan sisa stok (opname) |
| GET | `/stok/laporan/saya` | Riwayat laporan sendiri |

### Admin

| Method | Path | Keterangan |
|---|---|---|
| POST | `/add-food` | Tambah menu |
| PUT, DELETE | `/menu/:id` | Ubah atau hapus menu |
| GET, POST | `/users` | Daftar atau tambah akun internal |
| GET, PUT | `/users/:id` | Detail atau ubah akun internal |
| PATCH | `/users/:id/status` | Aktifkan atau nonaktifkan akun |
| PATCH | `/users/:id/role` | Ubah role (dicatat di riwayat role) |
| GET | `/riwayat-role` | Riwayat perubahan role |
| GET, POST | `/bahan-baku` | Daftar atau tambah bahan baku |
| PUT | `/bahan-baku/:id` | Ubah data bahan baku |
| POST | `/bahan-baku/:id/masuk` | Catat bahan masuk |
| GET | `/bahan-baku/:id/riwayat` | Riwayat stok satu bahan |
| GET | `/notifikasi/stok` | Bahan yang menipis atau habis |
| GET | `/presensi/rekap` | Rekap presensi dan denda per bulan |
| GET | `/presensi/rekap/:id_karyawan` | Detail presensi satu karyawan |
| GET, PUT | `/presensi/jadwal` | Jadwal shift mingguan |
| GET, PUT | `/pengaturan/absen` | Aturan absen dari WiFi kafe |
| GET, POST | `/reward` | Daftar atau tambah reward |
| PUT | `/reward/:id` | Ubah reward |
| GET | `/reward/penukaran` | Riwayat penukaran poin |
| GET | `/dashboard` | Ringkasan dashboard, termasuk hasil prediksi dan evaluasi model |
| POST | `/analitik/perbarui` | Latih ulang model di service analitik |
| GET, POST | `/event` | Daftar atau tambah penanda event |
| PUT, DELETE | `/event/:id` | Ubah atau hapus penanda event |
| GET | `/laporan` | Laporan penjualan (`?periode=harian\|mingguan\|bulanan&mulai=YYYY-MM-DD`) |

## Pengujian

```bash
npm test
```

Tes memakai database terpisah `<DB_NAME>_test` yang dibuat ulang setiap kali tes dijalankan.
