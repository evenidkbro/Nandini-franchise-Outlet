const db = require("../db");
const { bad, notFound, forbidden } = require("../utils/http");
const { notify } = require("./notify");

const FLOW = ["Placed", "Packed", "Out for delivery", "Delivered"];

// Moves a grocery order to a new status. Staff can only move forward one step on orders
// assigned to them. Admin can set any status (except re-opening a cancelled order).
async function changeOrderStatus(io, orderId, newStatus, actor) {
  const { rows } = await db.query("SELECT * FROM orders WHERE id = $1", [orderId]);
  const order = rows[0];
  if (!order) throw notFound("Order not found");
  if (!FLOW.includes(newStatus) && newStatus !== "Cancelled") throw bad("Unknown status");
  if (order.status === "Cancelled" || order.status === "Delivered") throw bad(`Order is already ${order.status}`);

  if (actor.role === "grocery_staff") {
    if (order.assigned_to !== actor.id) throw forbidden("This order is not assigned to you");
    if (FLOW.indexOf(newStatus) !== FLOW.indexOf(order.status) + 1) throw bad("You can only move to the next step");
  }
  if (newStatus === "Cancelled" && actor.role !== "admin") throw forbidden();

  const deliveredNow = newStatus === "Delivered";
  await db.query(
    `UPDATE orders SET status = $1,
       payment_status = CASE WHEN $2 AND payment_method = 'COD' THEN 'Paid' ELSE payment_status END,
       delivered_at = CASE WHEN $2 THEN now() ELSE delivered_at END
     WHERE id = $3`,
    [newStatus, deliveredNow, orderId]
  );

  const text = {
    Packed: "Your order is packed and will leave soon.",
    "Out for delivery": "Your order is out for delivery. Track it live in the app.",
    Delivered: "Your order was delivered. Thank you for shopping with Nandini!",
    Cancelled: "Your order was cancelled.",
  }[newStatus];
  if (text) await notify(order.user_id, `Order ${order.code}: ${newStatus}`, text);
  if (io) io.to(`order:${orderId}`).emit("status", { orderId, status: newStatus });
  return { ...order, status: newStatus };
}

module.exports = { changeOrderStatus, FLOW };
