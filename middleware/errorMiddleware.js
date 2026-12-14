const errorMiddleWare = (err, req, res, next) => {
    const statusCode = err.statusCode || 500
    let message = err.message || "internal server error"
    res.status(statusCode).json({
        message: message
    })
}
export default errorMiddleWare