const router = require("express").Router();
const crypto = require("crypto");
const db = require("../db");
const config = require("../config");
const { authRequired, requireRole } = require("../middleware/auth");
const { ah, bad, notFound, forbidden } = require("../utils/http");
const { isDate, isInt } = require("../utils/validate");
const { today, slotTooSoon } = require("../utils/dates");
const { deliveryFee, money } = require("../services/pricing");
const { notify } = require("../services/notify");
const { lastLocation } = require("../services/tracking");
const { areaCenter } = require("../services/geo");

router.use(authRequired);

async function loadOrderForUser(id, user) {
  const { rows } = await db.query("SELECT * FROM orders WHERE id = $1", [id]);
  const o = rows[0];
  if (!o) throw notFound("Order not found");
  const allowed = user.role === "admin" || o.user_id === user.id || o.assigned_to === user.id;
  if (!allowed) throw forbidden();
  return o;
}

async function withItems(order) {
  const { rows } = await db.query(
    "SELECT product_id, name, unit, price, qty FROM order_items WHERE order_id = $1 ORDER BY id",
    [order.id]
  );
  return { ...order, items: rows };
}

// Place a grocery order.
// body: { items:[{productId, qty}], addressId, deliveryDate:"YYYY-MM-DD", slot, paymentMethod:"COD"|"ONLINE" }
router.post(
  "/",
  requireRole("customer"),
  ah(async (req, res) => {
    const { items, addressId, deliveryDate, slot, paymentMethod = "COD" } = req.body;
    if (!Array.isArray(items) || items.length === 0) throw bad("Your cart is empty");
    if (items.length > 50) throw bad("Too many items");
    if (!config.SLOT_LABELS.includes(slot)) throw bad("Choose a delivery slot between 6 AM and 12 PM");
    if (!["COD", "ONLINE"].includes(paymentMethod)) throw bad("Invalid payment method");
        if (paymentMethod === "ONLINE" && !(config.RAZORPAY_KEY_ID && config.RAZORPAY_KEY_SECRET) && process.env.DEMO_PAYMENTS !== "1")
      throw bad("Online payment is not available right now. Choose Cash on Delivery.");
    if (!isDate(deliveryDate) || deliveryDate < today()) throw bad("Choose a valid delivery date");
    if (slotTooSoon(deliveryDate, slot)) throw bad("That slot is too soon. Choose a later slot or date.");

    // merge duplicate lines
    const wanted = new Map();
    for (const it of items) {
      if (!isInt(it.productId, 1, 1e9) || !isInt(it.qty, 1, 50)) throw bad("Invalid item in cart");
      wanted.set(it.productId, (wanted.get(it.productId) || 0) + it.qty);
    }

    const order = await db.tx(async (c) => {
      const a = (await c.query("SELECT * FROM addresses WHERE id = $1 AND user_id = $2", [addressId, req.user.id])).rows[0];
      if (!a) throw bad("Select a delivery address");
      const area = (await c.query("SELECT 1 FROM service_areas WHERE pincode = $1 AND active", [a.pincode])).rows[0];
      if (!area) throw bad(`Sorry, we do not deliver to ${a.pincode} yet.`);
            const center = areaCenter(a.pincode);

      const ids = [...wanted.keys()];
      const products = (
        await c.query("SELECT * FROM products WHERE id = ANY($1) AND active ORDER BY id FOR UPDATE", [ids])
      ).rows;
      if (products.length !== ids.length) throw bad("Some items are no longer available");

      let subtotal = 0;
      for (const p of products) {
        const qty = wanted.get(p.id);
        if (!p.is_milk && p.stock < qty) throw bad(`Only ${p.stock} left of ${p.name}`);
        subtotal += p.price * qty;
      }
      subtotal = money(subtotal);
      const fee = deliveryFee(subtotal);
      const code = "NAN" + crypto.randomBytes(3).toString("hex").toUpperCase();

      const o = (
        await c.query(
          `INSERT INTO orders (code, user_id, address_label, address_text, pincode, lat, lng, delivery_date, slot,
                               payment_method, subtotal, delivery_fee, total)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
          [code, req.user.id, a.label, a.text, a.pincode, a.lat ?? center[0], a.lng ?? center[1], deliveryDate, slot, paymentMethod, subtotal, fee, money(subtotal + fee)]
        )
      ).rows[0];

      for (const p of products) {
        const qty = wanted.get(p.id);
        await c.query("INSERT INTO order_items (order_id, product_id, name, unit, price, qty) VALUES ($1,$2,$3,$4,$5,$6)", [
          o.id, p.id, p.name, p.unit, p.price, qty,
        ]);
        await c.query("UPDATE products SET stock = stock - $1 WHERE id = $2 AND NOT is_milk", [qty, p.id]);
      }
      return o;
    });

        await db.query(
      `UPDATE orders SET assigned_to = (
         SELECT u.id FROM users u WHERE u.role = 'grocery_staff' AND u.active
         ORDER BY (SELECT COUNT(*) FROM orders x WHERE x.assigned_to = u.id AND x.status NOT IN ('Delivered','Cancelled')), u.id LIMIT 1)
       WHERE id = $1`,
      [order.id]
    );
    await notify(req.user.id, `Order ${order.code} placed`, `We will deliver on ${order.delivery_date}, ${order.slot}.`);
    res.status(201).json({ order: await withItems(order) });
  })
);

// My orders (customers) / orders assigned to me (grocery staff) / all (admin)
router.get(
  "/",
  ah(async (req, res) => {
    let where = "o.user_id = $1";
    if (req.user.role === "admin") where = "$1::int IS NOT NULL";
    if (req.user.role === "grocery_staff") where = "o.assigned_to = $1";
    const { rows } = await db.query(
      `SELECT o.* FROM orders o WHERE ${where} ORDER BY o.id DESC LIMIT 100`,
      [req.user.id]
    );
    const orders = [];
    for (const o of rows) orders.push(await withItems(o));
    res.json({ orders });
  })
);

router.get(
  "/:id",
  ah(async (req, res) => {
    res.json({ order: await withItems(await loadOrderForUser(req.params.id, req.user)) });
  })
);

// Tracking snapshot: status, partner, last known position and ETA. Live updates come over Socket.IO.
router.get(
  "/:id/tracking",
  ah(async (req, res) => {
    const o = await loadOrderForUser(req.params.id, req.user);
    let partner = null;
    if (o.assigned_to) {
      partner = (await db.query("SELECT name, phone FROM users WHERE id = $1", [o.assigned_to])).rows[0] || null;
    }
    res.json({
      orderId: o.id,
      code: o.code,
      status: o.status,
      deliveryDate: o.delivery_date,
      slot: o.slot,
      destination: { lat: o.lat, lng: o.lng, text: o.address_text },
      partner,
      location: await lastLocation(o),
    });
  })
);

// Customer cancels while the order is still "Placed". Stock is returned.
router.post(
  "/:id/cancel",
  requireRole("customer"),
  ah(async (req, res) => {
    await db.tx(async (c) => {
      const o = (await c.query("SELECT * FROM orders WHERE id = $1 AND user_id = $2 FOR UPDATE", [req.params.id, req.user.id])).rows[0];
      if (!o) throw notFound("Order not found");
      if (o.status !== "Placed") throw bad("This order is already being prepared and cannot be cancelled");
      const items = (await c.query("SELECT product_id, qty FROM order_items WHERE order_id = $1", [o.id])).rows;
      for (const i of items) await c.query("UPDATE products SET stock = stock + $1 WHERE id = $2", [i.qty, i.product_id]);
      await c.query(
        `UPDATE orders SET status = 'Cancelled',
           payment_status = CASE WHEN payment_status = 'Paid' THEN 'Refunded' ELSE payment_status END
         WHERE id = $1`,
        [o.id]
      );
    });
    res.json({ ok: true, note: "If you paid online, the refund is processed by the shop." });
  })
);

module.exports = router;
