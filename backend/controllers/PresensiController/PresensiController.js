const { Op } = require("sequelize");
const { Karyawan, Presensi, JadwalShift, sequelize } = require("../../models");
const waktu = require("../../helpers/waktu");
const { statusJaringan, wajibDariJaringanKafe } = require("../../helpers/aturanAbsen");
const { ipKlien } = require("../../helpers/jaringan");
const {
  MENIT_PER_DENDA,
  DENDA_PER_BLOK,
  JADWAL_BAWAAN,
  KETERANGAN_LIBUR,
  bagianWib,
  jadwalHari,
  nilaiPresensi,
  geserTanggal,
  seninDari,
  tanggalValid,
} = require("../../helpers/presensi");

const ATURAN = { menit_per_denda: MENIT_PER_DENDA, denda_per_blok: DENDA_PER_BLOK };
const RE_JAM = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
const MAKS_ITEM_JADWAL = 500;
const INT_MAKS = 2147483647;

// Sebelum pukul ini, absen pulang masih bisa menutup presensi kemarin (shift yang selesai lewat 00.00).
const BATAS_PULANG_KEMARIN = "06:00:00";

// Presensi yang ditutup oleh absen pulang: milik hari ini, atau milik kemarin yang belum pulang
// bila sekarang masih dini hari.
async function presensiBerjalan(id_karyawan, sekarang, transaction, kunci = false) {
  const { tanggal, jam } = bagianWib(sekarang);
  const opsi = { transaction, ...(kunci ? { lock: transaction.LOCK.UPDATE } : {}) };
  const hariIni = await Presensi.findOne({ where: { id_karyawan, tanggal }, ...opsi });
  if (hariIni || jam >= BATAS_PULANG_KEMARIN) return hariIni;
  return Presensi.findOne({ where: { id_karyawan, tanggal: geserTanggal(tanggal, -1), jam_pulang: null }, ...opsi });
}

const formatBaris = (p) => ({
  id_presensi: p.id_presensi,
  tanggal: p.tanggal,
  jam_masuk: p.jam_masuk,
  jam_pulang: p.jam_pulang,
  jam_masuk_jadwal: p.jam_masuk_jadwal,
  di_luar_jadwal: p.di_luar_jadwal,
  menit_terlambat: p.menit_terlambat,
  denda: p.denda,
});

const statusPresensi = (p) => (p.di_luar_jadwal ? "di_luar_jadwal" : p.menit_terlambat > 0 ? "terlambat" : "hadir");
const salah = (message) => ({ name: "BadRequest", message });

// Rentang tanggal satu bulan: [awal, awalBulanBerikut).
function rentangBulan(bulan) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(bulan || "")) throw salah("Format bulan harus YYYY-MM");
  const [y, m] = bulan.split("-").map(Number);
  const berikut = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
  return { awal: `${bulan}-01`, akhir: berikut };
}

async function karyawanSaya(userId, transaction) {
  const k = await Karyawan.findOne({ where: { id_pengguna: userId }, transaction });
  if (!k) throw salah("Akun ini belum terdaftar sebagai karyawan");
  return k;
}

class PresensiController {
  // POST /presensi/masuk — jam dari server; denda dihitung dari jadwal shift hari itu.
  // Hari libur/izin/sakit tidak bisa absen.
  static async masuk(req, res, next) {
    try {
      await wajibDariJaringanKafe(ipKlien(req));
      const baris = await sequelize.transaction(async (transaction) => {
        const k = await karyawanSaya(req.user.id, transaction);
        const { tanggal, jam } = bagianWib(waktu.sekarang());
        if (await Presensi.findOne({ where: { id_karyawan: k.id_karyawan, tanggal }, transaction })) {
          throw salah("Kamu sudah absen masuk hari ini");
        }
        const jadwal = jadwalHari(k.jam_masuk_jadwal, await JadwalShift.findOne({ where: { id_karyawan: k.id_karyawan, tanggal }, transaction }));
        if (jadwal.libur) {
          throw salah(jadwal.keterangan ? `Hari ini kamu tercatat ${jadwal.keterangan}, tidak bisa absen` : "Hari ini jadwalmu libur, tidak bisa absen");
        }
        return Presensi.create({ id_karyawan: k.id_karyawan, tanggal, jam_masuk: jam, jam_pulang: null, ...nilaiPresensi(jam, jadwal) }, { transaction });
      });
      res.status(201).json(formatBaris(baris));
    } catch (error) {
      if (error.name === "SequelizeUniqueConstraintError") return next(salah("Kamu sudah absen masuk hari ini"));
      next(error);
    }
  }

