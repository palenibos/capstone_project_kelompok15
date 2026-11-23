const { User } = require("../../models");
const { comparePassword, hashPassword } = require("../../helpers/bcrypt");
const { signToken } = require("../../helpers/jwt");

class UserController {

  static async login(req, res, next) {
    try {

      const { email, password } = req.body ?? {};

      if (!email) {
        throw { name: "BadRequest", message: "Email wajib diisi" };
      }

      if (typeof email !== "string") {
        throw { name: "BadRequest", message: "Email harus berupa teks" };
      }

      if (!password) {
        throw { name: "BadRequest", message: "Password wajib diisi" };
      }

      if (typeof password !== "string") {
        throw { name: "BadRequest", message: "Password harus berupa teks" };
      }

      const loginInfo = await User.scope("withPassword").findOne({
        where: {
          email
        }
      });

      if (!loginInfo || !(await comparePassword(password, loginInfo.password))) {
        throw { name: "Unauthorized", message: "Email atau password salah" };
      }

      res.status(200).json({
        access_token: signToken({ id: loginInfo.id })
      });

    } catch (error) {
      next(error);
    }
  }


  static async addUser(req, res, next) {
    try {

      const {
        username,
        email,
        password,
        phonenumber,
        address
      } = req.body;

      const registerinfo = await User.create({
        username,
        email,
        password,
        phonenumber,
        address,
      });

      res.status(200).json({
        id: registerinfo.id,
        email: registerinfo.email,
      });

    } catch (error) {

      next(error);
    }
  }

  static async getUserById(req, res, next) {
    try {

      const { id } = req.params;

      const user = await User.findByPk(id);

      if (!user) {
        throw { name: "NotFound" };
      }

      res.status(200).json(user);

    } catch (error) {
      next(error);
    }
  }

}

module.exports = UserController;