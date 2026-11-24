"use strict";
const { mulberry32 } = require("../helpers/generateTransaksi");
const { hitungDenda, menitTerlambat } = require("../helpers/presensi");
const tanggalWib = require("../helpers/tanggalWib");

const SEED = 20261124;
const dua = (n) => String(n).padStart(2, "0");
const keJam = (detikTotal) => {
  const d = ((detikTotal % 86400) + 86400) % 86400;
  return `${dua(Math.floor(d / 3600))}:${dua(Math.floor((d % 3600) / 60))}:${dua(d % 60)}`;
};
const detik = (jam) => {
  const [h, m, s = 0] = jam.split(":").map(Number);
  return h * 3600 + m * 60 + s;
};

// Presensi contoh dari awal bulan lalu sampai kemarin (WIB): 6 hari kerja per minggu,
// libur bergiliran per karyawan, ±75% datang tepat waktu.
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    const [karyawan] = await queryInterface.sequelize.query(`SELECT id_karyawan, jam_masuk_jadwal FROM karyawan ORDER BY id_karyawan`);
    const rand = mulberry32(SEED);
    const hariIni = tanggalWib(0);
    const [y, m] = hariIni.split("-").map(Number);
    const awal = m === 1 ? `${y - 1}-12-01` : `${y}-${dua(m - 1)}-01`;

    const rows = [];
    for (let t = new Date(`${awal}T00:00:00Z`); t.toISOString().slice(0, 10) < hariIni; t.setUTCDate(t.getUTCDate() + 1)) {
      const tanggal = t.toISOString().slice(0, 10);
      const hariKe = t.getUTCDay();
      for (const k of karyawan) {
        const libur = k.id_karyawan % 7;
        const r = rand();
        if (hariKe === libur) continue;
        const jadwal = k.jam_masuk_jadwal || "08:00:00";
        const offset = r < 0.75 ? -Math.floor(rand() * 600) : 60 + Math.floor(rand() * 2400); // detik
        const jamMasuk = keJam(detik(jadwal) + offset);
        const jamPulang = keJam(detik(jadwal) + 9 * 3600 + Math.floor((rand() - 0.5) * 1800));
        const menit = menitTerlambat(jamMasuk, jadwal);
        const stempel = new Date(`${tanggal}T${jamMasuk}+07:00`);
        rows.push({
          id_karyawan: k.id_karyawan,
          tanggal,
          jam_masuk: jamMasuk,
          jam_pulang: jamPulang,
          menit_terlambat: menit,
          denda: hitungDenda(menit),
          createdAt: stempel,
          updatedAt: stempel,
        });
      }
    }
    if (rows.length) await queryInterface.bulkInsert("presensi", rows);
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete("presensi", null, {});
  },
};
