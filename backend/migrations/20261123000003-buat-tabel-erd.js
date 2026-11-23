"use strict";

// Tabel baru sesuai ERD SIM Operasional Kosan Mantan Coffee.
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable("karyawan", {
        id_karyawan: { type: Sequelize.INTEGER, allowNull: false, autoIncrement: true, primaryKey: true },
        id_pengguna: { type: Sequelize.INTEGER, allowNull: false, unique: true, references: { model: "Users", key: "id" }, onDelete: "CASCADE" },
        jabatan: { type: Sequelize.STRING },
        jam_masuk_jadwal: { type: Sequelize.TIME },
        createdAt: { type: Sequelize.DATE, allowNull: false },
        updatedAt: { type: Sequelize.DATE, allowNull: false },
      }, { transaction });
      await queryInterface.createTable("pelanggan", {
        id_pelanggan: { type: Sequelize.INTEGER, allowNull: false, autoIncrement: true, primaryKey: true },
        id_pengguna: { type: Sequelize.INTEGER, allowNull: false, unique: true, references: { model: "Users", key: "id" }, onDelete: "CASCADE" },
        no_hp: { type: Sequelize.STRING },
        saldo_poin: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
        createdAt: { type: Sequelize.DATE, allowNull: false },
        updatedAt: { type: Sequelize.DATE, allowNull: false },
      }, { transaction });
      await queryInterface.createTable("presensi", {
        id_presensi: { type: Sequelize.INTEGER, allowNull: false, autoIncrement: true, primaryKey: true },
        id_karyawan: { type: Sequelize.INTEGER, allowNull: false, references: { model: "karyawan", key: "id_karyawan" }, onDelete: "RESTRICT" },
        tanggal: { type: Sequelize.DATEONLY, allowNull: false },
        jam_masuk: { type: Sequelize.TIME },
        jam_pulang: { type: Sequelize.TIME },
        menit_terlambat: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
        denda: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
        createdAt: { type: Sequelize.DATE, allowNull: false },
        updatedAt: { type: Sequelize.DATE, allowNull: false },
      }, { transaction });
      await queryInterface.createTable("bahan_baku", {
        id_bahan: { type: Sequelize.INTEGER, allowNull: false, autoIncrement: true, primaryKey: true },
        nama_bahan: { type: Sequelize.STRING, allowNull: false },
        kategori_bahan: { type: Sequelize.STRING },
        satuan: { type: Sequelize.STRING, allowNull: false },
        stok_saat_ini: { type: Sequelize.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
        stok_minimum: { type: Sequelize.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
        status_aktif: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
        createdAt: { type: Sequelize.DATE, allowNull: false },
        updatedAt: { type: Sequelize.DATE, allowNull: false },
      }, { transaction });
      await queryInterface.createTable("resep", {
        id_resep: { type: Sequelize.INTEGER, allowNull: false, autoIncrement: true, primaryKey: true },
        id_menu: { type: Sequelize.INTEGER, allowNull: false, references: { model: "Cuisines", key: "id" }, onDelete: "CASCADE" },
        id_bahan: { type: Sequelize.INTEGER, allowNull: false, references: { model: "bahan_baku", key: "id_bahan" }, onDelete: "CASCADE" },
        jumlah_pakai: { type: Sequelize.DECIMAL(12, 2), allowNull: false },
        createdAt: { type: Sequelize.DATE, allowNull: false },
        updatedAt: { type: Sequelize.DATE, allowNull: false },
      }, { transaction });
      await queryInterface.createTable("reward", {
        id_reward: { type: Sequelize.INTEGER, allowNull: false, autoIncrement: true, primaryKey: true },
        nama_reward: { type: Sequelize.STRING, allowNull: false },
        jenis_reward: { type: Sequelize.ENUM("voucher", "menu_gratis", "event"), allowNull: false },
        poin_dibutuhkan: { type: Sequelize.INTEGER, allowNull: false },
        nilai_potongan: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
        kuota: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
        berlaku_hingga: { type: Sequelize.DATEONLY },
        status_aktif: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
        createdAt: { type: Sequelize.DATE, allowNull: false },
        updatedAt: { type: Sequelize.DATE, allowNull: false },
      }, { transaction });
      await queryInterface.createTable("penukaran_poin", {
        id_penukaran: { type: Sequelize.INTEGER, allowNull: false, autoIncrement: true, primaryKey: true },
        id_pelanggan: { type: Sequelize.INTEGER, allowNull: false, references: { model: "pelanggan", key: "id_pelanggan" }, onDelete: "RESTRICT" },
        id_reward: { type: Sequelize.INTEGER, allowNull: false, references: { model: "reward", key: "id_reward" }, onDelete: "CASCADE" },
        kode_voucher: { type: Sequelize.STRING, allowNull: false, unique: true },
        poin_digunakan: { type: Sequelize.INTEGER, allowNull: false },
        waktu_tukar: { type: Sequelize.DATE, allowNull: false },
        status_penukaran: { type: Sequelize.ENUM("aktif", "terpakai", "kedaluwarsa"), allowNull: false, defaultValue: "aktif" },
        createdAt: { type: Sequelize.DATE, allowNull: false },
        updatedAt: { type: Sequelize.DATE, allowNull: false },
      }, { transaction });
      await queryInterface.createTable("event", {
        id_event: { type: Sequelize.INTEGER, allowNull: false, autoIncrement: true, primaryKey: true },
        nama_event: { type: Sequelize.STRING, allowNull: false },
        jenis_event: { type: Sequelize.STRING },
        tanggal: { type: Sequelize.DATEONLY, allowNull: false },
        keterangan: { type: Sequelize.TEXT },
        createdAt: { type: Sequelize.DATE, allowNull: false },
        updatedAt: { type: Sequelize.DATE, allowNull: false },
      }, { transaction });
      await queryInterface.createTable("transaksi", {
        id_transaksi: { type: Sequelize.INTEGER, allowNull: false, autoIncrement: true, primaryKey: true },
        no_transaksi: { type: Sequelize.STRING, allowNull: false, unique: true },
        id_pelanggan: { type: Sequelize.INTEGER, references: { model: "pelanggan", key: "id_pelanggan" }, onDelete: "SET NULL" },
        id_karyawan: { type: Sequelize.INTEGER, references: { model: "karyawan", key: "id_karyawan" }, onDelete: "SET NULL" },
        id_penukaran: { type: Sequelize.INTEGER, references: { model: "penukaran_poin", key: "id_penukaran" }, onDelete: "SET NULL" },
        tanggal_waktu: { type: Sequelize.DATE, allowNull: false },
        sumber_pesanan: { type: Sequelize.ENUM("website", "kasir"), allowNull: false },
        jenis_pesanan: { type: Sequelize.ENUM("dine_in", "take_away"), allowNull: false },
        status_pesanan: { type: Sequelize.ENUM("menunggu_pembayaran", "diproses", "siap_diambil", "selesai", "batal"), allowNull: false },
        subtotal: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
        potongan_voucher: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
        pajak_pbjt: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
        total: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
        catatan: { type: Sequelize.TEXT },
        createdAt: { type: Sequelize.DATE, allowNull: false },
        updatedAt: { type: Sequelize.DATE, allowNull: false },
      }, { transaction });
      await queryInterface.createTable("detail_transaksi", {
        id_detail: { type: Sequelize.INTEGER, allowNull: false, autoIncrement: true, primaryKey: true },
        id_transaksi: { type: Sequelize.INTEGER, allowNull: false, references: { model: "transaksi", key: "id_transaksi" }, onDelete: "CASCADE" },
        id_menu: { type: Sequelize.INTEGER, allowNull: false, references: { model: "Cuisines", key: "id" }, onDelete: "RESTRICT" },
        jumlah: { type: Sequelize.INTEGER, allowNull: false },
        harga_satuan: { type: Sequelize.INTEGER, allowNull: false },
        subtotal: { type: Sequelize.INTEGER, allowNull: false },
        catatan_item: { type: Sequelize.STRING },
        createdAt: { type: Sequelize.DATE, allowNull: false },
        updatedAt: { type: Sequelize.DATE, allowNull: false },
      }, { transaction });
      await queryInterface.createTable("pembayaran", {
        id_pembayaran: { type: Sequelize.INTEGER, allowNull: false, autoIncrement: true, primaryKey: true },
        id_transaksi: { type: Sequelize.INTEGER, allowNull: false, unique: true, references: { model: "transaksi", key: "id_transaksi" }, onDelete: "CASCADE" },
        metode_pembayaran: { type: Sequelize.ENUM("tunai", "qris", "debit"), allowNull: false },
        nominal_bayar: { type: Sequelize.INTEGER, allowNull: false },
        kembalian: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
        status_pembayaran: { type: Sequelize.STRING, allowNull: false, defaultValue: "lunas" },
        waktu_bayar: { type: Sequelize.DATE, allowNull: false },
        createdAt: { type: Sequelize.DATE, allowNull: false },
        updatedAt: { type: Sequelize.DATE, allowNull: false },
      }, { transaction });
      await queryInterface.createTable("riwayat_stok", {
        id_riwayat_stok: { type: Sequelize.INTEGER, allowNull: false, autoIncrement: true, primaryKey: true },
        id_bahan: { type: Sequelize.INTEGER, allowNull: false, references: { model: "bahan_baku", key: "id_bahan" }, onDelete: "RESTRICT" },
        id_transaksi: { type: Sequelize.INTEGER, references: { model: "transaksi", key: "id_transaksi" }, onDelete: "SET NULL" },
        jenis_perubahan: { type: Sequelize.ENUM("masuk", "keluar", "opname"), allowNull: false },
        jumlah: { type: Sequelize.DECIMAL(12, 2), allowNull: false },
        stok_sebelum: { type: Sequelize.DECIMAL(12, 2), allowNull: false },
        stok_sesudah: { type: Sequelize.DECIMAL(12, 2), allowNull: false },
        waktu: { type: Sequelize.DATE, allowNull: false },
        keterangan: { type: Sequelize.STRING },
        id_pengguna: { type: Sequelize.INTEGER, references: { model: "Users", key: "id" }, onDelete: "SET NULL" },
        createdAt: { type: Sequelize.DATE, allowNull: false },
        updatedAt: { type: Sequelize.DATE, allowNull: false },
      }, { transaction });
      await queryInterface.createTable("riwayat_poin", {
        id_riwayat_poin: { type: Sequelize.INTEGER, allowNull: false, autoIncrement: true, primaryKey: true },
        id_pelanggan: { type: Sequelize.INTEGER, allowNull: false, references: { model: "pelanggan", key: "id_pelanggan" }, onDelete: "RESTRICT" },
        id_transaksi: { type: Sequelize.INTEGER, references: { model: "transaksi", key: "id_transaksi" }, onDelete: "SET NULL" },
        jenis_aktivitas: { type: Sequelize.ENUM("transaksi", "penukaran"), allowNull: false },
        jumlah_poin: { type: Sequelize.INTEGER, allowNull: false },
        keterangan: { type: Sequelize.STRING },
        tanggal: { type: Sequelize.DATE, allowNull: false },
        createdAt: { type: Sequelize.DATE, allowNull: false },
        updatedAt: { type: Sequelize.DATE, allowNull: false },
      }, { transaction });
      await queryInterface.createTable("prediksi_menu", {
        id_prediksi: { type: Sequelize.INTEGER, allowNull: false, autoIncrement: true, primaryKey: true },
        id_menu: { type: Sequelize.INTEGER, allowNull: false, references: { model: "Cuisines", key: "id" }, onDelete: "CASCADE" },
        periode_mulai: { type: Sequelize.DATEONLY, allowNull: false },
        periode_selesai: { type: Sequelize.DATEONLY, allowNull: false },
        perkiraan_porsi: { type: Sequelize.INTEGER, allowNull: false },
        dibuat_pada: { type: Sequelize.DATE, allowNull: false },
        createdAt: { type: Sequelize.DATE, allowNull: false },
        updatedAt: { type: Sequelize.DATE, allowNull: false },
      }, { transaction });
      await queryInterface.createTable("hasil_forecasting", {
        id_forecast: { type: Sequelize.INTEGER, allowNull: false, autoIncrement: true, primaryKey: true },
        id_event: { type: Sequelize.INTEGER, references: { model: "event", key: "id_event" }, onDelete: "SET NULL" },
        tanggal_prediksi: { type: Sequelize.DATEONLY, allowNull: false },
        perkiraan_transaksi: { type: Sequelize.INTEGER, allowNull: false },
        perkiraan_pendapatan: { type: Sequelize.INTEGER, allowNull: false },
        dibuat_pada: { type: Sequelize.DATE, allowNull: false },
        createdAt: { type: Sequelize.DATE, allowNull: false },
        updatedAt: { type: Sequelize.DATE, allowNull: false },
      }, { transaction });
      await queryInterface.createTable("forecast_bahan", {
        id_forecast_bahan: { type: Sequelize.INTEGER, allowNull: false, autoIncrement: true, primaryKey: true },
        id_forecast: { type: Sequelize.INTEGER, allowNull: false, references: { model: "hasil_forecasting", key: "id_forecast" }, onDelete: "CASCADE" },
        id_bahan: { type: Sequelize.INTEGER, allowNull: false, references: { model: "bahan_baku", key: "id_bahan" }, onDelete: "CASCADE" },
        perkiraan_kebutuhan: { type: Sequelize.DECIMAL(12, 2), allowNull: false },
        createdAt: { type: Sequelize.DATE, allowNull: false },
        updatedAt: { type: Sequelize.DATE, allowNull: false },
      }, { transaction });
      await queryInterface.addIndex("presensi", ["id_karyawan", "tanggal"], { unique: true, transaction });
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.dropTable("forecast_bahan", { transaction });
      await queryInterface.dropTable("hasil_forecasting", { transaction });
      await queryInterface.dropTable("prediksi_menu", { transaction });
      await queryInterface.dropTable("riwayat_poin", { transaction });
      await queryInterface.dropTable("riwayat_stok", { transaction });
      await queryInterface.dropTable("pembayaran", { transaction });
      await queryInterface.dropTable("detail_transaksi", { transaction });
      await queryInterface.dropTable("transaksi", { transaction });
      await queryInterface.dropTable("event", { transaction });
      await queryInterface.dropTable("penukaran_poin", { transaction });
      await queryInterface.dropTable("reward", { transaction });
      await queryInterface.dropTable("resep", { transaction });
      await queryInterface.dropTable("bahan_baku", { transaction });
      await queryInterface.dropTable("presensi", { transaction });
      await queryInterface.dropTable("pelanggan", { transaction });
      await queryInterface.dropTable("karyawan", { transaction });
      await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_reward_jenis_reward"', { transaction });
      await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_penukaran_poin_status_penukaran"', { transaction });
      await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_transaksi_sumber_pesanan"', { transaction });
      await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_transaksi_jenis_pesanan"', { transaction });
      await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_transaksi_status_pesanan"', { transaction });
      await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_pembayaran_metode_pembayaran"', { transaction });
      await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_riwayat_stok_jenis_perubahan"', { transaction });
      await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_riwayat_poin_jenis_aktivitas"', { transaction });
    });
  },
};
