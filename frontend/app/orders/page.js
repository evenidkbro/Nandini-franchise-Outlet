"use client";
import { useEffect, useState } from "react";
import { api, getUser } from "../lib/api";
import { payNow } from "../lib/pay";

export default function Orders() {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [orders, setOrders] = useState([]);
  const [error, setError] = useState("");

  function load() {
    api("/orders").then((d) => setOrders(d.orders)).catch((e) => setError(e.message));
  }
  useEffect(() => {
    const u = getUser();
    setUser(u);
    setReady(true);
    if (u) load();
  }, []);

  async function pay(id) {
    setError("");
    try { await payNow("order", id, user); load(); } catch (e) { setError(e.message); }
  }
  async function cancel(id) {
    if (!confirm("Cancel this order?")) return;
    try { await api(`/orders/${id}/cancel`, { method: "POST" }); load(); } catch (e) { setError(e.message); }
  }

  if (!ready) return null;
  if (!user)
    return (
      <main className="max-w-xl mx-auto px-6 py-16 font-serif text-[#1E2A5E]">
        <h1 className="text-3xl font-extrabold">Your orders</h1>
        <p className="mt-3">Please login to see your orders.</p>
        <a href="/login" className="inline-block mt-5 bg-[#1E2A5E] text-white rounded-full px-6 py-3 text-xs uppercase tracking-[0.15em]">Login</a>
      </main>
    );

  return (
    <main className="max-w-4xl mx-auto px-6 py-10 font-serif text-[#1E2A5E]">
      <h1 className="text-4xl font-extrabold">Your orders</h1>
      {error && <p className="mt-4 rounded bg-red-50 text-red-700 p-3 text-sm">{error}</p>}
      {orders.length === 0 && !error && <p className="mt-6 opacity-70">No orders yet. <a href="/products" className="underline text-[#D32F2F]">Start shopping</a></p>}
      <div className="mt-6 space-y-5">
        {orders.map((o) => (
          <div key={o.id} className="border rounded-2xl p-5 bg-white/60">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-extrabold text-lg">#{o.code}</div>
              <span className="text-xs uppercase tracking-[0.15em] bg-[#1E2A5E] text-white rounded-full px-3 py-1">{o.status}</span>
            </div>
            <div className="text-sm opacity-70 mt-1">
              Delivery: {String(o.delivery_date).slice(0, 10)}, {o.slot} · {o.address_label}: {o.address_text}
            </div>
            <ul className="mt-3 text-sm space-y-1">
              {o.items.map((i, k) => (
                <li key={k} className="flex justify-between"><span>{i.name} ({i.unit}) × {i.qty}</span><span>₹{i.price * i.qty}</span></li>
              ))}
            </ul>
            <div className="mt-3 pt-3 border-t flex justify-between font-bold">
              <span>Total (incl. delivery ₹{o.delivery_fee})</span><span>₹{o.total}</span>
            </div>
                        <div className="mt-2 text-sm">
              Payment: <b className={o.payment_status === "Paid" ? "text-green-700" : "text-[#D32F2F]"}>{o.payment_status}</b> ({o.payment_method === "ONLINE" ? "online" : "cash on delivery"})
              {o.payment_status !== "Paid" && o.payment_method === "ONLINE" && o.status !== "Cancelled" && (
                <button onClick={() => pay(o.id)} className="ml-3 bg-[#D32F2F] text-white rounded-full px-4 py-1 text-xs uppercase tracking-[0.15em]">Pay now</button>
              )}
            </div>
            {o.status === "Placed" && (
              <button onClick={() => cancel(o.id)} className="mt-3 text-xs text-[#D32F2F] underline">Cancel order</button>
            )}
          </div>
        ))}
      </div>
    </main>
  );
}