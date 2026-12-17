const router = require("express").Router();
const db = require("../db");
const config = require("../config");
const { authRequired, requireRole } = require("../middleware/auth");
const { ah, bad, notFound } = require("../utils/http");
const { isDate, isInt } = require("../utils/validate");
const { today, tomorrow, addDays, isLocked } = require("../utils/dates");
const { money } = require("../services/pricing");
const { notify } = require("../services/notify");

router.use(authRequired, requireRole("customer"));

const endDateOf = (s, skippedCount) => addDays(s.start_date, s.total_days + skippedCount - 1);

async function ownSub(client, id, userId, lock = false) {
  const { rows } = await client.query(
    `SELECT * FROM subscriptions WHERE id = $1 AND user_id = $2 ${lock ? "FOR UPDATE" : ""}`,
    [id, userId]
  );
  if (!rows[0]) throw notFound("Subscription not found");
  return rows[0];
}

// Full picture used by the dashboard: totals, end date, upcoming days, skipped days.
async function describe(s) {
  const skipped = (await db.query("SELECT day FROM skipped_days WHERE subscription_id = $1 ORDER BY day", [s.id])).rows.map((r) => r.day);
  const counts = (
    await db.query(
      `SELECT COUNT(*) FILTER (WHERE status = 'Delivered') AS delivered,
              COUNT(*) FILTER (WHERE status = 'Missed' AND NOT credited) AS missed
       FROM milk_deliveries WHERE subscription_id = $1`,
      [s.id]
    )
  ).rows[0];
  const endDate = endDateOf(s, skipped.length);
  const consumed = Number(counts.delivered) + Number(counts.missed);

  const upcoming = [];
  let d = today() > s.start_date ? today() : s.start_date;
  while (d <= endDate && upcoming.length < 14) {
    upcoming.push({ date: d, skipped: skipped.includes(d), locked: isLocked(d), isToday: d === today() });
    d = addDays(d, 1);
  }
  return {
    ...s,
    endDate,
    skippedDays: skipped,
    delivered: counts.delivered,
    deliveriesLeft: Math.max(0, s.total_days - consumed),
    upcoming,
    effectiveStatus: s.status === "Active" && today() > endDate ? "Completed" : s.status,
  };
}

// Create a subscription.
// body: { months:1|2|3|6|12, productId, qty, startDate, slot, addressId }
router.post(
  "/",
  ah(async (req, res) => {
    const { months, productId, qty, startDate, slot, addressId } = req.body;
    if (!config.PLAN_MONTHS.includes(months)) throw bad("Choose a 1, 2, 3, 6 or 12 month plan");
    if (!isInt(qty, 1, 10)) throw bad("Packets per day must be 1 to 10");
    if (!config.SLOT_LABELS.includes(slot)) throw bad("Choose a delivery slot between 6 AM and 12 PM");
    if (!isDate(startDate) || startDate < tomorrow()) throw bad("Start date must be tomorrow or later");
    if (isLocked(startDate)) throw bad("Orders for that date closed at 9 PM yesterday. Pick a later start date.");

        const sub = await db.tx(async (c) => {
      const existing = (await c.query("SELECT id FROM subscriptions WHERE user_id = $1 AND status = 'Active' AND product_id = $2 FOR UPDATE", [req.user.id, productId])).rows;
      for (const e of existing) {
        const s = (await c.query("SELECT * FROM subscriptions WHERE id = $1", [e.id])).rows[0];
        const skipped = Number((await c.query("SELECT COUNT(*) AS n FROM skipped_days WHERE subscription_id = $1", [e.id])).rows[0].n);
        if (endDateOf(s, skipped) >= today()) throw bad("You already have an active subscription. Extend it instead.");
      }
      const p = (await c.query("SELECT * FROM products WHERE id = $1 AND is_milk AND active", [productId])).rows[0];
      if (!p) throw bad("Choose a milk product");
      const a = (await c.query("SELECT * FROM addresses WHERE id = $1 AND user_id = $2", [addressId, req.user.id])).rows[0];
      if (!a) throw bad("Select a delivery address");
      const area = (await c.query("SELECT 1 FROM service_areas WHERE pincode = $1 AND active", [a.pincode])).rows[0];
      if (!area) throw bad(`Sorry, we do not deliver to ${a.pincode} yet.`);

      // If another milk plan is still running, this new milk ends on the same day as that plan.
      const others = (await c.query("SELECT * FROM subscriptions WHERE user_id = $1 AND status = 'Active'", [req.user.id])).rows;
      let anchor = null;
      let anchorEnd = "";
      for (const o of others) {
        const sk = Number((await c.query("SELECT COUNT(*) AS n FROM skipped_days WHERE subscription_id = $1", [o.id])).rows[0].n);
        const e = String(endDateOf(o, sk)).slice(0, 10);
        if (e >= today() && e > anchorEnd) { anchor = o; anchorEnd = e; }
      }

      let days = months * config.DAYS_PER_MONTH;
      let monthsToSave = months;
      let copySkipped = [];
      if (anchor && anchorEnd >= startDate) {
        const span = Math.round((new Date(anchorEnd + "T00:00:00Z") - new Date(startDate + "T00:00:00Z")) / 86400000) + 1;
        copySkipped = (await c.query("SELECT day FROM skipped_days WHERE subscription_id = $1", [anchor.id])).rows
          .map((r) => String(r.day).slice(0, 10))
          .filter((d) => d >= startDate && d <= anchorEnd);
        days = span - copySkipped.length;
        if (days < 1) throw bad("Your current plan ends too soon to add milk from that date. Pick an earlier start date.");
        monthsToSave = config.PLAN_MONTHS.find((m) => m * config.DAYS_PER_MONTH >= days) || Math.max(...config.PLAN_MONTHS);
      }

      const code = "SUB" + Date.now().toString().slice(-6) + Math.floor(Math.random() * 90 + 10);
      const row = (
        await c.query(
          `INSERT INTO subscriptions (code, user_id, product_id, product_name, unit_price, qty, months, start_date, total_days,
                                      slot, address_text, pincode, lat, lng, amount)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING *`,
          [code, req.user.id, p.id, `${p.name} ${p.unit}`, p.price, qty, monthsToSave, startDate, days, slot, a.text, a.pincode, a.lat, a.lng, money(p.price * qty * days)]
        )
      ).rows[0];
      for (const d of copySkipped)
        await c.query("INSERT INTO skipped_days (subscription_id, day) VALUES ($1,$2) ON CONFLICT DO NOTHING", [row.id, d]);
      return row;
    });
    await notify(req.user.id, `Subscription ${sub.code} created`, `Daily milk starts on ${sub.start_date}. Payment is due before the first delivery.`);
    res.status(201).json({ subscription: await describe(sub) });
  })
);

