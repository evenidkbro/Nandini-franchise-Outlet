const cron = require("node-cron");
const db = require("../db");
const { tomorrow, today } = require("../utils/dates");

// Builds the milk delivery list for one date from all active subscriptions,
// skipping skipped/paused days and days outside the plan. Safe to run twice (no duplicates).
async function generateList(date) {
  const inserted = await db.query(
    `INSERT INTO milk_deliveries
       (kind, subscription_id, user_id, delivery_date, slot, product_name, qty, address_text, pincode, lat, lng, amount, payment_status)
     SELECT 'subscription', s.id, s.user_id, $1::date, s.slot, s.product_name, s.qty, s.address_text, s.pincode, s.lat, s.lng,
            s.unit_price * s.qty, s.payment_status
     FROM subscriptions s
     WHERE s.status = 'Active'
       AND s.start_date <= $1::date
       AND $1::date <= s.start_date + (s.total_days + (SELECT COUNT(*) FROM skipped_days k WHERE k.subscription_id = s.id))::int - 1
       AND NOT EXISTS (SELECT 1 FROM skipped_days k WHERE k.subscription_id = s.id AND k.day = $1::date)
     ON CONFLICT (subscription_id, delivery_date) WHERE subscription_id IS NOT NULL DO NOTHING`,
    [date]
  );
  return inserted.rowCount;
}

// Splits unassigned deliveries of that date between active milk staff, keeping the same
// pincode together so each person gets a compact area.
async function autoAssign(date) {
  const staff = (await db.query("SELECT id FROM users WHERE role = 'milk_staff' AND active ORDER BY id")).rows;
  if (!staff.length) return 0;
  const pending = (
    await db.query(
      "SELECT id, pincode FROM milk_deliveries WHERE delivery_date = $1 AND assigned_to IS NULL AND status = 'Scheduled' ORDER BY pincode, id",
      [date]
    )
  ).rows;
  if (!pending.length) return 0;
  const chunk = Math.ceil(pending.length / staff.length);
  for (let i = 0; i < pending.length; i++) {
    const who = staff[Math.min(Math.floor(i / chunk), staff.length - 1)].id;
    await db.query("UPDATE milk_deliveries SET assigned_to = $1 WHERE id = $2", [who, pending[i].id]);
  }
  return pending.length;
}

// Plans whose last day has passed become "Completed".
async function completeFinishedPlans() {
  const r = await db.query(
    `UPDATE subscriptions s SET status = 'Completed'
     WHERE s.status = 'Active'
       AND s.start_date + (s.total_days + (SELECT COUNT(*) FROM skipped_days k WHERE k.subscription_id = s.id))::int - 1 < $1::date`,
    [today()]
  );
  return r.rowCount;
}

async function runNightly(date = tomorrow()) {
  const created = await generateList(date);
  const assigned = await autoAssign(date);
  const completed = await completeFinishedPlans();
  console.log(`[daily list ${date}] created ${created}, assigned ${assigned}, plans completed ${completed}`);
  return { date, created, assigned, completed };
}

// Runs every day at 9:00 PM shop time, the same moment edits for tomorrow lock.
function schedule(hour) {
  cron.schedule(`0 ${hour} * * *`, () => runNightly().catch((e) => console.error("Daily list failed:", e)), {
    timezone: process.env.TZ,
  });
  console.log(`Daily milk list scheduled for ${hour}:00 (${process.env.TZ}) every day`);
}

module.exports = { generateList, autoAssign, runNightly, schedule };
