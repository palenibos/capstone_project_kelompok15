const { Op } = require("sequelize");
const { User, Karyawan, Pelanggan, RiwayatRole, sequelize } = require("../../models");
const { ROLE_INTERNAL, JABATAN_BAWAAN, formatPengguna, teks, wajib, cekPassword, cekUnik } = require("../../helpers/pengguna");

const PESAN_ROLE = "Role harus admin, kasir, atau staff_operasional";

async function cariPengguna(id, transaction) {
  if (!Number.isInteger(Number(id))) throw { name: "NotFound" };
  const user = await User.findByPk(id, { include: [Karyawan, Pelanggan], transaction });
  if (!user) throw { name: "NotFound" };
  return user;
}

// Karyawan non-admin wajib punya baris karyawan (untuk presensi).
async function pastikanKaryawan(user, role, { jabatan, jam_masuk_jadwal } = {}, transaction) {
  if (role === "admin" && !user.Karyawan) return;
  const [baris] = await Karyawan.findOrCreate({
    where: { id_pengguna: user.id },
    defaults: { jabatan: jabatan || JABATAN_BAWAAN[role] || null, jam_masuk_jadwal: jam_masuk_jadwal || "08:00" },
    transaction,
  });
  const ubah = {};
  if (jabatan !== undefined) ubah.jabatan = jabatan;
  if (jam_masuk_jadwal !== undefined) ubah.jam_masuk_jadwal = jam_masuk_jadwal;
  if (Object.keys(ubah).length) await baris.update(ubah, { transaction });
}

async function jumlahAdminAktifSelain(id, transaction) {
  return User.count({ where: { role: "admin", isActive: true, id: { [Op.ne]: id } }, transaction });
}

class PenggunaController {
  // GET /users?role=&status=aktif|nonaktif&cari=
  static async daftar(req, res, next) {
    try {
      const { role, status, cari } = req.query;
      const where = {};
      if (role) where.role = role;
      if (status === "aktif") where.isActive = true;
      if (status === "nonaktif") where.isActive = false;
      if (cari) {
        const pola = `%${cari}%`;
        where[Op.or] = [{ fullName: { [Op.iLike]: pola } }, { username: { [Op.iLike]: pola } }, { email: { [Op.iLike]: pola } }];
      }
      const users = await User.findAll({ where, include: [Karyawan, Pelanggan], order: [["id", "ASC"]] });
      res.status(200).json(users.map(formatPengguna));
    } catch (error) {
      next(error);
    }
  }

  // GET /users/:id
  static async detail(req, res, next) {
    try {
      res.status(200).json(formatPengguna(await cariPengguna(req.params.id)));
    } catch (error) {
      next(error);
    }
  }

  // POST /users — admin menambah admin, kasir, atau staff operasional.
  static async tambah(req, res, next) {
    try {
      const body = req.body ?? {};
      const username = teks(body.username);
      const email = teks(body.email)?.toLowerCase?.() ?? body.email;

      wajib(teks(body.fullName), "Nama lengkap wajib diisi");
      wajib(username, "Username wajib diisi");
      wajib(email, "Email wajib diisi");
      if (!ROLE_INTERNAL.includes(body.role)) throw { name: "BadRequest", message: PESAN_ROLE };
      cekPassword(body.password);

      const id = await sequelize.transaction(async (transaction) => {
        await cekUnik({ email, username }, null, transaction);
        const user = await User.create(
          {
            fullName: teks(body.fullName),
            username,
            email,
            phoneNumber: teks(body.phoneNumber) || null,
            password: body.password,
            role: body.role,
          },
          { transaction }
        );
        if (body.role !== "admin") {
          await pastikanKaryawan(user, body.role, { jabatan: teks(body.jabatan) || undefined, jam_masuk_jadwal: body.jam_masuk_jadwal || undefined }, transaction);
        }
        return user.id;
      });

      res.status(201).json(formatPengguna(await cariPengguna(id)));
    } catch (error) {
      next(error);
    }
  }

