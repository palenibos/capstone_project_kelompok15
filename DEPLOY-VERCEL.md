# Deploy ke Vercel

Panduan meng-online-kan SIM Operasional Kosan Mantan Coffee secara **gratis** dengan Vercel (paket Hobby) dan database Neon (paket Free). Perintah ditulis untuk **Windows PowerShell**. Jalankan satu per satu.

Hasil akhirnya: tiga project Vercel dari satu repo, ditambah satu database online.

| Project Vercel | Root Directory | Framework | Isi |
|---|---|---|---|
| `kosanmantan-analitik` | `analytics` | FastAPI | Prediksi menu dan forecasting (Python) |
| `kosanmantan-api` | `backend` | Express | REST API, jadwal pembaruan model tiap malam |
| `kosanmantan` | `frontend` | Vite | Website yang dibuka pengguna |

Nama project boleh lain. Kalau nama sudah dipakai orang, Vercel menambahkan akhiran, jadi **selalu salin alamat asli** dari halaman project (bagian *Domains*).

## 0. Sebelum mulai

- Kode untuk Vercel harus sudah ada di branch `main`, karena Vercel men-deploy dari `main`.
- Punya akun Vercel. Daftar di vercel.com dengan **Continue with GitHub** memakai akun pemilik repo.

## 1. Siapkan tiga kunci rahasia

Jalankan perintah ini **tiga kali** di PowerShell. Tiap kali muncul satu teks acak 40 karakter:

```powershell
-join ((48..57)+(65..90)+(97..122) | Get-Random -Count 40 | ForEach-Object {[char]$_})
```

Simpan sementara di Notepad sebagai:

- `JWT_SECRET` → untuk token login
- `ANALYTICS_TOKEN` → kunci antara backend dan service analitik
- `CRON_SECRET` → kunci jadwal pembaruan model tiap malam

Jangan simpan kunci-kunci ini di repo.

## 2. Buat database Neon

1. Di dashboard Vercel, buka tab **Storage**, lalu **Create Database**.
2. Pilih **Neon** (Serverless Postgres), lalu **Continue**.
3. Region: **Singapore** (paling dekat dengan Indonesia). Paket: **Free**. Beri nama, misalnya `kosanmantan-db`, lalu buat.
4. Buka database tersebut dan cari nilai **`DATABASE_URL`**. Biasanya ada di bagian *Quickstart* atau *.env.local*; klik *Show secret* bila disembunyikan. Bentuknya:
   `postgresql://neondb_owner:...@ep-xxxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require...`
5. Salin ke Notepad bersama tiga kunci tadi.

## 3. Isi database dari laptop

Langkah ini membuat tabel serta mengisi akun, menu, stok, transaksi 181 hari, presensi, dan jadwal shift ke database Neon:

```powershell
cd C:\capstone\capstone_project_kelompok15
```

```powershell
git checkout main
```

```powershell
git pull
```

```powershell
npm --prefix backend install
```

Tempel `DATABASE_URL` di antara tanda kutip satu:

```powershell
$env:DATABASE_URL='postgresql://...'
```

```powershell
npm --prefix backend run db:online:siapkan
```

Baris pertama keluarannya harus `Database tujuan: ep-....neon.tech`. Kalau yang muncul `127.0.0.1`, berarti `DATABASE_URL` belum terisi. Prosesnya sekitar satu sampai dua menit. Perintah ini aman diulang karena data yang sudah ada tidak akan diisi dua kali.

Setelah selesai, hapus alamat itu dari terminal supaya `npm run dev` di laptop kembali memakai database lokal:

```powershell
Remove-Item Env:DATABASE_URL
```

## 4. Deploy service analitik

1. Di Vercel, klik **Add New… → Project**, lalu **Import** repo `capstone_project_kelompok15`. Kalau repo tidak muncul, klik *Adjust GitHub App Permissions* dan beri akses ke repo ini.
2. Atur:
   - **Project Name:** `kosanmantan-analitik`
   - **Root Directory:** klik *Edit*, pilih `analytics`
   - **Framework Preset:** FastAPI (biasanya terpilih otomatis)
3. Buka **Environment Variables** dan tambahkan:

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | alamat dari langkah 2 |
   | `ANALYTICS_TOKEN` | kunci dari langkah 1 |
   | `VERCEL_SUPPORT_LARGE_FUNCTIONS` | `1` |

   `VERCEL_SUPPORT_LARGE_FUNCTIONS` diperlukan karena paket Python (pandas, scikit-learn) lebih besar dari batas standar Vercel.
4. Klik **Deploy** dan tunggu selesai.
5. Salin alamat project, misalnya `https://kosanmantan-analitik.vercel.app`. Buka `alamat/health` di browser. Hasilnya harus `{"status":"ok", ...}`.

## 5. Deploy backend

1. **Add New… → Project**, import repo yang sama lagi.
2. Atur:
   - **Project Name:** `kosanmantan-api`
   - **Root Directory:** `backend`
   - **Framework Preset:** Express (biasanya otomatis)
3. Environment Variables:

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | alamat dari langkah 2 |
   | `JWT_SECRET` | kunci dari langkah 1 |
   | `ANALYTICS_URL` | alamat service analitik dari langkah 4, tanpa garis miring di akhir |
   | `ANALYTICS_TOKEN` | kunci yang **sama persis** dengan di langkah 4 |
   | `CRON_SECRET` | kunci dari langkah 1 |
   | `TRUST_PROXY` | `1` |

4. **Deploy**. Salin alamatnya, misalnya `https://kosanmantan-api.vercel.app`. Buka `alamat/menu`. Hasilnya harus daftar menu dalam format JSON.

