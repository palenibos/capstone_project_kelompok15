const { User, Karyawan, Pelanggan, sequelize } = require("../../models");
const { comparePassword } = require("../../helpers/bcrypt");
const { signToken } = require("../../helpers/jwt");
const { formatPengguna, teks, wajib, cekPassword, cekUnik, normalHp } = require("../../helpers/pengguna");

class UserController {
  // POST /login — identitas berupa email atau username.
  static async login(req, res, next) {
    try {
      const body = req.body ?? {};
      const identitas = body.email ?? body.username;
      const { password } = body;

      if (!identitas) throw { name: "BadRequest", message: "Email atau username wajib diisi" };
      if (typeof identitas !== "string") throw { name: "BadRequest", message: "Email atau username harus berupa teks" };
      if (!password) throw { name: "BadRequest", message: "Password wajib diisi" };
      if (typeof password !== "string") throw { name: "BadRequest", message: "Password harus berupa teks" };

      const kunci = identitas.includes("@") ? { email: identitas.trim().toLowerCase() } : { username: identitas.trim() };
      const user = await User.scope("withPassword").findOne({ where: kunci });

      if (!user || !comparePassword(password, user.password)) {
        throw { name: "Unauthorized", message: "Email atau password salah" };
      }
      if (!user.isActive) {
        throw { name: "Forbidden", message: "Akun dinonaktifkan" };
      }

      res.status(200).json({
        access_token: signToken({ id: user.id, role: user.role }),
        user: { id: user.id, username: user.username, email: user.email, fullName: user.fullName, role: user.role },
      });
    } catch (error) {
      next(error);
    }
  }

  // POST /register — pendaftaran mandiri customer. Role selalu "customer".
  static async register(req, res, next) {
    try {
      const body = req.body ?? {};
      const username = teks(body.username);
      const email = teks(body.email)?.toLowerCase?.() ?? body.email;
      const fullName = teks(body.fullName) || null;

      wajib(username, "Username wajib diisi");
      wajib(email, "Email wajib diisi");
      wajib(body.password, "Password wajib diisi");
      cekPassword(body.password);
      const phoneNumber = normalHp(body.phoneNumber);

      const user = await sequelize.transaction(async (transaction) => {
        await cekUnik({ email, username }, null, transaction);
        if (phoneNumber && (await Pelanggan.findOne({ where: { no_hp: phoneNumber }, transaction }))) {
          throw { name: "BadRequest", message: "Nomor HP sudah terdaftar" };
        }
        const dibuat = await User.create(
          { username, email, fullName, phoneNumber, password: body.password, role: "customer" },
          { transaction }
        );
        await Pelanggan.create({ id_pengguna: dibuat.id, no_hp: phoneNumber, saldo_poin: 0 }, { transaction });
        return dibuat;
      });

      res.status(201).json({ id: user.id, username: user.username, email: user.email, fullName: user.fullName, role: user.role });
    } catch (error) {
      next(error);
    }
  }

  // GET /me — data pengguna yang sedang login.
  static async me(req, res, next) {
    try {
      const user = await User.findByPk(req.user.id, { include: [Karyawan, Pelanggan] });
      res.status(200).json(formatPengguna(user));
    } catch (error) {
      next(error);
    }
  }
}

module.exports = UserController;
