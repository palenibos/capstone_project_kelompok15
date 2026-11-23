# Rancangan: Fondasi (Prompt 1) – SIM Operasional Kosan Mantan Coffee

Tanggal: 23 November 2026 · Branch: `fitur/fondasi` · Sumber kebutuhan: dokumen "Prompt Pengembangan Fitur – SIM Operasional Kosan Mantan Coffee", bagian Prompt 0 dan Prompt 1.

## 1. Tujuan dan alasan

Repo ini berasal dari contoh RestoApp (menu McDonald's). Sebelum fitur sistem informasi coffee shop dibangun (login per peran, stok, POS, poin, presensi, laporan, dashboard, analitik), kode lama perlu dibereskan dan database perlu memuat semua tabel di ERD beserta data contoh yang realistis. Fondasi ini dikerjakan lebih dulu karena Prompt 2–10 bergantung pada tabel dan datanya.

Pengembang mengerjakan semua fitur sendiri, berurutan, satu fitur utuh (backend sampai halaman) per branch dan PR. Urutan yang disepakati: fondasi → login & pengguna → menu & stok → POS & struk → pemesanan customer → poin & voucher → presensi → laporan → dashboard → analitik.

## 2. Sasaran

- `npm run db:setup` berjalan dari database kosong dan menghasilkan semua tabel ERD serta data contoh.
- Tidak ada kredensial di file yang di-commit.
- Error API konsisten: login salah menghasilkan 401, bukan 500, dengan pesan berbahasa Indonesia.
- Tidak ada respons API yang memuat kolom password.
- Backend punya kerangka pengujian otomatis (Jest + Supertest) yang dipakai fitur berikutnya.
- Aplikasi yang sudah ada (halaman customer, `GET /menu`, login) tetap jalan.

## 3. Bukan sasaran

- Mengubah tampilan. Halaman customer tetap bertuliskan "RestoApp" dan keranjang dummy tetap ada (Prompt 4).
- Mengubah alur login atau peran secara fungsional: respons login berisi role, `authorize(...roles)`, registrasi customer (Prompt 2).
- Endpoint fitur baru (stok, POS, poin, presensi, laporan, analitik).
- Data contoh presensi (Prompt 7), poin dan penukaran voucher (Prompt 6, menunggu aturan poin), serta prediksi/forecasting (Prompt 10).

**Anti-sasaran** (dianggap gagal walau secara teknis jalan): fitur lama hilang tanpa alasan; migration lama diedit; database hanya bisa dibuat ulang dengan langkah manual; data contoh berubah setiap kali seeder dijalankan.

## 4. Batasan

- Stack tetap: Node.js, Express 5, Sequelize 6 + sequelize-cli, PostgreSQL, React 19 + Vite. Pola kode yang ada diikuti (controller berupa class dengan static method, seeder membaca `data/*.json`).
- Migration lama tidak diedit; semua perubahan skema lewat migration baru (bertanggal setelah `20260723...`).
- Nama tabel baru mengikuti ERD (snake_case, bahasa Indonesia). Tabel lama tetap: `Users` = pengguna, `Categories` = kategori_menu, `Cuisines` = menu.
- Uang disimpan sebagai INTEGER rupiah; stok sebagai DECIMAL.
- Repo bersifat privat. Password database lama sudah ada di riwayat git; cukup diganti di PostgreSQL lokal tiap anggota.

## 5. Pendekatan yang dipertimbangkan

Urutan pengerjaan keseluruhan proyek:

| Pendekatan | Kelebihan | Kekurangan |
|---|---|---|
| **Fondasi dulu, lalu tiap fitur utuh** (dipilih) | Tidak ada kerja ganda; setiap fitur yang selesai benar-benar jalan | Tampilan internal muncul bertahap |
| Semua tampilan dulu dengan data palsu (Prompt A), baru backend | Semua halaman cepat terlihat | Lapisan data palsu dibongkar dan diganti, jadi kerja dua kali |

Dipilih pengembang karena dikerjakan sendiri dan tidak ada tenggat demo yang menuntut tampilan lebih dulu.

Untuk data transaksi contoh di dalam fondasi:

| Pendekatan | Kelebihan | Kekurangan |
|---|---|---|
| **Dibuat oleh kode seeder dengan angka acak ber-seed** (dipilih) | Repo tetap kecil; hasil sama setiap dijalankan; tanggal mengikuti hari ini | Logika pembuatan data ada di kode |
| Disimpan sebagai file JSON | Sesuai pola seeder lama | File beberapa MB di repo; tanggal membeku pada hari file dibuat |

## 6. Rancangan

### 6.1 Langkah A – Bereskan kode lama

**Hapus file dan folder sisa:**
`backend/index.js`, `backend/latihan-web/`, `frontend/routers/index.jsx`, `frontend/src/pages/Menu.jsx`, `frontend/src/pages/Users.jsx`, serta dua entri submodule rusak tanpa `.gitmodules`: `backend/js-backend-2026` dan `frontend/introduction-fe-react`. Tidak ada file lain yang mengimpor semua ini.

**Kredensial database:**
- `backend/config/config.js` (menggantikan `config.json`) membaca `.env` lewat dotenv: `DB_USERNAME`, `DB_PASSWORD`, `DB_NAME` (default `kosan_mantan_db`), `DB_HOST`, `DB_PORT`, dialect `postgres`. Lingkungan `test` memakai `${DB_NAME}_test`.
- `backend/.sequelizerc` mengarahkan sequelize-cli ke `config/config.js`; `models/index.js` ikut membaca `config.js`.
- Perbarui `backend/.env.example` dan README.

**Penanganan error** (`middlewares/errorHandler.js`):
- Controller melempar `{ name, message }` dengan `name` dari satu set: `BadRequest` (400), `Unauthorized` (401), `Forbidden` (403), `NotFound` (404). `message` berbahasa Indonesia dan dipakai apa adanya; bila kosong, dipakai pesan bawaan per jenis.
- Juga ditangani: `SequelizeValidationError` dan `SequelizeUniqueConstraintError` → 400 (pesan error pertama), `JsonWebTokenError` dan `TokenExpiredError` → 401. Lainnya 500 "Terjadi kesalahan pada server".
- Semua `throw` di controller dan middleware yang ada disesuaikan: `Bad Request Email/Password` → `BadRequest`, `Unauthorized Incorrect` → `Unauthorized` ("Email atau password salah"), `InvalidToken` → `Unauthorized`, `Not Found User/Cuisine` → `NotFound`.

**Data pengguna:**
- Hapus route publik `GET /user/:id`. Route terlindungi `GET /u/:id` tetap ada.
- Model `User` diberi `defaultScope` yang mengecualikan `password`, plus scope `withPassword` yang dipakai hanya oleh login.

**Penyesuaian minimum agar kode lama tetap jalan setelah perubahan role:**
- `middlewares/authorization.js` membandingkan `role === "admin"` (huruf kecil). Penggantian penuh menjadi `authorize(...roles)` ada di Prompt 2.
- Hook `beforeCreate` di model `User` tetap meng-hash password, tetapi role yang dipaksakan diganti dari `"staff"` menjadi `"kasir"` (sesuai pemetaan Staff → kasir). Penghapusan paksaan ini ada di Prompt 2.
- Model `User` memvalidasi role dengan `isIn: [['admin','kasir','staff_operasional','customer']]`. Kolom tetap STRING, bukan ENUM database.

**Pengujian:**
- `app.js` mengekspor `app` dan hanya memanggil `listen` bila dijalankan langsung (`require.main === module`).
- Pasang `jest` dan `supertest` (devDependencies). `npm test` di backend: siapkan database test dari kosong (drop, create, migrate, seed) lalu jalankan Jest. Root `package.json` mendapat skrip `test`.
- Seeder transaksi membaca `SEED_DAYS` (default 90) agar database test bisa dibuat lebih cepat.
- Pengujian menyetel `JWT_SECRET` sendiri (file setup Jest), karena `helpers/jwt.js` membacanya saat dimuat.
- Pengguna PostgreSQL yang dipakai perlu hak membuat database (untuk `db:create` dan database test).

### 6.2 Langkah B – Database

**Migration perubahan tabel lama:**
- `Users`: ubah isi role (Admin → admin, Staff dan staff → kasir, User → customer; nilai lain → customer) dan tambah `isActive` BOOLEAN NOT NULL default true.
- `Cuisines`: tambah `isAvailable` BOOLEAN NOT NULL default true; `authorId` boleh NULL (model ikut disesuaikan).

**Migration tabel baru.** Kunci utama sesuai ERD (`id_<nama>`, auto increment), `createdAt`/`updatedAt`, FK ke tabel lama: `id_pengguna` → `Users.id`, `id_menu` → `Cuisines.id`, `id_kategori` → `Categories.id`. Kolom dan tipe persis seperti daftar di Prompt 1:

| Tabel | Catatan kunci |
|---|---|
| karyawan | `id_pengguna` unik; `jabatan`; `jam_masuk_jadwal` TIME |
| pelanggan | `id_pengguna` unik; `no_hp`; `saldo_poin` INTEGER default 0 |
| presensi | FK karyawan; `tanggal` DATE; `jam_masuk`, `jam_pulang` (null) TIME; `menit_terlambat`, `denda` INTEGER |
| bahan_baku | `stok_saat_ini`, `stok_minimum` DECIMAL; `status_aktif` |
| resep | FK menu, FK bahan; `jumlah_pakai` DECIMAL |
| riwayat_stok | FK bahan; FK transaksi (null); `jenis_perubahan` ENUM masuk/keluar/opname; `stok_sebelum`, `stok_sesudah`; `waktu`; FK pengguna (pelapor) |
| transaksi | `no_transaksi` unik; FK pelanggan, karyawan, penukaran (semua null); `sumber_pesanan` ENUM website/kasir; `jenis_pesanan` ENUM dine_in/take_away; `status_pesanan` ENUM menunggu_pembayaran/diproses/siap_diambil/selesai/batal; `subtotal`, `potongan_voucher`, `pajak_pbjt`, `total` INTEGER |
| detail_transaksi | FK transaksi, FK menu; `jumlah`, `harga_satuan`, `subtotal`; `catatan_item` |
| pembayaran | FK transaksi unik; `metode_pembayaran` ENUM tunai/qris/debit; `nominal_bayar`, `kembalian`; `status_pembayaran`; `waktu_bayar` |
| reward | `jenis_reward` ENUM voucher/menu_gratis/event; `poin_dibutuhkan`, `nilai_potongan`, `kuota`; `berlaku_hingga`; `status_aktif` |
| penukaran_poin | FK pelanggan, FK reward; `kode_voucher` unik; `status_penukaran` ENUM aktif/terpakai/kedaluwarsa |
| riwayat_poin | FK pelanggan; FK transaksi (null); `jenis_aktivitas` ENUM transaksi/penukaran; `jumlah_poin` (negatif untuk penukaran) |
| event | `nama_event`, `jenis_event`, `tanggal`, `keterangan` |
| prediksi_menu | FK menu; periode; `perkiraan_porsi`; `dibuat_pada` |
| hasil_forecasting | FK event (null); `tanggal_prediksi`; `perkiraan_transaksi`, `perkiraan_pendapatan`; `dibuat_pada` |
| forecast_bahan | FK hasil_forecasting, FK bahan; `perkiraan_kebutuhan` |

Karena `transaksi.id_penukaran` dan `riwayat_stok.id_transaksi` saling merujuk lintas tabel, urutan migration: tabel tanpa ketergantungan dulu, lalu `penukaran_poin`, lalu `transaksi`, lalu tabel yang merujuk `transaksi`.

Setiap tabel baru punya model Sequelize (nama PascalCase, `tableName` snake_case, `primaryKey` sesuai ERD) dengan asosiasi dua arah.

**Zona waktu:** stempel waktu disimpan sebagai `TIMESTAMP WITH TIME ZONE`. Laporan dan dashboard nanti mengelompokkan per hari dengan `AT TIME ZONE 'Asia/Jakarta'`. Jam operasional data contoh 08.00–22.00 WIB.

### 6.3 Data contoh (seeder)

**Data master** di `backend/data/*.json`, isi lama diganti:
- `users.json`: 1 admin, 2 kasir, 3 staff_operasional, 5 customer. Semua berpassword `password123` (di-hash oleh seeder) dan memakai role baru.
- `karyawan.json` (5 baris: 2 kasir + 3 staff operasional; admin bukan karyawan berpresensi) dan `pelanggan.json` (5 baris): dirujuk lewat email pengguna (bukan id), berisi jabatan dan `jam_masuk_jadwal` 08:00, atau `no_hp`. Seeder baru mencari id pengguna berdasarkan email.
- `categories.json`: Kopi, Non-Kopi, Makanan, Snack.
- `cuisine.json`: 8 menu Kosan Mantan beserta harga dan foto Unsplash persis seperti Prompt 1, dan deskripsi singkat berbahasa Indonesia. Karena seeder lama memasukkan JSON apa adanya, `categoryId` dan `authorId` ditulis sebagai angka sesuai urutan isi `categories.json` dan `users.json` (admin = 1) pada database kosong. Seeder baru tidak bergantung pada id, melainkan mencari berdasarkan nama atau email.
- `bahan_baku.json`: 10 bahan (biji kopi, susu segar, gula aren cair, matcha, bubuk red velvet, sirup pandan, croissant beku, adonan cookies, cup 16oz, es batu), lengkap dengan satuan, stok, dan stok minimum. Dua bahan sengaja di bawah minimum agar notifikasi stok punya contoh.
- `resep.json`: resep tiap menu dalam nama menu, nama bahan, dan jumlah pakai.
- `reward.json`: 4 reward.
- `event.json`: 4 event (2 sudah lewat, 2 mendatang), tanggal relatif terhadap hari ini.

Seeder lama (users, categories, cuisine) tetap dipakai dengan isi JSON baru. Seeder baru bertanggal setelah `20260723...`, dengan urutan: karyawan & pelanggan → bahan & resep → reward → event → riwayat stok awal → transaksi.

**Riwayat stok awal:** satu baris `masuk` per bahan sebesar stok awal, dicatat atas nama admin.

**Generator transaksi** (`seeders/...-transaksi-seed.js`, logika di `helpers/` agar bisa diuji):
- PRNG ber-seed tetap (misalnya mulberry32 dengan seed konstan), sehingga hasil sama setiap dijalankan. Tanggal dihitung relatif terhadap hari seeder dijalankan.
- `SEED_DAYS` hari terakhir (default 90) sampai hari ini: 100–150 transaksi per hari kerja. Akhir pekan sekitar 25% lebih ramai, hari event sekitar 40% lebih ramai.
- Tiap transaksi berisi 1–4 item dengan bobot popularitas per menu (kopi susu gula aren paling laris), jumlah 1–2. Sumber: sekitar 10% website dan 90% kasir. Pesanan website selalu milik salah satu dari 5 pelanggan (customer wajib login untuk memesan); pesanan kasir sekitar 10% dikaitkan ke pelanggan (lewat no HP). Jenis: dine_in atau take_away.
- Perhitungan: `subtotal` = Σ harga × jumlah; `potongan_voucher` = 0; `pajak_pbjt` = round(10% × (subtotal − potongan)); `total` = subtotal − potongan + pajak.
- Hari-hari lalu: semua `selesai`, masing-masing dengan satu baris `pembayaran` berstatus `lunas`. Metode tunai/QRIS/debit dengan perbandingan sekitar 45/40/15. Tunai dibulatkan ke atas ke pecahan Rp5.000 atau Rp10.000, dan kembalian dihitung. Kasir pencatat dipilih dari 2 kasir.
- Hari ini: transaksi sampai jam saat seeder dijalankan, ditambah 3 pesanan website `menunggu_pembayaran` (tanpa pembayaran dan tanpa kasir).
- `no_transaksi`: `TRX-` + nomor urut dengan minimal 4 digit (`TRX-0001`, …, `TRX-11234`), urut menurut waktu. Kasir nantinya memakai nomor terbesar + 1.
- Dimasukkan dengan `bulkInsert` per batch agar cepat.
- Stok bahan tidak dikurangi oleh transaksi contoh. Stok yang tercatat dianggap stok setelah semua transaksi itu.

Tabel `presensi`, `penukaran_poin`, `riwayat_poin`, `prediksi_menu`, `hasil_forecasting`, dan `forecast_bahan` dibiarkan kosong. Isinya ditambahkan oleh fitur masing-masing.

## 7. Pengujian dan tanda selesai

Pengujian otomatis (Jest + Supertest, database test):
- Setelah setup, semua tabel ERD ada dan jumlah data master sesuai (11 pengguna, 5 karyawan, 5 pelanggan, 4 kategori, 8 menu, 10 bahan, 4 reward, 4 event).
- Setiap transaksi contoh konsisten: subtotal = Σ detail, pajak = round(10% × (subtotal − potongan)), total benar, setiap transaksi `selesai` punya tepat satu pembayaran, dan tunai memenuhi `nominal_bayar` ≥ `total` serta kembalian = selisihnya.
- Generator transaksi menghasilkan data identik pada dua kali pemanggilan dengan seed dan tanggal acuan yang sama.
- `POST /login`: email kosong → 400; password salah → 401 dengan pesan Indonesia; benar → 200 berisi `access_token`.
- `GET /user/:id` tidak ada lagi (404). `GET /u/:id` dengan token tidak memuat `password`. `GET /menu` → 200 berisi 8 menu kopi.
- Token salah → 401.

Pemeriksaan manual: `npm run db:setup` dari database kosong berhasil, `npm run dev:backend` dan `npm run dev:frontend` jalan, halaman customer menampilkan menu kopi, dan `npm run build` frontend berhasil.

## 8. Diserahkan kepada pembangun

- Isi persis deskripsi menu, nama dan nomor HP pengguna contoh, nilai 4 reward, serta nama 4 event, asalkan wajar untuk coffee shop di Indonesia.
- Angka stok awal dan stok minimum per bahan, serta jumlah pakai di resep, asalkan masuk akal dan dua bahan berada di bawah minimum.
- Pembagian file migration (satu file per tabel atau dikelompokkan), asalkan urutannya memenuhi ketergantungan FK.
- Gaya dan jumlah teks pada pesan error, asalkan berbahasa Indonesia.

## 9. Keputusan yang diambil pembangun rancangan (bukan dari dokumen kebutuhan)

Periksa saat membaca; semuanya bisa diubah:
1. Transaksi contoh dibuat oleh kode ber-seed, bukan file JSON.
2. Jest + Supertest dipasang sekarang; `app.js` mengekspor `app`.
3. Hook `beforeCreate` sementara memaksa role `kasir` (bukan `staff`), dan `authorization.js` membandingkan `admin` huruf kecil, agar kode lama tetap jalan sampai Prompt 2.
4. Role tetap kolom STRING dengan validasi model, bukan ENUM database.
5. Model `User` memakai `defaultScope` tanpa password.
6. Data contoh ditambah 4 event (tidak tercantum di Prompt 1) agar hari event lebih ramai dan forecasting nanti punya variabel event.
7. Porsi pesanan website 10%, semuanya milik 5 customer contoh.
8. Poin, voucher, presensi, dan prediksi belum diisi data contoh; potongan voucher pada transaksi contoh selalu 0.
9. Dua submodule rusak ikut dihapus.

## 10. Catatan untuk fitur berikutnya

- Aturan poin dan denda masih **[ISI]** di dokumen kebutuhan; harus diputuskan sebelum Prompt 6 dan 7. Dokumen kebutuhan memuat dua angka berbeda untuk denda (per 15 menit di Prompt 0 dan 7, per 30 menit di Prompt A).
- Rute internal yang disepakati: satu `InternalLayout` dengan `/admin/*`, `/kasir/*`, `/staff/*` (bukan `AdminLayout` dan `/pos` terpisah).
