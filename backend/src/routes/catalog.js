const router = require("express").Router();
const db = require("../db");
const config = require("../config");
const { ah, bad } = require("../utils/http");
const { pincodeOf } = require("../utils/validate");

// Public: categories (with product counts)
router.get(
  "/categories",
  ah(async (req, res) => {
    const { rows } = await db.query(
      `SELECT c.id, c.name, COUNT(p.id) FILTER (WHERE p.active AND NOT p.is_milk) AS products
       FROM categories c LEFT JOIN products p ON p.category_id = c.id
       GROUP BY c.id ORDER BY c.sort, c.name`
    );
    res.json({ categories: rows });
  })
);

// Public: shop products. ?category=Fruits  ?q=tom
router.get(
  "/products",
  ah(async (req, res) => {
    const params = [];
    let where = "p.active";
    if (req.query.category && req.query.category !== "All") {
      params.push(String(req.query.category));
      where += ` AND c.name = $${params.length}`;
    }
    if (req.query.q) {
      params.push(`%${String(req.query.q).slice(0, 50)}%`);
      where += ` AND p.name ILIKE $${params.length}`;
    }
    const { rows } = await db.query(
      `SELECT p.id, p.name, p.unit, p.price, p.stock, p.image, p.is_milk, c.name AS category
       FROM products p JOIN categories c ON c.id = p.category_id
       WHERE ${where} ORDER BY c.sort, p.name`,
      params
    );
    res.json({ products: rows.map((p) => ({ ...p, stock: p.is_milk ? 50 : p.stock, inStock: p.is_milk || p.stock > 0 })) });
  })
);

// Public: milk products used by subscriptions and one-time orders
router.get(
  "/milk-products",
  ah(async (req, res) => {
    const { rows } = await db.query(
      "SELECT id, name, unit, price FROM products WHERE is_milk AND active ORDER BY price"
    );
    res.json({ milk: rows, plans: config.PLAN_MONTHS, slots: config.SLOT_LABELS });
  })
);

// Public: business rules the frontend needs (fees, slots, cut-off)
router.get("/config", (req, res) => {
  res.json({
    slots: config.SLOT_LABELS,
    deliveryFee: config.DELIVERY_FEE,
    freeDeliveryAbove: config.FREE_DELIVERY_ABOVE,
    oneTimeMilkFee: config.ONETIME_MILK_FEE,
    cutoffHour: config.CUTOFF_HOUR,
    plans: config.PLAN_MONTHS,
    onlinePayment: Boolean(config.RAZORPAY_KEY_ID && config.RAZORPAY_KEY_SECRET),
  });
});

// Public: do we deliver here?  /api/service-areas/check?pincode=560001  (or ?address=...text with pincode)
router.get(
  "/service-areas/check",
  ah(async (req, res) => {
    const pin = req.query.pincode ? String(req.query.pincode) : pincodeOf(req.query.address);
    if (!/^\d{6}$/.test(pin)) throw bad("Include a 6-digit pincode");
    const { rows } = await db.query("SELECT area FROM service_areas WHERE pincode = $1 AND active", [pin]);
    res.json({ pincode: pin, serviceable: Boolean(rows[0]), area: rows[0] ? rows[0].area : null });
  })
);

router.get(
  "/service-areas",
  ah(async (req, res) => {
    const { rows } = await db.query("SELECT pincode, area FROM service_areas WHERE active ORDER BY pincode");
    res.json({ areas: rows });
  })
);

module.exports = router;
