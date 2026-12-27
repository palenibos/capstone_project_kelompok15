# Data transaksi dari dataset publik

Data transaksi asli Kosan Mantan Coffee tidak boleh disebarluaskan. Karena itu, riwayat transaksi di database contoh diisi dari dataset publik **Coffee Shop Sales** (kedai kopi fiktif Maven Roasters di New York), yang juga tersedia di Kaggle.

- Sumber asli: Maven Analytics Data Playground, https://mavenanalytics.io/data-playground/coffee-shop-sales (lisensi: Public Domain)
- Isi asli: 149.116 baris transaksi dari 3 cabang, 1 Januari – 30 Juni 2023 (181 hari)
- File di folder ini: `coffee-shop-sales-hells-kitchen.csv`, yaitu baris cabang **Hell's Kitchen** saja (50.735 baris) dengan kolom asli tanpa perubahan. Satu cabang dipakai agar volume penjualannya sebanding dengan satu kedai.

## Cara data diimpor

Seeder `20261123100004-transaksi-seed.js` membaca file ini lewat `helpers/imporKaggle.js` saat `npm run db:setup` atau `db:reset`:

1. **Menu.** `product_type` dipetakan ke menu Kosan Mantan sesuai `pemetaan-menu.json`. Sebagian menu tidak punya padanan langsung di dataset, jadi memakai pola penjualan produk lain sebagai pengganti: Jiwa Mantan Pisang (teh herbal), Mariposa (teh hijau), Caramel Macchiato Velvet (teh chai), serta Tahu Aci, Tahu Bakso, dan Churros (scone, biscotti, pastry). Teh hitam, sirup tambahan, dan produk ritel (biji kopi, teh kemasan, cokelat kemasan, merchandise) tidak diimpor.
2. **Satu pesanan.** Baris dengan tanggal dan jam yang sama digabung menjadi satu transaksi berisi beberapa item.
3. **Harga.** Memakai harga menu Kosan Mantan (rupiah), bukan harga dolar dari dataset. Jumlah porsi (`transaction_qty`) tetap.
4. **Tanggal.** Digeser agar hari terakhir dataset (30 Juni 2023) jatuh pada hari ini, sehingga data selalu berakhir di hari `db:reset` dijalankan. Urutan hari tetap, tetapi hari dalam minggu dan tanggal dalam bulan ikut bergeser.
5. **Jam.** Ditambah 1,5 jam (06.30–20.59 menjadi 08.00–22.29) agar sesuai jam buka kafe. Untuk hari ini, transaksi setelah jam sekarang tidak diimpor.
6. **Data pelengkap.** Dataset tidak memuat kasir, pelanggan, jenis pesanan, atau metode pembayaran. Bagian ini diisi acak dengan seed tetap, dengan proporsi yang sama seperti data contoh (`helpers/generateTransaksi.js`).

Hasilnya sekitar 37 ribu transaksi selama 181 hari, rata-rata 205 transaksi per hari, naik dari sekitar 140 per hari (bulan pertama) ke 296 per hari (bulan terakhir).

Untuk memakai data buatan (tanpa dataset), isi `SUMBER_TRANSAKSI=dummy` di `backend/.env`. Tes backend selalu memakai data buatan.
