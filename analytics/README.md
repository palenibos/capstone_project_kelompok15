# Service Analitik Kosan Mantan Coffee

Service Python terpisah (FastAPI + pandas + scikit-learn) untuk:

1. **Prediksi menu berpotensi laku** (rumusan masalah 1, *Regresi Linear*): perkiraan porsi tiap menu untuk 7 hari ke depan. Disimpan ke tabel `prediksi_menu`.
2. **Forecasting penjualan** (rumusan masalah 2, *Random Forest*): perkiraan jumlah transaksi dan pendapatan harian 30 hari ke depan. Disimpan ke `hasil_forecasting`, beserta perkiraan kebutuhan bahan baku (`forecast_bahan` = perkiraan porsi per menu × resep).
3. **Evaluasi model**: MAE, RMSE, dan MAPE pada data uji, disimpan ke `evaluasi_model` dan tampil di dashboard.

Service membaca dan menulis langsung ke database PostgreSQL yang sama dengan backend. Koneksinya dibaca dari `backend/.env`, jadi tidak perlu diisi dua kali.

## Menjalankan

Butuh Python 3.10 atau lebih baru. Database sudah dibuat lewat `npm run db:setup` di folder utama (tabel `evaluasi_model` ditambahkan oleh migration backend).

Windows (PowerShell), dari folder `analytics`:

```bash
python -m venv .venv
```

```bash
.venv\Scripts\pip install -r requirements-dev.txt
```

```bash
.venv\Scripts\uvicorn app.main:app --port 8000
```

Linux/macOS: ganti `.venv\Scripts\` dengan `.venv/bin/`.

Service berjalan di http://localhost:8000 dan dokumentasi interaktifnya ada di http://localhost:8000/docs.

## Endpoint

| Metode | Path | Fungsi |
|---|---|---|
| `POST` | `/run` | Melatih ulang kedua model, mengevaluasi, lalu menyimpan prediksi, forecasting, kebutuhan bahan, dan evaluasi. Body opsional: `{"hari_ini": "YYYY-MM-DD", "hari_forecast": 30}` |
| `GET` | `/metrics` | MAE, RMSE, dan MAPE dari run terakhir (untuk Bab Pengujian) |
| `GET` | `/health` | Cek service hidup |

Kode status `/run`: 200 berhasil; 409 bila pembaruan lain masih berjalan; 422 bila data kurang dari 70 hari; 503 bila database tidak bisa dihubungi.

Backend memanggil `POST /run` dengan dua cara:

- **Tombol "Perbarui"** di dashboard admin, lewat `POST /analitik/perbarui` di backend.
- **Otomatis tiap malam** pukul 23.30 WIB (node-cron), setelah kafe tutup.

Pengaturannya di `backend/.env`:

- `ANALYTICS_URL`: alamat service, default `http://localhost:8000`.
- `ANALYTICS_CRON`: jadwal pembaruan otomatis, default `30 23 * * *`; isi `off` untuk mematikan.
- `ANALYTICS_TIMEOUT_MS`: batas waktu tunggu, default 120000.

## Cara kerja model

Data yang dipakai hanya transaksi yang sudah dibayar (status diproses, siap diambil, selesai), dikelompokkan per tanggal WIB. Definisi ini sama dengan dashboard dan laporan. Hari ini tidak ikut dipakai karena belum selesai; data dipakai sampai kemarin.

Data transaksi asli kafe tidak boleh disebarluaskan, jadi database contoh diisi dari dataset publik **Coffee Shop Sales** (Maven Roasters, juga tersedia di Kaggle): 181 hari transaksi satu cabang, dipetakan ke menu Kosan Mantan. Cara impornya dijelaskan di [`backend/data/kaggle/README.md`](../backend/data/kaggle/README.md). Service ini tidak membedakan sumbernya; ia membaca tabel transaksi apa pun isinya.

### Prediksi menu (Regresi Linear)

Target: porsi terjual per menu per hari.

| Fitur | Keterangan |
|---|---|
| `lag_7`, `lag_14` | Porsi menu itu 7 dan 14 hari sebelumnya (lag mingguan) |
| `rata_7`, `rata_28` | Rata-rata bergerak 7 dan 28 hari, dihitung sampai 7 hari sebelum tanggal target |
| `hari_1` … `hari_6` | Hari dalam minggu (one-hot, Senin sebagai pembanding) |
| `harga` | Harga menu |
| `akhir_pekan`, `gajian`, `event` | Penanda kalender dan event |

Semua fitur porsi memakai data minimal 7 hari sebelum tanggal target. Prediksi dibuat hari demi hari untuk besok sampai 7 hari ke depan, lalu dijumlahkan per menu.

Karena yang ditampilkan adalah porsi 7 hari ke depan, galatnya diukur pada **total porsi 7 hari per menu**: hari uji dibagi per 7 hari, lalu total prediksi tiap menu dibandingkan dengan total aslinya.

### Forecasting penjualan (Random Forest)

Dua model `RandomForestRegressor` (300 pohon), satu untuk jumlah transaksi dan satu untuk pendapatan harian.

