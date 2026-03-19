import express from "express";
import http from "http";
import { Server } from "socket.io";
import mongoose from "mongoose";
import cors from "cors";
import dotenv from "dotenv";
import { gameSocket } from "./socket/gameSocket.js";
import { ServerToClientEvents, ClientToServerEvents } from "./types/index.js";

dotenv.config();

const app = express();

app.use(cors());
app.use(express.json());

// HTTP server
const server = http.createServer(app);

// Socket.IO with TypeScript types
const io = new Server<ClientToServerEvents, ServerToClientEvents>(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

// Connect socket logic
gameSocket(io);

// Database connection
mongoose
  .connect(process.env.MONGO_URI || "mongodb://localhost:27017/skribbl")
  .then(() => {
    console.log("MongoDB Connected");
  })
  .catch((err) => {
    console.error("DB Error:", err);
  });

// Test route
app.get("/", (req, res) => {
  res.send("Skribbl.io Clone Server Running");
});

// Health check
app.get("/health", (req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// Port
const PORT = process.env.PORT || 5002;

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
