import dotenv from "dotenv";
dotenv.config();
import express from "express";
import connectDB from "./config/database.js";
import productRouter from "./routes/productRoutes.js";
import cors from "cors"
import errorMiddleWare from "./middleware/errorMiddleware.js";
import { authRouter } from "./routes/authRouter.js";
import cookieParser from "cookie-parser";

const app = express();

app.use(express.json());
app.use(cookieParser());  
app.use(cors({
    origin: process.env.FRONTEND_URL,
    credentials: true
}))

app.use("/product", productRouter)
app.use("/auth", authRouter)
app.use(errorMiddleWare)
connectDB().then(() => {
    console.log("database connected")
    app.listen(process.env.PORT, () => {
        console.log(`Server started on port ${process.env.PORT}`);
    });
}).catch((error) => {
    console.log(error)
})




