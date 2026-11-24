"use strict";
const tanggalWib = require("../helpers/tanggalWib");
const { mulberry32 } = require("../helpers/generateTransaksi");
const { geserTanggal, seninDari } = require("../helpers/presensi");

const HARI = 24 * 3600 * 1000;
const SENIN_ACUAN = Date.UTC(1970, 0, 5); // Senin, patokan nomor minggu
const SEED = 20261125;

// Jadwal shift contoh dari awal bulan lalu sampai akhir minggu depan: tiap karyawan libur sehari
// per minggu (bergiliran), shift pagi (08.00) / sore (15.00) berganti setiap minggu, dan sesekali izin/sakit.
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    const [karyawan] = await queryInterface.sequelize.query(`SELECT id_karyawan FROM karyawan ORDER BY id_karyawan`);
    const hariIni = tanggalWib(0);
    const [y, m] = hariIni.split("-").map(Number);
    const awal = m === 1 ? `${y - 1}-12-01` : `${y}-${String(m - 1).padStart(2, "0")}-01`;
    const akhir = geserTanggal(seninDari(hariIni), 13);
    const sekarang = new Date();
    const rand = mulberry32(SEED);

    const rows = [];
    for (let t = awal; t <= akhir; t = geserTanggal(t, 1)) {
      const ms = Date.parse(`${t}T00:00:00Z`);
      const hariKe = new Date(ms).getUTCDay();
      const minggu = Math.floor((ms - SENIN_ACUAN) / (7 * HARI));
      for (const { id_karyawan } of karyawan) {
        const r = rand();
        const keterangan = r < 0.02 ? "sakit" : r < 0.035 ? "izin" : null;
        const libur = hariKe === id_karyawan % 7 || keterangan !== null;
        const sore = (minggu + id_karyawan) % 2 === 1;
        rows.push({
          id_karyawan,
          tanggal: t,
          jam_masuk: libur ? null : sore ? "15:00:00" : "08:00:00",
          libur,
          keterangan,
          createdAt: sekarang,
          updatedAt: sekarang,
        });
      }
    }
    if (rows.length) await queryInterface.bulkInsert("jadwal_shift", rows);
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete("jadwal_shift", null, {});
  },
};
