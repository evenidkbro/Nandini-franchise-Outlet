"use client";
import { useEffect, useState } from "react";
import { api, getUser } from "../lib/api";
import PinPicker from "../components/PinPicker";
import { payNow } from "../lib/pay";

const readCart = () => { try { return JSON.parse(localStorage.getItem("nandini_cart")) || {}; } catch (e) { return {}; } };
const pad = (n) => String(n).padStart(2, "0");
const dateStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export default function Cart() {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [cart, setCart] = useState({});
  const [all, setAll] = useState([]);
  const [cfg, setCfg] = useState(null);
  const [addresses, setAddresses] = useState([]);
  const [addrId, setAddrId] = useState(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ label: "Home", text: "", pincode: "" });
  const [date, setDate] = useState(dateStr(new Date(Date.now() + 86400000)));
  const [slot, setSlot] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [method, setMethod] = useState("COD");

  useEffect(() => {
    const u = getUser();
    setUser(u);
    setCart(readCart());
    setReady(true);
    api("/products").then((d) => setAll(d.products)).catch((e) => setError(e.message));
    api("/config").then((d) => { setCfg(d); setSlot(d.slots[0]); }).catch(() => {});
    if (u) api("/addresses").then((d) => { setAddresses(d.addresses); if (d.addresses[0]) setAddrId(d.addresses[0].id); }).catch(() => {});
  }, []);

  const lines = all.filter((p) => cart[p.id]).map((p) => ({ ...p, qty: Math.min(cart[p.id], p.stock) }));
  const subtotal = lines.reduce((s, l) => s + l.price * l.qty, 0);
  const fee = !cfg || subtotal === 0 ? 0 : subtotal >= cfg.freeDeliveryAbove ? 0 : cfg.deliveryFee;

  function setQty(id, qty) {
    const c = { ...readCart() };
    if (qty <= 0) delete c[id]; else c[id] = qty;
    localStorage.setItem("nandini_cart", JSON.stringify(c));
    setCart(c);
  }

  async function addAddress(e) {
    e.preventDefault();
    setError("");
    try {
      const d = await api("/addresses", { method: "POST", body: form });
      setAddresses([...addresses, d.address]);
      setAddrId(d.address.id);
      setAdding(false);
      setForm({ label: "Home", text: "", pincode: "" });
    } catch (err) { setError(err.message); }
  }

  async function removeAddress(id) {
    try {
      await api(`/addresses/${id}`, { method: "DELETE" });
      const left = addresses.filter((a) => a.id !== id);
      setAddresses(left);
      if (addrId === id) setAddrId(left[0] ? left[0].id : null);
    } catch (err) { setError(err.message); }
  }

  async function placeOrder() {
    setError("");
    setBusy(true);
    try {
      const r = await api("/orders", {
        method: "POST",
        body: { items: lines.map((l) => ({ productId: l.id, qty: l.qty })), addressId: addrId, deliveryDate: date, slot, paymentMethod: method },
      });
      localStorage.setItem("nandini_cart", "{}");
      if (method === "ONLINE") {
        // if the payment window is closed, the order still exists and can be paid from the Orders page
        try { await payNow("order", r.order.id, user); } catch (e) { /* paid later from Orders */ }
      }
      window.location.href = "/orders";
    } catch (err) { setError(err.message); }
    setBusy(false);
  }

  if (!ready) return null;
  if (!user)
    return (
      <main className="max-w-xl mx-auto px-6 py-16 font-serif text-[#1E2A5E]">
        <h1 className="text-3xl font-extrabold">Your cart</h1>
        <p className="mt-3">Please login to see your cart and place an order.</p>
        <a href="/login" className="inline-block mt-5 bg-[#1E2A5E] text-white rounded-full px-6 py-3 text-xs uppercase tracking-[0.15em]">Login</a>
      </main>
    );

  const input = "w-full border rounded-lg p-3 bg-white/70";
  return (
    <main className="max-w-5xl mx-auto px-6 py-10 font-serif text-[#1E2A5E]">
      <h1 className="text-4xl font-extrabold">Your cart</h1>
      {lines.length === 0 ? (
        <div className="mt-6">
          <p>Your cart is empty.</p>
          <a href="/products" className="inline-block mt-4 bg-[#1E2A5E] text-white rounded-full px-6 py-3 text-xs uppercase tracking-[0.15em]">Go shopping</a>
        </div>
      ) : (
        <div className="mt-8 grid md:grid-cols-5 gap-8">
          <div className="md:col-span-3 space-y-3">
            {lines.map((l) => (
              <div key={l.id} className="flex items-center justify-between border rounded-xl p-4 bg-white/60">
                <div>
                  <div className="font-bold">{l.name}</div>
                  <div className="text-sm opacity-70">{l.unit} · ₹{l.price}</div>
                </div>
                <div className="flex items-center gap-3">
                  <button onClick={() => setQty(l.id, l.qty - 1)} className="border rounded-full w-8 h-8">−</button>
                  <span className="font-bold w-6 text-center">{l.qty}</span>
                  <button onClick={() => setQty(l.id, Math.min(l.stock, l.qty + 1))} className="border rounded-full w-8 h-8">+</button>
                  <span className="w-16 text-right font-bold">₹{l.price * l.qty}</span>
                </div>
              </div>
            ))}

            <h2 className="pt-6 text-2xl font-extrabold">Delivery address</h2>
            {addresses.map((a) => (
              <label key={a.id} className={"flex items-start gap-3 border rounded-xl p-4 cursor-pointer " + (addrId === a.id ? "border-[#1E2A5E] bg-white" : "bg-white/50")}>
                <input type="radio" checked={addrId === a.id} onChange={() => setAddrId(a.id)} className="mt-1" />
                <div className="flex-1">
                  <div className="font-bold">{a.label}</div>
                  <div className="text-sm opacity-80">{a.text}</div>
                </div>
                <button type="button" onClick={() => removeAddress(a.id)} className="text-xs text-[#D32F2F] underline">Remove</button>
              </label>
            ))}
            {adding ? (
              <form onSubmit={addAddress} className="border rounded-xl p-4 space-y-3 bg-white/60">
                <select className={input} value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })}>
                  <option>Home</option><option>Office</option><option>Other</option>
                </select>
                <PinPicker onPick={(p) => setForm((f) => ({ ...f, lat: p.lat, lng: p.lng, text: p.text || f.text, pincode: p.pincode || f.pincode }))} />
                <textarea className={input} rows={2} placeholder="House no, street, area" value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} required />
                <input className={input} placeholder="6-digit pincode (e.g. 560034)" value={form.pincode} onChange={(e) => setForm({ ...form, pincode: e.target.value })} required />
                <div className="flex gap-3">
                  <button className="bg-[#1E2A5E] text-white rounded-full px-5 py-2 text-xs uppercase tracking-[0.15em]">Save address</button>
                  <button type="button" onClick={() => setAdding(false)} className="underline text-sm">Cancel</button>
                </div>
              </form>
            ) : (
              <button onClick={() => setAdding(true)} className="border border-dashed rounded-xl p-4 w-full text-sm">+ Add new address</button>
            )}
          </div>

          <div className="md:col-span-2">
            <div className="border rounded-2xl p-5 bg-white/70 space-y-4 sticky top-24">
              <h2 className="text-2xl font-extrabold">Summary</h2>
              <div>
                <label className="text-xs uppercase tracking-[0.15em] opacity-70">Delivery date</label>
                <input type="date" className={input} value={date} min={dateStr(new Date())} onChange={(e) => setDate(e.target.value)} />
              </div>
              <div>
                <label className="text-xs uppercase tracking-[0.15em] opacity-70">Time slot</label>
                <select className={input} value={slot} onChange={(e) => setSlot(e.target.value)}>
                  {(cfg ? cfg.slots : []).map((s) => <option key={s}>{s}</option>)}
                </select>
              </div>
              <div className="text-sm space-y-1">
                <div className="flex justify-between"><span>Subtotal</span><span>₹{subtotal}</span></div>
                <div className="flex justify-between"><span>Delivery</span><span>{fee === 0 ? "Free" : "₹" + fee}</span></div>
                {cfg && fee > 0 && <div className="text-xs opacity-60">Free delivery above ₹{cfg.freeDeliveryAbove}</div>}
                <div className="flex justify-between font-extrabold text-lg pt-2 border-t"><span>Total</span><span>₹{subtotal + fee}</span></div>
              </div>
              <div>
                <label className="text-xs uppercase tracking-[0.15em] opacity-70">Payment</label>
                <div className="mt-2 flex gap-2">
                  {[["COD", "Cash on delivery"], ["ONLINE", "Pay online"]].map(([k, l]) => (
                    <button key={k} type="button" onClick={() => setMethod(k)} className={"rounded-full px-4 py-2 text-xs uppercase tracking-[0.15em] border " + (method === k ? "bg-[#1E2A5E] text-white border-[#1E2A5E]" : "border-[#1E2A5E]/30")}>{l}</button>
                  ))}
                </div>
              </div>
              {error && <p className="rounded bg-red-50 text-red-700 p-3 text-sm">{error}</p>}
              {user.role !== "customer" && <p className="text-sm text-[#D32F2F]">Only customer accounts can place orders.</p>}
              <button disabled={busy || !addrId || user.role !== "customer"} onClick={placeOrder}
                className="w-full bg-[#D32F2F] text-white rounded-full py-3 text-xs uppercase tracking-[0.15em] disabled:opacity-50">
                {busy ? "Placing..." : addrId ? (method === "ONLINE" ? "Place order and pay" : "Place order") : "Add an address first"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}