const db = require("../db");
const { etaMinutes } = require("./geo");

// Stores the delivery partner's latest position and pushes it to everyone watching this order.
async function saveLocation(io, order, lat, lng) {
  await db.query(
    `INSERT INTO order_tracking (order_id, lat, lng, updated_at) VALUES ($1,$2,$3, now())
     ON CONFLICT (order_id) DO UPDATE SET lat = EXCLUDED.lat, lng = EXCLUDED.lng, updated_at = now()`,
    [order.id, lat, lng]
  );
  const payload = {
    orderId: order.id,
    lat,
    lng,
    etaMinutes: etaMinutes(lat, lng, order.lat, order.lng),
    updatedAt: new Date().toISOString(),
  };
  if (io) io.to(`order:${order.id}`).emit("location", payload);
  return payload;
}

async function lastLocation(order) {
  const { rows } = await db.query("SELECT lat, lng, updated_at FROM order_tracking WHERE order_id = $1", [order.id]);
  if (!rows[0]) return null;
  return {
    orderId: order.id,
    lat: rows[0].lat,
    lng: rows[0].lng,
    etaMinutes: etaMinutes(rows[0].lat, rows[0].lng, order.lat, order.lng),
    updatedAt: rows[0].updated_at,
  };
}

module.exports = { saveLocation, lastLocation };
