const { Op } = require("sequelize");
const { BahanBaku, RiwayatStok, User, sequelize } = require("../../models");
const { formatBahan, ubahStok, perbaruiKetersediaanMenu, angka } = require("../../helpers/stok");

const namaUser = (u) => (u ? u.fullName || u.username : null);

async function cariBahan(id, transaction) {
  if (!Number.isInteger(Number(id))) throw { name: "NotFound" };
  const bahan = await BahanBaku.findByPk(id, { transaction });
  if (!bahan) throw { name: "NotFound" };
  return bahan;
}

function cekAngka(nilai, { wajib = true, pesanAngka, pesanNegatif }) {
  if (nilai === undefined || nilai === null || nilai === "") {
    if (wajib) throw { name: "BadRequest", message: pesanAngka };
    return undefined;
  }
  const n = typeof nilai === "number" ? nilai : typeof nilai === "string" && nilai.trim() !== "" ? Number(nilai) : NaN;
  if (!Number.isFinite(n)) throw { name: "BadRequest", message: pesanAngka };
  if (n < 0) throw { name: "BadRequest", message: pesanNegatif };
  return n;
}

// Nama bahan tidak boleh sama dengan bahan lain (tanpa membedakan huruf besar/kecil).
async function cekNamaUnik(nama, kecualiId, transaction) {
  const sama = sequelize.where(sequelize.fn("lower", sequelize.col("nama_bahan")), nama.toLowerCase());
  const where = kecualiId ? { [Op.and]: [sama, { id_bahan: { [Op.ne]: kecualiId } }] } : sama;
  if (await BahanBaku.findOne({ where, transaction })) throw { name: "BadRequest", message: "Nama bahan sudah ada" };
}

class StokController {
  // GET /stok — daftar bahan untuk staff operasional (tanpa data lain).
  static async daftarUntukStaff(req, res, next) {
    try {
      const bahan = await BahanBaku.findAll({ where: { status_aktif: true }, order: [["id_bahan", "ASC"]] });
      res.status(200).json(
        bahan.map((b) => ({ id_bahan: b.id_bahan, nama_bahan: b.nama_bahan, kategori_bahan: b.kategori_bahan, satuan: b.satuan, stok_saat_ini: angka(b.stok_saat_ini) }))
      );
    } catch (error) {
      next(error);
    }
  }

  // POST /stok/laporan — { items: [{ id_bahan, sisa_stok, catatan? }] }
  static async laporStok(req, res, next) {
    try {
      const items = (req.body ?? {}).items;
      if (!Array.isArray(items) || items.length === 0) throw { name: "BadRequest", message: "Isi sisa stok minimal satu bahan" };
      const bersih = items.map((it) => {
        const id_bahan = Number(it?.id_bahan);
        if (!Number.isInteger(id_bahan) || id_bahan < 1) throw { name: "BadRequest", message: "Bahan tidak ditemukan" };
        return {
          id_bahan,
          sisa: cekAngka(it?.sisa_stok, { pesanAngka: "Sisa stok harus berupa angka", pesanNegatif: "Sisa stok tidak boleh negatif" }),
          catatan: typeof it?.catatan === "string" && it.catatan.trim() ? it.catatan.trim() : null,
        };
      });
      // Kunci baris bahan berurutan id seperti saat pembayaran, agar tidak saling menunggu (deadlock).
      bersih.sort((a, b) => a.id_bahan - b.id_bahan);

      await sequelize.transaction(async (transaction) => {
        for (const it of bersih) {
          await ubahStok(
            { id_bahan: it.id_bahan, stokBaru: it.sisa, jenis: "opname", keterangan: it.catatan || "Laporan sisa stok", id_pengguna: req.user.id },
            transaction
          );
        }
        await perbaruiKetersediaanMenu(transaction);
      });
      res.status(201).json({ message: "Laporan stok terkirim", jumlah: bersih.length });
    } catch (error) {
      next(error);
    }
  }

