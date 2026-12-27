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

Setelah `.venv` terpasang, service ini juga ikut berjalan lewat `npm run dev` di folder utama, bersama backend dan frontend.

## Endpoint

| Metode | Path | Fungsi |
|---|---|---|
| `POST` | `/run` | Melatih ulang kedua model, mengevaluasi, lalu menyimpan prediksi, forecasting, kebutuhan bahan, dan evaluasi. Body opsional: `{"hari_ini": "YYYY-MM-DD", "hari_forecast": 30}`. `hari_ini` = hari pertama yang diprediksi; data dipakai sampai sehari sebelumnya. Respons memuat MAE, RMSE, MAPE, dan `mape_pembanding` tiap model |
| `GET` | `/metrics` | MAE, RMSE, dan MAPE dari run terakhir (untuk Bab Pengujian) |
| `GET` | `/health` | Cek service hidup |

Kode status `/run`: 200 berhasil; 409 bila pembaruan lain masih berjalan; 422 bila data kurang dari 70 hari; 503 bila database tidak bisa dihubungi.

Backend memanggil `POST /run` dengan dua cara:

- **Tombol "Perbarui"** di dashboard admin, lewat `POST /analitik/perbarui` di backend.
- **Otomatis tiap malam** pukul 00.30 WIB (node-cron), setelah kafe tutup (23.00 weekday / 00.00 weekend).

Pengaturannya di `backend/.env`:

- `ANALYTICS_URL`: alamat service, default `http://localhost:8000`.
- `ANALYTICS_CRON`: jadwal pembaruan otomatis, default `30 0 * * *`; isi `off` untuk mematikan.
- `ANALYTICS_TIMEOUT_MS`: batas waktu tunggu, default 120000.

## Cara kerja model

Data yang dipakai hanya transaksi yang sudah dibayar (status diproses, siap diambil, selesai), dikelompokkan per tanggal WIB. Definisi ini sama dengan dashboard dan laporan. Hari ini tidak ikut dipakai karena belum selesai: data dipakai sampai kemarin dan prediksi dimulai hari ini, sehingga jarak prediksi sama dengan saat evaluasi (hari pertama = 1 hari setelah data terakhir). Pembaruan otomatis malam berjalan setelah kafe tutup (22.00 WIB), jadi backend mengirim tanggal besok sebagai `hari_ini`: penjualan hari itu ikut dipakai dan prediksi dimulai besok.

Data transaksi asli kafe tidak boleh disebarluaskan, jadi database contoh diisi dari dataset publik **Coffee Shop Sales** (Maven Roasters, juga tersedia di Kaggle): 181 hari transaksi satu cabang, dipetakan ke menu Kosan Mantan. Cara impornya dijelaskan di [`backend/data/kaggle/README.md`](../backend/data/kaggle/README.md). Service ini tidak membedakan sumbernya; ia membaca tabel transaksi apa pun isinya.

### Prediksi menu (Regresi Linear)

Target: porsi terjual per menu per hari.

| Fitur | Keterangan |
|---|---|
| `lag_7` | Porsi menu itu 7 hari sebelumnya (hari yang sama minggu lalu) |
| `rata_8_14` | Rata-rata porsi hari ke-8 sampai ke-14 sebelum tanggal target |
| `rata_15_35` | Rata-rata porsi hari ke-15 sampai ke-35 sebelum tanggal target |
| `hari_1` … `hari_6` | Hari dalam minggu (one-hot, Senin sebagai pembanding) |
| `harga` | Harga menu |
| `akhir_pekan`, `gajian`, `event` | Penanda kalender dan event |

Semua fitur porsi memakai data minimal 7 hari sebelum tanggal target, dan ketiga jendelanya tidak tumpang tindih. Prediksi dibuat hari demi hari untuk 7 hari mulai `hari_ini`, lalu dijumlahkan per menu.

