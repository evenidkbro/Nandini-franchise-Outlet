// Must be required first: it loads .env and sets the time zone before anything uses dates.
require("dotenv").config();
process.env.TZ = process.env.TZ || "Asia/Kolkata";

const num = (v, d) => (v !== undefined && v !== "" && !Number.isNaN(Number(v)) ? Number(v) : d);

// Hourly slots between 6 AM and 12 PM. Labels match the frontend buttons.
const SLOTS = [
  { label: "6:00 - 7:00 AM", start: 6 },
  { label: "7:00 - 8:00 AM", start: 7 },
  { label: "8:00 - 9:00 AM", start: 8 },
  { label: "9:00 - 10:00 AM", start: 9 },
  { label: "10:00 - 11:00 AM", start: 10 },
  { label: "11:00 AM - 12:00 PM", start: 11 },
];

module.exports = {
  PORT: num(process.env.PORT, 5000),
  DATABASE_URL: process.env.DATABASE_URL,
  JWT_SECRET: process.env.JWT_SECRET,
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || "7d",
  CORS_ORIGINS: (process.env.CORS_ORIGIN || "http://localhost:3000").split(",").map((s) => s.trim()),
  DELIVERY_FEE: num(process.env.DELIVERY_FEE, 30),
  FREE_DELIVERY_ABOVE: num(process.env.FREE_DELIVERY_ABOVE, 199),
  ONETIME_MILK_FEE: num(process.env.ONETIME_MILK_FEE, 15),
  CUTOFF_HOUR: num(process.env.CUTOFF_HOUR, 21),
  SPEED_KMPH: num(process.env.DELIVERY_SPEED_KMPH, 20),
  RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID || "",
  RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET || "",
  RUN_LIST_ON_BOOT: process.env.RUN_LIST_ON_BOOT === "1",
  SLOTS,
  SLOT_LABELS: SLOTS.map((s) => s.label),
  PLAN_MONTHS: [1, 2, 3, 6, 12],
  DAYS_PER_MONTH: 30,
};