  // PUT /users/:id — ubah data akun internal. Role diubah lewat PATCH /users/:id/role.
  static async ubah(req, res, next) {
    try {
      const body = req.body ?? {};
      await sequelize.transaction(async (transaction) => {
        const user = await cariPengguna(req.params.id, transaction);
        if (user.role === "customer") {
          throw { name: "Forbidden", message: "Data customer hanya dapat diubah oleh customer" };
        }

        const ubah = {};
        for (const kolom of ["fullName", "username", "phoneNumber", "address"]) {
          if (body[kolom] !== undefined) ubah[kolom] = teks(body[kolom]);
        }
        if (body.email !== undefined) ubah.email = teks(body.email)?.toLowerCase?.() ?? body.email;
        if (ubah.username === "") throw { name: "BadRequest", message: "Username wajib diisi" };
        if (body.password !== undefined && body.password !== "") {
          cekPassword(body.password);
          ubah.password = body.password;
        }

        await cekUnik({ email: ubah.email, username: ubah.username }, user.id, transaction);
        await user.update(ubah, { transaction });

        if (body.jabatan !== undefined || body.jam_masuk_jadwal !== undefined) {
          await pastikanKaryawan(user, user.role, { jabatan: body.jabatan, jam_masuk_jadwal: body.jam_masuk_jadwal }, transaction);
        }
      });
      res.status(200).json(formatPengguna(await cariPengguna(req.params.id)));
    } catch (error) {
      next(error);
    }
  }

  // PATCH /users/:id/status — { isActive: true|false }
  static async ubahStatus(req, res, next) {
    try {
      const { isActive } = req.body ?? {};
      if (typeof isActive !== "boolean") throw { name: "BadRequest", message: "Status harus true atau false" };

      const user = await cariPengguna(req.params.id);
      if (user.id === req.user.id && !isActive) {
        throw { name: "BadRequest", message: "Tidak dapat menonaktifkan akun sendiri" };
      }
      if (!isActive && user.role === "admin" && (await jumlahAdminAktifSelain(user.id)) === 0) {
        throw { name: "BadRequest", message: "Minimal harus ada satu admin aktif" };
      }

      await user.update({ isActive });
      res.status(200).json(formatPengguna(user));
    } catch (error) {
      next(error);
    }
  }

  // PATCH /users/:id/role — { role } ; perubahan dicatat di riwayat_role.
  static async ubahRole(req, res, next) {
    try {
      const { role } = req.body ?? {};
      if (!ROLE_INTERNAL.includes(role)) throw { name: "BadRequest", message: PESAN_ROLE };

      await sequelize.transaction(async (transaction) => {
        const user = await cariPengguna(req.params.id, transaction);
        if (user.role === "customer") throw { name: "BadRequest", message: "Role customer tidak dapat diubah" };
        if (user.role === role) return;
        if (user.role === "admin" && (await jumlahAdminAktifSelain(user.id, transaction)) === 0) {
          throw { name: "BadRequest", message: "Minimal harus ada satu admin aktif" };
        }

        const roleLama = user.role;
        await user.update({ role }, { transaction });
        // Jabatan lama (mis. "Kasir") tidak cocok lagi: pakai jabatan bawaan role baru.
        await pastikanKaryawan(user, role, { jabatan: JABATAN_BAWAAN[role] }, transaction);
        await RiwayatRole.create(
          { id_pengguna: user.id, role_lama: roleLama, role_baru: role, diubah_oleh: req.user.id, waktu: new Date() },
          { transaction }
        );
      });

      res.status(200).json(formatPengguna(await cariPengguna(req.params.id)));
    } catch (error) {
      next(error);
    }
  }

  // GET /riwayat-role — 50 perubahan role terbaru.
  static async riwayatRole(req, res, next) {
    try {
      const rows = await RiwayatRole.findAll({
        include: [
          { model: User, as: "pengguna", attributes: ["fullName", "username"] },
          { model: User, as: "pengubah", attributes: ["fullName", "username"] },
        ],
        order: [["waktu", "DESC"], ["id_riwayat_role", "DESC"]],
        limit: 50,
      });
      res.status(200).json(
        rows.map((r) => ({
          id_riwayat_role: r.id_riwayat_role,
          id_pengguna: r.id_pengguna,
          namaPengguna: r.pengguna?.fullName || r.pengguna?.username,
          role_lama: r.role_lama,
          role_baru: r.role_baru,
          diubahOleh: r.pengubah?.fullName || r.pengubah?.username || null,
          waktu: r.waktu,
        }))
      );
    } catch (error) {
      next(error);
    }
  }
}

module.exports = PenggunaController;
