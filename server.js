// server.js — entry point. Sets up Express (REST API), Socket.io (real-time),
// and serves the static frontend so the whole app runs from one process.

require("dotenv").config();
const path = require("path");
const http = require("http");
const express = require("express");
const cors = require("cors");
const jwt = require("jsonwebtoken");
const { Server } = require("socket.io");

const authRoutes = require("./routes/auth");
const buildTasksRouter = require("./routes/tasks");

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

app.use(cors());
app.use(express.json());

// ---- REST API ----
app.use("/api/auth", authRoutes);
app.use("/api/tasks", buildTasksRouter(io));

app.get("/api/health", (req, res) => res.json({ status: "ok", time: new Date().toISOString() }));

// ---- Serve frontend (static files, no build step) ----
const frontendDir = path.join(__dirname, "..", "frontend");
app.use(express.static(frontendDir));
app.get("*", (req, res, next) => {
  if (req.path.startsWith("/api")) return next();
  res.sendFile(path.join(frontendDir, "index.html"));
});

// ---- Socket.io auth & rooms ----
// Each client connects with its JWT (same one used for the REST API).
// We verify it, then place the socket in a private room "user:<id>" so
// task events only ever reach that user's own connected devices/tabs.
io.use((socket, next) => {
  const token = socket.handshake.auth?.token;
  if (!token) return next(new Error("Authentication required"));
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    socket.user = payload;
    next();
  } catch (err) {
    next(new Error("Invalid token"));
  }
});

io.on("connection", (socket) => {
  socket.join(`user:${socket.user.id}`);
  socket.on("disconnect", () => {});
});

const PORT = process.env.PORT || 4000;
server.listen(PORT, () => {
  console.log(`Task Manager server running on http://localhost:${PORT}`);
});
