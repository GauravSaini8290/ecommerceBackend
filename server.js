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
const PORT = process.env.PORT || 5000;

const normalizeOrigin = (url) => url.trim().replace(/\/+$/, "");
const parseOrigins = (value) =>
    (value || "")
        .split(",")
        .map(normalizeOrigin)
        .filter(Boolean);

const allowedOrigins = [
    ...new Set([
        ...parseOrigins(process.env.FRONTEND_URL),
        ...parseOrigins(process.env.ADMIN_URL),
    ]),
];

// Render runs behind a reverse proxy; required for express-rate-limit client IP detection
app.set("trust proxy", 1);

app.use(express.json());
app.use(cookieParser());
app.use(cors({
    origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (allowedOrigins.includes(normalizeOrigin(origin))) {
            return callback(null, true);
        }
        const corsError = new Error("Not allowed by CORS");
        corsError.statusCode = 403;
        return callback(corsError);
    },
    credentials: true
}));

app.use("/product", productRouter)
app.use("/auth", authRouter)
app.use(errorMiddleWare)
connectDB()
    .then(() => {
        console.log("Database connected");

        app.listen(PORT, () => {
            console.log(`Server started on port ${PORT}`);
        });
    })
    .catch((error) => {
        console.log("Database connection failed:", error);
        process.exit(1);
    });




