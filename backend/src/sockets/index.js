const { Server } = require("socket.io");
const config = require("../config");
const db = require("../db");
const { verifyToken } = require("../middleware/auth");
const { saveLocation, lastLocation } = require("../services/tracking");

// Live tracking.
//  Customer app:  socket = io(API_URL, { auth: { token } });  socket.emit("track:join", { orderId });
//                 socket.on("location", (p) => moveMarker(p));   socket.on("status", (s) => ...)
//  Delivery app:  socket.emit("location", { orderId, lat, lng });   (every few seconds)
function initSockets(httpServer) {
  const io = new Server(httpServer, { cors: { origin: config.CORS_ORIGINS } });

  io.use(async (socket, next) => {
    try {
      const payload = verifyToken(socket.handshake.auth && socket.handshake.auth.token);
      const { rows } = await db.query("SELECT id, role, active FROM users WHERE id = $1", [payload.id]);
      if (!rows[0] || !rows[0].active) return next(new Error("unauthorized"));
      socket.user = { id: rows[0].id, role: rows[0].role };
      next();
    } catch (e) {
      next(new Error("unauthorized"));
    }
  });

  io.on("connection", (socket) => {
    socket.on("track:join", async ({ orderId } = {}, ack = () => {}) => {
      try {
        const o = (await db.query("SELECT * FROM orders WHERE id = $1", [orderId])).rows[0];
        const u = socket.user;
        if (!o || !(u.role === "admin" || o.user_id === u.id || o.assigned_to === u.id)) return ack({ error: "not allowed" });
        socket.join(`order:${o.id}`);
        ack({ ok: true, status: o.status, location: await lastLocation(o) });
      } catch (e) {
        ack({ error: "failed" });
      }
    });

    socket.on("location", async ({ orderId, lat, lng } = {}, ack = () => {}) => {
      try {
        if (socket.user.role !== "grocery_staff") return ack({ error: "not allowed" });
        if (typeof lat !== "number" || typeof lng !== "number" || Math.abs(lat) > 90 || Math.abs(lng) > 180) return ack({ error: "bad coordinates" });
        const o = (await db.query("SELECT * FROM orders WHERE id = $1", [orderId])).rows[0];
        if (!o || o.assigned_to !== socket.user.id || o.status !== "Out for delivery") return ack({ error: "not allowed" });
        await saveLocation(io, o, lat, lng);
        ack({ ok: true });
      } catch (e) {
        ack({ error: "failed" });
      }
    });
  });

  return io;
}

module.exports = { initSockets };