Koefisien ketiga fitur porsi dibatasi tidak negatif (`LinearRegression(positive=True)`; fitur lain tetap boleh bertanda apa saja). Tanpa batasan ini, fitur riwayat yang saling berkorelasi bisa mendapat koefisien negatif: pada data uji buatan, menu yang penjualan minggu lalunya naik dua kali lipat justru diprediksi turun dari 400 ke 224 porsi. Dengan batasan, prediksi selalu ikut naik (diuji di `test_prediksi_menu_tidak_turun_saat_penjualan_minggu_lalu_naik`), dan MAPE pada data Coffee Shop Sales hampir sama (13,02% tanpa batasan, 13,09% dengan batasan).

Semua menu ikut diprediksi, termasuk yang sedang tidak tersedia karena bahannya habis, agar bahan itu tetap muncul di daftar kebutuhan restok.

Karena yang ditampilkan adalah porsi 7 hari ke depan, galatnya diukur pada **total porsi 7 hari per menu**: hari uji dibagi per 7 hari, lalu total prediksi tiap menu dibandingkan dengan total aslinya.

### Forecasting penjualan (Random Forest)

Dua model `RandomForestRegressor` (300 pohon), satu untuk jumlah transaksi dan satu untuk pendapatan harian.

Random Forest hanya bisa menebak nilai di dalam rentang data latih, sehingga tidak bisa mengikuti penjualan yang terus naik. Karena itu model tidak menebak angka penjualan secara langsung, melainkan **rasio** penjualan hari itu terhadap rata-rata 28 hari sebelumnya. Hasil perkiraan = rasio × rata-rata 28 hari terakhir data. Perkiraan jadi berangkat dari level penjualan terbaru, bukan rata-rata seluruh data. Tren tidak diteruskan: selama 30 hari ke depan perkiraan tetap di sekitar level itu (lihat Batasan).

Pengaruh tiap pilihan desain pada data Coffee Shop Sales (forecasting transaksi / pendapatan, MAPE data uji):

| Varian | MAPE transaksi | MAPE pendapatan |
|---|---|---|
| Pembanding: rata-rata 28 hari terakhir data latih | 14,73% | 14,77% |
| Random Forest menebak angka penjualan langsung | 36,81% | 36,95% |
| Rasio terhadap rata-rata 28 hari, tanpa fitur `tanggal` | 11,59% | 12,64% |
| Rasio terhadap rata-rata 28 hari, dengan fitur `tanggal` (dipakai) | 9,97% | 11,21% |

Dua catatan untuk penulisan laporan:

- **Sebagian keunggulan atas pembanding datang dari fitur `tanggal`.** Fitur ini paling penting di model transaksi (importance ±0,58; `gajian` ±0,20, `hari` ±0,19, lainnya < 0,02). Dataset Coffee Shop Sales naik tajam setiap ganti bulan (rata-rata harian Januari–Juni ±140, 146, 171, 211, 265, 296), dan pergeseran tanggal saat impor membuat lonjakan itu jatuh di tanggal yang sama tiap bulan. Model mempelajari pola dataset ini, bukan pola gajian yang umum. Fitur `gajian` tetap ada untuk efek gajian.
- **Pilihan desain rasio dibuat dengan melihat data uji yang sama** dengan angka yang dilaporkan. Untuk pengujian yang lebih ketat, pilih desain pada jendela validasi terpisah (misalnya 20% sebelum data uji), lalu laporkan data uji sekali saja.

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

Data 180 hari (hari ke-181 adalah hari ini dan tidak dipakai). Sebagai pembanding dipakai metode paling sederhana, dihitung di kode dan dikirim sebagai `mape_pembanding`:

- Forecasting: setiap hari uji ditebak sama dengan rata-rata 28 hari terakhir data latih.
- Prediksi menu: total 7 hari tiap menu ditebak = 7 × rata-rata porsi 28 hari sebelum blok 7 hari itu dimulai (informasi yang sama dengan yang dipakai model).

| Model | Data uji | MAE | RMSE | MAPE | MAPE pembanding |
|---|---|---|---|---|---|
| Prediksi menu (Regresi Linear) | 28 hari, total 7 hari per menu | 28,97 porsi | 36,07 porsi | 13,09% | 15,03% |
| Forecasting transaksi (Random Forest) | 36 hari | 27,00 transaksi | 32,37 transaksi | 9,97% | 14,73% |
| Forecasting pendapatan (Random Forest) | 36 hari | Rp1.373.282 | Rp1.666.024 | 11,21% | 14,77% |

