const { Op } = require("sequelize");
const { Karyawan, Presensi, sequelize } = require("../../models");
const waktu = require("../../helpers/waktu");
const { MENIT_PER_DENDA, DENDA_PER_BLOK, hitungDenda, menitTerlambat, bagianWib } = require("../../helpers/presensi");

const ATURAN = { menit_per_denda: MENIT_PER_DENDA, denda_per_blok: DENDA_PER_BLOK };
const JADWAL_BAWAAN = "08:00:00";

const formatBaris = (p) => ({
  id_presensi: p.id_presensi,
  tanggal: p.tanggal,
  jam_masuk: p.jam_masuk,
  jam_pulang: p.jam_pulang,
  menit_terlambat: p.menit_terlambat,
  denda: p.denda,
});

// Rentang tanggal satu bulan: [awal, awalBulanBerikut).
function rentangBulan(bulan) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(bulan || "")) throw { name: "BadRequest", message: "Format bulan harus YYYY-MM" };
  const [y, m] = bulan.split("-").map(Number);
  const berikut = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
  return { awal: `${bulan}-01`, akhir: berikut };
}

async function karyawanSaya(userId, transaction) {
  const k = await Karyawan.findOne({ where: { id_pengguna: userId }, transaction });
  if (!k) throw { name: "BadRequest", message: "Akun ini belum terdaftar sebagai karyawan" };
  return k;
}

class PresensiController {
  // POST /presensi/masuk — jam dari server; denda dihitung dari jadwal karyawan.
  static async masuk(req, res, next) {
    try {
      const baris = await sequelize.transaction(async (transaction) => {
        const k = await karyawanSaya(req.user.id, transaction);
        const { tanggal, jam } = bagianWib(waktu.sekarang());
        if (await Presensi.findOne({ where: { id_karyawan: k.id_karyawan, tanggal }, transaction })) {
          throw { name: "BadRequest", message: "Kamu sudah absen masuk hari ini" };
        }
        const menit = menitTerlambat(jam, k.jam_masuk_jadwal || JADWAL_BAWAAN);
        return Presensi.create(
          { id_karyawan: k.id_karyawan, tanggal, jam_masuk: jam, jam_pulang: null, menit_terlambat: menit, denda: hitungDenda(menit) },
          { transaction }
        );
      });
      res.status(201).json(formatBaris(baris));
    } catch (error) {
      if (error.name === "SequelizeUniqueConstraintError") return next({ name: "BadRequest", message: "Kamu sudah absen masuk hari ini" });
      next(error);
    }
  }

  // POST /presensi/pulang
  static async pulang(req, res, next) {
    try {
      const baris = await sequelize.transaction(async (transaction) => {
        const k = await karyawanSaya(req.user.id, transaction);
        const { tanggal, jam } = bagianWib(waktu.sekarang());
        const p = await Presensi.findOne({ where: { id_karyawan: k.id_karyawan, tanggal }, transaction, lock: transaction.LOCK.UPDATE });
        if (!p) throw { name: "BadRequest", message: "Absen masuk dulu sebelum absen pulang" };
        if (p.jam_pulang) throw { name: "BadRequest", message: "Kamu sudah absen pulang hari ini" };
        await p.update({ jam_pulang: jam }, { transaction });
        return p;
      });
      res.status(200).json(formatBaris(baris));
    } catch (error) {
      next(error);
    }
  }

  // GET /presensi/saya?bulan=YYYY-MM — status hari ini + riwayat bulan itu.
  static async saya(req, res, next) {
    try {
      const k = await karyawanSaya(req.user.id);
      const { tanggal: hariIni } = bagianWib(waktu.sekarang());
      const { awal, akhir } = rentangBulan(req.query.bulan || hariIni.slice(0, 7));
      const [rows, today] = await Promise.all([
        Presensi.findAll({ where: { id_karyawan: k.id_karyawan, tanggal: { [Op.gte]: awal, [Op.lt]: akhir } }, order: [["tanggal", "DESC"]] }),
        Presensi.findOne({ where: { id_karyawan: k.id_karyawan, tanggal: hariIni } }),
      ]);
      res.status(200).json({
        aturan: ATURAN,
        jadwal: k.jam_masuk_jadwal || JADWAL_BAWAAN,
        hari_ini: today ? formatBaris(today) : null,
        riwayat: rows.map(formatBaris),
        total_denda: rows.reduce((s, r) => s + r.denda, 0),
        total_terlambat: rows.filter((r) => r.menit_terlambat > 0).length,
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = { PresensiController, rentangBulan, formatBaris, ATURAN, JADWAL_BAWAAN };
