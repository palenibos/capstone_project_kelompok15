const {sign, verify} = require("jsonwebtoken")
let secret = process.env.JWT_SECRET

module.exports = {
    signToken: (payload) => {return sign(payload, secret)},
    verifyToken: (token) => {return verify(token, secret)}
};