// My subscriptions (newest first). The dashboard uses subscriptions[0] if it is Active.
router.get(
  "/",
  ah(async (req, res) => {
    const { rows } = await db.query("SELECT * FROM subscriptions WHERE user_id = $1 ORDER BY id DESC LIMIT 10", [req.user.id]);
    const subs = [];
    for (const s of rows) subs.push(await describe(s));
    res.json({ subscriptions: subs });
  })
);

// Skip one day (must be before that day's 9 PM cut-off, the evening before)
router.post(
  "/:id/skip",
  ah(async (req, res) => {
    const { date } = req.body;
    if (!isDate(date)) throw bad("Choose a date");
    const s = await db.tx(async (c) => {
      const s = await ownSub(c, req.params.id, req.user.id, true);
      if (s.status !== "Active") throw bad("Subscription is not active");
      if (date < s.start_date || date <= today()) throw bad("Pick a future date inside your plan");
      if (isLocked(date)) throw bad("Too late to skip this day. Changes close at 9 PM the previous evening.");
      const n = Number((await c.query("SELECT COUNT(*) AS n FROM skipped_days WHERE subscription_id = $1", [s.id])).rows[0].n);
      if (date > endDateOf(s, n)) throw bad("That date is after your plan ends");
      await c.query("INSERT INTO skipped_days (subscription_id, day) VALUES ($1,$2) ON CONFLICT DO NOTHING", [s.id, date]);
      await c.query("DELETE FROM milk_deliveries WHERE subscription_id = $1 AND delivery_date = $2 AND status = 'Scheduled'", [s.id, date]);
      return s;
    });
    res.json({ subscription: await describe(s), message: "Day skipped. One day was added to the end of your plan." });
  })
);

router.delete(
  "/:id/skip/:date",
  ah(async (req, res) => {
    const date = req.params.date;
    if (!isDate(date)) throw bad("Invalid date");
    const s = await db.tx(async (c) => {
      const s = await ownSub(c, req.params.id, req.user.id, true);
      if (isLocked(date)) throw bad("Too late to change this day.");
      await c.query("DELETE FROM skipped_days WHERE subscription_id = $1 AND day = $2", [s.id, date]);
      return s;
    });
    res.json({ subscription: await describe(s) });
  })
);

// Pause a range of days (max 30). Same as skipping each day.
router.post(
  "/:id/pause",
  ah(async (req, res) => {
    const { from, to } = req.body;
    if (!isDate(from) || !isDate(to) || to < from) throw bad("Choose a valid pause range");
    const s = await db.tx(async (c) => {
      const s = await ownSub(c, req.params.id, req.user.id, true);
      if (s.status !== "Active") throw bad("Subscription is not active");
      if (from <= today()) throw bad("Pause must start after today");
      if (isLocked(from)) throw bad("Too late to pause from this day. Changes close at 9 PM the previous evening.");
      let d = from;
      let n = 0;
      while (d <= to) {
        if (++n > 30) throw bad("You can pause at most 30 days at a time");
        if (d >= s.start_date) {
          await c.query("INSERT INTO skipped_days (subscription_id, day) VALUES ($1,$2) ON CONFLICT DO NOTHING", [s.id, d]);
          await c.query("DELETE FROM milk_deliveries WHERE subscription_id = $1 AND delivery_date = $2 AND status = 'Scheduled'", [s.id, d]);
        }
        d = addDays(d, 1);
      }
      return s;
    });
    res.json({ subscription: await describe(s), message: "Paused. The paused days were added to the end of your plan." });
  })
);

