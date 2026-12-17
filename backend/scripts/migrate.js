// Creates all tables. Safe to run again.  Usage: npm run migrate
require("../src/config");
const fs = require("fs");
const path = require("path");
const { pool } = require("../src/db");

(async () => {
  const sql = fs.readFileSync(path.join(__dirname, "../sql/schema.sql"), "utf8");
  await pool.query(sql);
  console.log("Tables are ready.");
  await pool.end();
})().catch((e) => {
  console.error("Migration failed:", e.message);
  process.exit(1);
});
