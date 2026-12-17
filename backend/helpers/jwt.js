const { sign, verify } = require("jsonwebtoken");

// Token login berlaku 1 hari (JWT_EXPIRES_IN, format "12h", "7d", dst.), setelah itu harus login lagi.
module.exports = {
  signToken: (payload) => sign(payload, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || "1d" }),
  verifyToken: (token) => verify(token, process.env.JWT_SECRET),
};
