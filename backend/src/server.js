const config = require("./config"); // must stay first (loads .env, sets time zone)
const http = require("http");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const db = require("./db");
const { errorHandler } = require("./utils/http");
const { initSockets } = require("./sockets");
const dailyList = require("./jobs/dailyList");

if (!config.JWT_SECRET || config.JWT_SECRET.length < 16) {
  console.error("JWT_SECRET is missing or too short. Set a long random value in .env");
  process.exit(1);
}

const app = express();
app.use(helmet());
app.use(cors({ origin: config.CORS_ORIGINS }));
app.use(express.json({ limit: "100kb" }));

app.get("/api/health", async (req, res) => {
  try {
    await db.query("SELECT 1");
    res.json({ ok: true, time: new Date().toISOString() });
  } catch (e) {
    res.status(500).json({ ok: false, error: "database not reachable" });
  }
});

app.use("/api", require("./routes/catalog"));
app.use("/api/auth", require("./routes/auth"));
app.use("/api/addresses", require("./routes/addresses"));
app.use("/api/orders", require("./routes/orders"));
app.use("/api/payments", require("./routes/payments"));
app.use("/api/subscriptions", require("./routes/subscriptions"));
app.use("/api/milk", require("./routes/milk"));
app.use("/api/complaints", require("./routes/complaints"));
app.use("/api/staff", require("./routes/staff"));
app.use("/api/notifications", require("./routes/notifications"));
app.use("/api/admin", require("./routes/admin"));

app.use("/api", (req, res) => res.status(404).json({ error: "Route not found" }));
app.use(errorHandler);

const server = http.createServer(app);
app.set("io", initSockets(server));

server.listen(config.PORT, async () => {
  console.log(`Nandini API running on http://localhost:${config.PORT}  (time zone ${process.env.TZ})`);
  try {
    await db.query("SELECT 1");
    console.log("Database connected");
  } catch (e) {
    console.error("Cannot reach the database:", e.message);
  }
  dailyList.schedule(config.CUTOFF_HOUR);
  if (config.RUN_LIST_ON_BOOT) dailyList.runNightly().catch((e) => console.error(e));
});

process.on("SIGINT", () => server.close(() => process.exit(0)));
