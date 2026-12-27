const express = require("express");
const router = express.Router();

const UserController = require("../controllers/UserController/UserController.js");
const PenggunaController = require("../controllers/PenggunaController/PenggunaController.js");
const CategoryController = require("../controllers/CategoryController/CategoryController");
const CuisineController = require("../controllers/CuisineController/CuisineController");
const StokController = require("../controllers/StokController/StokController");
const PesananController = require("../controllers/PesananController/PesananController");
const DashboardController = require("../controllers/DashboardController/DashboardController");
const LaporanController = require("../controllers/LaporanController/LaporanController");
const EventController = require("../controllers/EventController/EventController");
const AnalitikController = require("../controllers/AnalitikController/AnalitikController");
const PosController = require("../controllers/PosController/PosController");
const PoinController = require("../controllers/PoinController/PoinController");
const RewardController = require("../controllers/RewardController/RewardController");
const { PresensiController, RekapPresensiController, JadwalShiftController } = require("../controllers/PresensiController/PresensiController");
const PengaturanController = require("../controllers/PengaturanController/PengaturanController");
const { rutePerbaruiMalam } = require("../jobs/analitikMalam");
const authentication = require("../middlewares/authentication.js");
const authorize = require("../middlewares/authorize");

router.get("/", (req, res) => {
  res.send("Hello, World!");
});

// --- PUBLIK ---
router.get("/categories", CategoryController.fetchAllCategory);
router.get("/Category", CategoryController.fetchAllCategory); // nama lama, dipertahankan
router.get("/menu", CuisineController.fetchAllCuisine);
router.get("/menu/terlaris", PesananController.terlaris);
router.get("/menu/:id", CuisineController.getCuisineById);
router.get("/category/:id", CategoryController.getCategoryById);

router.post("/login", UserController.login);
router.post("/register", UserController.register);

// Dipanggil Cron Job Vercel tiap malam; dilindungi CRON_SECRET (lihat jobs/analitikMalam.js).
router.get("/jadwal/analitik-malam", rutePerbaruiMalam);

// --- PERLU LOGIN ---
router.use(authentication);

router.get("/me", UserController.me);

// Pesanan customer lewat website (dibayar di kasir)
router.post("/pesanan", authorize("customer"), PesananController.buat);
router.get("/pesanan/saya", authorize("customer"), PesananController.milikSaya);
router.get("/pesanan/:no", authorize("customer"), PesananController.detail);

// Menu (admin)
router.post("/add-food", authorize("admin"), CuisineController.addNewCuisine);
router.put("/menu/:id", authorize("admin"), CuisineController.updateCuisineById);
router.delete("/menu/:id", authorize("admin"), CuisineController.deleteCuisineById);

// Kelola pengguna & hak akses (admin)
router.get("/users", authorize("admin"), PenggunaController.daftar);
router.post("/users", authorize("admin"), PenggunaController.tambah);
router.get("/users/:id", authorize("admin"), PenggunaController.detail);
router.put("/users/:id", authorize("admin"), PenggunaController.ubah);
router.patch("/users/:id/status", authorize("admin"), PenggunaController.ubahStatus);
router.patch("/users/:id/role", authorize("admin"), PenggunaController.ubahRole);
router.get("/riwayat-role", authorize("admin"), PenggunaController.riwayatRole);

// Stok bahan baku: staff operasional melapor, admin mengelola
router.get("/stok", authorize("staff_operasional"), StokController.daftarUntukStaff);
router.post("/stok/laporan", authorize("staff_operasional"), StokController.laporStok);
router.get("/stok/laporan/saya", authorize("staff_operasional"), StokController.laporanSaya);
router.get("/bahan-baku", authorize("admin"), StokController.daftarAdmin);
router.post("/bahan-baku", authorize("admin"), StokController.tambah);
router.put("/bahan-baku/:id", authorize("admin"), StokController.ubah);
router.post("/bahan-baku/:id/masuk", authorize("admin"), StokController.bahanMasuk);
router.get("/bahan-baku/:id/riwayat", authorize("admin"), StokController.riwayat);
router.get("/notifikasi/stok", authorize("admin"), StokController.notifikasi);

// POS kasir
router.post("/pos/transaksi", authorize("kasir"), PosController.buat);
router.get("/pos/transaksi", authorize("kasir"), PosController.daftar);
router.get("/pos/pesanan-masuk", authorize("kasir"), PosController.pesananMasuk);
router.post("/pos/transaksi/:id/bayar", authorize("kasir"), PosController.bayar);
router.patch("/pos/transaksi/:id/status", authorize("kasir"), PosController.ubahStatus);
router.get("/pos/transaksi/:id/struk", authorize("kasir"), PosController.struk);
router.post("/pos/voucher/cek", authorize("kasir"), PosController.cekVoucher);
router.post("/pos/voucher/tiket", authorize("kasir"), PosController.pakaiTiket);

// Poin loyalty customer
router.get("/poin/saya", authorize("customer"), PoinController.saya);
router.get("/poin/reward", authorize("customer"), PoinController.rewardTersedia);
router.post("/poin/reward/:id/tukar", authorize("customer"), PoinController.tukar);
router.get("/poin/voucher", authorize("customer"), PoinController.voucherSaya);

// Presensi karyawan (kasir & staff operasional)
router.post("/presensi/masuk", authorize("kasir", "staff_operasional"), PresensiController.masuk);
router.post("/presensi/pulang", authorize("kasir", "staff_operasional"), PresensiController.pulang);
router.get("/presensi/saya", authorize("kasir", "staff_operasional"), PresensiController.saya);
router.get("/presensi/rekap", authorize("admin"), RekapPresensiController.rekap);
router.get("/presensi/rekap/:id_karyawan", authorize("admin"), RekapPresensiController.detail);
router.get("/presensi/jadwal", authorize("admin"), JadwalShiftController.mingguan);
router.put("/presensi/jadwal", authorize("admin"), JadwalShiftController.simpan);
router.get("/pengaturan/absen", authorize("admin"), PengaturanController.absen);
router.put("/pengaturan/absen", authorize("admin"), PengaturanController.simpanAbsen);

// Voucher & reward (admin)
router.get("/reward", authorize("admin"), RewardController.daftar);
router.post("/reward", authorize("admin"), RewardController.tambah);
router.get("/reward/penukaran", authorize("admin"), RewardController.penukaran);
router.put("/reward/:id", authorize("admin"), RewardController.ubah);

// Dashboard manajemen (admin)
router.get("/dashboard", authorize("admin"), DashboardController.ringkasan);

// Analitik prediktif: latih ulang model di service Python (admin)
router.post("/analitik/perbarui", authorize("admin"), AnalitikController.perbarui);

// Penanda event (admin)
router.get("/event", authorize("admin"), EventController.daftar);
router.post("/event", authorize("admin"), EventController.tambah);
router.put("/event/:id", authorize("admin"), EventController.ubah);
router.delete("/event/:id", authorize("admin"), EventController.hapus);

// Laporan hasil transaksi (admin)
router.get("/laporan", authorize("admin"), LaporanController.lihat);

module.exports = router;
