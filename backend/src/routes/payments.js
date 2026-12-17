const router = require("express").Router();
const crypto = require("crypto");
const db = require("../db");
const config = require("../config");
const { authRequired } = require("../middleware/auth");
const { ah, bad, notFound, HttpError } = require("../utils/http");

router.use(authRequired);

const TABLE = { order: "orders", subscription: "subscriptions", milk: "milk_deliveries" };
const AMOUNT_COL = { order: "total", subscription: "amount", milk: "amount" };

const enabled = () => Boolean(config.RAZORPAY_KEY_ID && config.RAZORPAY_KEY_SECRET);
// Demo mode: for college demos when no Razorpay account exists. Set DEMO_PAYMENTS=1 in .env
const demo = () => !enabled() && process.env.DEMO_PAYMENTS === "1";

// Step 1: server creates a Razorpay order for something the customer owns.
// body: { kind: "order" | "subscription" | "milk", refId }
router.post(
  "/razorpay/create",
  ah(async (req, res) => {
    if (!enabled() && !demo()) throw new HttpError(503, "Online payment is not configured");
    const { kind, refId } = req.body;
    if (!TABLE[kind]) throw bad("Invalid payment type");

    const { rows } = await db.query(
      `SELECT id, user_id, ${AMOUNT_COL[kind]} AS amount, payment_status FROM ${TABLE[kind]} WHERE id = $1`,
      [refId]
    );
    const item = rows[0];
    if (!item || item.user_id !== req.user.id) throw notFound("Nothing to pay for");
    if (item.payment_status === "Paid") throw bad("Already paid");

    if (demo()) {
      const fakeId = "demo_" + crypto.randomBytes(8).toString("hex");
      await db.query(
        "INSERT INTO payments (user_id, kind, ref_id, amount, provider_order_id) VALUES ($1,$2,$3,$4,$5)",
        [req.user.id, kind, item.id, item.amount, fakeId]
      );
      return res.json({ demo: true, razorpayOrderId: fakeId, amount: Math.round(item.amount * 100), currency: "INR" });
    }

    const auth = Buffer.from(`${config.RAZORPAY_KEY_ID}:${config.RAZORPAY_KEY_SECRET}`).toString("base64");
    const r = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        amount: Math.round(item.amount * 100), // paise
        currency: "INR",
        receipt: `${kind}-${item.id}`.slice(0, 40),
      }),
    });
    const data = await r.json();
    if (!r.ok) {
      console.error("Razorpay error:", data);
      throw new HttpError(502, "Payment provider error. Try again.");
    }
    await db.query(
      "INSERT INTO payments (user_id, kind, ref_id, amount, provider_order_id) VALUES ($1,$2,$3,$4,$5)",
      [req.user.id, kind, item.id, item.amount, data.id]
    );
    res.json({ keyId: config.RAZORPAY_KEY_ID, razorpayOrderId: data.id, amount: data.amount, currency: "INR" });
  })
);

// Step 2: after the Razorpay popup succeeds, the browser sends the 3 values it received.
// We recompute the signature with our secret. Only a valid signature marks the item as Paid.
router.post(
  "/razorpay/verify",
  ah(async (req, res) => {
    if (!enabled() && !demo()) throw new HttpError(503, "Online payment is not configured");
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
    const isDemo = demo() && String(razorpay_order_id || "").startsWith("demo_");
    if (!isDemo && (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature)) throw bad("Missing payment details");

    if (!isDemo) {
    const expected = crypto
      .createHmac("sha256", config.RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");
    const a = Buffer.from(expected);
    const b = Buffer.from(String(razorpay_signature));
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) throw bad("Payment verification failed");
    }

    const p = (
      await db.query("SELECT * FROM payments WHERE provider_order_id = $1 AND user_id = $2", [razorpay_order_id, req.user.id])
    ).rows[0];
    if (!p) throw notFound("Payment record not found");

    await db.tx(async (c) => {
      await c.query("UPDATE payments SET status = 'Paid', provider_payment_id = $1 WHERE id = $2", [isDemo ? "demo_payment" : razorpay_payment_id, p.id]);
      await c.query(`UPDATE ${TABLE[p.kind]} SET payment_status = 'Paid' WHERE id = $1`, [p.ref_id]);
    });
    res.json({ ok: true });
  })
);

module.exports = router;