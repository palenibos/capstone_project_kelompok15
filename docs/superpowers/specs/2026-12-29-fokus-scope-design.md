# Rancangan: Memfokuskan scope ke POS, inventory, dan forecasting

Tanggal: 29 Desember 2026 · Branch: `fitur/fokus-scope` · Status: menunggu persetujuan

## 1. Alasan

Dosen penguji menilai scope produk terlalu luas dan meminta difokuskan. Produk dipusatkan pada tiga hal yang saling menyambung:

```
Kasir menjual (POS) -> stok berkurang otomatis lewat resep (inventory)
        |                                ^
        v                                |
Riwayat penjualan -> prediksi dan forecasting -> kebutuhan bahan 7 hari -> restok
```

## 2. Sasaran

- Setiap layar, API, dan tabel yang tersisa melayani salah satu dari tiga fokus, atau login dan pengelolaan akun.
- Aplikasi, database, dan ERD di laporan isinya sama.
- Data penjualan, stok, dan hasil forecasting yang sudah ada tidak hilang.

**Bukan sasaran:** menambah fitur baru, termasuk halaman Menu & Resep (diputuskan tidak ditambah); mengganti desain tampilan; mengubah judul laporan capstone.

**Dianggap gagal walau jalan:** fitur lama hanya disembunyikan; total penjualan lama berubah; database online harus dikosongkan untuk memperbarui.

## 3. Pendekatan yang dipertimbangkan

| Pendekatan | Untung | Rugi |
|---|---|---|
| **A. Hapus kode dan tabel** (dipakai) | Aplikasi, database, dan ERD sama persis | Data contoh customer, poin, presensi, dan event ikut hilang |
| B. Hapus kode saja, tabel dibiarkan | Risiko kecil | Database masih berisi tabel fitur lama, sehingga alasan perubahan ini tidak terpenuhi |
| C. Pindah ke repo baru | Riwayat bersih | Riwayat kerja kelompok hilang, Vercel diatur ulang dari awal |

Versi lengkap sebelum perubahan diberi tag Git `versi-lengkap`, jadi bisa dibuka lagi kapan saja.

## 4. Yang keluar

| Fitur | Diputuskan oleh |
|---|---|
| Presensi, denda, jadwal shift, absen WiFi | Pengguna, dari fokus yang diminta |
| Poin, voucher, reward | Pengguna, dari fokus yang diminta |
| Website customer: beranda, menu, keranjang, pesanan online, daftar akun, role customer | Pengguna |
| Penanda event | Pengguna |

## 5. Isi aplikasi setelahnya

Alamat utama langsung membuka halaman login. Alamat halaman customer yang lama diarahkan ke login. Ada 3 role:

| Role | Menu |
|---|---|
| Admin | Dashboard, Laporan Transaksi, Stok Bahan, Forecasting, Kelola Pengguna |
| Kasir | POS, Transaksi |
| Staff operasional | Lapor Stok |

- **Dashboard:** pendapatan, jumlah transaksi, dan rata-rata per transaksi hari itu; jumlah bahan yang perlu direstok (menggantikan kartu Karyawan Terlambat); peringatan stok minimum; penjualan 7 hari; 5 menu terlaris.
- **Forecasting (halaman tersendiri, isinya dipindah dari Dashboard):** grafik perkiraan penjualan 30 hari, prediksi menu 7 hari, kebutuhan bahan 7 hari, evaluasi model, dan tombol Perbarui.
- **Kelola Pengguna:** disatukan dengan Hak Akses. Dua tab: *Daftar Pengguna* (tambah, ubah, ubah role dengan konfirmasi, nonaktifkan) dan *Riwayat Perubahan Role*. Aturan "minimal satu admin aktif" tetap. Isian jam masuk kerja dihapus karena hanya dipakai presensi. Alamat lama `/admin/hak-akses` diarahkan ke halaman ini.
- **POS:** pilih menu, dine in atau take away, catatan, bayar tunai/QRIS/debit, struk. Tanpa nomor HP customer, voucher, dan panel pesanan masuk.
- **Transaksi kasir, struk, dan laporan:** tanpa kolom sumber, customer, voucher, dan poin.
- **Stok Bahan dan Lapor Stok:** tidak berubah.

## 6. Database

Dari 23 tabel menjadi 15, lewat satu migrasi baru. Migrasi lama tidak diedit.

| Kelompok | Tabel yang tetap |
|---|---|
| Akun | `Users`, `karyawan`, `riwayat_role` |
| POS | `Categories`, `Cuisines`, `transaksi`, `detail_transaksi`, `pembayaran` |
| Inventory | `bahan_baku`, `resep`, `riwayat_stok` |
| Forecasting | `prediksi_menu`, `hasil_forecasting`, `forecast_bahan`, `evaluasi_model` |