Random Forest hanya bisa menebak nilai di dalam rentang data latih, sehingga tidak bisa mengikuti penjualan yang terus naik. Karena itu model tidak menebak angka penjualan secara langsung, melainkan **rasio** penjualan hari itu terhadap rata-rata 28 hari sebelumnya. Hasil perkiraan = rasio × rata-rata 28 hari terakhir data. Pada data Coffee Shop Sales yang naik dari ±110 ke ±231 transaksi per hari, cara ini menurunkan MAPE dari ±39% (menebak angka langsung) menjadi ±8%.

| Fitur | Keterangan |
|---|---|
| `hari`, `akhir_pekan` | Hari dalam minggu dan penanda Sabtu/Minggu |
| `tanggal`, `gajian` | Tanggal dalam bulan; masa gajian = tanggal 25–27 (gaji swasta) dan 1–3 (gaji PNS) |
| `event` | 1 bila ada penanda event di tanggal itu (menu Penanda Event di halaman admin) |

### Kebutuhan bahan baku

Porsi per menu per hari = perkiraan transaksi hari itu × (prediksi porsi 7 hari menu tersebut ÷ perkiraan transaksi 7 hari yang sama). Hasilnya dikali resep tiap menu. Dengan cara ini, jumlah porsi 7 hari pertama sama dengan hasil prediksi menu.

### Evaluasi

Data dibagi berdasarkan waktu: 80% hari awal untuk melatih, 20% hari terakhir untuk menguji (data tidak diacak). Model dilatih pada data latih, diukur dengan MAE, RMSE, dan MAPE pada data uji, lalu dilatih ulang dengan seluruh data untuk membuat prediksi ke depan. Hari dengan nilai aktual 0 dilewati saat menghitung MAPE.

Pengujian forecasting meniru pemakaian sebenarnya: seluruh hari uji ditebak sekaligus dari rata-rata 28 hari terakhir data latih, tanpa melihat data uji.

### Hasil pada data Coffee Shop Sales

Data 180 hari (hari ke-181 adalah hari ini dan tidak dipakai). Sebagai pembanding dipakai metode paling sederhana: menebak setiap hari sama dengan rata-rata 28 hari terakhir data latih.

| Model | Data uji | MAE | RMSE | MAPE | MAPE pembanding |
|---|---|---|---|---|---|
| Prediksi menu (Regresi Linear) | 28 hari, total 7 hari per menu | 31,17 porsi | 43,19 porsi | 10,40% | 12,59% |
| Forecasting transaksi (Random Forest) | 36 hari | 18,46 transaksi | 22,31 transaksi | 8,48% | 14,33% |
| Forecasting pendapatan (Random Forest) | 36 hari | Rp741.415 | Rp909.574 | 8,13% | 14,28% |

Angka di atas dari `db:reset` tanggal 5 Desember 2026. Karena tanggal data digeser mengikuti hari reset, fitur kalender ikut bergeser dan MAPE forecasting bisa sedikit berbeda (±7–11% pada percobaan beberapa tanggal). Angka pembanding tidak berubah. Ambil angka terbaru dari `GET /metrics` atau kartu Evaluasi Model di dashboard.

## Pengujian

```bash
.venv\Scripts\python -m pytest
```

Tes memakai data buatan dengan pola yang diketahui (akhir pekan, gajian, event, tren naik). Tes `tests/test_database.py` menyimpan dan membaca dari database tes backend (`<DB_NAME>_test`). Jalankan `npm test` di folder utama lebih dulu agar database itu ada; bila belum ada, tes ini dilewati.

## Batasan

- **Data uji bukan data asli kafe.** Model diuji dengan dataset publik Coffee Shop Sales (kedai kopi fiktif di New York, Januari–Juni 2023). Produknya dipetakan ke 8 menu Kosan Mantan, harganya diganti harga menu Kosan Mantan, dan tanggalnya digeser. Hasil evaluasi menunjukkan kemampuan model pada pola penjualan kedai kopi, belum pada data Kosan Mantan sendiri. Setelah aplikasi dipakai dan transaksi asli terkumpul minimal 10 minggu, tombol Perbarui akan melatih dan menguji ulang model dengan data itu.
- **Dataset tidak memuat event, gajian, atau metode pembayaran.** Hari event contoh di seeder tidak punya pengaruh nyata di data ini, jadi model belajar bahwa pengaruh event kecil. Kasir, pelanggan, jenis pesanan, dan metode pembayaran diisi acak.
- **Data contoh berhenti di hari `db:reset`.** Bila beberapa hari berlalu tanpa transaksi baru, hari-hari kosong itu ikut dilatih dan perkiraan turun. Jalankan `npm --prefix backend run db:reset` lagi sebelum demo.
- **Minimal 70 hari data.** 34 hari pertama habis untuk fitur lag dan rata-rata 28 hari; sisanya dibagi 80/20 dengan minimal 7 hari uji.
- **Tren diperkirakan tetap.** Forecasting membawa kecepatan naik/turun yang terlihat di data latih (lewat rasio terhadap rata-rata 28 hari), tetapi tidak bisa menebak titik balik, misalnya penjualan yang tiba-tiba berhenti naik.
- **Event baru berpengaruh setelah ada contohnya.** Pengaruh event dipelajari dari event yang sudah lewat; jenis event belum dibedakan.
