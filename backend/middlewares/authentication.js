const { User } = require("../models");
const { verifyToken } = require("../helpers/jwt");

// Role dan status dibaca ulang dari database di setiap permintaan, sehingga
// perubahan role atau penonaktifan akun langsung berlaku tanpa menunggu token kedaluwarsa.
const authentication = async (req, res, next) => {
  try {
    const [skema, token] = (req.headers.authorization || "").split(" ");

    if (skema !== "Bearer" || !token) {
      throw { name: "Unauthorized" };
    }

    const payload = verifyToken(token);
    const user = await User.findByPk(payload.id);

    if (!user) {
      throw { name: "Unauthorized", message: "Token tidak valid" };
    }
    if (!user.isActive) {
      throw { name: "Unauthorized", message: "Akun dinonaktifkan" };
    }

    req.user = { id: user.id, role: user.role };
    next();
  } catch (error) {
    next(error);
  }
};

module.exports = authentication;
