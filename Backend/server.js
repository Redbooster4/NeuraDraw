const path = require("node:path");
require("dotenv").config({ path: path.join(__dirname, ".env") });
const http = require("http");
const mongoose = require("mongoose");
const { Server } = require("socket.io");
const app = require("./src/app.js");
const connectDB = require("./src/db/db.js");
const drawingSocket = require("./src/sockets/drawingSocket.js");
const { corsOrigin } = require("./src/config/cors.js");

const PORT = process.env.PORT || 3000;

const server = http.createServer(app);
const io = new Server(server, {
    maxHttpBufferSize: 5_000_000,
    cors: {
        origin: corsOrigin,
        methods: ["GET", "POST"],
        credentials: true,
    },
});
drawingSocket(io);

function shutdown(signal) {
    console.log(`${signal} received, shutting down gracefully...`);
    io.close(() => {
        server.close(async () => {
            try {
                await mongoose.connection.close();
            } catch (err) {
                console.error("Error closing MongoDB connection:", err);
            }
            process.exit(0);
        });
    });
    setTimeout(() => process.exit(1), 10000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

async function start() {
    if (!process.env.JWT_SECRET) {
        throw new Error("JWT_SECRET is not defined !!");
    }
    await connectDB();
    server.listen(PORT, () => {
        console.log(`Server running on Port ${PORT}`);
    });
}

start().catch((err) => {
    console.error("Failed to start server:", err);
    process.exit(1);
});

