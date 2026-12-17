const router = require("express").Router();
const bcrypt = require("bcryptjs");
const db = require("../db");
const { authRequired, requireRole } = require("../middleware/auth");
const { ah, bad, notFound } = require("../utils/http");
const { isPhone, isEmail, isDate, isInt, str } = require("../utils/validate");
const { today, tomorrow } = require("../utils/dates");
const { runNightly } = require("../jobs/dailyList");
const { changeOrderStatus } = require("../services/orderStatus");

router.use(authRequired, requireRole("admin"));

// ---------- Dashboard ----------
router.get(
  "/dashboard",
  ah(async (req, res) => {
    const q = async (sql, p = []) => (await db.query(sql, p)).rows[0];
    const [orders, milk, subs, complaints, lowStock, sales] = await Promise.all([
      q("SELECT COUNT(*) AS n FROM orders WHERE delivery_date = $1 AND status <> 'Cancelled'", [today()]),
      q("SELECT COUNT(*) AS n FROM milk_deliveries WHERE delivery_date = $1 AND status <> 'Cancelled'", [today()]),
      q("SELECT COUNT(*) AS n FROM subscriptions WHERE status = 'Active'"),
      q("SELECT COUNT(*) AS n FROM complaints WHERE status = 'Open'"),
      db.query("SELECT id, name, unit, stock FROM products WHERE active AND NOT is_milk AND stock <= 10 ORDER BY stock, name LIMIT 20"),
      q("SELECT COALESCE(SUM(total),0) AS s FROM orders WHERE created_at::date = $1 AND status <> 'Cancelled'", [today()]),
    ]);
    res.json({
      today: today(),
      groceryOrdersToday: orders.n,
      milkDeliveriesToday: milk.n,
      activeSubscriptions: subs.n,
      openComplaints: complaints.n,
      salesToday: sales.s,
      lowStock: lowStock.rows,
    });
  })
);

// ---------- Products & stock ----------
router.get(
  "/products",
  ah(async (req, res) => {
    const { rows } = await db.query(
      "SELECT p.*, c.name AS category FROM products p JOIN categories c ON c.id = p.category_id ORDER BY c.sort, p.name"
    );
    res.json({ products: rows });
  })
);

function readProduct(b) {
  const price = Number(b.price);
  if (!(price >= 0)) throw bad("Price must be a number");
  if (!isInt(Number(b.stock), 0, 1e6)) throw bad("Stock must be a whole number");
  return {
    categoryId: Number(b.categoryId),
    name: str(b.name, "Name", { max: 80 }),
    unit: str(b.unit, "Unit", { max: 30 }),
    price,
    stock: Number(b.stock),
    isMilk: Boolean(b.isMilk),
    image: b.image ? String(b.image).slice(0, 300) : null,
    active: b.active === undefined ? true : Boolean(b.active),
  };
}

