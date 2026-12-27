# Panduan Menjalankan dan Uji Coba

Panduan untuk anggota kelompok yang ingin menjalankan SIM Operasional Kosan Mantan Coffee di laptop sendiri dan mencoba akses tiap role. Perintah di bawah ditulis untuk **Windows PowerShell**. Jalankan satu per satu.

## 0. Sebelum mulai

Repo ini private. Terima dulu undangan *collaborator* yang masuk ke email GitHub kamu, baru repo bisa di-clone.

Pasang program berikut (cukup sekali):

| Program | Versi | Catatan |
|---|---|---|
| [Git](https://git-scm.com/downloads) | terbaru | |
| [Node.js](https://nodejs.org) | 20 atau lebih baru (disarankan versi LTS) | |
| [PostgreSQL](https://www.postgresql.org/download/) | versi yang masih didukung | Catat password user `postgres` yang kamu buat saat instalasi |
| [Python](https://www.python.org/downloads/) | 3.10 atau lebih baru | Saat instalasi di Windows, centang **Add python.exe to PATH** |

Kalau sebelumnya kamu sudah pernah clone repo ini, **hapus folder lamanya lalu clone ulang**. Riwayat Git-nya sudah diperbarui, jadi salinan lama tidak cocok lagi.

## 1. Ambil kode

```powershell
git clone https://github.com/palenibos/capstone_project_kelompok15.git
```

```powershell
cd capstone_project_kelompok15
```

## 2. Pasang dependensi

Dependensi Node.js (folder utama, backend, dan frontend):

```powershell
npm run install:all
```

Service analitik (Python), dari folder `analytics`:

```powershell
cd analytics
```

```powershell
python -m venv .venv
```

```powershell
.venv\Scripts\pip install -r requirements-dev.txt
```

```powershell
cd ..
```

## 3. Atur file `.env`

```powershell
Copy-Item backend\.env.example backend\.env
```

```powershell
Copy-Item frontend\.env.example frontend\.env
```

```powershell
notepad backend\.env
```

Di Notepad, isi dua baris ini lalu simpan:

- `DB_PASSWORD=` → password PostgreSQL di laptop kamu sendiri
- `JWT_SECRET=` → teks acak apa saja, misalnya `kosanmantan-rahasia-lokal`

Baris lain biarkan seperti semula. File `.env` tidak ikut ter-upload ke GitHub (sudah diabaikan Git), jadi password tiap orang tetap di laptop masing-masing.

## 4. Siapkan database

Pertama kali:

```powershell
npm run db:setup
```

Perintah ini membuat database `kosan_mantan_db`, tabel, dan data contoh: akun, menu, stok, transaksi 181 hari, presensi, dan jadwal shift.

Kalau database sudah pernah dibuat, atau ingin mengulang dari awal, pakai `db:reset`. **Semua data di database lokal akan dihapus.**

```powershell
npm --prefix backend run db:reset
```

Riwayat transaksi contoh berakhir di hari perintah ini dijalankan. Jalankan ulang `db:reset` sebelum demo kalau sudah lewat beberapa hari.

## 5. Jalankan

```powershell
npm run dev
```

Backend, frontend, dan analitik berjalan bersamaan di satu terminal. Setelah muncul tulisan `Local: http://localhost:5173`, buka **http://localhost:5173** di browser.

Untuk menghentikan, tekan `Ctrl+C`. Kalau muncul *Terminate batch job (Y/N)?*, jawab `Y`.

## 6. Akun uji coba

Semua akun berpassword **`password123`**. Login di http://localhost:5173/login bisa pakai **email atau username**.

| Role | Nama | Username | Email | Setelah login masuk ke |
|---|---|---|---|---|
| Admin | Admin Kafe | `admin` | admin@kosanmantan.id | `/admin` |
| Kasir | Andi Pratama | `andi.pratama` | andi@kosanmantan.id | `/kasir` |
| Kasir | Citra Lestari | `citra.lestari` | citra@kosanmantan.id | `/kasir` |
| Staff operasional (Barista) | Budi Santoso | `budi.santoso` | budi@kosanmantan.id | `/staff/presensi` |
| Staff operasional (Barista) | Dewi Anggraini | `dewi.anggraini` | dewi@kosanmantan.id | `/staff/presensi` |
| Staff operasional (Chef) | Eko Kurniawan | `eko.kurniawan` | eko@kosanmantan.id | `/staff/presensi` |
| Customer | Rizky Ramadhan | `rizky` | rizky@gmail.com | `/` (beranda) |
| Customer | Salsa Amelia | `salsa` | salsa@gmail.com | `/` |
| Customer | Fajar Nugroho | `fajar` | fajar@gmail.com | `/` |
| Customer | Nadia Putri | `nadia` | nadia@gmail.com | `/` |
| Customer | Yoga Prasetyo | `yoga` | yoga@gmail.com | `/` |

No HP customer contoh: `081300000001` (Rizky) sampai `081300000005` (Yoga), sesuai urutan di tabel. Nomor ini dipakai kasir untuk menambahkan poin. Akun customer baru juga bisa dibuat sendiri di halaman `/daftar`.

### Menu yang bisa diakses tiap role

| Role | Menu |
|---|---|
| Admin | Dashboard dan prediksi menu/penjualan, Notifikasi stok (lonceng di kanan atas), Laporan transaksi, Rekap presensi dan denda (termasuk Jadwal Shift), Kelola pengguna, Hak akses, Stok bahan baku, Voucher dan reward, Penanda event |
| Kasir | POS (pesanan masuk dari website dan pesanan langsung, pembayaran), Transaksi per tanggal dan cetak struk, Presensi |
| Staff operasional | Presensi, Lapor stok bahan baku |
| Customer | Menu, Keranjang dan pesan, Status pesanan, Poin dan tukar poin, Akun |

## 7. Skenario uji coba

### Uji batasan akses

Halaman yang bukan haknya harus tidak bisa dibuka. Coba ketik alamatnya langsung di browser:

| Login sebagai | Buka alamat | Hasil yang benar |
|---|---|---|
| Belum login | http://localhost:5173/admin | Diarahkan ke halaman login |
| Kasir | http://localhost:5173/admin | Dikembalikan ke `/kasir` |
| Staff operasional | http://localhost:5173/kasir | Dikembalikan ke `/staff/presensi` |
| Customer | http://localhost:5173/admin | Dikembalikan ke beranda `/` |
| Admin | http://localhost:5173/kasir | Dikembalikan ke `/admin` |

### Uji alur utama

1. **Customer** (`rizky`): pilih menu di `/menu`, masukkan ke keranjang, lalu pesan. Buka halaman status pesanannya.
2. **Kasir** (`andi.pratama`): di POS, buka tab **Pesanan Masuk**, proses pesanan dari Rizky sampai dibayar, lalu cetak struk dari menu Transaksi. Coba juga buat pesanan langsung di POS dengan mengisi No HP `081300000001` supaya poin Rizky bertambah.
3. **Customer** (`rizky`): buka `/poin`, cek poin bertambah, lalu coba tukar poin.
4. **Staff operasional** (`budi.santoso`): absen masuk di halaman Presensi, lalu coba Lapor Stok.
   - Jam masuk mengikuti jadwal shift: pagi 08.00, sore 15.00.
   - Denda keterlambatan Rp5.000 untuk setiap 15 menit (dibulatkan ke atas).
   - Kalau muncul "Hari ini jadwalmu libur", pakai akun karyawan lain.
5. **Admin** (`admin`): cek Dashboard (tekan **Perbarui** untuk melatih ulang prediksi), Laporan Transaksi, Rekap Presensi (absen Budi tadi harus muncul), dan Stok Bahan.

Absen bisa dicoba dari mana saja. Fitur "absen hanya dari WiFi kafe" sementara disembunyikan.

## 8. Kalau ada masalah

| Pesan / gejala | Penyebab dan solusi |
|---|---|
| `npm.ps1 cannot be loaded because running scripts is disabled` | PowerShell memblokir skrip. Jalankan sekali: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`, jawab `Y`, lalu ulangi perintahnya |
| `SASL: ... client password must be a string` | `DB_PASSWORD` di `backend\.env` belum diisi (langkah 3) |
| `password authentication failed for user "postgres"` | Password di `DB_PASSWORD` salah |
| `database "kosan_mantan_db" already exists` saat `db:setup` | Database sudah ada. Pakai `npm --prefix backend run db:reset` |
| `'python' is not recognized` atau malah membuka Microsoft Store | Python belum masuk PATH. Pasang ulang Python dengan mencentang *Add python.exe to PATH*, atau ganti `python` dengan `py` |
| Dashboard menampilkan "Service analitik tidak aktif" | Langkah 2 bagian analitik belum dijalankan. Selesaikan, lalu jalankan ulang `npm run dev` |
| `'concurrently' is not recognized` | Jalankan ulang `npm run install:all` dari folder utama |
| `EADDRINUSE` / port 3000 atau 5173 sudah dipakai | Masih ada `npm run dev` lain yang berjalan. Tutup terminal itu dulu |
| Setelah `git pull`, dashboard admin error | Ada perubahan tabel. Jalankan `npm --prefix backend run db:migrate` (data tidak terhapus), lalu jalankan ulang `npm run dev` |
| Setelah `git pull`, menu masih yang lama | Jalankan `npm --prefix backend run db:reset` |
| Data transaksi atau prediksi terlihat sudah lama | Jalankan `npm --prefix backend run db:reset` |

## 9. Kalau mau mengubah kode

Jangan push langsung ke `main`. Buat branch baru, push branch itu, lalu buka Pull Request di GitHub supaya bisa dicek bersama sebelum digabung:

```powershell
git checkout -b perbaikan/nama-perubahan
```

Penjelasan teknis lain (daftar endpoint, konfigurasi, pengujian) ada di [`README.md`](README.md).
