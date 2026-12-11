const express = require("express");
const morgan = require("morgan")
const mongoose = require("mongoose")
const authRoute = require("./routes/auth.routes")
const cors = require("cors")
const cookieParser = require("cookie-parser")

const { corsOrigin } = require("./config/cors")

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);

const corsOptions = {
    origin: corsOrigin,
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
};

app.options("/{*path}", cors(corsOptions));
app.use(cors(corsOptions));

app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));

app.get("/", (req, res) => {
    res.status(200).json({
        service: "neuradraw-backend",
        status: "ok",
    });
});

app.get("/health", (req, res) => {
    const dbConnected = mongoose.connection.readyState === 1;
    res.status(dbConnected ? 200 : 503).json({
        status: dbConnected ? "ok" : "degraded",
        db: dbConnected ? "connected" : "disconnected",
    });
});

app.use("/api/auth", authRoute);

app.use((err, req, res, next) => {
    console.error("Unhandled server error:", err);
    if (res.headersSent) return next(err);
    const status = err.status || err.statusCode || 500;
    return res.status(status).json({
        message: status >= 500 ? "Internal server error" : err.message,
    });
});

module.exports = app;
