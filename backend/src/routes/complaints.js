const router = require("express").Router();
const db = require("../db");
const { authRequired, requireRole } = require("../middleware/auth");
const { ah, bad, notFound } = require("../utils/http");
const { str } = require("../utils/validate");
const { notify } = require("../services/notify");

router.use(authRequired);

const TYPES = ["Missed delivery", "Late delivery", "Wrong item", "Damaged item", "Quantity short", "Other"];

// Customer raises a complaint about a milk delivery or a grocery order.
// body: { milkDeliveryId | orderId, type, description }
router.post(
  "/",
  requireRole("customer"),
  ah(async (req, res) => {
    const { milkDeliveryId, orderId } = req.body;
    const type = TYPES.includes(req.body.type) ? req.body.type : "Other";
    const description = str(req.body.description, "Description", { min: 5, max: 500 });
    if (!milkDeliveryId && !orderId) throw bad("Choose which delivery or order this is about");

    if (milkDeliveryId) {
      const d = (await db.query("SELECT 1 FROM milk_deliveries WHERE id = $1 AND user_id = $2", [milkDeliveryId, req.user.id])).rows[0];
      if (!d) throw notFound("Delivery not found");
    } else {
      const o = (await db.query("SELECT 1 FROM orders WHERE id = $1 AND user_id = $2", [orderId, req.user.id])).rows[0];
      if (!o) throw notFound("Order not found");
    }
    const dup = (
      await db.query(
        "SELECT 1 FROM complaints WHERE user_id = $1 AND status = 'Open' AND milk_delivery_id IS NOT DISTINCT FROM $2 AND order_id IS NOT DISTINCT FROM $3",
        [req.user.id, milkDeliveryId || null, orderId || null]
      )
    ).rows[0];
    if (dup) throw bad("You already have an open complaint for this. We are looking into it.");

    const { rows } = await db.query(
      "INSERT INTO complaints (user_id, milk_delivery_id, order_id, type, description) VALUES ($1,$2,$3,$4,$5) RETURNING *",
      [req.user.id, milkDeliveryId || null, orderId || null, type, description]
    );
    res.status(201).json({ complaint: rows[0] });
  })
);

router.get(
  "/",
  requireRole("customer"),
  ah(async (req, res) => {
    const { rows } = await db.query("SELECT * FROM complaints WHERE user_id = $1 ORDER BY id DESC", [req.user.id]);
    res.json({ complaints: rows });
  })
);

// Admin: list, filter by ?status=Open
router.get(
  "/all",
  requireRole("admin"),
  ah(async (req, res) => {
    const status = ["Open", "Approved", "Rejected"].includes(req.query.status) ? req.query.status : null;
    const { rows } = await db.query(
      `SELECT c.*, u.name AS customer, u.phone,
              d.delivery_date, d.status AS delivery_status, d.kind AS delivery_kind, d.product_name,
              o.code AS order_code
       FROM complaints c
       JOIN users u ON u.id = c.user_id
       LEFT JOIN milk_deliveries d ON d.id = c.milk_delivery_id
       LEFT JOIN orders o ON o.id = c.order_id
       WHERE ($1::text IS NULL OR c.status = $1)
       ORDER BY (c.status = 'Open') DESC, c.id DESC LIMIT 200`,
      [status]
    );
    res.json({ complaints: rows });
  })
);

// Admin decides. Approving a missed SUBSCRIPTION delivery credits one day back to the plan.
// body: { decision: "Approved" | "Rejected", note }
router.patch(
  "/:id",
  requireRole("admin"),
  ah(async (req, res) => {
    const { decision } = req.body;
    if (!["Approved", "Rejected"].includes(decision)) throw bad("Decision must be Approved or Rejected");
    const note = String(req.body.note || "").slice(0, 300);

    const result = await db.tx(async (c) => {
      const comp = (await c.query("SELECT * FROM complaints WHERE id = $1 FOR UPDATE", [req.params.id])).rows[0];
      if (!comp) throw notFound("Complaint not found");
      if (comp.status !== "Open") throw bad("This complaint is already resolved");

      let credited = false;
      if (decision === "Approved" && comp.milk_delivery_id && comp.type === "Missed delivery") {
        const d = (await c.query("SELECT * FROM milk_deliveries WHERE id = $1 FOR UPDATE", [comp.milk_delivery_id])).rows[0];
        if (d && d.kind === "subscription" && !d.credited && d.status !== "Delivered") {
          await c.query("UPDATE milk_deliveries SET credited = TRUE, status = 'Missed' WHERE id = $1", [d.id]);
          await c.query("UPDATE subscriptions SET total_days = total_days + 1 WHERE id = $1", [d.subscription_id]);
          credited = true;
        }
      }
      await c.query("UPDATE complaints SET status = $1, admin_note = $2, resolved_at = now() WHERE id = $3", [decision, note, comp.id]);
      return { comp, credited };
    });

    await notify(
      result.comp.user_id,
      `Complaint ${decision}`,
      result.credited ? "One day has been added back to your milk plan." : note || `Your complaint was ${decision.toLowerCase()}.`
    );
    res.json({ ok: true, credited: result.credited });
  })
);

module.exports = router;
