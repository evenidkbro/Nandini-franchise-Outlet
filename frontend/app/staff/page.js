"use client";
import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import { api, getUser, getToken, SOCKET_URL } from "../lib/api";

const pad = (n) => String(n).padStart(2, "0");
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const nice = (s) => new Date(String(s).slice(0, 10) + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
const NEXT = { Placed: "Packed", Packed: "Out for delivery", "Out for delivery": "Delivered" };
const NEXT_LABEL = { Placed: "Mark packed", Packed: "Start delivery", "Out for delivery": "Mark delivered" };
const btn = "rounded-full px-4 py-2 text-xs uppercase tracking-[0.15em]";

export default function Staff() {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");

  // milk staff
  const [date, setDate] = useState(todayStr());
  const [milk, setMilk] = useState(null);
  // grocery staff
  const [orders, setOrders] = useState([]);
  const [sharing, setSharing] = useState(null); // { orderId, mode }

  const socketRef = useRef(null);
  const timer = useRef(null);
  const watch = useRef(null);

  function getSocket() {
    if (!socketRef.current) socketRef.current = io(SOCKET_URL, { auth: { token: getToken() } });
    return socketRef.current;
  }

  function stopSharing() {
    if (timer.current) { clearInterval(timer.current); timer.current = null; }
    if (watch.current !== null && typeof navigator !== "undefined") { navigator.geolocation.clearWatch(watch.current); watch.current = null; }
    setSharing(null);
  }

  async function loadMilk(d) {
    try { setMilk(await api(`/staff/milk?date=${d}`)); } catch (e) { setErr(e.message); }
  }
  async function loadOrders() {
    try { const r = await api("/staff/orders"); setOrders(r.orders); } catch (e) { setErr(e.message); }
  }

  useEffect(() => {
    const u = getUser();
    setUser(u);
    setReady(true);
    if (u && u.role === "milk_staff") loadMilk(todayStr());
    if (u && u.role === "grocery_staff") loadOrders();
    return () => { stopSharing(); if (socketRef.current) socketRef.current.disconnect(); };
  }, []);

  async function markMilk(id, status) {
    setErr(""); setMsg("");
    try { await api(`/staff/milk/${id}`, { method: "PATCH", body: { status } }); setMsg(`Marked ${status}`); loadMilk(date); }
    catch (e) { setErr(e.message); }
  }

  async function advance(o) {
    setErr(""); setMsg("");
    try {
      await api(`/staff/orders/${o.id}/status`, { method: "PATCH", body: { status: NEXT[o.status] } });
      if (o.status === "Out for delivery") stopSharing();
      setMsg(`Order #${o.code} is now ${NEXT[o.status]}`);
      loadOrders();
    } catch (e) { setErr(e.message); }
  }

  function shareReal(o) {
    if (!navigator.geolocation) { setErr("This device cannot share GPS location."); return; }
    stopSharing();
    const s = getSocket();
    watch.current = navigator.geolocation.watchPosition(
      (p) => s.emit("location", { orderId: o.id, lat: p.coords.latitude, lng: p.coords.longitude }),
      (e) => setErr("Location error: " + e.message),
      { enableHighAccuracy: true, maximumAge: 2000 }
    );
    setSharing({ orderId: o.id, mode: "gps" });
  }

  function simulate(o) {
    stopSharing();
    const s = getSocket();
    const dLat = Number(o.lat), dLng = Number(o.lng);
    const start = [dLat + 0.035, dLng - 0.035];
    const STEPS = 40;
    let i = 0;
    setSharing({ orderId: o.id, mode: "demo" });
    timer.current = setInterval(() => {
      const t = Math.min(1, i / STEPS);
      s.emit("location", { orderId: o.id, lat: start[0] + (dLat - start[0]) * t, lng: start[1] + (dLng - start[1]) * t });
      i++;
      if (i > STEPS + 1) stopSharing();
    }, 1500);
  }

  if (!ready) return null;
  if (!user)
    return (
      <main className="min-h-screen bg-[#FAF7F2] px-6 py-16 font-serif text-[#1E2A5E]">
        <div className="max-w-xl mx-auto">
          <h1 className="text-3xl font-extrabold">Delivery partner</h1>
          <p className="mt-3">Please login with your staff account.</p>
          <a href="/login" className={"inline-block mt-5 bg-[#1E2A5E] text-white " + btn}>Login</a>
        </div>
      </main>
    );
  if (user.role === "customer" || user.role === "admin")
    return (
      <main className="min-h-screen bg-[#FAF7F2] px-6 py-16 font-serif text-[#1E2A5E]">
        <div className="max-w-xl mx-auto">
          <h1 className="text-3xl font-extrabold">Delivery partner screen</h1>
          <p className="mt-3">{user.role === "admin" ? "You are the admin. Use the admin dashboard." : "This page is only for delivery staff."}</p>
        </div>
      </main>
    );

  return (
    <main className="min-h-screen bg-[#FAF7F2] font-serif text-[#1E2A5E]">
      <div className="max-w-4xl mx-auto px-6 py-10">
        <h1 className="text-4xl font-extrabold">{user.role === "milk_staff" ? "Milk deliveries" : "Grocery deliveries"}</h1>
        <p className="mt-1 opacity-70">Hello {user.name}.</p>
        {err && <p className="mt-4 rounded bg-red-50 text-red-700 p-3 text-sm">{err}</p>}
        {msg && <p className="mt-4 rounded bg-green-50 text-green-800 p-3 text-sm">{msg}</p>}

        {user.role === "milk_staff" && (
          <div className="mt-6">
            <div className="flex flex-wrap items-center gap-3">
              <input type="date" className="border border-[#1E2A5E]/20 rounded-lg p-2 bg-white" value={date} onChange={(e) => { setDate(e.target.value); loadMilk(e.target.value); }} />
              {milk && <span className="text-sm opacity-70">{milk.count} deliveries</span>}
            </div>
            {milk && Object.keys(milk.packetsByProduct).length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {Object.entries(milk.packetsByProduct).map(([k, v]) => (
                  <span key={k} className="rounded-full bg-[#1E2A5E] text-white text-xs px-4 py-2">{k}: {v} packets</span>
                ))}
              </div>
            )}
            <div className="mt-5 space-y-3">
              {milk && milk.deliveries.length === 0 && <p className="opacity-60">No deliveries for this date.</p>}
              {milk && milk.deliveries.map((d) => (
                <div key={d.id} className="border border-[#1E2A5E]/10 rounded-xl p-4 bg-white">
                  <div className="flex justify-between gap-2">
                    <b>{d.product_name} × {d.qty}</b>
                    <span className={"text-xs uppercase tracking-[0.15em] " + (d.status === "Delivered" ? "text-green-700" : d.status === "Missed" ? "text-[#D32F2F]" : "")}>{d.status}</span>
                  </div>
                  <div className="text-sm opacity-80 mt-1">{d.customer} · <a className="underline" href={`tel:${d.phone}`}>{d.phone}</a> · {d.slot}</div>
                  <div className="text-sm opacity-80">{d.address_text} ({d.pincode})</div>
                  {d.kind === "onetime" && <div className="text-xs mt-1 text-[#D32F2F]">One-time order · collect ₹{d.amount} ({d.payment_status})</div>}
                  <div className="mt-3 flex gap-2">
                    <button className={"bg-green-700 text-white " + btn} onClick={() => markMilk(d.id, "Delivered")}>Delivered</button>
                    <button className={"border border-[#D32F2F] text-[#D32F2F] " + btn} onClick={() => markMilk(d.id, "Missed")}>Missed</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {user.role === "grocery_staff" && (
          <div className="mt-6 space-y-4">
            {orders.length === 0 && <p className="opacity-60">No orders assigned to you right now.</p>}
            {orders.map((o) => {
              const hasPos = o.lat !== null && o.lat !== undefined;
              const live = sharing && sharing.orderId === o.id;
              return (
                <div key={o.id} className="border border-[#1E2A5E]/10 rounded-xl p-5 bg-white">
                  <div className="flex flex-wrap justify-between gap-2">
                    <b className="text-lg">#{o.code}</b>
                    <span className="text-xs uppercase tracking-[0.15em] bg-[#1E2A5E] text-white rounded-full px-3 py-1">{o.status}</span>
                  </div>
                  <div className="text-sm mt-1">{o.customer} · <a className="underline" href={`tel:${o.phone}`}>{o.phone}</a></div>
                  <div className="text-sm opacity-80">{o.address_text} ({o.pincode})</div>
                  <div className="text-sm opacity-80">{nice(o.delivery_date)} · {o.slot}</div>
                  <div className="text-sm mt-1">
                    {o.payment_method === "COD" && o.payment_status !== "Paid"
                      ? <b className="text-[#D32F2F]">Collect cash: ₹{o.total}</b>
                      : <span>Paid ₹{o.total}</span>}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button className={"bg-[#D32F2F] text-white " + btn} onClick={() => advance(o)}>{NEXT_LABEL[o.status]}</button>
                    {o.status === "Out for delivery" && !live && (
                      <>
                        <button className={"border border-[#1E2A5E]/40 " + btn} onClick={() => shareReal(o)}>Share my live location</button>
                        <button disabled={!hasPos} className={"border border-[#1E2A5E]/40 disabled:opacity-40 " + btn} onClick={() => simulate(o)}>Demo: simulate drive</button>
                      </>
                    )}
                    {live && <button className={"bg-[#1E2A5E] text-white " + btn} onClick={stopSharing}>Stop sharing ({sharing.mode === "demo" ? "demo" : "GPS"})</button>}
                  </div>
                  {o.status === "Out for delivery" && !hasPos && <p className="mt-2 text-xs opacity-60">This order has no map position, so live tracking is unavailable.</p>}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}