**Dihapus (8):** `pelanggan`, `presensi`, `jadwal_shift`, `pengaturan`, `reward`, `penukaran_poin`, `riwayat_poin`, `event`.

**Kolom dihapus:** `transaksi.id_pelanggan`, `transaksi.id_penukaran`, `transaksi.sumber_pesanan`, `transaksi.potongan_voucher`, `hasil_forecasting.id_event`, `karyawan.jam_masuk_jadwal`.

**Data lama saat migrasi:**
- Semua transaksi yang sudah dibayar tetap ada dan totalnya tidak berubah, termasuk yang dulu dari website.
- Pesanan website yang belum dibayar diubah menjadi `batal`, karena tidak ada lagi layar untuk membayarnya.
- Transaksi yang pernah memakai voucher: `subtotal` dikurangi potongannya, supaya `subtotal + pajak = total` tetap benar di struk. Pada data contoh tidak ada transaksi seperti ini.
- Akun ber-role customer dihapus.
- Migrasi berjalan dalam satu transaction: gagal di tengah berarti tidak ada yang berubah. Tidak ada jalan mundur otomatis; kembali ke versi lama = buka tag `versi-lengkap` lalu isi ulang database.

## 7. API

- **Dihapus:** `/register`, `/pesanan*`, `/poin*`, `/reward*`, `/presensi*`, `/pengaturan*`, `/event*`, `/pos/voucher*`, `/pos/pesanan-masuk`, `/pos/transaksi/:id/bayar`, `/menu/terlaris`. Juga tambah/ubah/hapus menu dan daftar kategori, karena tidak ada layar yang memakainya.
- **Berubah:** `GET /menu` sekarang wajib login. `GET /dashboard` hanya berisi ringkasan.
- **Baru:** `GET /forecasting` (admin), berisi bagian forecasting yang sebelumnya ikut di `/dashboard`.
- Pembaruan model tiap malam dan cara memanggil service analitik tidak berubah.

## 8. Forecasting tanpa penanda event

Penanda event dikeluarkan dari bahan tebakan kedua model. Diukur pada database contoh dengan 7 tanggal mulai yang berbeda, rata-rata MAPE data uji:

| Model | Dengan event | Tanpa event |
|---|---|---|
| Prediksi menu | 12,80% | 12,48% |
| Forecasting transaksi | 9,51% | 9,42% |
| Forecasting pendapatan | 10,25% | 10,16% |

Tidak ada satu pun dari 7 tanggal itu yang menjadi lebih buruk. Penyebabnya, dataset Kaggle tidak memuat event, sehingga event contoh hanyalah tanggal buatan yang tidak berhubungan dengan penjualannya. Yang masih dipakai: hari, akhir pekan, tanggal, masa gajian, riwayat penjualan, dan harga.

## 9. Keterbatasan untuk ditulis di laporan

- Menu dan resep diisi lewat data awal, belum ada layar untuk mengubahnya.
- Forecasting tidak mengetahui hari libur, promo, atau acara khusus, sehingga lonjakan di hari itu tidak terprediksi.
- Data penjualan berasal dari dataset publik Kaggle yang dipetakan ke menu kafe, bukan transaksi asli kafe.

## 10. Urutan kerja

1. Beri tag `versi-lengkap`.
2. Backend: migrasi, model, API, data contoh, tes.
3. Analitik: keluarkan fitur event, tes.
4. Frontend: rute, menu, halaman Forecasting, gabungan Kelola Pengguna, POS dan laporan.
5. Dokumen: README, PANDUAN-UJI-COBA, DEPLOY-VERCEL, README backend dan analitik, serta `docs/RUANG-LINGKUP.md` baru berisi ruang lingkup, role, ERD 15 tabel, dan keterbatasan untuk disalin ke laporan.

Nama file data contoh yang tetap dipakai tidak boleh diganti, karena database online mencatat nama itu agar data tidak terisi dua kali.

## 11. Dianggap selesai bila

- Semua tes backend dan analitik lolos, dan frontend berhasil di-build.
- Database baru dari nol berhasil dibuat, dan database versi lama berhasil diperbarui dengan jumlah serta total transaksi dibayar yang sama persis sebelum dan sesudah.
- Ketiga role dicoba di browser: login, jual sampai struk, stok berkurang sesuai resep, lapor stok, perbarui model, ubah role.
- Tidak ada sisa presensi, denda, poin, voucher, akun customer, atau penanda event di layar maupun di kode, kecuali di migrasi lama dan dokumen rancangan lama.

## 12. Saat digabung ke `main`

Vercel langsung memperbarui website, tetapi database online harus diperbarui dari laptop dengan `db:online:siapkan`. Di antara keduanya (beberapa menit) kasir tidak bisa menyimpan transaksi, jadi lakukan saat aplikasi tidak dipakai. Data online tidak perlu dikosongkan.