## 6. Deploy frontend

1. **Add New… → Project**, import repo yang sama lagi.
2. Atur:
   - **Project Name:** `kosanmantan`
   - **Root Directory:** `frontend`
   - **Framework Preset:** Vite (biasanya otomatis)
3. Environment Variables:

   | Name | Value |
   |---|---|
   | `VITE_API_URL` | alamat backend dari langkah 5, tanpa garis miring di akhir |

4. **Deploy**. Alamat project ini, misalnya `https://kosanmantan.vercel.app`, adalah alamat website yang dibagikan ke pengguna.

## 7. Uji hasilnya

1. Buka alamat frontend dan login sebagai `admin` / `password123`. Daftar akun lain ada di [`PANDUAN-UJI-COBA.md`](PANDUAN-UJI-COBA.md).
2. Di Dashboard, tekan **Perbarui** sekali untuk melatih prediksi pertama kali.
3. Buka beberapa halaman lalu tekan **F5**. Halaman harus tetap tampil, tidak berubah menjadi 404.
4. Cek jadwal malam: di project `kosanmantan-api`, buka **Settings → Cron Jobs**. Harus ada `/jadwal/analitik-malam`. Tombol **Run** di sana bisa dipakai untuk mencobanya sekarang.

Setelah ini, setiap kali ada perubahan yang digabung ke `main`, ketiga project otomatis di-deploy ulang.

## Memperbarui aplikasi yang sudah online

Deploy ulang otomatis hanya memperbarui kode, bukan database. Kalau perubahannya memuat berkas baru di `backend/migrations`, ambil `main` terbaru di laptop dengan `git pull`, lalu jalankan ini. Data yang sudah ada tidak terhapus:

```powershell
$env:DATABASE_URL='postgresql://...'
```

```powershell
npm --prefix backend run db:online:siapkan
```

```powershell
Remove-Item Env:DATABASE_URL
```

Kalau yang berubah data contohnya, misalnya daftar menu, pakai `db:online:ulang` seperti di bagian berikut.

## Menyegarkan data sebelum demo

Riwayat transaksi contoh berakhir di hari langkah 3 dijalankan. Untuk mengulang data sampai hari ini, gunakan perintah ini. **Semua data di database online akan dihapus**, termasuk pesanan atau presensi yang dibuat saat uji coba:

```powershell
$env:DATABASE_URL='postgresql://...'
```

```powershell
npm --prefix backend run db:online:ulang
```

```powershell
Remove-Item Env:DATABASE_URL
```

Lalu tekan **Perbarui** di Dashboard.

## Keamanan

- Selama online, **siapa pun yang tahu alamatnya bisa login dengan akun contoh** (`password123`), termasuk admin. Biarkan seperti itu bila dosen perlu mencoba. Setelah demo selesai, ganti password akun internal lewat menu **Kelola Pengguna**, atau hapus project di Vercel.
- Kalau salah satu kunci bocor, ganti nilainya di **Settings → Environment Variables**, lalu lakukan **Redeploy**.

## Batasan paket gratis

- **Jadwal malam:** Cron Job di paket Hobby berjalan sekali sehari, dengan waktu yang bisa meleset dalam rentang satu jam, yaitu antara 00.00 dan 00.59 WIB. Saat itu kafe sudah tutup dan tanggal sudah berganti, jadi penjualan hari sebelumnya ikut dipakai secara lengkap. Jadwalnya diatur di `backend/vercel.json` dalam waktu UTC (17.30 UTC = 00.30 WIB).
- **Jeda awal:** service analitik dan database Neon "tidur" setelah tidak dipakai. Permintaan pertama sesudahnya bisa lebih lambat beberapa detik.

## Kalau ada masalah

| Gejala | Penyebab dan solusi |
|---|---|
| Build analitik gagal: *exceeds the maximum function size* | `VERCEL_SUPPORT_LARGE_FUNCTIONS=1` belum diisi di project analitik. Tambahkan, lalu Redeploy |
| Website tidak bisa login, muncul *Network Error* | `VITE_API_URL` kosong atau salah. Perbaiki di project frontend, lalu **Redeploy**, karena nilai ini dibaca saat build |
| Dashboard: "Service analitik tidak aktif" | `ANALYTICS_URL` di backend salah. Cek alamatnya bisa membuka `/health` |
| Dashboard: "ANALYTICS_TOKEN di backend dan di service analitik tidak sama" | Samakan `ANALYTICS_TOKEN` di kedua project, lalu Redeploy keduanya |
| Backend error 500, atau `/menu` kosong atau error | Langkah 3 belum dijalankan, atau `DATABASE_URL` di backend berbeda dengan yang dipakai di langkah 3 |
| `db:online:siapkan`: "DATABASE_URL belum diisi" | Perintah `$env:DATABASE_URL=...` belum dijalankan di **terminal yang sama** |
| `db:online:siapkan`: `ETIMEDOUT` / `ECONNREFUSED` | Jaringan (mis. WiFi kampus) memblokir koneksi database. Coba pakai hotspot HP |
| Setelah pembaruan, dashboard error padahal halaman lain normal | Migrasi baru belum dijalankan di database online. Lihat *Memperbarui aplikasi yang sudah online* |
| Halaman 404 saat di-refresh | Root Directory project frontend bukan `frontend` |

Setiap kali mengubah Environment Variables, perubahannya baru berlaku setelah **Redeploy** (tab **Deployments** → titik tiga pada deployment terbaru → **Redeploy**).
