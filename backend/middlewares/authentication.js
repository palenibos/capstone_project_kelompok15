const { User } = require("../models");
const { verifyToken } = require("../helpers/jwt");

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

    req.user = { id: user.id, role: user.role };
    next();
  } catch (error) {
    next(error);
  }
};

module.exports = authentication;
