const { Reward, PenukaranPoin, Pelanggan, User, sequelize } = require("../../models");
const { tandaiKedaluwarsa } = require("../../helpers/voucher");

const JENIS = ["voucher", "menu_gratis", "event"];

function validasi(body, sebagian = false) {
  const data = {};
  const ada = (k) => body[k] !== undefined;
  if (!sebagian || ada("nama_reward")) {
    if (typeof body.nama_reward !== "string" || !body.nama_reward.trim()) throw { name: "BadRequest", message: "Nama reward wajib diisi" };
    data.nama_reward = body.nama_reward.trim();
  }
  if (!sebagian || ada("jenis_reward")) {
    if (!JENIS.includes(body.jenis_reward)) throw { name: "BadRequest", message: "Jenis reward harus voucher, menu_gratis, atau event" };
    data.jenis_reward = body.jenis_reward;
  }
  if (!sebagian || ada("poin_dibutuhkan")) {
    if (!Number.isInteger(body.poin_dibutuhkan) || body.poin_dibutuhkan <= 0) throw { name: "BadRequest", message: "Poin dibutuhkan harus bilangan bulat lebih dari 0" };
    data.poin_dibutuhkan = body.poin_dibutuhkan;
  }
  if (!sebagian || ada("nilai_potongan")) {
    const n = body.nilai_potongan ?? 0;
    if (!Number.isInteger(n) || n < 0) throw { name: "BadRequest", message: "Nilai potongan harus bilangan bulat 0 atau lebih" };
    data.nilai_potongan = n;
  }
  if (!sebagian || ada("kuota")) {
    if (!Number.isInteger(body.kuota) || body.kuota < 0) throw { name: "BadRequest", message: "Kuota harus bilangan bulat 0 atau lebih" };
    data.kuota = body.kuota;
  }
  if (ada("berlaku_hingga")) {
    const b = body.berlaku_hingga;
    if (b !== null && b !== "" && !(/^\d{4}-\d{2}-\d{2}$/.test(b) && !Number.isNaN(Date.parse(b)))) throw { name: "BadRequest", message: "Tanggal berlaku harus YYYY-MM-DD" };
    data.berlaku_hingga = b || null;
  }
  if (ada("status_aktif")) {
    if (typeof body.status_aktif !== "boolean") throw { name: "BadRequest", message: "Status aktif harus true atau false" };
    data.status_aktif = body.status_aktif;
  }
  return data;
}

async function denganJumlah(where = {}) {
  const rows = await Reward.findAll({ where, order: [["id_reward", "ASC"]] });
  const hitung = await sequelize.query(
    `SELECT id_reward, count(*)::int AS ditukar, count(*) FILTER (WHERE status_penukaran = 'terpakai')::int AS terpakai FROM penukaran_poin GROUP BY id_reward`,
    { type: sequelize.QueryTypes.SELECT }
  );
  const per = Object.fromEntries(hitung.map((h) => [h.id_reward, h]));
  return rows.map((r) => ({ ...r.toJSON(), ditukar: per[r.id_reward]?.ditukar || 0, terpakai: per[r.id_reward]?.terpakai || 0 }));
}

class RewardController {
  // GET /reward — semua reward (admin)
  static async daftar(req, res, next) {
    try {
      res.status(200).json(await denganJumlah());
    } catch (error) {
      next(error);
    }
  }

  // POST /reward
  static async tambah(req, res, next) {
    try {
      const data = validasi(req.body ?? {});
      const r = await Reward.create({ status_aktif: true, ...data, ...(typeof req.body.status_aktif === "boolean" ? { status_aktif: req.body.status_aktif } : {}) });
      res.status(201).json((await denganJumlah({ id_reward: r.id_reward }))[0]);
    } catch (error) {
      next(error);
    }
  }

  // PUT /reward/:id — ubah sebagian field
  static async ubah(req, res, next) {
    try {
      if (!Number.isInteger(Number(req.params.id))) throw { name: "NotFound" };
      const r = await Reward.findByPk(req.params.id);
      if (!r) throw { name: "NotFound", message: "Reward tidak ditemukan" };
      await r.update(validasi(req.body ?? {}, true));
      res.status(200).json((await denganJumlah({ id_reward: r.id_reward }))[0]);
    } catch (error) {
      next(error);
    }
  }

  // GET /reward/penukaran — 50 penukaran terbaru
  static async penukaran(req, res, next) {
    try {
      await tandaiKedaluwarsa();
      const rows = await PenukaranPoin.findAll({
        include: [{ model: Reward, attributes: ["nama_reward"] }, { model: Pelanggan, include: [{ model: User, attributes: ["fullName", "username"] }] }],
        order: [["waktu_tukar", "DESC"], ["id_penukaran", "DESC"]],
        limit: 50,
      });
      res.status(200).json(
        rows.map((v) => ({
          id_penukaran: v.id_penukaran,
          kode_voucher: v.kode_voucher,
          customer: v.Pelanggan?.User?.fullName || v.Pelanggan?.User?.username || "-",
          nama_reward: v.Reward?.nama_reward,
          poin_digunakan: v.poin_digunakan,
          waktu_tukar: v.waktu_tukar,
          status_penukaran: v.status_penukaran,
        }))
      );
    } catch (error) {
      next(error);
    }
  }
}

module.exports = RewardController;