  // POST /presensi/pulang
  static async pulang(req, res, next) {
    try {
      await wajibDariJaringanKafe(ipKlien(req));
      const baris = await sequelize.transaction(async (transaction) => {
        const k = await karyawanSaya(req.user.id, transaction);
        const sekarang = waktu.sekarang();
        const { jam } = bagianWib(sekarang);
        const p = await presensiBerjalan(k.id_karyawan, sekarang, transaction, true);
        if (!p) throw salah("Absen masuk dulu sebelum absen pulang");
        if (p.jam_pulang) throw salah("Kamu sudah absen pulang hari ini");
        await p.update({ jam_pulang: jam }, { transaction });
        return p;
      });
      res.status(200).json(formatBaris(baris));
    } catch (error) {
      next(error);
    }
  }

  // GET /presensi/saya?bulan=YYYY-MM — jadwal hari ini & 7 hari ke depan, status hari ini, riwayat bulan itu.
  static async saya(req, res, next) {
    try {
      const k = await karyawanSaya(req.user.id);
      const sekarang = waktu.sekarang();
      const { tanggal: hariIni } = bagianWib(sekarang);
      const { awal, akhir } = rentangBulan(req.query.bulan || hariIni.slice(0, 7));
      const [rows, today, shift, jaringan] = await Promise.all([
        Presensi.findAll({ where: { id_karyawan: k.id_karyawan, tanggal: { [Op.gte]: awal, [Op.lt]: akhir } }, order: [["tanggal", "DESC"]] }),
        presensiBerjalan(k.id_karyawan, sekarang),
        JadwalShift.findAll({ where: { id_karyawan: k.id_karyawan, tanggal: { [Op.between]: [hariIni, geserTanggal(hariIni, 6)] } } }),
        statusJaringan(ipKlien(req)),
      ]);
      const peta = new Map(shift.map((j) => [j.tanggal, j]));
      const mendatang = Array.from({ length: 7 }, (_, i) => {
        const tanggal = geserTanggal(hariIni, i);
        return { tanggal, ...jadwalHari(k.jam_masuk_jadwal, peta.get(tanggal)) };
      });
      res.status(200).json({
        waktu_server: sekarang.toISOString(), // agar jam di halaman mengikuti server, bukan jam perangkat
        aturan: ATURAN,
        jadwal: mendatang[0].jam_masuk,
        libur_hari_ini: mendatang[0].libur,
        keterangan_hari_ini: mendatang[0].keterangan,
        jadwal_mendatang: mendatang,
        jaringan, // { dibatasi, sesuai }: absen hanya dari jaringan kafe?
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

// Karyawan untuk rekap. Hari "tidak hadir" dihitung sejak karyawan terdaftar atau sejak absen
// pertamanya (mana yang lebih dulu), agar karyawan baru tidak dianggap bolos sebelum bergabung.
// Hanya kasir/staff yang masih aktif yang wajib hadir; karyawan yang sudah nonaktif atau kini admin
// hanya ditampilkan presensinya, tanpa hari tidak hadir.
const SQL_KARYAWAN_REKAP = `
  SELECT k.id_karyawan, coalesce(u."fullName", u.username) AS nama, k.jabatan, k.jam_masuk_jadwal, u."isActive" AS aktif,
         (u."isActive" AND u.role IN ('kasir', 'staff_operasional')) AS wajib_hadir,
         least((k."createdAt" AT TIME ZONE 'Asia/Jakarta')::date,
               (SELECT min(x.tanggal) FROM presensi x WHERE x.id_karyawan = k.id_karyawan))::text AS mulai_hitung
  FROM karyawan k
  JOIN "Users" u ON u.id = k.id_pengguna
  WHERE (:id::int IS NULL OR k.id_karyawan = :id)`;

// Baris harian satu karyawan sampai hari ini: semua hari presensi, hari libur/izin/sakit, dan hari kerja
// yang sudah lewat tanpa absen (tidak hadir). Hari kerja hari ini belum dihitung tidak hadir.
function susunHarian(k, presensi, shift, { awal, akhir }, hariIni) {
  const pPeta = new Map(presensi.map((p) => [p.tanggal, p]));
  const sPeta = new Map(shift.map((s) => [s.tanggal, s]));
  const tanggal = new Set(pPeta.keys());
  const batas = akhir <= hariIni ? akhir : geserTanggal(hariIni, 1);
  if (k.wajib_hadir) for (let t = k.mulai_hitung > awal ? k.mulai_hitung : awal; t < batas; t = geserTanggal(t, 1)) tanggal.add(t);
  const harian = [...tanggal].sort().map((t) => {
    const p = pPeta.get(t);
    if (p) return { ...formatBaris(p), status: statusPresensi(p) };
    const j = jadwalHari(k.jam_masuk_jadwal, sPeta.get(t));
    if (!j.libur && t >= hariIni) return null;
    return {
      id_presensi: null,
      tanggal: t,
      jam_masuk: null,
      jam_pulang: null,
      jam_masuk_jadwal: j.jam_masuk,
      di_luar_jadwal: false,
      menit_terlambat: 0,
      denda: 0,
      status: j.libur ? j.keterangan || "libur" : "tidak_hadir",
    };
  });
  return harian.filter(Boolean);
}

function totalHarian(harian) {
  const ada = harian.filter((h) => h.id_presensi);
  return {
    hadir: ada.length,
    terlambat: ada.filter((h) => h.menit_terlambat > 0).length,
    menit_terlambat: ada.reduce((s, h) => s + h.menit_terlambat, 0),
    denda: ada.reduce((s, h) => s + h.denda, 0),
    di_luar_jadwal: ada.filter((h) => h.di_luar_jadwal).length,
    tidak_hadir: harian.filter((h) => h.status === "tidak_hadir").length,
    izin: harian.filter((h) => h.status === "izin").length,
    sakit: harian.filter((h) => h.status === "sakit").length,
  };
}

async function susunRekap(rentang, id = null) {
  const karyawan = await sequelize.query(SQL_KARYAWAN_REKAP, { replacements: { id }, type: sequelize.QueryTypes.SELECT });
  const ids = karyawan.map((k) => k.id_karyawan);
  const dalamBulan = { id_karyawan: ids, tanggal: { [Op.gte]: rentang.awal, [Op.lt]: rentang.akhir } };
  const [presensi, shift] = await Promise.all([Presensi.findAll({ where: dalamBulan }), JadwalShift.findAll({ where: dalamBulan })]);
  const hariIni = bagianWib(waktu.sekarang()).tanggal;
  return karyawan
    .map(({ mulai_hitung, ...k }) => {
      const harian = susunHarian(
        { ...k, mulai_hitung },
        presensi.filter((p) => p.id_karyawan === k.id_karyawan),
        shift.filter((s) => s.id_karyawan === k.id_karyawan),
        rentang,
        hariIni
      );
      return { ...k, ...totalHarian(harian), harian };
    })
    .sort((a, b) => b.denda - a.denda || a.nama.localeCompare(b.nama));
}

class RekapPresensiController {
  // GET /presensi/rekap?bulan=YYYY-MM — semua kasir/staff aktif (termasuk yang belum ada presensi),
  // ditambah karyawan nonaktif/admin yang punya presensi di bulan itu.
  static async rekap(req, res, next) {
    try {
      const bulan = req.query.bulan || bagianWib(waktu.sekarang()).tanggal.slice(0, 7);
      const karyawan = (await susunRekap(rentangBulan(bulan)))
        .filter((k) => k.wajib_hadir || k.hadir > 0)
        .map(({ harian, wajib_hadir, ...k }) => k);
      res.status(200).json({ bulan, aturan: ATURAN, karyawan });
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
      if (!Number.isInteger(id) || id < 1 || id > INT_MAKS) throw { name: "NotFound", message: "Karyawan tidak ditemukan" };
      const [k] = await susunRekap(rentang, id);
      if (!k) throw { name: "NotFound", message: "Karyawan tidak ditemukan" };
      const { harian, hadir, terlambat, menit_terlambat, denda, di_luar_jadwal, tidak_hadir, izin, sakit } = k;
      res.status(200).json({
        bulan,
        aturan: ATURAN,
        karyawan: { id_karyawan: k.id_karyawan, nama: k.nama, jabatan: k.jabatan, jam_masuk_jadwal: k.jam_masuk_jadwal },
        harian,
        total: { hadir, terlambat, menit_terlambat, denda, di_luar_jadwal, tidak_hadir, izin, sakit },
      });
    } catch (error) {
      next(error);
    }
  }
}

const SQL_KARYAWAN_JADWAL = `
  SELECT k.id_karyawan, coalesce(u."fullName", u.username) AS nama, k.jabatan, k.jam_masuk_jadwal
  FROM karyawan k
  JOIN "Users" u ON u.id = k.id_pengguna
  WHERE u.role IN ('kasir', 'staff_operasional') AND u."isActive"
  ORDER BY nama`;

const formatShift = (j) => ({ id_karyawan: j.id_karyawan, tanggal: j.tanggal, jam_masuk: j.jam_masuk, libur: j.libur, keterangan: j.keterangan });

class JadwalShiftController {
  // GET /presensi/jadwal?mulai=YYYY-MM-DD — jadwal satu minggu (Senin–Minggu) yang memuat tanggal itu
  static async mingguan(req, res, next) {
    try {
      const mulai = req.query.mulai || bagianWib(waktu.sekarang()).tanggal;
      if (!tanggalValid(mulai)) throw salah("Format tanggal harus YYYY-MM-DD");
      const senin = seninDari(mulai);
      const hari = Array.from({ length: 7 }, (_, i) => geserTanggal(senin, i));
      const [karyawan, jadwal] = await Promise.all([
        sequelize.query(SQL_KARYAWAN_JADWAL, { type: sequelize.QueryTypes.SELECT }),
        JadwalShift.findAll({ where: { tanggal: { [Op.between]: [hari[0], hari[6]] } }, order: [["id_karyawan", "ASC"], ["tanggal", "ASC"]] }),
      ]);
      res.status(200).json({ hari, karyawan, jadwal: jadwal.map(formatShift) });
    } catch (error) {
      next(error);
    }
  }

  // PUT /presensi/jadwal — { items: [{ id_karyawan, tanggal, jam_masuk?, libur?, keterangan? }] }
  // Isi jam → hari kerja dengan jam itu; libur: true → libur (keterangan "izin"/"sakit" juga berarti tidak masuk);
  // semua kosong → hapus (kembali ke jam default).
  // Presensi yang sudah ada di tanggal itu dihitung ulang mengikuti jadwal baru.
  static async simpan(req, res, next) {
    try {
      const items = req.body?.items;
      if (!Array.isArray(items) || items.length === 0) throw salah("Tidak ada jadwal yang disimpan");
      if (items.length > MAKS_ITEM_JADWAL) throw salah(`Maksimal ${MAKS_ITEM_JADWAL} jadwal sekali simpan`);
      const bersih = items.map((it) => {
        if (!it || typeof it !== "object") throw salah("Data jadwal tidak valid");
        const id = Number(it.id_karyawan);
        if (!Number.isInteger(id) || id < 1 || id > INT_MAKS) throw salah("Karyawan tidak ditemukan");
        if (!tanggalValid(it.tanggal)) throw salah("Format tanggal harus YYYY-MM-DD");
        const jam = it.jam_masuk === undefined || it.jam_masuk === null || it.jam_masuk === "" ? null : it.jam_masuk;
        if (jam !== null && (typeof jam !== "string" || !RE_JAM.test(jam))) throw salah("Format jam harus HH:MM");
        if (it.libur !== undefined && typeof it.libur !== "boolean") throw salah("Libur harus true atau false");
        const keterangan = it.keterangan === undefined || it.keterangan === null || it.keterangan === "" ? null : it.keterangan;
        if (keterangan !== null && !KETERANGAN_LIBUR.includes(keterangan)) throw salah("Keterangan harus izin atau sakit");
        const libur = it.libur === true || keterangan !== null;
        return { id_karyawan: id, tanggal: it.tanggal, jam_masuk: libur || !jam ? null : jam.length === 5 ? `${jam}:00` : jam, libur, keterangan };
      });

      const hasil = await sequelize.transaction(async (transaction) => {
        const ids = [...new Set(bersih.map((b) => b.id_karyawan))];
        const karyawan = await Karyawan.findAll({ where: { id_karyawan: ids }, transaction });
        if (karyawan.length !== ids.length) throw salah("Karyawan tidak ditemukan");
        const jamDefault = new Map(karyawan.map((k) => [k.id_karyawan, k.jam_masuk_jadwal]));

        let dihitungUlang = 0;
        for (const b of bersih) {
          const where = { id_karyawan: b.id_karyawan, tanggal: b.tanggal };
          const lama = await JadwalShift.findOne({ where, transaction, lock: transaction.LOCK.UPDATE });
          const baru = b.libur || b.jam_masuk ? { jam_masuk: b.jam_masuk, libur: b.libur, keterangan: b.keterangan } : null;
          if (baru && lama) await lama.update(baru, { transaction });
          else if (baru) await JadwalShift.create({ ...where, ...baru }, { transaction });
          else if (lama) await lama.destroy({ transaction });

          const p = await Presensi.findOne({ where, transaction, lock: transaction.LOCK.UPDATE });
          if (p) {
            p.set(nilaiPresensi(p.jam_masuk, jadwalHari(jamDefault.get(b.id_karyawan), baru)));
            if (p.changed()) {
              await p.save({ transaction });
              dihitungUlang++;
            }
          }
        }
        return { disimpan: bersih.length, presensi_dihitung_ulang: dihitungUlang };
      });
      res.status(200).json({ message: "Jadwal tersimpan", ...hasil });
    } catch (error) {
      if (error.name === "SequelizeUniqueConstraintError") return next(salah("Jadwal sedang diubah di tempat lain, coba simpan lagi"));
      next(error);
    }
  }
}

module.exports = { PresensiController, RekapPresensiController, JadwalShiftController, rentangBulan, formatBaris, ATURAN, JADWAL_BAWAAN };
