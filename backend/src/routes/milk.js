const router = require("express").Router();
const db = require("../db");
const config = require("../config");
const { authRequired, requireRole } = require("../middleware/auth");
const { ah, bad, notFound } = require("../utils/http");
const { isDate, isInt } = require("../utils/validate");
const { isLocked, tomorrow } = require("../utils/dates");
const { money } = require("../services/pricing");

router.use(authRequired);

// ---------- Customer: one-time milk orders ----------

// body: { productId, qty, date, slot, addressId }
router.post(
  "/onetime",
  requireRole("customer"),
  ah(async (req, res) => {
    const { productId, qty, date, slot, addressId } = req.body;
    if (!isInt(qty, 1, 20)) throw bad("Quantity must be 1 to 20");
    if (!config.SLOT_LABELS.includes(slot)) throw bad("Choose a delivery slot between 6 AM and 12 PM");
    if (!isDate(date) || date < tomorrow()) throw bad("Choose tomorrow or a later date");
    if (isLocked(date)) throw bad("Orders for this date closed at 9 PM the previous evening. Pick a later date.");

    const row = await db.tx(async (c) => {
      const p = (await c.query("SELECT * FROM products WHERE id = $1 AND is_milk AND active", [productId])).rows[0];
      if (!p) throw bad("Choose a milk product");
      const a = (await c.query("SELECT * FROM addresses WHERE id = $1 AND user_id = $2", [addressId, req.user.id])).rows[0];
      if (!a) throw bad("Select a delivery address");
      const area = (await c.query("SELECT 1 FROM service_areas WHERE pincode = $1 AND active", [a.pincode])).rows[0];
      if (!area) throw bad(`Sorry, we do not deliver to ${a.pincode} yet.`);

      const name = `${p.name} ${p.unit}`;
      // same milk, same day, same address -> add to the existing order instead of duplicating it
      const ex = (
        await c.query(
          `SELECT * FROM milk_deliveries WHERE user_id = $1 AND kind = 'onetime' AND delivery_date = $2
             AND product_name = $3 AND address_text = $4 AND slot = $5 AND status = 'Scheduled' FOR UPDATE`,
          [req.user.id, date, name, a.text, slot]
        )
      ).rows[0];
      if (ex) {
        const q = Math.min(20, ex.qty + qty);
        return (
          await c.query("UPDATE milk_deliveries SET qty = $1, amount = $2 WHERE id = $3 RETURNING *", [
            q, money(p.price * q + config.ONETIME_MILK_FEE), ex.id,
          ])
        ).rows[0];
      }
      return (
        await c.query(
          `INSERT INTO milk_deliveries (kind, user_id, delivery_date, slot, product_name, qty, address_text, pincode, lat, lng, amount)
           VALUES ('onetime',$1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
          [req.user.id, date, slot, name, qty, a.text, a.pincode, a.lat, a.lng, money(p.price * qty + config.ONETIME_MILK_FEE)]
        )
      ).rows[0];
    });
    res.status(201).json({ order: row, deliveryFee: config.ONETIME_MILK_FEE });
  })
);

// My milk deliveries (one-time + subscription), newest first. ?kind=onetime|subscription
router.get(
  "/deliveries",
  requireRole("customer"),
  ah(async (req, res) => {
    const kind = ["onetime", "subscription"].includes(req.query.kind) ? req.query.kind : null;
    const { rows } = await db.query(
      `SELECT * FROM milk_deliveries WHERE user_id = $1 AND ($2::text IS NULL OR kind = $2)
       ORDER BY delivery_date DESC, id DESC LIMIT 200`,
      [req.user.id, kind]
    );
    res.json({ deliveries: rows.map((d) => ({ ...d, locked: isLocked(d.delivery_date) })) });
  })
);

// Change quantity of a one-time order (until the 9 PM cut-off)
router.patch(
  "/onetime/:id",
  requireRole("customer"),
  ah(async (req, res) => {
    const { qty } = req.body;
    if (!isInt(qty, 1, 20)) throw bad("Quantity must be 1 to 20");
    const row = await db.tx(async (c) => {
      const d = (await c.query("SELECT * FROM milk_deliveries WHERE id = $1 AND user_id = $2 AND kind = 'onetime' FOR UPDATE", [req.params.id, req.user.id])).rows[0];
      if (!d) throw notFound("Order not found");
      if (d.status !== "Scheduled") throw bad(`This order is already ${d.status}`);
      if (isLocked(d.delivery_date)) throw bad("Locked: changes close at 9 PM the previous evening.");
      const unit = (d.amount - config.ONETIME_MILK_FEE) / d.qty;
      return (await c.query("UPDATE milk_deliveries SET qty = $1, amount = $2 WHERE id = $3 RETURNING *", [qty, money(unit * qty + config.ONETIME_MILK_FEE), d.id])).rows[0];
    });
    res.json({ order: row });
  })
);

router.delete(
  "/onetime/:id",
  requireRole("customer"),
  ah(async (req, res) => {
    const d = (await db.query("SELECT * FROM milk_deliveries WHERE id = $1 AND user_id = $2 AND kind = 'onetime'", [req.params.id, req.user.id])).rows[0];
    if (!d) throw notFound("Order not found");
    if (d.status !== "Scheduled") throw bad(`This order is already ${d.status}`);
    if (isLocked(d.delivery_date)) throw bad("Locked: changes close at 9 PM the previous evening.");
    await db.query("UPDATE milk_deliveries SET status = 'Cancelled', payment_status = CASE WHEN payment_status = 'Paid' THEN 'Refunded' ELSE payment_status END WHERE id = $1", [d.id]);
    res.json({ ok: true });
  })
);

module.exports = router;
