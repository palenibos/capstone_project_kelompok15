const { User } = require("../models");
const { verifyToken } = require("../helpers/jwt");

const authentication = async (req, res, next) => {
  try {
    const { authorization } = req.headers;

    if (!authorization) {
      throw { name: "InvalidToken" };
    }

    const [bearer, token] = authorization.split(" ");

    if (bearer !== "Bearer" || !token) {
      throw { name: "InvalidToken" };
    }

    const payload = verifyToken(token);
    console.log(payload.id);
    const user = await User.findByPk(payload.id);

    if (!user) {
      throw { name: "InvalidToken" };
    }

    req.user = {
      id: user.id,
      role: user.role
    };

    // next();

  } catch (error) {
    next(error);
  }
};

module.exports = authentication;