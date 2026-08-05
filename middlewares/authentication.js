const {User} = require ('../models')
const {signToken, verifyToken} = require('../helpers/jwt')

const authentication = async (req, res, next) => {
    try {
        let tokenAccess = req.headers.access_token

        if (!tokenAccess) {
            throw {name: "InvalidToken"}
        }

        const [bearer, token] = tokenAccess.split(" ")

        if (bearer !== "Bearer") {
            throw {name: "InvalidToken"}
        }
    }

    const payload = verifyToken(token);

    const user = await User. findByPk(payload.id);

    if (!user) {
        throw {name: "InvalidToken"}
    }

    req.user = {id: user.id, role: user.role};
    next()
    } catch (error) {
      next (error)
    }

    mdodule.exports = authentication;




       