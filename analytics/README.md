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

Kode status `/run`: 200 berhasil; 409 bila pembaruan lain masih berjalan; 422 bila data kurang dari 56 hari; 503 bila database tidak bisa dihubungi.

Backend memanggil `POST /run` dengan dua cara:

- **Tombol "Perbarui"** di dashboard admin, lewat `POST /analitik/perbarui` di backend.
- **Otomatis tiap malam** pukul 23.30 WIB (node-cron), setelah kafe tutup.

Pengaturannya di `backend/.env`:

- `ANALYTICS_URL`: alamat service, default `http://localhost:8000`.
- `ANALYTICS_CRON`: jadwal pembaruan otomatis, default `30 23 * * *`; isi `off` untuk mematikan.
- `ANALYTICS_TIMEOUT_MS`: batas waktu tunggu, default 120000.

## Cara kerja model

Data yang dipakai hanya transaksi yang sudah dibayar (status diproses, siap diambil, selesai), dikelompokkan per tanggal WIB. Definisi ini sama dengan dashboard dan laporan. Hari ini tidak ikut dipakai karena belum selesai; data dipakai sampai kemarin.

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

### Forecasting penjualan (Random Forest)

Dua model `RandomForestRegressor` (300 pohon), satu untuk jumlah transaksi dan satu untuk pendapatan harian.

| Fitur | Keterangan |
|---|---|
| `hari`, `akhir_pekan` | Hari dalam minggu dan penanda Sabtu/Minggu |
| `tanggal`, `gajian` | Tanggal dalam bulan; masa gajian = tanggal 25–27 (gaji swasta) dan 1–3 (gaji PNS) |
| `event` | 1 bila ada penanda event di tanggal itu (menu Penanda Event di halaman admin) |

### Kebutuhan bahan baku

Porsi per menu per hari = perkiraan transaksi hari itu × (prediksi porsi 7 hari menu tersebut ÷ perkiraan transaksi 7 hari yang sama). Hasilnya dikali resep tiap menu. Dengan cara ini, jumlah porsi 7 hari pertama sama dengan hasil prediksi menu.

### Evaluasi

Data dibagi berdasarkan waktu: 80% hari awal untuk melatih, 20% hari terakhir untuk menguji (data tidak diacak). Model dilatih pada data latih, diukur dengan MAE, RMSE, dan MAPE pada data uji, lalu dilatih ulang dengan seluruh data untuk membuat prediksi ke depan. Hari dengan nilai aktual 0 dilewati saat menghitung MAPE.

## Pengujian

```bash
.venv\Scripts\python -m pytest
```

Tes memakai data buatan dengan pola yang diketahui (akhir pekan, gajian, event). Tes `tests/test_database.py` menyimpan dan membaca dari database tes backend (`<DB_NAME>_test`). Jalankan `npm test` di folder utama lebih dulu agar database itu ada; bila belum ada, tes ini dilewati.

## Batasan

- **Data masih data dummy.** Belum ada data transaksi asli, jadi model dilatih dengan data contoh dari seeder backend (`backend/helpers/generateTransaksi.js`), yaitu 90 hari terakhir. Data contoh sengaja dibuat dengan pola akhir pekan (×1,25), hari event (×1,4), dan masa gajian (×1,15). Karena polanya dibuat sendiri, nilai MAE/RMSE/MAPE pada data dummy belum menggambarkan kinerja model pada data asli kafe. Setelah data asli terkumpul minimal 8 minggu, jalankan ulang model untuk evaluasi yang sebenarnya.
- **Minimal 56 hari data.** 34 hari pertama habis untuk fitur lag dan rata-rata 28 hari; sisanya dibagi 80/20.
- **Random Forest tidak bisa memperkirakan tren** naik atau turun di luar rentang data latih. Fitur yang dipakai hanya kalender dan event, tanpa tren jangka panjang.
- **Event baru berpengaruh setelah ada contohnya.** Pengaruh event dipelajari dari event yang sudah lewat; jenis event belum dibedakan.
