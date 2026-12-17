const config = require("./config");
const { Pool, types } = require("pg");

// Return DATE columns as plain "YYYY-MM-DD" strings, and numbers as JS numbers.
types.setTypeParser(1082, (v) => v);
types.setTypeParser(1700, (v) => parseFloat(v));
types.setTypeParser(20, (v) => parseInt(v, 10));

if (!config.DATABASE_URL) {
  console.error("DATABASE_URL is missing. Copy .env.example to .env and fill it in.");
  process.exit(1);
}

const pool = new Pool({ connectionString: config.DATABASE_URL });
pool.on("error", (e) => console.error("Database pool error:", e.message));

// Run several queries as one all-or-nothing transaction.
async function tx(fn) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
}

module.exports = { pool, tx, query: (text, params) => pool.query(text, params) };