  // GET /stok/laporan/saya — 30 laporan terakhir milik pengguna ini.
  static async laporanSaya(req, res, next) {
    try {
      const rows = await RiwayatStok.findAll({
        where: { id_pengguna: req.user.id, jenis_perubahan: "opname" },
        include: [{ model: BahanBaku, attributes: ["nama_bahan", "satuan"] }],
        order: [["waktu", "DESC"], ["id_riwayat_stok", "DESC"]],
        limit: 30,
      });
      res.status(200).json(
        rows.map((r) => ({
          id_riwayat_stok: r.id_riwayat_stok,
          nama_bahan: r.BahanBaku?.nama_bahan,
          satuan: r.BahanBaku?.satuan,
          stok_sebelum: angka(r.stok_sebelum),
          stok_sesudah: angka(r.stok_sesudah),
          jumlah: angka(r.jumlah),
          keterangan: r.keterangan,
          waktu: r.waktu,
        }))
      );
    } catch (error) {
      next(error);
    }
  }

  // GET /bahan-baku — admin: semua bahan + status + laporan staff terakhir.
  static async daftarAdmin(req, res, next) {
    try {
      const [bahan, laporan] = await Promise.all([
        BahanBaku.findAll({ order: [["id_bahan", "ASC"]] }),
        sequelize.query(
          `SELECT DISTINCT ON (r.id_bahan) r.id_bahan, r.waktu, r.stok_sesudah, coalesce(u."fullName", u.username) AS pelapor
           FROM riwayat_stok r LEFT JOIN "Users" u ON u.id = r.id_pengguna
           WHERE r.jenis_perubahan = 'opname'
           ORDER BY r.id_bahan, r.waktu DESC, r.id_riwayat_stok DESC`,
          { type: sequelize.QueryTypes.SELECT }
        ),
      ]);
      const per = Object.fromEntries(laporan.map((l) => [l.id_bahan, { waktu: l.waktu, pelapor: l.pelapor, stok: Number(l.stok_sesudah) }]));
      res.status(200).json(bahan.map((b) => formatBahan(b, { laporan_terakhir: per[b.id_bahan] || null })));
    } catch (error) {
      next(error);
    }
  }

  // GET /notifikasi/stok — bahan aktif yang stoknya <= minimum.
  static async notifikasi(req, res, next) {
    try {
      const bahan = await BahanBaku.findAll({
        where: sequelize.and({ status_aktif: true }, sequelize.where(sequelize.col("stok_saat_ini"), "<=", sequelize.col("stok_minimum"))),
        order: [["stok_saat_ini", "ASC"]],
      });
      res.status(200).json(bahan.map((b) => formatBahan(b)));
    } catch (error) {
      next(error);
    }
  }

  // POST /bahan-baku
  static async tambah(req, res, next) {
    try {
      const body = req.body ?? {};
      const nama = typeof body.nama_bahan === "string" ? body.nama_bahan.trim() : "";
      const satuan = typeof body.satuan === "string" ? body.satuan.trim() : "";
      if (!nama) throw { name: "BadRequest", message: "Nama bahan wajib diisi" };
      if (!satuan) throw { name: "BadRequest", message: "Satuan wajib diisi" };
      const stokAwal = cekAngka(body.stok_saat_ini, { wajib: false, pesanAngka: "Stok harus berupa angka", pesanNegatif: "Stok tidak boleh negatif" }) ?? 0;
      const minimum = cekAngka(body.stok_minimum, { wajib: false, pesanAngka: "Stok minimum harus berupa angka", pesanNegatif: "Stok minimum tidak boleh negatif" }) ?? 0;

      const bahan = await sequelize.transaction(async (transaction) => {
        await cekNamaUnik(nama, null, transaction);
        const b = await BahanBaku.create(
          { nama_bahan: nama, kategori_bahan: body.kategori_bahan?.trim?.() || null, satuan, stok_saat_ini: 0, stok_minimum: minimum, status_aktif: true },
          { transaction }
        );
        if (stokAwal > 0) {
          await ubahStok({ id_bahan: b.id_bahan, stokBaru: stokAwal, jenis: "masuk", keterangan: "Stok awal", id_pengguna: req.user.id }, transaction);
        }
        return b.reload({ transaction });
      });
      res.status(201).json(formatBahan(bahan));
    } catch (error) {
      next(error);
    }
  }

