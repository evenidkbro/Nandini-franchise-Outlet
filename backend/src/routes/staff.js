const router = require("express").Router();
const db = require("../db");
const { authRequired, requireRole } = require("../middleware/auth");
const { ah, bad, notFound, forbidden } = require("../utils/http");
const { isDate, coord } = require("../utils/validate");
const { today } = require("../utils/dates");
const { changeOrderStatus } = require("../services/orderStatus");
const { saveLocation } = require("../services/tracking");
const { notify } = require("../services/notify");

router.use(authRequired);

// ---------- Milk delivery staff ----------

// Today's (or ?date=) list: my assigned deliveries, grouped by slot then pincode.
router.get(
  "/milk",
  requireRole("milk_staff", "admin"),
  ah(async (req, res) => {
    const date = isDate(req.query.date) ? req.query.date : today();
    const { rows } = await db.query(
      `SELECT d.id, d.kind, d.slot, d.product_name, d.qty, d.address_text, d.pincode, d.lat, d.lng,
              d.status, d.payment_status, d.amount, u.name AS customer, u.phone
       FROM milk_deliveries d JOIN users u ON u.id = d.user_id
       WHERE d.delivery_date = $1 AND d.status <> 'Cancelled'
         AND ($2::text = 'admin' OR d.assigned_to = $3)
       ORDER BY d.slot, d.pincode, d.id`,
      [date, req.user.role, req.user.id]
    );
    const summary = rows.reduce((m, r) => ((m[r.product_name] = (m[r.product_name] || 0) + r.qty), m), {});
    res.json({ date, count: rows.length, packetsByProduct: summary, deliveries: rows });
  })
);

// Mark Delivered or Missed. body: { status: "Delivered" | "Missed" }
router.patch(
  "/milk/:id",
  requireRole("milk_staff", "admin"),
  ah(async (req, res) => {
    const { status } = req.body;
    if (!["Delivered", "Missed"].includes(status)) throw bad("Status must be Delivered or Missed");
    const d = (await db.query("SELECT * FROM milk_deliveries WHERE id = $1", [req.params.id])).rows[0];
    if (!d) throw notFound("Delivery not found");
    if (req.user.role !== "admin" && d.assigned_to !== req.user.id) throw forbidden("This delivery is not assigned to you");
    if (d.status === "Cancelled") throw bad("This delivery was cancelled");

    await db.query(
      `UPDATE milk_deliveries SET status = $1,
         delivered_at = CASE WHEN $1 = 'Delivered' THEN now() ELSE NULL END,
         payment_status = CASE WHEN $1 = 'Delivered' AND kind = 'onetime' AND payment_status = 'Pending' THEN 'Paid' ELSE payment_status END
       WHERE id = $2`,
      [status, d.id]
    );
    await notify(
      d.user_id,
      `Milk ${status.toLowerCase()}`,
      status === "Delivered"
        ? `Your ${d.product_name} x ${d.qty} was delivered.`
        : "We could not deliver your milk today. You can raise a complaint to get the day credited."
    );
    res.json({ ok: true });
  })
);

// ---------- Grocery delivery staff ----------

router.get(
  "/orders",
  requireRole("grocery_staff", "admin"),
  ah(async (req, res) => {
    const date = isDate(req.query.date) ? req.query.date : null;
    const { rows } = await db.query(
      `SELECT o.id, o.code, o.delivery_date, o.slot, o.status, o.address_text, o.pincode, o.lat, o.lng,
              o.total, o.payment_method, o.payment_status, u.name AS customer, u.phone
       FROM orders o JOIN users u ON u.id = o.user_id
       WHERE o.status NOT IN ('Cancelled','Delivered')
         AND ($1::text = 'admin' OR o.assigned_to = $2)
         AND ($3::date IS NULL OR o.delivery_date = $3)
       ORDER BY o.delivery_date, o.slot, o.id`,
      [req.user.role, req.user.id, date]
    );
    res.json({ orders: rows });
  })
);

// Move an order forward: Packed -> Out for delivery -> Delivered. body: { status }
router.patch(
  "/orders/:id/status",
  requireRole("grocery_staff", "admin"),
  ah(async (req, res) => {
    const o = await changeOrderStatus(req.app.get("io"), req.params.id, req.body.status, req.user);
    res.json({ order: o });
  })
);

// Phone sends its GPS position (also possible over Socket.IO). body: { orderId, lat, lng }
router.post(
  "/location",
  requireRole("grocery_staff"),
  ah(async (req, res) => {
    const [lat, lng] = coord(req.body.lat, req.body.lng);
    if (lat === null) throw bad("lat and lng are required");
    const o = (await db.query("SELECT * FROM orders WHERE id = $1", [req.body.orderId])).rows[0];
    if (!o) throw notFound("Order not found");
    if (o.assigned_to !== req.user.id) throw forbidden("This order is not assigned to you");
    if (o.status !== "Out for delivery") throw bad("Start the delivery (Out for delivery) before sharing location");
    res.json({ location: await saveLocation(req.app.get("io"), o, lat, lng) });
  })
);

module.exports = router;