// Extend by 1, 3 or 6 months (adds paid days and the extra amount)
router.post(
  "/:id/extend",
  ah(async (req, res) => {
    const { months } = req.body;
    if (!isInt(months, 1, 12)) throw bad("Choose how many months to add");
    const s = await db.tx(async (c) => {
      const s = await ownSub(c, req.params.id, req.user.id, true);
      if (s.status !== "Active") throw bad("Subscription is not active");
      const days = months * config.DAYS_PER_MONTH;
      return (
        await c.query(
          `UPDATE subscriptions SET total_days = total_days + $1, amount = amount + $2,
             payment_status = CASE WHEN payment_status = 'Paid' THEN 'Pending' ELSE payment_status END
           WHERE id = $3 RETURNING *`,
          [days, money(s.unit_price * s.qty * days), s.id]
        )
      ).rows[0];
    });
    res.json({ subscription: await describe(s), message: `Extended by ${months} month(s). Please pay the extra amount.` });
  })
);

// Remove months that were added by "extend" (only if those extra days are not used yet)
router.post(
  "/:id/unextend",
  ah(async (req, res) => {
    const { months } = req.body;
    if (!isInt(months, 1, 12)) throw bad("Choose how many months to remove");
    const s = await db.tx(async (c) => {
      const s = await ownSub(c, req.params.id, req.user.id, true);
      if (s.status !== "Active") throw bad("Subscription is not active");
      const days = months * config.DAYS_PER_MONTH;
      const extra = s.total_days - s.months * config.DAYS_PER_MONTH;
      if (extra < days) throw bad("You have not extended by that much");
      const used = Number(
        (await c.query("SELECT COUNT(*) AS n FROM milk_deliveries WHERE subscription_id = $1 AND status IN ('Delivered','Missed')", [s.id])).rows[0].n
      );
      if (s.total_days - days < used) throw bad("Those extra days are already used");
      return (
        await c.query("UPDATE subscriptions SET total_days = total_days - $1, amount = amount - $2 WHERE id = $3 RETURNING *", [
          days, money(s.unit_price * s.qty * days), s.id,
        ])
      ).rows[0];
    });
    res.json({ subscription: await describe(s), message: `Removed ${months} month(s) of extension.` });
  })
);

// Change packets per day, from the next day that is still open (before the 9 PM cut-off)
router.post(
  "/:id/qty",
  ah(async (req, res) => {
    const { qty } = req.body;
    if (!isInt(qty, 1, 10)) throw bad("Packets per day must be 1 to 10");
    const s = await db.tx(async (c) => {
      const s = await ownSub(c, req.params.id, req.user.id, true);
      if (s.status !== "Active") throw bad("Subscription is not active");
      if (qty === s.qty) throw bad("That is already your quantity");
      const from = isLocked(tomorrow()) ? addDays(tomorrow(), 1) : tomorrow();
      const skipped = (await c.query("SELECT day FROM skipped_days WHERE subscription_id = $1", [s.id])).rows.map((r) => r.day);
      const end = endDateOf(s, skipped.length);
      let remaining = 0;
      for (let d = from < s.start_date ? s.start_date : from; d <= end; d = addDays(d, 1)) if (!skipped.includes(d)) remaining++;
      const diff = money((qty - s.qty) * s.unit_price * remaining);
      await c.query(
        "UPDATE milk_deliveries SET qty = $1, amount = $2 WHERE subscription_id = $3 AND delivery_date >= $4 AND status = 'Scheduled'",
        [qty, money(s.unit_price * qty), s.id, from]
      );
      return (await c.query(
  `UPDATE subscriptions SET qty = $1, amount = amount + $2,
     payment_status = CASE WHEN $2::numeric > 0 AND payment_status = 'Paid' THEN 'Pending' ELSE payment_status END
   WHERE id = $3 RETURNING *`,
  [qty, diff, s.id]
)).rows[0];
    });
    res.json({ subscription: await describe(s), message: `Now ${qty} packet(s) per day from the next open day. Your plan amount was adjusted.` });
  })
);

// Cancel: stops all future deliveries that are not yet locked into tomorrow's list.
router.post(
  "/:id/cancel",
  ah(async (req, res) => {
    const s = await db.tx(async (c) => {
      const s = await ownSub(c, req.params.id, req.user.id, true);
      if (s.status !== "Active") throw bad("Subscription is not active");
      await c.query(
        `DELETE FROM milk_deliveries WHERE subscription_id = $1 AND status = 'Scheduled' AND delivery_date > $2`,
        [s.id, tomorrow()]
      );
      return (await c.query("UPDATE subscriptions SET status = 'Cancelled' WHERE id = $1 RETURNING *", [s.id])).rows[0];
    });
    res.json({ subscription: await describe(s), message: "Subscription cancelled. Refunds, if any, are handled by the shop." });
  })
);

module.exports = router;
