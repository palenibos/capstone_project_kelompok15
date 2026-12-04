const { Op } = require("sequelize");
const { Transaksi, Pelanggan, RiwayatPoin, sequelize } = require("../../models");
const { tandaiKedaluwarsa, validasiVoucher, pakaiTiket } = require("../../helpers/voucher");
const { sertakanLengkap, formatTransaksi, buatTransaksi, catatPembayaran } = require("../../helpers/transaksi");
const tanggalWib = require("../../helpers/tanggalWib");
const { normalHp } = require("../../helpers/pengguna");
const KAFE = require("../../config/kafe");

const LABEL = { menunggu_pembayaran: "menunggu pembayaran", diproses: "diproses", siap_diambil: "siap diambil", selesai: "selesai", batal: "batal" };
const BOLEH = { menunggu_pembayaran: ["batal"], diproses: ["siap_diambil"], siap_diambil: ["selesai"], selesai: [], batal: [] };

async function cariTransaksi(id, transaction, lock = false) {
  if (!Number.isInteger(Number(id))) throw { name: "NotFound", message: "Transaksi tidak ditemukan" };
  const t = await Transaksi.findByPk(id, { transaction, ...(lock ? { lock: transaction.LOCK.UPDATE } : {}) });
  if (!t) throw { name: "NotFound", message: "Transaksi tidak ditemukan" };
  return t;
}

// No HP yang diketik kasir (boleh berspasi/strip/+62) -> id_pelanggan, atau null bila kosong.
async function pelangganDariHp(noHp, transaction) {
  const hp = normalHp(noHp);
  if (!hp) return null;
  const p = await Pelanggan.findOne({ where: { no_hp: hp }, transaction });
  if (!p) throw { name: "BadRequest", message: "Nomor HP belum terdaftar sebagai customer" };
  return p.id_pelanggan;
}

const lengkap = async (id) => formatTransaksi(await Transaksi.findByPk(id, { include: sertakanLengkap }));

class PosController {
  // POST /pos/transaksi — pesanan di kasir, langsung dibayar.
  // { jenis_pesanan, items, no_hp?, catatan?, pembayaran: { metode, nominal_bayar? } }
  static async buat(req, res, next) {
    try {
      const body = req.body ?? {};
      if (body.kode_voucher) await tandaiKedaluwarsa();
      const id = await sequelize.transaction(async (transaction) => {
        const id_pelanggan = await pelangganDariHp(body.no_hp, transaction);
        const t = await buatTransaksi(
          { items: body.items, jenis_pesanan: body.jenis_pesanan, sumber: "kasir", id_pelanggan, catatan: body.catatan, kode_voucher: body.kode_voucher },
          transaction
        );
        await catatPembayaran(t, body.pembayaran, req.user.id, transaction);
        return t.id_transaksi;
      });
      res.status(201).json(await lengkap(id));
    } catch (error) {
      next(error);
    }
  }

  // POST /pos/voucher/cek — { kode_voucher, no_hp? } -> info voucher & pemiliknya
  static async cekVoucher(req, res, next) {
    try {
      const body = req.body ?? {};
      if (!body.kode_voucher) throw { name: "BadRequest", message: "Kode voucher wajib diisi" };
      await tandaiKedaluwarsa();
      const id_pelanggan = await pelangganDariHp(body.no_hp);
      const v = await validasiVoucher({ kode: body.kode_voucher, id_pelanggan, mode: "kasir", terimaTiket: true });
      res.status(200).json(v.info);
    } catch (error) {
      next(error);
    }
  }

  // POST /pos/voucher/tiket — { kode_voucher } -> tiket event ditandai terpakai
  static async pakaiTiket(req, res, next) {
    try {
      await tandaiKedaluwarsa();
      const info = await sequelize.transaction((transaction) => pakaiTiket((req.body ?? {}).kode_voucher, transaction));
      res.status(200).json(info);
    } catch (error) {
      next(error);
    }
  }

  // POST /pos/transaksi/:id/bayar — membayar pesanan website. { metode, nominal_bayar? }
  static async bayar(req, res, next) {
    try {
      await tandaiKedaluwarsa();
      await sequelize.transaction(async (transaction) => {
        const t = await cariTransaksi(req.params.id, transaction, true);
        await catatPembayaran(t, req.body ?? {}, req.user.id, transaction);
      });
      res.status(200).json(await lengkap(req.params.id));
    } catch (error) {
      next(error);
    }
  }

  // PATCH /pos/transaksi/:id/status — { status }
  static async ubahStatus(req, res, next) {
    try {
      const { status } = req.body ?? {};
      if (!LABEL[status]) throw { name: "BadRequest", message: "Status tidak dikenal" };
      await sequelize.transaction(async (transaction) => {
        const t = await cariTransaksi(req.params.id, transaction, true);
        if (!BOLEH[t.status_pesanan].includes(status)) {
          throw { name: "BadRequest", message: `Status ${LABEL[t.status_pesanan]} tidak dapat diubah menjadi ${LABEL[status]}` };
        }
        await t.update({ status_pesanan: status }, { transaction });
      });
      res.status(200).json(await lengkap(req.params.id));
    } catch (error) {
      next(error);
    }
  }

  // GET /pos/transaksi?tanggal=YYYY-MM-DD&status= — default hari ini (WIB).
  static async daftar(req, res, next) {
    try {
      const tanggal = /^\d{4}-\d{2}-\d{2}$/.test(req.query.tanggal || "") ? req.query.tanggal : tanggalWib(0);
      const where = {
        [Op.and]: [sequelize.where(sequelize.literal(`("Transaksi"."tanggal_waktu" AT TIME ZONE 'Asia/Jakarta')::date`), "=", tanggal)],
      };
      if (LABEL[req.query.status]) where.status_pesanan = req.query.status;
      const rows = await Transaksi.findAll({ where, include: sertakanLengkap, order: [["tanggal_waktu", "DESC"], ["id_transaksi", "DESC"]], limit: 500 });
      res.status(200).json(rows.map(formatTransaksi));
    } catch (error) {
      next(error);
    }
  }

  // GET /pos/pesanan-masuk — pesanan website yang menunggu pembayaran (terlama dulu).
  static async pesananMasuk(req, res, next) {
    try {
      const rows = await Transaksi.findAll({
        where: { sumber_pesanan: "website", status_pesanan: "menunggu_pembayaran" },
        include: sertakanLengkap,
        order: [["tanggal_waktu", "ASC"]],
      });
      res.status(200).json(rows.map(formatTransaksi));
    } catch (error) {
      next(error);
    }
  }

  // GET /pos/transaksi/:id/struk
  static async struk(req, res, next) {
    try {
      await cariTransaksi(req.params.id);
      const t = await lengkap(req.params.id);
      if (!t.pembayaran) throw { name: "BadRequest", message: "Transaksi belum dibayar" };
      const poin = await RiwayatPoin.sum("jumlah_poin", { where: { id_transaksi: t.id_transaksi, jenis_aktivitas: "transaksi" } });
      res.status(200).json({ kafe: KAFE, ...t, poin_didapat: poin || 0 });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = PosController;
