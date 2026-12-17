// Runs the main flows against a running server and prints PASS / FAIL.
// Usage: start the server (npm run dev) in one terminal, then in another: npm run smoke
// Needs seed data (npm run seed). It creates test rows, so use it on a development database.
const BASE = process.env.API || "http://localhost:5000/api";

const pad = (n) => String(n).padStart(2, "0");
const plus = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

let passed = 0;
let failed = 0;
async function call(method, path, body, token) {
  const r = await fetch(BASE + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = {};
  try { data = await r.json(); } catch (e) {}
  return { status: r.status, data };
}
function check(name, cond, extra = "") {
  if (cond) { passed++; console.log("PASS", name); }
  else { failed++; console.log("FAIL", name, extra); }
}
const login = async (email, password) => (await call("POST", "/auth/login", { email, password })).data.token;

(async () => {
  const h = await call("GET", "/health");
  check("server and database reachable", h.status === 200, JSON.stringify(h.data));

  const cust = await login("test@nandini.com", "test123");
  const admin = await login("admin@nandini.com", "Admin@123");
  const milkStaff = await login("milk@nandini.com", "Milk@123");
  const grocery = await login("ravi@nandini.com", "Ravi@123");
  check("logins work for all roles", cust && admin && milkStaff && grocery);

  const bad = await call("POST", "/auth/login", { email: "test@nandini.com", password: "wrong" });
  check("wrong password rejected", bad.status === 401);
  const noAuth = await call("GET", "/orders");
  check("orders need login", noAuth.status === 401);
  const wrongRole = await call("GET", "/admin/dashboard", null, cust);
  check("customer cannot open admin", wrongRole.status === 403);

  const products = (await call("GET", "/products")).data.products || [];
  check("products listed", products.length > 5);
  const milk = (await call("GET", "/milk-products")).data.milk || [];
  check("milk products listed", milk.length >= 1);

  const badPin = await call("POST", "/addresses", { label: "Home", text: "1 Test Road, Nowhere 999999" }, cust);
  check("pincode outside service area rejected", badPin.status === 400);
  const addr = await call("POST", "/addresses", { label: "Home", text: "12 MG Road, Bengaluru 560001", lat: 12.9716, lng: 77.5946 }, cust);
  check("address saved", addr.status === 201, JSON.stringify(addr.data));
  const addressId = addr.data.address && addr.data.address.id;

  // grocery order + stock
  const p = products[0];
  const before = p.stock;
  const order = await call("POST", "/orders", { items: [{ productId: p.id, qty: 2 }], addressId, deliveryDate: plus(2), slot: "8:00 - 9:00 AM", paymentMethod: "COD" }, cust);
  check("order placed", order.status === 201, JSON.stringify(order.data));
  const o = order.data.order;
  check("delivery fee applied under 199", o && o.delivery_fee === 30, o && String(o.delivery_fee));
  const after = (await call("GET", "/products")).data.products.find((x) => x.id === p.id).stock;
  check("stock reduced", after === before - 2);
  const tooMany = await call("POST", "/orders", { items: [{ productId: p.id, qty: 50 }, { productId: p.id, qty: 50 }], addressId, deliveryDate: plus(2), slot: "8:00 - 9:00 AM" }, cust);
  check("cannot order more than stock", tooMany.status === 400);

  // assign + staff flow + tracking
  const staffUser = (await call("GET", "/admin/users?role=grocery_staff", null, admin)).data.users[0];
  const asg = await call("PATCH", `/admin/orders/${o.id}/assign`, { staffId: staffUser.id }, admin);
  check("admin assigns order", asg.status === 200);
  check("staff packs order", (await call("PATCH", `/staff/orders/${o.id}/status`, { status: "Packed" }, grocery)).status === 200);
  const skip = await call("PATCH", `/staff/orders/${o.id}/status`, { status: "Delivered" }, grocery);
  check("staff cannot skip steps", skip.status === 400);
  check("staff sets out for delivery", (await call("PATCH", `/staff/orders/${o.id}/status`, { status: "Out for delivery" }, grocery)).status === 200);
  const loc = await call("POST", "/staff/location", { orderId: o.id, lat: 12.97, lng: 77.59 }, grocery);
  check("location accepted with ETA", loc.status === 200 && loc.data.location.etaMinutes >= 1, JSON.stringify(loc.data));
  const trk = await call("GET", `/orders/${o.id}/tracking`, null, cust);
  check("customer sees tracking", trk.status === 200 && trk.data.location && trk.data.status === "Out for delivery");
  check("staff delivers", (await call("PATCH", `/staff/orders/${o.id}/status`, { status: "Delivered" }, grocery)).status === 200);

  // subscription
  const sub = await call("POST", "/subscriptions", { months: 1, productId: milk[0].id, qty: 2, startDate: plus(3), slot: "6:00 - 7:00 AM", addressId }, cust);
  check("subscription created", sub.status === 201 || (sub.status === 400 && /already have/.test(sub.data.error)), JSON.stringify(sub.data));
  const subs = (await call("GET", "/subscriptions", null, cust)).data.subscriptions || [];
  const active = subs.find((s) => s.effectiveStatus === "Active");
  check("subscription visible", Boolean(active));
  if (active) {
    const endBefore = active.endDate;
    const sk = await call("POST", `/subscriptions/${active.id}/skip`, { date: plus(5) }, cust);
    check("skip a day extends end date by one", sk.status === 200 && sk.data.subscription.endDate > endBefore, JSON.stringify(sk.data));
    const ex = await call("POST", `/subscriptions/${active.id}/extend`, { months: 1 }, cust);
    check("extend works", ex.status === 200);
    const today = await call("POST", `/subscriptions/${active.id}/skip`, { date: plus(0) }, cust);
    check("cannot skip today (locked / past)", today.status === 400);
  }

  // one-time milk + lock
  const one = await call("POST", "/milk/onetime", { productId: milk[0].id, qty: 2, date: plus(4), slot: "7:00 - 8:00 AM", addressId }, cust);
  check("one-time milk placed with fee", one.status === 201 && one.data.order.amount === milk[0].price * 2 + 15, JSON.stringify(one.data));
  const one2 = await call("POST", "/milk/onetime", { productId: milk[0].id, qty: 1, date: plus(4), slot: "7:00 - 8:00 AM", addressId }, cust);
  check("same order adds quantity (2 -> 3)", one2.status === 201 && one2.data.order.qty === 3, JSON.stringify(one2.data));
  const locked = await call("POST", "/milk/onetime", { productId: milk[0].id, qty: 1, date: plus(0), slot: "7:00 - 8:00 AM", addressId }, cust);
  check("today cannot be ordered", locked.status === 400);

  // daily list job
  const gen = await call("POST", "/admin/milk/generate", { date: plus(4) }, admin);
  check("daily list generated", gen.status === 200, JSON.stringify(gen.data));
  const list = await call("GET", `/staff/milk?date=${plus(4)}`, null, milkStaff);
  check("milk staff sees assigned list", list.status === 200 && list.data.count >= 1, JSON.stringify(list.data).slice(0, 200));
  if (list.data.deliveries && list.data.deliveries[0]) {
    const d = list.data.deliveries[0];
    check("milk delivered", (await call("PATCH", `/staff/milk/${d.id}`, { status: "Delivered" }, milkStaff)).status === 200);
  }

  // complaint
  const mine = (await call("GET", "/milk/deliveries", null, cust)).data.deliveries || [];
  if (mine[0]) {
    const cp = await call("POST", "/complaints", { milkDeliveryId: mine[0].id, type: "Missed delivery", description: "Milk did not arrive" }, cust);
    check("complaint raised", cp.status === 201 || cp.status === 400, JSON.stringify(cp.data));
    if (cp.status === 201) check("admin resolves complaint", (await call("PATCH", `/complaints/${cp.data.complaint.id}`, { decision: "Approved", note: "Sorry" }, admin)).status === 200);
  }

  const dash = await call("GET", "/admin/dashboard", null, admin);
  check("admin dashboard", dash.status === 200);
  const rep = await call("GET", "/admin/reports?days=30", null, admin);
  check("admin reports", rep.status === 200);

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error("Smoke test crashed:", e.message, "\nIs the server running? (npm run dev)");
  process.exit(1);
});