router.post(
  "/products",
  ah(async (req, res) => {
    const p = readProduct(req.body);
    const { rows } = await db.query(
      `INSERT INTO products (category_id, name, unit, price, stock, is_milk, image, active)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [p.categoryId, p.name, p.unit, p.price, p.stock, p.isMilk, p.image, p.active]
    );
    res.status(201).json({ product: rows[0] });
  })
);

router.put(
  "/products/:id",
  ah(async (req, res) => {
    const p = readProduct(req.body);
    const { rows } = await db.query(
      `UPDATE products SET category_id=$1, name=$2, unit=$3, price=$4, stock=$5, is_milk=$6, image=$7, active=$8
       WHERE id=$9 RETURNING *`,
      [p.categoryId, p.name, p.unit, p.price, p.stock, p.isMilk, p.image, p.active, req.params.id]
    );
    if (!rows[0]) throw notFound("Product not found");
    res.json({ product: rows[0] });
  })
);

// Quick stock change. body: { stock } sets it, or { add } adds (can be negative)
router.patch(
  "/products/:id/stock",
  ah(async (req, res) => {
    const { stock, add } = req.body;
    let r;
    if (stock !== undefined) {
      if (!isInt(Number(stock), 0, 1e6)) throw bad("Stock must be a whole number");
      r = await db.query("UPDATE products SET stock = $1 WHERE id = $2 RETURNING id, name, stock", [Number(stock), req.params.id]);
    } else if (add !== undefined) {
      r = await db.query("UPDATE products SET stock = GREATEST(0, stock + $1) WHERE id = $2 RETURNING id, name, stock", [Number(add) | 0, req.params.id]);
    } else throw bad("Send stock or add");
    if (!r.rows[0]) throw notFound("Product not found");
    res.json({ product: r.rows[0] });
  })
);

// Hide instead of deleting (old orders keep pointing at the product)
router.delete(
  "/products/:id",
  ah(async (req, res) => {
    const r = await db.query("UPDATE products SET active = FALSE WHERE id = $1", [req.params.id]);
    if (!r.rowCount) throw notFound("Product not found");
    res.json({ ok: true });
  })
);

router.post(
  "/categories",
  ah(async (req, res) => {
    const { rows } = await db.query("INSERT INTO categories (name, sort) VALUES ($1, $2) RETURNING *", [
      str(req.body.name, "Name", { max: 40 }),
      Number(req.body.sort) | 0,
    ]);
    res.status(201).json({ category: rows[0] });
  })
);

// ---------- Delivery areas ----------
router.post(
  "/service-areas",
  ah(async (req, res) => {
    const pincode = String(req.body.pincode || "");
    if (!/^\d{6}$/.test(pincode)) throw bad("Pincode must be 6 digits");
    await db.query(
      `INSERT INTO service_areas (pincode, area, active) VALUES ($1,$2,TRUE)
       ON CONFLICT (pincode) DO UPDATE SET area = EXCLUDED.area, active = TRUE`,
      [pincode, req.body.area ? String(req.body.area).slice(0, 80) : null]
    );
    res.status(201).json({ ok: true });
  })
);

router.delete(
  "/service-areas/:pincode",
  ah(async (req, res) => {
    await db.query("UPDATE service_areas SET active = FALSE WHERE pincode = $1", [req.params.pincode]);
    res.json({ ok: true });
  })
);

// ---------- Users & staff ----------
router.get(
  "/users",
  ah(async (req, res) => {
    const role = ["customer", "milk_staff", "grocery_staff", "admin"].includes(req.query.role) ? req.query.role : null;
    const { rows } = await db.query(
      "SELECT id, name, phone, email, role, active, created_at FROM users WHERE ($1::text IS NULL OR role = $1) ORDER BY id DESC LIMIT 300",
      [role]
    );
    res.json({ users: rows });
  })
);

router.post(
  "/staff",
  ah(async (req, res) => {
    const role = req.body.role;
    if (!["milk_staff", "grocery_staff"].includes(role)) throw bad("Role must be milk_staff or grocery_staff");
    const email = str(req.body.email, "Email").toLowerCase();
    if (!isEmail(email)) throw bad("Enter a valid email");
    if (!isPhone(String(req.body.phone))) throw bad("Enter a valid 10-digit mobile number");
    if (String(req.body.password || "").length < 6) throw bad("Password must be at least 6 characters");
    const { rows } = await db.query(
      "INSERT INTO users (name, phone, email, password_hash, role) VALUES ($1,$2,$3,$4,$5) RETURNING id, name, phone, email, role",
      [str(req.body.name, "Name", { max: 80 }), String(req.body.phone), email, await bcrypt.hash(String(req.body.password), 10), role]
    );
    res.status(201).json({ user: rows[0] });
  })
);

router.patch(
  "/users/:id/active",
  ah(async (req, res) => {
    if (Number(req.params.id) === req.user.id) throw bad("You cannot disable your own account");
    const r = await db.query("UPDATE users SET active = $1 WHERE id = $2", [Boolean(req.body.active), req.params.id]);
    if (!r.rowCount) throw notFound("User not found");
    res.json({ ok: true });
  })
);

// ---------- Orders & assignment ----------
router.get(
  "/orders",
  ah(async (req, res) => {
    const { rows } = await db.query(
      `SELECT o.*, u.name AS customer, u.phone, s.name AS staff
       FROM orders o JOIN users u ON u.id = o.user_id LEFT JOIN users s ON s.id = o.assigned_to
       WHERE ($1::text IS NULL OR o.status = $1) AND ($2::date IS NULL OR o.delivery_date = $2)
       ORDER BY o.id DESC LIMIT 200`,
      [req.query.status || null, isDate(req.query.date) ? req.query.date : null]
    );
    res.json({ orders: rows });
  })
);

router.patch(
  "/orders/:id/assign",
  ah(async (req, res) => {
    const staff = (await db.query("SELECT id FROM users WHERE id = $1 AND role = 'grocery_staff' AND active", [req.body.staffId])).rows[0];
    if (!staff) throw bad("Choose an active grocery delivery staff member");
    const r = await db.query("UPDATE orders SET assigned_to = $1 WHERE id = $2 AND status NOT IN ('Delivered','Cancelled')", [staff.id, req.params.id]);
    if (!r.rowCount) throw notFound("Order not found or already finished");
    res.json({ ok: true });
  })
);

router.patch(
  "/orders/:id/status",
  ah(async (req, res) => {
    res.json({ order: await changeOrderStatus(req.app.get("io"), req.params.id, req.body.status, req.user) });
  })
);

// Assign every unassigned milk delivery of a date to one person (optionally only one pincode)
router.patch(
  "/milk/assign",
  ah(async (req, res) => {
    const date = isDate(req.body.date) ? req.body.date : tomorrow();
    const staff = (await db.query("SELECT id FROM users WHERE id = $1 AND role = 'milk_staff' AND active", [req.body.staffId])).rows[0];
    if (!staff) throw bad("Choose an active milk delivery staff member");
    const r = await db.query(
      `UPDATE milk_deliveries SET assigned_to = $1
       WHERE delivery_date = $2 AND status = 'Scheduled' AND ($3::text IS NULL OR pincode = $3)`,
      [staff.id, date, req.body.pincode || null]
    );
    res.json({ assigned: r.rowCount });
  })
);

// The daily milk list (admin view, all staff)
router.get(
  "/milk",
  ah(async (req, res) => {
    const date = isDate(req.query.date) ? req.query.date : tomorrow();
    const { rows } = await db.query(
      `SELECT d.*, u.name AS customer, u.phone, s.name AS staff
       FROM milk_deliveries d JOIN users u ON u.id = d.user_id LEFT JOIN users s ON s.id = d.assigned_to
       WHERE d.delivery_date = $1 ORDER BY d.slot, d.pincode, d.id`,
      [date]
    );
    res.json({ date, deliveries: rows });
  })
);

// Build tomorrow's (or ?date) list right now instead of waiting for 9 PM. Handy for demos.
router.post(
  "/milk/generate",
  ah(async (req, res) => {
    const date = isDate(req.body.date) ? req.body.date : tomorrow();
    res.json(await runNightly(date));
  })
);

// Mark a subscription / one-time milk / order as paid (e.g. money collected at the shop)
router.post(
  "/mark-paid",
  ah(async (req, res) => {
    const table = { order: "orders", subscription: "subscriptions", milk: "milk_deliveries" }[req.body.kind];
    if (!table) throw bad("Invalid type");
    const r = await db.query(`UPDATE ${table} SET payment_status = 'Paid' WHERE id = $1`, [req.body.id]);
    if (!r.rowCount) throw notFound("Not found");
    res.json({ ok: true });
  })
);

// ---------- Reports ----------
// ?days=30  -> per-day grocery sales, milk deliveries by status, and top products
router.get(
  "/reports",
  ah(async (req, res) => {
    const days = Math.min(Math.max(parseInt(req.query.days, 10) || 30, 1), 365);
    const [sales, milk, top, subs] = await Promise.all([
      db.query(
        `SELECT created_at::date AS day, COUNT(*) AS orders, SUM(total) AS revenue
         FROM orders WHERE status <> 'Cancelled' AND created_at >= now() - ($1 || ' days')::interval
         GROUP BY 1 ORDER BY 1`,
        [days]
      ),
      db.query(
        `SELECT delivery_date AS day, COUNT(*) FILTER (WHERE status = 'Delivered') AS delivered,
                COUNT(*) FILTER (WHERE status = 'Missed') AS missed, COUNT(*) FILTER (WHERE status = 'Scheduled') AS pending
         FROM milk_deliveries WHERE delivery_date >= (current_date - $1::int) AND status <> 'Cancelled'
         GROUP BY 1 ORDER BY 1`,
        [days]
      ),
      db.query(
        `SELECT i.name, i.unit, SUM(i.qty) AS qty, SUM(i.qty * i.price) AS revenue
         FROM order_items i JOIN orders o ON o.id = i.order_id
         WHERE o.status <> 'Cancelled' AND o.created_at >= now() - ($1 || ' days')::interval
         GROUP BY i.name, i.unit ORDER BY revenue DESC LIMIT 10`,
        [days]
      ),
      db.query("SELECT status, COUNT(*) AS n, COALESCE(SUM(amount),0) AS amount FROM subscriptions GROUP BY status"),
    ]);
    res.json({ days, grocerySalesByDay: sales.rows, milkByDay: milk.rows, topProducts: top.rows, subscriptions: subs.rows });
  })
);

module.exports = router;