Angka di atas dari `db:reset` tanggal 27 Desember 2026, dengan 12 menu yang mengikuti website asli kafe. Karena tanggal data digeser mengikuti hari reset, fitur kalender ikut bergeser dan MAPE forecasting bisa sedikit berbeda (±8–12% pada percobaan beberapa tanggal). Angka pembanding tidak berubah. Ambil angka terbaru dari `GET /metrics` atau kartu Evaluasi Model di dashboard.

## Pengujian

```bash
.venv\Scripts\python -m pytest
```

Tes memakai data buatan dengan pola yang diketahui (akhir pekan, gajian, event, tren naik). Tes `tests/test_database.py` menyimpan dan membaca dari database tes backend (`<DB_NAME>_test`). Jalankan `npm test` di folder utama lebih dulu agar database itu ada; bila belum ada, tes ini dilewati.

## Batasan

- **Data uji bukan data asli kafe.** Model diuji dengan dataset publik Coffee Shop Sales (kedai kopi fiktif di New York, Januari–Juni 2023). Produknya dipetakan ke 12 menu Kosan Mantan, harganya diganti harga menu Kosan Mantan, dan tanggalnya digeser. Hasil evaluasi menunjukkan kemampuan model pada pola penjualan kedai kopi, belum pada data Kosan Mantan sendiri. Setelah aplikasi dipakai dan transaksi asli terkumpul minimal 10 minggu, tombol Perbarui akan melatih dan menguji ulang model dengan data itu.
- **Dataset tidak memuat event, gajian, atau metode pembayaran.** Hari event contoh di seeder tidak punya pengaruh nyata di data ini, jadi model belajar bahwa pengaruh event kecil. Kasir, pelanggan, jenis pesanan, dan metode pembayaran diisi acak.
- **Data contoh berhenti di hari `db:reset`.** Model memakai data sampai hari terakhir yang ada transaksinya, jadi hari-hari kosong setelahnya tidak ikut dilatih. Namun prediksi tetap dimulai dari `hari_ini`, sehingga makin lama jaraknya dari data terakhir. Jalankan `npm --prefix backend run db:reset` lagi sebelum demo.
- **Hari tutup dihitung penjualan 0.** Hari tanpa transaksi di tengah data dianggap 0, jadi libur panjang (misalnya Lebaran) menurunkan rata-rata 28 hari dan membuat perkiraan beberapa minggu berikutnya terlalu rendah. Dalam simulasi reviewer, tutup 3 hari menurunkan perkiraan transaksi ±10% dan total menu 7 hari ±22%.
- **Minimal 70 hari data.** 35 hari pertama habis untuk fitur riwayat porsi menu; sisanya dibagi 80/20 dengan minimal 7 hari uji.
- **Tren tidak diteruskan.** Forecasting berangkat dari rata-rata 28 hari terakhir dan tetap di level itu. Pada penjualan yang terus naik (atau turun), perkiraan makin meleset untuk tanggal yang makin jauh.
- **Fitur `tanggal` mempelajari pola dataset contoh** (lihat tabel varian di atas). Pada data asli kafe, bandingkan lagi hasil dengan dan tanpa fitur ini.
- **Menu baru diprediksi terlalu rendah** selama ±5 minggu pertama, karena riwayatnya masih nol. Fitur `harga` juga tidak menggambarkan pengaruh perubahan harga: di data contoh harga setiap menu tetap, jadi koefisiennya hanya membedakan antar menu.
- **Angka bisa berbeda sedikit antar versi pustaka** (angka di dokumen ini memakai scikit-learn 1.10.0). Catat versi pustaka saat mengambil angka untuk laporan.
- **Satu proses saja.** Penanda "sedang diperbarui" hanya berlaku dalam satu proses; jalankan uvicorn tanpa `--workers` lebih dari 1.
- **Event baru berpengaruh setelah ada contohnya.** Pengaruh event dipelajari dari event yang sudah lewat; jenis event belum dibedakan.
