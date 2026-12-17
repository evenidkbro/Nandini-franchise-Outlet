"use client";
import { useEffect, useState } from "react";
import { api, getUser } from "../lib/api";

const nice = (s) => (s ? new Date(String(s).slice(0, 10) + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" }) : "");
const box = "w-full border border-[#1E2A5E]/20 rounded-lg p-3 bg-white text-[#1E2A5E]";
const btn = "rounded-full px-5 py-2 text-xs uppercase tracking-[0.15em]";
const lbl = "text-xs uppercase tracking-[0.15em] opacity-70";
const TYPES = ["Missed delivery", "Late delivery", "Wrong item", "Damaged item", "Quantity short", "Other"];

export default function Help() {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [deliveries, setDeliveries] = useState([]);
  const [orders, setOrders] = useState([]);
  const [list, setList] = useState([]);
  const [notes, setNotes] = useState([]);
  const [unread, setUnread] = useState(0);
  const [about, setAbout] = useState("");
  const [type, setType] = useState(TYPES[0]);
  const [text, setText] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  async function load() {
    const [d, o, c, n] = await Promise.all([api("/milk/deliveries"), api("/orders"), api("/complaints"), api("/notifications")]);
    const past = d.deliveries.filter((x) => x.status !== "Cancelled" && x.delivery_date.slice(0, 10) <= new Date().toLocaleDateString("en-CA")).slice(0, 30);
    setDeliveries(past);
    setOrders(o.orders.filter((x) => x.status !== "Cancelled"));
    setList(c.complaints);
    setNotes(n.notifications);
    setUnread(n.unread);
    setAbout((cur) => cur || (past[0] ? "m" + past[0].id : o.orders[0] ? "o" + o.orders[0].id : ""));
  }

  useEffect(() => {
    setUser(getUser()); setReady(true);
    if (getUser()) load().catch((e) => setErr(e.message));
  }, []);

  async function submit() {
    setErr(""); setMsg("");
    try {
      const body = { type, description: text };
      if (about.startsWith("m")) body.milkDeliveryId = Number(about.slice(1)); else body.orderId = Number(about.slice(1));
      await api("/complaints", { method: "POST", body });
      setMsg("Complaint sent. We will look into it and update you here.");
      setText("");
      await load();
    } catch (e) { setErr(e.message); }
  }
  async function readAll() {
    try { await api("/notifications/read-all", { method: "POST" }); await load(); } catch (e) { setErr(e.message); }
  }
  const nameOf = (c) => {
    const d = deliveries.find((x) => x.id === c.milk_delivery_id);
    const o = orders.find((x) => x.id === c.order_id);
    return d ? `${d.product_name} on ${nice(d.delivery_date)}` : o ? `Order #${o.code}` : "";
  };

  if (!ready) return null;
  if (!user || user.role !== "customer")
    return (
      <main className="min-h-screen bg-[#FAF7F2] px-6 py-16 font-serif text-[#1E2A5E]">
        <div className="max-w-xl mx-auto">
          <h1 className="text-3xl font-extrabold">Help and complaints</h1>
          <p className="mt-3">Please login as a customer.</p>
          {!user && <a href="/login" className={"inline-block mt-5 bg-[#1E2A5E] text-white " + btn}>Login</a>}
        </div>
      </main>
    );

  return (
    <main className="min-h-screen bg-[#FAF7F2] font-serif text-[#1E2A5E]">
      <div className="max-w-5xl mx-auto px-6 py-10">
        <h1 className="text-4xl font-extrabold">Help and complaints</h1>
        <p className="mt-1 opacity-70">Missed or late delivery? Tell us. An approved missed milk delivery adds one day back to your plan.</p>
        {err && <p className="mt-4 rounded bg-red-50 text-red-700 p-3 text-sm">{err}</p>}
        {msg && <p className="mt-4 rounded bg-green-50 text-green-800 p-3 text-sm">{msg}</p>}

        <div className="mt-8 grid md:grid-cols-2 gap-8">
          <div className="space-y-6">
            <div className="border border-[#1E2A5E]/10 rounded-2xl p-6 bg-white space-y-4">
              <h2 className="text-2xl font-extrabold">Raise a complaint</h2>
              <div>
                <label className={lbl}>About which delivery or order?</label>
                <select className={box} value={about} onChange={(e) => setAbout(e.target.value)}>
                  {deliveries.length > 0 && <optgroup label="Milk deliveries">{deliveries.map((d) => <option key={"m" + d.id} value={"m" + d.id}>{d.product_name} × {d.qty} · {nice(d.delivery_date)} · {d.status}</option>)}</optgroup>}
                  {orders.length > 0 && <optgroup label="Grocery orders">{orders.map((o) => <option key={"o" + o.id} value={"o" + o.id}>#{o.code} · {o.status} · ₹{o.total}</option>)}</optgroup>}
                </select>
              </div>
              <div>
                <label className={lbl}>What went wrong?</label>
                <select className={box} value={type} onChange={(e) => setType(e.target.value)}>{TYPES.map((t) => <option key={t}>{t}</option>)}</select>
              </div>
              <div>
                <label className={lbl}>Details</label>
                <textarea className={box} rows={3} placeholder="Tell us what happened" value={text} onChange={(e) => setText(e.target.value)} />
              </div>
              <button disabled={!about || text.trim().length < 5} onClick={submit} className={"bg-[#D32F2F] text-white " + btn + " disabled:opacity-50"}>Send complaint</button>
            </div>

            <div>
              <h2 className="text-2xl font-extrabold">My complaints</h2>
              <div className="mt-3 space-y-3">
                {list.length === 0 && <p className="opacity-60 text-sm">No complaints yet.</p>}
                {list.map((c) => (
                  <div key={c.id} className="border border-[#1E2A5E]/10 rounded-xl p-4 bg-white text-sm">
                    <div className="flex justify-between"><b>{c.type}</b>
                      <span className={"text-xs uppercase tracking-[0.15em] " + (c.status === "Approved" ? "text-green-700" : c.status === "Rejected" ? "text-[#D32F2F]" : "")}>{c.status}</span></div>
                    <div className="opacity-70">{nameOf(c)}</div>
                    <p className="mt-1">{c.description}</p>
                    {c.admin_note && <p className="mt-1 text-xs opacity-70">Shop reply: {c.admin_note}</p>}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="border border-[#1E2A5E]/10 rounded-2xl p-6 bg-white h-fit">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-extrabold">🔔 Notifications {unread > 0 && <span className="ml-1 text-xs bg-[#D32F2F] text-white rounded-full px-2 py-1">{unread} new</span>}</h2>
              {unread > 0 && <button className="underline text-xs" onClick={readAll}>Mark all read</button>}
            </div>
            <div className="mt-3 space-y-3">
              {notes.length === 0 && <p className="opacity-60 text-sm">Nothing yet.</p>}
              {notes.map((n) => (
                <div key={n.id} className={"text-sm border-b pb-2 " + (n.read ? "opacity-60" : "")}>
                  <b>{n.title}</b>
                  <div>{n.message}</div>
                  <div className="text-xs opacity-60">{new Date(n.created_at).toLocaleString("en-IN")}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}