  // PUT /bahan-baku/:id — ubah data bahan (stok diubah lewat bahan masuk / laporan).
  static async ubah(req, res, next) {
    try {
      const body = req.body ?? {};
      const bahan = await cariBahan(req.params.id);
      const ubah = {};
      if (typeof body.nama_bahan === "string" && body.nama_bahan.trim()) {
        ubah.nama_bahan = body.nama_bahan.trim();
        await cekNamaUnik(ubah.nama_bahan, bahan.id_bahan);
      }
      if (typeof body.satuan === "string" && body.satuan.trim()) ubah.satuan = body.satuan.trim();
      if (body.kategori_bahan !== undefined) ubah.kategori_bahan = body.kategori_bahan?.trim?.() || null;
      const minimum = cekAngka(body.stok_minimum, { wajib: false, pesanAngka: "Stok minimum harus berupa angka", pesanNegatif: "Stok minimum tidak boleh negatif" });
      if (minimum !== undefined) ubah.stok_minimum = minimum;
      if (typeof body.status_aktif === "boolean") ubah.status_aktif = body.status_aktif;
      await bahan.update(ubah);
      res.status(200).json(formatBahan(bahan));
    } catch (error) {
      next(error);
    }
  }

  // POST /bahan-baku/:id/masuk — { jumlah, keterangan }
  static async bahanMasuk(req, res, next) {
    try {
      const body = req.body ?? {};
      const jumlah = typeof body.jumlah === "number" ? body.jumlah : Number(body.jumlah);
      if (!Number.isFinite(jumlah) || jumlah <= 0) throw { name: "BadRequest", message: "Jumlah masuk harus lebih dari 0" };

      const bahan = await sequelize.transaction(async (transaction) => {
        const b = await cariBahan(req.params.id, transaction);
        // Pakai selisih: ubahStok membaca stok setelah mengunci baris, jadi penjualan yang
        // selesai lebih dulu tidak tertimpa.
        const hasil = await ubahStok(
          {
            id_bahan: b.id_bahan,
            selisih: jumlah,
            jenis: "masuk",
            keterangan: (typeof body.keterangan === "string" && body.keterangan.trim()) || "Bahan masuk",
            id_pengguna: req.user.id,
          },
          transaction
        );
        await perbaruiKetersediaanMenu(transaction);
        return hasil;
      });
      res.status(201).json(formatBahan(bahan));
    } catch (error) {
      next(error);
    }
  }

  // GET /bahan-baku/:id/riwayat
  static async riwayat(req, res, next) {
    try {
      const bahan = await cariBahan(req.params.id);
      const rows = await RiwayatStok.findAll({
        where: { id_bahan: bahan.id_bahan },
        include: [{ model: User, attributes: ["fullName", "username"] }],
        order: [["waktu", "DESC"], ["id_riwayat_stok", "DESC"]],
        limit: 100,
      });
      res.status(200).json(
        rows.map((r) => ({
          id_riwayat_stok: r.id_riwayat_stok,
          jenis_perubahan: r.jenis_perubahan,
          jumlah: angka(r.jumlah),
          stok_sebelum: angka(r.stok_sebelum),
          stok_sesudah: angka(r.stok_sesudah),
          keterangan: r.keterangan,
          waktu: r.waktu,
          pelapor: namaUser(r.User),
        }))
      );
    } catch (error) {
      next(error);
    }
  }
}

module.exports = StokController;
