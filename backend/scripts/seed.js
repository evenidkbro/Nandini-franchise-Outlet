// Fills the database with starter data. Safe to run again (skips what already exists).
// Usage: npm run seed
require("../src/config");
const bcrypt = require("bcryptjs");
const { pool } = require("../src/db");

const CATEGORIES = ["Vegetables", "Fruits", "Seeds", "Dairy"];

// Sample prices from the frontend. Replace with the shop's real catalogue (or use the admin API).
const PRODUCTS = [
  ["Vegetables", "Tomato", "1 kg", 40, 100],
  ["Vegetables", "Potato", "1 kg", 35, 100],
  ["Vegetables", "Onion", "1 kg", 45, 100],
  ["Fruits", "Banana", "1 dozen", 60, 80],
  ["Fruits", "Apple", "1 kg", 180, 60],
  ["Fruits", "Mango", "1 kg", 120, 60],
  ["Seeds", "Tomato Seeds", "1 packet", 30, 50],
  ["Seeds", "Chilli Seeds", "1 packet", 25, 50],
  ["Dairy", "Curd", "500 g", 32, 60],
  ["Dairy", "Butter", "100 g", 58, 40],
  ["Dairy", "Paneer", "200 g", 90, 40],
];
const MILK = [
  ["Toned Milk", "500 ml", 27],
  ["Full Cream Milk", "500 ml", 33],
  ["Cow Milk", "500 ml", 30],
  ["Toned Milk", "1 litre", 52],
];
const PINCODES = [
  ["560001", "MG Road"], ["560002", "Shivajinagar"], ["560034", "Koramangala"], ["560037", "Marathahalli"],
  ["560066", "Whitefield"], ["560076", "Bannerghatta Road"], ["560095", "Koramangala 8th Block"], ["560103", "Bellandur"],
];
// Demo accounts. CHANGE THESE PASSWORDS before any real use.
const USERS = [
  ["Shop Admin", "9000000001", "admin@nandini.com", "Admin@123", "admin"],
  ["Milk Staff Suresh", "9000000002", "milk@nandini.com", "Milk@123", "milk_staff"],
  ["Ravi Kumar", "9000000003", "ravi@nandini.com", "Ravi@123", "grocery_staff"],
  ["Test Customer", "9876543210", "test@nandini.com", "test123", "customer"],
];

(async () => {
  for (const [i, name] of CATEGORIES.entries())
    await pool.query("INSERT INTO categories (name, sort) VALUES ($1,$2) ON CONFLICT (name) DO NOTHING", [name, i]);

  const cat = Object.fromEntries((await pool.query("SELECT id, name FROM categories")).rows.map((r) => [r.name, r.id]));

  for (const [c, name, unit, price, stock] of PRODUCTS)
    await pool.query(
      "INSERT INTO products (category_id, name, unit, price, stock) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (name, unit) DO NOTHING",
      [cat[c], name, unit, price, stock]
    );
  for (const [name, unit, price] of MILK)
    await pool.query(
      "INSERT INTO products (category_id, name, unit, price, stock, is_milk) VALUES ($1,$2,$3,$4,0,TRUE) ON CONFLICT (name, unit) DO NOTHING",
      [cat.Dairy, name, unit, price]
    );
  for (const [pin, area] of PINCODES)
    await pool.query("INSERT INTO service_areas (pincode, area) VALUES ($1,$2) ON CONFLICT (pincode) DO NOTHING", [pin, area]);

  for (const [name, phone, email, pw, role] of USERS)
    await pool.query(
      "INSERT INTO users (name, phone, email, password_hash, role) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (email) DO NOTHING",
      [name, phone, email, await bcrypt.hash(pw, 10), role]
    );

  console.log("Seed done. Demo logins:");
  for (const u of USERS) console.log(`  ${u[4].padEnd(14)} ${u[2].padEnd(20)} ${u[3]}`);
  await pool.end();
})().catch((e) => {
  console.error("Seed failed:", e.message);
  process.exit(1);
});
