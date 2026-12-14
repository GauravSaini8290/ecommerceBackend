
import jwt from "jsonwebtoken"
import User from "../models/users.js"
const getAuth = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization
        const bearerToken =
            authHeader && authHeader.startsWith("Bearer ")
                ? authHeader.slice(7).trim()
                : null
        const token = req.cookies?.token || bearerToken
        if (!token) {
            return res.status(401).json({
                message: "invalid creadentials "
            })
        }
        const decoded = jwt.verify(token, process.env.JWT_SECRET)

        const user = await User.findById(decoded.id).select("-password")
        if (!user) {
            return res.status(401).json({
                message: "invalid creadentials "
            })
        }
        req.user = user

        next()
    } catch (error) {
        res.status(401).json({
            message: "invalid creadentials "
        })
    }

}
export default getAuth