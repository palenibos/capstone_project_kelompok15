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
      const sekarang = waktu.sekarang();
      const { tanggal: hariIni } = bagianWib(sekarang);
      const { awal, akhir } = rentangBulan(req.query.bulan || hariIni.slice(0, 7));
      const [rows, today] = await Promise.all([
        Presensi.findAll({ where: { id_karyawan: k.id_karyawan, tanggal: { [Op.gte]: awal, [Op.lt]: akhir } }, order: [["tanggal", "DESC"]] }),
        Presensi.findOne({ where: { id_karyawan: k.id_karyawan, tanggal: hariIni } }),
      ]);
      res.status(200).json({
        waktu_server: sekarang.toISOString(), // agar jam di halaman mengikuti server, bukan jam perangkat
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

const SQL_REKAP = `
  SELECT k.id_karyawan, coalesce(u."fullName", u.username) AS nama, k.jabatan, k.jam_masuk_jadwal, u."isActive" AS aktif,
         count(p.id_presensi)::int AS hadir,
         count(p.id_presensi) FILTER (WHERE p.menit_terlambat > 0)::int AS terlambat,
         coalesce(sum(p.menit_terlambat), 0)::int AS menit_terlambat,
         coalesce(sum(p.denda), 0)::int AS denda
  FROM karyawan k
  JOIN "Users" u ON u.id = k.id_pengguna
  LEFT JOIN presensi p ON p.id_karyawan = k.id_karyawan AND p.tanggal >= :awal AND p.tanggal < :akhir
  WHERE (:id::int IS NULL OR k.id_karyawan = :id)
  GROUP BY k.id_karyawan, u."fullName", u.username, k.jabatan, k.jam_masuk_jadwal, u."isActive"
  ORDER BY denda DESC, nama`;

const rekapRows = (rentang, id = null) =>
  sequelize.query(SQL_REKAP, { replacements: { ...rentang, id }, type: sequelize.QueryTypes.SELECT });

class RekapPresensiController {
  // GET /presensi/rekap?bulan=YYYY-MM — semua karyawan, termasuk yang belum ada presensi
  static async rekap(req, res, next) {
    try {
      const bulan = req.query.bulan || bagianWib(waktu.sekarang()).tanggal.slice(0, 7);
      res.status(200).json({ bulan, aturan: ATURAN, karyawan: await rekapRows(rentangBulan(bulan)) });
    } catch (error) {
      next(error);
    }
  }

  // GET /presensi/rekap/:id_karyawan?bulan=YYYY-MM — detail harian
  static async detail(req, res, next) {
    try {
      const bulan = req.query.bulan || bagianWib(waktu.sekarang()).tanggal.slice(0, 7);
      const rentang = rentangBulan(bulan);
      const id = Number(req.params.id_karyawan);
      if (!Number.isInteger(id)) throw { name: "NotFound", message: "Karyawan tidak ditemukan" };
      const [k] = await rekapRows(rentang, id);
      if (!k) throw { name: "NotFound", message: "Karyawan tidak ditemukan" };
      const harian = await Presensi.findAll({ where: { id_karyawan: id, tanggal: { [Op.gte]: rentang.awal, [Op.lt]: rentang.akhir } }, order: [["tanggal", "ASC"]] });
      res.status(200).json({
        bulan,
        aturan: ATURAN,
        karyawan: { id_karyawan: k.id_karyawan, nama: k.nama, jabatan: k.jabatan, jam_masuk_jadwal: k.jam_masuk_jadwal },
        harian: harian.map(formatBaris),
        total: { hadir: k.hadir, terlambat: k.terlambat, menit_terlambat: k.menit_terlambat, denda: k.denda },
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = { PresensiController, RekapPresensiController, rentangBulan, formatBaris, ATURAN, JADWAL_BAWAAN };
