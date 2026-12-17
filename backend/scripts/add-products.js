require("../src/config");
const { pool } = require("../src/db");

const P = [
  // Vegetables
  ["Vegetables", "Carrot", "1 kg", 55, 80], ["Vegetables", "Cabbage", "1 kg", 30, 80],
  ["Vegetables", "Cauliflower", "1 piece", 40, 60], ["Vegetables", "Brinjal", "1 kg", 45, 80],
  ["Vegetables", "Beans", "500 g", 40, 80], ["Vegetables", "Capsicum", "500 g", 50, 60],
  ["Vegetables", "Cucumber", "1 kg", 35, 80], ["Vegetables", "Spinach", "1 bunch", 20, 60],
  ["Vegetables", "Coriander", "1 bunch", 15, 60], ["Vegetables", "Green Chilli", "250 g", 25, 60],
  ["Vegetables", "Garlic", "250 g", 40, 60], ["Vegetables", "Ginger", "250 g", 35, 60],
  ["Vegetables", "Beetroot", "1 kg", 45, 60], ["Vegetables", "Ladies Finger", "500 g", 40, 60],
  ["Vegetables", "Pumpkin", "1 kg", 30, 50], ["Vegetables", "Green Peas", "500 g", 60, 50],
  ["Vegetables", "Sweet Corn", "2 pieces", 30, 50], ["Vegetables", "Lemon", "6 pieces", 20, 80],
  // Fruits
  ["Fruits", "Orange", "1 kg", 90, 60], ["Fruits", "Grapes", "500 g", 70, 60],
  ["Fruits", "Pomegranate", "1 kg", 160, 50], ["Fruits", "Papaya", "1 piece", 60, 40],
  ["Fruits", "Watermelon", "1 piece", 80, 30], ["Fruits", "Pineapple", "1 piece", 70, 40],
  ["Fruits", "Guava", "1 kg", 80, 50], ["Fruits", "Sapota", "1 kg", 70, 50],
  ["Fruits", "Pear", "1 kg", 140, 40], ["Fruits", "Kiwi", "3 pieces", 90, 40],
  ["Fruits", "Muskmelon", "1 piece", 50, 40], ["Fruits", "Coconut", "1 piece", 35, 80],
  ["Fruits", "Strawberry", "250 g", 90, 30],
  // Seeds
  ["Seeds", "Brinjal Seeds", "1 packet", 30, 50], ["Seeds", "Carrot Seeds", "1 packet", 28, 50],
  ["Seeds", "Spinach Seeds", "1 packet", 20, 50], ["Seeds", "Beans Seeds", "1 packet", 25, 50],
  ["Seeds", "Cucumber Seeds", "1 packet", 25, 50], ["Seeds", "Coriander Seeds", "1 packet", 20, 50],
  ["Seeds", "Okra Seeds", "1 packet", 25, 50], ["Seeds", "Pumpkin Seeds", "1 packet", 30, 50],
  ["Seeds", "Radish Seeds", "1 packet", 20, 50], ["Seeds", "Cabbage Seeds", "1 packet", 30, 50],
  ["Seeds", "Marigold Seeds", "1 packet", 25, 50], ["Seeds", "Sunflower Seeds", "1 packet", 30, 50],
];

(async () => {
  const cat = Object.fromEntries((await pool.query("SELECT id, name FROM categories")).rows.map((r) => [r.name, r.id]));
  let added = 0;
  for (const [c, name, unit, price, stock] of P) {
    const r = await pool.query(
      "INSERT INTO products (category_id, name, unit, price, stock) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (name, unit) DO NOTHING",
      [cat[c], name, unit, price, stock]
    );
    added += r.rowCount;
  }
  console.log(`Added ${added} new products.`);
  await pool.end();
})().catch((e) => { console.error(e.message); process.exit(1); });