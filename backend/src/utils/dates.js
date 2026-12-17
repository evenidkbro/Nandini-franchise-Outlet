const config = require("../config");

// All dates are "YYYY-MM-DD" strings in the shop's local time zone (TZ in .env).
const pad = (n) => String(n).padStart(2, "0");
const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const today = () => fmt(new Date());

function addDays(s, n) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

const tomorrow = () => addDays(today(), 1);

// Milk changes for a date close at CUTOFF_HOUR (9 PM) on the previous evening.
function isLocked(date) {
  const [y, m, d] = date.split("-").map(Number);
  const cutoff = new Date(y, m - 1, d - 1, config.CUTOFF_HOUR, 0, 0, 0);
  return new Date() >= cutoff;
}

// Slot already started or too close? Used for same-day grocery orders (needs 1 hour notice).
function slotTooSoon(date, slotLabel) {
  if (date !== today()) return false;
  const slot = config.SLOTS.find((s) => s.label === slotLabel);
  if (!slot) return true;
  return new Date().getHours() + 1 > slot.start;
}

module.exports = { today, tomorrow, addDays, isLocked, slotTooSoon, fmt };
