const { User } = require("../../models");
const { comparePassword, hashPassword } = require("../../helpers/bcrypt");
const { signToken } = require("../../helpers/jwt");

class UserController { // syntax class untuk membuat class UserController API

  static async login(req, res, next) {
    try {

      const { email, password } = req.body; // Object destructuring yang digunakan untuk mengambil data dari request

      if (!email) {
        throw ({ name: "Bad Request Email" });
      }

      if (!password) {
        throw ({ name: "Bad Request Password" });
      }

      let loginInfo = await User.findOne({
        where: {
          email
        }
      });

      if (!loginInfo || !(await comparePassword(password, loginInfo.password))) {
        throw ({ name: "Unauthorized Incorrect" });
      }

      res.status(200).json({
        access_token: signToken({ id: loginInfo.id })
      });

    } catch (error) {
      next(error);
    }
  }


  static async addUser(req, res, next) {
    try { // try catch untuk menangani error yang mungkin terjadi saat mengambil data user dari database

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

      console.error(error);

      next(error);
    }
  }
}

module.exports = UserController;