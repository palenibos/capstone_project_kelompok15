const { Op } = require("sequelize");
const { Pelanggan, Reward, PenukaranPoin, RiwayatPoin, sequelize } = require("../../models");
const { RUPIAH_PER_POIN } = require("../../helpers/poin");
const { tandaiKedaluwarsa } = require("../../helpers/voucher");
const tanggalWib = require("../../helpers/tanggalWib");

const PER_HALAMAN = 20;
const HURUF = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // tanpa I, O, 0, 1 agar tidak tertukar

async function pelangganSaya(userId, transaction, lock = false) {
  const [p] = await Pelanggan.findOrCreate({ where: { id_pengguna: userId }, defaults: { saldo_poin: 0 }, transaction });
  return lock ? Pelanggan.findByPk(p.id_pelanggan, { transaction, lock: transaction.LOCK.UPDATE }) : p;
}

const rewardTersedia = () => ({
  status_aktif: true,
  kuota: { [Op.gt]: 0 },
  [Op.or]: [{ berlaku_hingga: null }, { berlaku_hingga: { [Op.gte]: tanggalWib(0) } }],
});

async function kodeUnik(transaction) {
  for (let i = 0; i < 20; i++) {
    const kode = "KMC-" + Array.from({ length: 4 }, () => HURUF[Math.floor(Math.random() * HURUF.length)]).join("");
    if (!(await PenukaranPoin.findOne({ where: { kode_voucher: kode }, transaction }))) return kode;
  }
  throw new Error("Gagal membuat kode voucher unik");
}

const formatReward = (r) => ({
  id_reward: r.id_reward,
  nama_reward: r.nama_reward,
  jenis_reward: r.jenis_reward,
  poin_dibutuhkan: r.poin_dibutuhkan,
  nilai_potongan: r.nilai_potongan,
  kuota: r.kuota,
  berlaku_hingga: r.berlaku_hingga,
});

class PoinController {
  // GET /poin/saya?halaman=1 — saldo, aturan poin, riwayat (20 per halaman, terbaru dulu)
  static async saya(req, res, next) {
    try {
      const p = await pelangganSaya(req.user.id);
      const halaman = Math.max(1, Number.parseInt(req.query.halaman, 10) || 1);
      const { rows, count } = await RiwayatPoin.findAndCountAll({
        where: { id_pelanggan: p.id_pelanggan },
        order: [["tanggal", "DESC"], ["id_riwayat_poin", "DESC"]],
        limit: PER_HALAMAN,
        offset: (halaman - 1) * PER_HALAMAN,
      });
      res.status(200).json({
        saldo: p.saldo_poin,
        aturan: { rupiah_per_poin: RUPIAH_PER_POIN },
        halaman,
        total_halaman: Math.max(1, Math.ceil(count / PER_HALAMAN)),
        riwayat: rows.map((r) => ({
          id_riwayat_poin: r.id_riwayat_poin,
          jenis_aktivitas: r.jenis_aktivitas,
          jumlah_poin: r.jumlah_poin,
          keterangan: r.keterangan,
          tanggal: r.tanggal,
        })),
      });
    } catch (error) {
      next(error);
    }
  }

  // GET /poin/reward — reward yang bisa ditukar sekarang
  static async rewardTersedia(req, res, next) {
    try {
      const rows = await Reward.findAll({ where: rewardTersedia(), order: [["poin_dibutuhkan", "ASC"]] });
      res.status(200).json(rows.map(formatReward));
    } catch (error) {
      next(error);
    }
  }

  // POST /poin/reward/:id/tukar
  static async tukar(req, res, next) {
    try {
      const hasil = await sequelize.transaction(async (transaction) => {
        if (!Number.isInteger(Number(req.params.id))) throw { name: "NotFound", message: "Reward tidak ditemukan" };
        const reward = await Reward.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE });
        if (!reward) throw { name: "NotFound", message: "Reward tidak ditemukan" };
        const lewat = reward.berlaku_hingga && reward.berlaku_hingga < tanggalWib(0);
        if (!reward.status_aktif || lewat) throw { name: "BadRequest", message: "Reward tidak tersedia" };
        if (reward.kuota <= 0) throw { name: "BadRequest", message: "Kuota reward sudah habis" };

        const p = await pelangganSaya(req.user.id, transaction, true);
        if (p.saldo_poin < reward.poin_dibutuhkan) {
          throw { name: "BadRequest", message: `Poin kamu kurang ${reward.poin_dibutuhkan - p.saldo_poin} untuk menukar reward ini` };
        }

        await p.update({ saldo_poin: p.saldo_poin - reward.poin_dibutuhkan }, { transaction });
        await reward.update({ kuota: reward.kuota - 1 }, { transaction });
        const penukaran = await PenukaranPoin.create(
          {
            id_pelanggan: p.id_pelanggan,
            id_reward: reward.id_reward,
            kode_voucher: await kodeUnik(transaction),
            poin_digunakan: reward.poin_dibutuhkan,
            waktu_tukar: new Date(),
            status_penukaran: "aktif",
          },
          { transaction }
        );
        await RiwayatPoin.create(
          { id_pelanggan: p.id_pelanggan, jenis_aktivitas: "penukaran", jumlah_poin: -reward.poin_dibutuhkan, keterangan: `Tukar ${reward.nama_reward}`, tanggal: new Date() },
          { transaction }
        );
        return {
          id_penukaran: penukaran.id_penukaran,
          kode_voucher: penukaran.kode_voucher,
          status_penukaran: penukaran.status_penukaran,
          poin_digunakan: penukaran.poin_digunakan,
          nama_reward: reward.nama_reward,
          jenis_reward: reward.jenis_reward,
          berlaku_hingga: reward.berlaku_hingga,
          saldo: p.saldo_poin,
        };
      });
      res.status(201).json(hasil);
    } catch (error) {
      next(error);
    }
  }

  // GET /poin/voucher — voucher milik customer (aktif dulu)
  static async voucherSaya(req, res, next) {
    try {
      await tandaiKedaluwarsa();
      const p = await pelangganSaya(req.user.id);
      const rows = await PenukaranPoin.findAll({ where: { id_pelanggan: p.id_pelanggan }, include: [{ model: Reward }], order: [["waktu_tukar", "DESC"]] });
      const urut = { aktif: 0, terpakai: 1, kedaluwarsa: 2 };
      res.status(200).json(
        rows
          .map((v) => ({
            id_penukaran: v.id_penukaran,
            kode_voucher: v.kode_voucher,
            status_penukaran: v.status_penukaran,
            waktu_tukar: v.waktu_tukar,
            poin_digunakan: v.poin_digunakan,
            nama_reward: v.Reward.nama_reward,
            jenis_reward: v.Reward.jenis_reward,
            nilai_potongan: v.Reward.nilai_potongan,
            berlaku_hingga: v.Reward.berlaku_hingga,
          }))
          .sort((a, b) => urut[a.status_penukaran] - urut[b.status_penukaran])
      );
    } catch (error) {
      next(error);
    }
  }
}

module.exports = PoinController;
