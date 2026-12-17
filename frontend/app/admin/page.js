"use client";
import { useEffect, useState } from "react";
import { api, getUser } from "../lib/api";

const pad = (n) => String(n).padStart(2, "0");
const dstr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayStr = () => dstr(new Date());
const tmrw = () => dstr(new Date(Date.now() + 86400000));
const nice = (s) => (s ? new Date(String(s).slice(0, 10) + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" }) : "");
const money = (n) => "₹" + Number(n || 0).toLocaleString("en-IN");
const card = "border border-[#1E2A5E]/10 rounded-2xl bg-white p-5";
const inp = "border border-[#1E2A5E]/20 rounded-lg p-2 bg-white text-[#1E2A5E]";
const btn = "rounded-full px-4 py-2 text-xs uppercase tracking-[0.15em]";
const NEXT = { Placed: "Packed", Packed: "Out for delivery", "Out for delivery": "Delivered" };
const TABS = [
  ["overview", "Overview"], ["orders", "Orders"], ["milk", "Milk"], ["products", "Products"],
  ["complaints", "Complaints"], ["people", "Staff & users"], ["areas", "Delivery areas"],
];

/* ---------------- Overview ---------------- */
function Overview({ ctx }) {
  const [d, setD] = useState(null);
  const [r, setR] = useState(null);
  const load = () => {
    api("/admin/dashboard").then(setD).catch(ctx.fail);
    api("/admin/reports?days=14").then(setR).catch(ctx.fail);
  };
  useEffect(() => { load(); }, []);
  if (!d) return <p className="opacity-60">Loading...</p>;
  const stats = [
    ["Grocery orders today", d.groceryOrdersToday], ["Milk deliveries today", d.milkDeliveriesToday],
    ["Active subscriptions", d.activeSubscriptions], ["Open complaints", d.openComplaints], ["Sales today", money(d.salesToday)],
  ];
  const maxRev = r ? Math.max(1, ...r.grocerySalesByDay.map((x) => Number(x.revenue))) : 1;
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        {stats.map(([k, v]) => (
          <div key={k} className={card}>
            <div className="text-xs uppercase tracking-[0.15em] opacity-60">{k}</div>
            <div className="text-3xl font-extrabold mt-2">{v}</div>
          </div>
        ))}
      </div>
      <div className="grid md:grid-cols-2 gap-6">
        <div className={card}>
          <h3 className="text-xl font-extrabold">Low stock</h3>
          {d.lowStock.length === 0 && <p className="mt-2 text-sm opacity-60">Everything is well stocked.</p>}
          <div className="mt-3 space-y-2">
            {d.lowStock.map((p) => (
              <div key={p.id} className="flex items-center justify-between text-sm border-b pb-2">
                <span>{p.name} ({p.unit}): <b className={p.stock === 0 ? "text-[#D32F2F]" : ""}>{p.stock} left</b></span>
                <button className="underline text-xs" onClick={() => ctx.act(() => api(`/admin/products/${p.id}/stock`, { method: "PATCH", body: { add: 20 } }), "Added 20 to stock", load)}>+20 stock</button>
              </div>
            ))}
          </div>
        </div>
        <div className={card}>
          <h3 className="text-xl font-extrabold">Top products (14 days)</h3>
          {r && r.topProducts.length === 0 && <p className="mt-2 text-sm opacity-60">No sales yet.</p>}
          <div className="mt-3 space-y-2">
            {r && r.topProducts.map((p) => (
              <div key={p.name + p.unit} className="flex justify-between text-sm border-b pb-2"><span>{p.name} ({p.unit}) × {p.qty}</span><b>{money(p.revenue)}</b></div>
            ))}
          </div>
        </div>
      </div>
      <div className="grid md:grid-cols-2 gap-6">
        <div className={card}>
          <h3 className="text-xl font-extrabold">Grocery sales by day</h3>
          <div className="mt-3 space-y-2">
            {r && r.grocerySalesByDay.length === 0 && <p className="text-sm opacity-60">No orders in this period.</p>}
            {r && r.grocerySalesByDay.map((x) => (
              <div key={String(x.day)} className="text-sm">
                <div className="flex justify-between"><span>{nice(x.day)} · {x.orders} order(s)</span><b>{money(x.revenue)}</b></div>
                <div className="h-2 rounded bg-[#1E2A5E]/10 mt-1"><div className="h-2 rounded bg-[#D32F2F]" style={{ width: Math.round((Number(x.revenue) / maxRev) * 100) + "%" }} /></div>
              </div>
            ))}
          </div>
        </div>
        <div className={card}>
          <h3 className="text-xl font-extrabold">Milk deliveries by day</h3>
          <div className="mt-3 space-y-2 text-sm">
            {r && r.milkByDay.length === 0 && <p className="opacity-60">No milk deliveries yet.</p>}
            {r && r.milkByDay.map((x) => (
              <div key={String(x.day)} className="flex justify-between border-b pb-1">
                <span>{nice(x.day)}</span>
                <span>✅ {x.delivered} · ❌ {x.missed} · ⏳ {x.pending}</span>
              </div>
            ))}
          </div>
          <h3 className="text-xl font-extrabold mt-6">Subscriptions</h3>
          <div className="mt-2 text-sm space-y-1">
            {r && r.subscriptions.map((s) => <div key={s.status} className="flex justify-between"><span>{s.status}</span><b>{s.n} · {money(s.amount)}</b></div>)}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Orders ---------------- */
function Orders({ ctx }) {
  const [orders, setOrders] = useState([]);
  const [staff, setStaff] = useState([]);
  const [status, setStatus] = useState("");
  const [date, setDate] = useState("");
  const load = () => api(`/admin/orders?status=${encodeURIComponent(status)}&date=${date}`).then((d) => setOrders(d.orders)).catch(ctx.fail);
  useEffect(() => { load(); }, [status, date]);
  useEffect(() => { api("/admin/users?role=grocery_staff").then((d) => setStaff(d.users.filter((u) => u.active))).catch(ctx.fail); }, []);
  return (
    <div>
      <div className="flex flex-wrap gap-3 items-center">
        <select className={inp} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {["Placed", "Packed", "Out for delivery", "Delivered", "Cancelled"].map((s) => <option key={s}>{s}</option>)}
        </select>
        <input type="date" className={inp} value={date} onChange={(e) => setDate(e.target.value)} />
        {date && <button className="underline text-sm" onClick={() => setDate("")}>Clear date</button>}
        <span className="text-sm opacity-60">{orders.length} orders</span>
      </div>
      <div className="mt-4 space-y-3">
        {orders.length === 0 && <p className="opacity-60">No orders found.</p>}
        {orders.map((o) => (
          <div key={o.id} className={card}>
            <div className="flex flex-wrap justify-between gap-2">
              <b className="text-lg">#{o.code}</b>
              <span className="text-xs uppercase tracking-[0.15em] bg-[#1E2A5E] text-white rounded-full px-3 py-1">{o.status}</span>
            </div>
            <div className="text-sm mt-1">{o.customer} · {o.phone} · {nice(o.delivery_date)} · {o.slot}</div>
            <div className="text-sm opacity-80">{o.address_text} ({o.pincode})</div>
            <div className="text-sm mt-1">{money(o.total)} · {o.payment_method} · <b className={o.payment_status === "Paid" ? "text-green-700" : "text-[#D32F2F]"}>{o.payment_status}</b></div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {o.status !== "Delivered" && o.status !== "Cancelled" && (
                <>
                  <select className={inp} value={o.assigned_to || ""} onChange={(e) => ctx.act(() => api(`/admin/orders/${o.id}/assign`, { method: "PATCH", body: { staffId: Number(e.target.value) } }), "Delivery partner assigned", load)}>
                    <option value="" disabled>Assign partner...</option>
                    {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                  {NEXT[o.status] && <button className={"bg-[#D32F2F] text-white " + btn} onClick={() => ctx.act(() => api(`/admin/orders/${o.id}/status`, { method: "PATCH", body: { status: NEXT[o.status] } }), `Moved to ${NEXT[o.status]}`, load)}>{NEXT[o.status]}</button>}
                  <button className={"border border-[#D32F2F] text-[#D32F2F] " + btn} onClick={() => { if (confirm("Cancel this order?")) ctx.act(() => api(`/admin/orders/${o.id}/status`, { method: "PATCH", body: { status: "Cancelled" } }), "Order cancelled", load); }}>Cancel</button>
                </>
              )}
              {o.payment_status !== "Paid" && o.status !== "Cancelled" && (
                <button className={"border border-[#1E2A5E]/40 " + btn} onClick={() => ctx.act(() => api("/admin/mark-paid", { method: "POST", body: { kind: "order", id: o.id } }), "Marked paid", load)}>Mark paid</button>
              )}
              {o.staff && <span className="text-xs opacity-60">Partner: {o.staff}</span>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------------- Milk ---------------- */
function Milk({ ctx }) {
  const [date, setDate] = useState(tmrw());
  const [list, setList] = useState([]);
  const [staff, setStaff] = useState([]);
  const [who, setWho] = useState("");
  const load = () => api(`/admin/milk?date=${date}`).then((d) => setList(d.deliveries)).catch(ctx.fail);
  useEffect(() => { load(); }, [date]);
  useEffect(() => { api("/admin/users?role=milk_staff").then((d) => { const a = d.users.filter((u) => u.active); setStaff(a); if (a[0]) setWho(String(a[0].id)); }).catch(ctx.fail); }, []);
  const live = list.filter((d) => d.status !== "Cancelled");
  const packets = live.reduce((m, d) => ((m[d.product_name] = (m[d.product_name] || 0) + d.qty), m), {});
  return (
    <div>
      <div className="flex flex-wrap gap-3 items-center">
        <input type="date" className={inp} value={date} onChange={(e) => setDate(e.target.value)} />
        <button className={"bg-[#D32F2F] text-white " + btn}
          onClick={() => ctx.act(async () => { const r = await api("/admin/milk/generate", { method: "POST", body: { date } }); ctx.setMsg(`List for ${nice(r.date)}: ${r.created} new deliveries, ${r.assigned} assigned to milk staff.`); }, null, load)}>
          Build list &amp; auto-assign
        </button>
        <select className={inp} value={who} onChange={(e) => setWho(e.target.value)}>{staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        <button className={"border border-[#1E2A5E]/40 " + btn} onClick={() => ctx.act(async () => { const r = await api("/admin/milk/assign", { method: "PATCH", body: { date, staffId: Number(who) } }); ctx.setMsg(`${r.assigned} deliveries assigned.`); }, null, load)}>Assign all to this person</button>
      </div>
      <p className="mt-2 text-xs opacity-60">The list is also built automatically every day at 9 PM, the same moment customer changes lock.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        {Object.entries(packets).map(([k, v]) => <span key={k} className="rounded-full bg-[#1E2A5E] text-white text-xs px-4 py-2">{k}: {v} packets</span>)}
        <span className="text-sm opacity-60 self-center">{live.length} deliveries</span>
      </div>
      <div className="mt-4 space-y-2">
        {list.length === 0 && <p className="opacity-60">No deliveries for this date. Build the list first (a customer needs an active plan that covers this date).</p>}
        {list.map((d) => (
          <div key={d.id} className={card + " !p-4"}>
            <div className="flex flex-wrap justify-between gap-2">
              <b>{d.product_name} × {d.qty} <span className="text-xs font-normal opacity-60">({d.kind})</span></b>
              <span className={"text-xs uppercase tracking-[0.15em] " + (d.status === "Delivered" ? "text-green-700" : d.status === "Missed" ? "text-[#D32F2F]" : "")}>{d.status}</span>
            </div>
            <div className="text-sm opacity-80">{d.customer} · {d.phone} · {d.slot} · {d.address_text} ({d.pincode})</div>
            <div className="text-xs opacity-60">Delivery partner: {d.staff || "not assigned"}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------------- Products ---------------- */
function Products({ ctx }) {
  const [rows, setRows] = useState([]);
  const [cats, setCats] = useState([]);
  const [edit, setEdit] = useState({});
  const [f, setF] = useState({ categoryId: "", name: "", unit: "", price: "", stock: "", isMilk: false });
  const load = () => api("/admin/products").then((d) => setRows(d.products)).catch(ctx.fail);
  useEffect(() => { load(); api("/categories").then((d) => { setCats(d.categories); if (d.categories[0]) setF((x) => ({ ...x, categoryId: String(d.categories[0].id) })); }).catch(ctx.fail); }, []);
  const val = (p, k) => (edit[p.id] && edit[p.id][k] !== undefined ? edit[p.id][k] : p[k]);
  const put = (p, patch) => api(`/admin/products/${p.id}`, { method: "PUT", body: { categoryId: p.category_id, name: p.name, unit: p.unit, price: Number(p.price), stock: p.stock, isMilk: p.is_milk, image: p.image, active: p.active, ...patch } });
  return (
    <div className="space-y-6">
      <form className={card + " grid sm:grid-cols-6 gap-3 items-end"} onSubmit={(e) => { e.preventDefault(); ctx.act(() => api("/admin/products", { method: "POST", body: { ...f, categoryId: Number(f.categoryId), price: Number(f.price), stock: Number(f.stock || 0) } }), "Product added", () => { load(); setF({ ...f, name: "", unit: "", price: "", stock: "", isMilk: false }); }); }}>
        <select className={inp} value={f.categoryId} onChange={(e) => setF({ ...f, categoryId: e.target.value })}>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <input className={inp} placeholder="Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required />
        <input className={inp} placeholder="Unit (1 kg)" value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} required />
        <input className={inp} type="number" placeholder="Price" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} required />
        <input className={inp} type="number" placeholder="Stock" value={f.stock} onChange={(e) => setF({ ...f, stock: e.target.value })} />
        <div className="flex items-center gap-2">
          <label className="text-xs flex items-center gap-1"><input type="checkbox" checked={f.isMilk} onChange={(e) => setF({ ...f, isMilk: e.target.checked })} /> Milk</label>
          <button className={"bg-[#1E2A5E] text-white " + btn}>Add</button>
        </div>
      </form>
      <div className="space-y-2">
        {rows.map((p) => (
          <div key={p.id} className={card + " !p-4 flex flex-wrap items-center gap-3 " + (p.active ? "" : "opacity-50")}>
            <div className="flex-1 min-w-[180px]"><b>{p.name}</b> <span className="text-sm opacity-70">({p.unit})</span><div className="text-xs opacity-60">{p.category}{p.is_milk ? " · milk" : ""}</div></div>
            <label className="text-xs">Price <input type="number" className={inp + " w-24 ml-1"} value={val(p, "price")} onChange={(e) => setEdit({ ...edit, [p.id]: { ...edit[p.id], price: e.target.value } })} /></label>
            {!p.is_milk && <label className="text-xs">Stock <input type="number" className={inp + " w-24 ml-1"} value={val(p, "stock")} onChange={(e) => setEdit({ ...edit, [p.id]: { ...edit[p.id], stock: e.target.value } })} /></label>}
            <button className={"bg-[#D32F2F] text-white " + btn} onClick={() => ctx.act(() => put(p, { price: Number(val(p, "price")), stock: Number(val(p, "stock")) }), "Saved", () => { setEdit({ ...edit, [p.id]: undefined }); load(); })}>Save</button>
            <button className="underline text-xs" onClick={() => ctx.act(() => put(p, { active: !p.active }), p.active ? "Hidden from shop" : "Shown in shop", load)}>{p.active ? "Hide" : "Show"}</button>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------------- Complaints ---------------- */
function Complaints({ ctx }) {
  const [list, setList] = useState([]);
  const [filter, setFilter] = useState("Open");
  const [notes, setNotes] = useState({});
  const load = () => api(`/complaints/all?status=${filter}`).then((d) => setList(d.complaints)).catch(ctx.fail);
  useEffect(() => { load(); }, [filter]);
  const decide = (c, decision) => ctx.act(async () => {
    const r = await api(`/complaints/${c.id}`, { method: "PATCH", body: { decision, note: notes[c.id] || "" } });
    ctx.setMsg(r.credited ? "Approved. One day was added back to the customer's plan." : `Complaint ${decision.toLowerCase()}.`);
  }, null, load);
  return (
    <div>
      <div className="flex gap-2">
        {["Open", "Approved", "Rejected", ""].map((s) => (
          <button key={s} onClick={() => setFilter(s)} className={btn + " border " + (filter === s ? "bg-[#1E2A5E] text-white border-[#1E2A5E]" : "border-[#1E2A5E]/30")}>{s || "All"}</button>
        ))}
      </div>
      <div className="mt-4 space-y-3">
        {list.length === 0 && <p className="opacity-60">No complaints here.</p>}
        {list.map((c) => (
          <div key={c.id} className={card}>
            <div className="flex flex-wrap justify-between gap-2"><b>{c.type}</b><span className="text-xs uppercase tracking-[0.15em]">{c.status}</span></div>
            <div className="text-sm mt-1">{c.customer} · {c.phone}</div>
            <div className="text-sm opacity-80">{c.order_code ? `Order #${c.order_code}` : c.product_name ? `${c.product_name} on ${nice(c.delivery_date)} (${c.delivery_kind}, ${c.delivery_status})` : ""}</div>
            <p className="mt-2 text-sm">{c.description}</p>
            {c.status === "Open" ? (
              <div className="mt-3 flex flex-wrap gap-2 items-center">
                <input className={inp + " flex-1 min-w-[200px]"} placeholder="Note to customer (optional)" value={notes[c.id] || ""} onChange={(e) => setNotes({ ...notes, [c.id]: e.target.value })} />
                <button className={"bg-green-700 text-white " + btn} onClick={() => decide(c, "Approved")}>Approve</button>
                <button className={"border border-[#D32F2F] text-[#D32F2F] " + btn} onClick={() => decide(c, "Rejected")}>Reject</button>
              </div>
            ) : c.admin_note ? <p className="mt-2 text-xs opacity-60">Note: {c.admin_note}</p> : null}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------------- Staff & users ---------------- */
function People({ ctx }) {
  const [users, setUsers] = useState([]);
  const [role, setRole] = useState("");
  const [f, setF] = useState({ name: "", phone: "", email: "", password: "", role: "grocery_staff" });
  const load = () => api(`/admin/users?role=${role}`).then((d) => setUsers(d.users)).catch(ctx.fail);
  useEffect(() => { load(); }, [role]);
  return (
    <div className="space-y-6">
      <form className={card + " grid sm:grid-cols-6 gap-3 items-end"} onSubmit={(e) => { e.preventDefault(); ctx.act(() => api("/admin/staff", { method: "POST", body: f }), "Staff account created", () => { load(); setF({ ...f, name: "", phone: "", email: "", password: "" }); }); }}>
        <input className={inp} placeholder="Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required />
        <input className={inp} placeholder="Phone (10 digits)" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} required />
        <input className={inp} type="email" placeholder="Email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required />
        <input className={inp} type="password" placeholder="Password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required />
        <select className={inp} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}><option value="grocery_staff">Grocery delivery</option><option value="milk_staff">Milk delivery</option></select>
        <button className={"bg-[#1E2A5E] text-white " + btn}>Add staff</button>
      </form>
      <div className="flex gap-2 flex-wrap">
        {[["", "All"], ["customer", "Customers"], ["milk_staff", "Milk staff"], ["grocery_staff", "Grocery staff"], ["admin", "Admins"]].map(([k, l]) => (
          <button key={k} onClick={() => setRole(k)} className={btn + " border " + (role === k ? "bg-[#1E2A5E] text-white border-[#1E2A5E]" : "border-[#1E2A5E]/30")}>{l}</button>
        ))}
      </div>
      <div className="space-y-2">
        {users.map((u) => (
          <div key={u.id} className={card + " !p-4 flex flex-wrap items-center justify-between gap-2 " + (u.active ? "" : "opacity-50")}>
            <div><b>{u.name}</b> <span className="text-xs uppercase tracking-[0.15em] opacity-60 ml-2">{u.role.replace("_", " ")}</span><div className="text-sm opacity-70">{u.email} · {u.phone}</div></div>
            <button className="underline text-xs" onClick={() => ctx.act(() => api(`/admin/users/${u.id}/active`, { method: "PATCH", body: { active: !u.active } }), u.active ? "Account disabled" : "Account enabled", load)}>{u.active ? "Disable" : "Enable"}</button>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------------- Delivery areas ---------------- */
function Areas({ ctx }) {
  const [areas, setAreas] = useState([]);
  const [f, setF] = useState({ pincode: "", area: "" });
  const load = () => api("/service-areas").then((d) => setAreas(d.areas)).catch(ctx.fail);
  useEffect(() => { load(); }, []);
  return (
    <div className="space-y-6">
      <form className={card + " flex flex-wrap gap-3 items-end"} onSubmit={(e) => { e.preventDefault(); ctx.act(() => api("/admin/service-areas", { method: "POST", body: f }), "Delivery area added", () => { load(); setF({ pincode: "", area: "" }); }); }}>
        <input className={inp} placeholder="Pincode (6 digits)" value={f.pincode} onChange={(e) => setF({ ...f, pincode: e.target.value })} required />
        <input className={inp} placeholder="Area name" value={f.area} onChange={(e) => setF({ ...f, area: e.target.value })} />
        <button className={"bg-[#1E2A5E] text-white " + btn}>Add area</button>
      </form>
      <div className="grid sm:grid-cols-2 gap-2">
        {areas.map((a) => (
          <div key={a.pincode} className={card + " !p-4 flex justify-between items-center"}>
            <span><b>{a.pincode}</b> {a.area}</span>
            <button className="underline text-xs text-[#D32F2F]" onClick={() => { if (confirm(`Stop delivering to ${a.pincode}?`)) ctx.act(() => api(`/admin/service-areas/${a.pincode}`, { method: "DELETE" }), "Area removed", load); }}>Remove</button>
          </div>
        ))}
      </div>
      <p className="text-xs opacity-60">Customers can only save an address, or order, in a pincode listed here.</p>
    </div>
  );
}

/* ---------------- Page ---------------- */
export default function Admin() {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState("overview");
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");

  useEffect(() => { setUser(getUser()); setReady(true); }, []);

  const ctx = {
    fail: (e) => setErr(e.message),
    setMsg: (m) => setMsg(m),
    act: async (fn, ok, reload) => {
      setErr(""); setMsg("");
      try { await fn(); if (ok) setMsg(ok); if (reload) await reload(); }
      catch (e) { setErr(e.message); }
    },
  };

  if (!ready) return null;
  if (!user || user.role !== "admin")
    return (
      <main className="min-h-screen bg-[#FAF7F2] px-6 py-16 font-serif text-[#1E2A5E]">
        <div className="max-w-xl mx-auto">
          <h1 className="text-3xl font-extrabold">Admin dashboard</h1>
          <p className="mt-3">{user ? "This page is only for the shop admin." : "Please login with the admin account."}</p>
          {!user && <a href="/login" className={"inline-block mt-5 bg-[#1E2A5E] text-white " + btn}>Login</a>}
        </div>
      </main>
    );

  const View = { overview: Overview, orders: Orders, milk: Milk, products: Products, complaints: Complaints, people: People, areas: Areas }[tab];
  return (
    <main className="min-h-screen bg-[#FAF7F2] font-serif text-[#1E2A5E]">
      <div className="max-w-6xl mx-auto px-6 py-10">
        <h1 className="text-4xl font-extrabold">Admin dashboard</h1>
        <div className="mt-6 flex flex-wrap gap-2">
          {TABS.map(([k, l]) => (
            <button key={k} onClick={() => { setTab(k); setErr(""); setMsg(""); }} className={btn + " border " + (tab === k ? "bg-[#1E2A5E] text-white border-[#1E2A5E]" : "border-[#1E2A5E]/30")}>{l}</button>
          ))}
        </div>
        {err && <p className="mt-4 rounded bg-red-50 text-red-700 p-3 text-sm">{err}</p>}
        {msg && <p className="mt-4 rounded bg-green-50 text-green-800 p-3 text-sm">{msg}</p>}
        <div className="mt-6"><View key={tab} ctx={ctx} /></div>
      </div>
    </main>
  );
}