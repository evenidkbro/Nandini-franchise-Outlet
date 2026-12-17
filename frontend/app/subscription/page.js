"use client";
import { useEffect, useRef, useState } from "react";
import { api, getUser } from "../lib/api";
import PinPicker from "../components/PinPicker";
import { payNow } from "../lib/pay";

const pad = (n) => String(n).padStart(2, "0");
const dstr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const tmrw = () => dstr(new Date(Date.now() + 86400000));
const nice = (s) => new Date(String(s).slice(0, 10) + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
const box = "w-full border border-[#1E2A5E]/20 rounded-lg p-3 bg-white text-[#1E2A5E]";
const btn = "rounded-full px-5 py-2 text-xs uppercase tracking-[0.15em]";
const lbl = "text-xs uppercase tracking-[0.15em] opacity-70";

export default function Milk() {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [milk, setMilk] = useState([]);
  const [cfg, setCfg] = useState(null);
  const [addrs, setAddrs] = useState([]);
  const [subs, setSubs] = useState([]);
  const [oneTime, setOneTime] = useState([]);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [tab, setTab] = useState("new");
  const first = useRef(true);
  const [busy, setBusy] = useState(false);

  const [months, setMonths] = useState(1);
  const [lines, setLines] = useState([]);
  const [start, setStart] = useState(tmrw());
  const [slot, setSlot] = useState("");
  const [addrId, setAddrId] = useState("");
  const [newAddr, setNewAddr] = useState({ label: "Home", text: "", pincode: "" });
  const [showAdd, setShowAdd] = useState(false);

  const [oProduct, setOProduct] = useState("");
  const [oQty, setOQty] = useState(1);
  const [oDate, setODate] = useState(tmrw());
  const [pause, setPause] = useState({ from: tmrw(), to: tmrw() });

  async function loadAll() {
    const [s, d, a] = await Promise.all([api("/subscriptions"), api("/milk/deliveries?kind=onetime"), api("/addresses")]);
    const act = s.subscriptions.filter((x) => x.effectiveStatus === "Active");
    setSubs(act);
    setOneTime(d.deliveries);
    setAddrs(a.addresses);
    setAddrId((cur) => cur || (a.addresses[0] ? String(a.addresses[0].id) : ""));
    if (first.current) { first.current = false; if (act.length) setTab("plan"); }
  }

  async function run(fn, ok) {
    setErr(""); setMsg("");
    try { const r = await fn(); if (ok) setMsg(typeof ok === "string" ? ok : (r && r.message) || "Done"); await loadAll(); }
    catch (e) { setErr(e.message); }
  }

  // apply one action to every active milk line (so skip/pause/extend keep all lines in step)
   async function forAll(make, okMsg) {
    if (busy) return;
    setBusy(true); setErr(""); setMsg("");
    let okCount = 0, lastErr = "";
    for (const s of subs) {
      try { await make(s); okCount++; } catch (e) { lastErr = e.message; }
    }
    if (okCount === 0 && lastErr) setErr(lastErr); else setMsg(okMsg);
    try { await loadAll(); } catch (e) {}
    setBusy(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
    async function changeQty(s, q) {
    if (busy) return;
    if (!confirm(`Change ${s.product_name} to ${q} packet(s) per day from the next open day? Your plan amount will be adjusted.`)) return;
    setBusy(true); setErr(""); setMsg("");
    try { const r = await api(`/subscriptions/${s.id}/qty`, { method: "POST", body: { qty: q } }); setMsg(r.message); }
    catch (e) { setErr(e.message); }
    try { await loadAll(); } catch (e) {}
    setBusy(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

    async function pay(kind, id) {
    if (busy) return;
    setBusy(true); setErr(""); setMsg("");
    try { await payNow(kind, id, user); setMsg("Payment successful. Thank you!"); }
    catch (e) { setErr(e.message); }
    try { await loadAll(); } catch (e) {}
    setBusy(false);
  }
  async function cancelOne(s) {
  if (busy) return;
  if (!confirm(`Cancel only ${s.product_name}? Your other milk will continue.`)) return;
  setBusy(true); setErr(""); setMsg("");
  try { await api(`/subscriptions/${s.id}/cancel`, { method: "POST" }); setMsg(`${s.product_name} cancelled`); }
  catch (e) { setErr(e.message); }
  try { await loadAll(); } catch (e) {}
  setBusy(false);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

  useEffect(() => {
    const u = getUser();
    setUser(u); setReady(true);
    if (!u) return;
    api("/milk-products").then((d) => {
      setMilk(d.milk);
      if (d.milk[0]) { setLines([{ productId: String(d.milk[0].id), qty: 1 }]); setOProduct(String(d.milk[0].id)); }
    });
    api("/config").then((d) => { setCfg(d); setSlot(d.slots[0]); });
    loadAll().catch((e) => setErr(e.message));
  }, []);

  if (!ready) return null;
  if (!user || user.role !== "customer")
    return (
      <main className="min-h-screen bg-[#FAF7F2] px-6 py-16 font-serif text-[#1E2A5E]">
        <div className="max-w-xl mx-auto">
          <h1 className="text-3xl font-extrabold">Daily milk</h1>
          <p className="mt-3">{user ? "Only customer accounts can subscribe." : "Please login to subscribe to daily milk."}</p>
          {!user && <a href="/login" className={"inline-block mt-5 bg-[#1E2A5E] text-white " + btn}>Login</a>}
        </div>
      </main>
    );

  const priceOf = (id) => { const m = milk.find((x) => String(x.id) === String(id)); return m ? m.price : 0; };
  const perDay = lines.reduce((s, l) => s + priceOf(l.productId) * l.qty, 0);
  
  const slots = cfg ? cfg.slots : [];
  const oprod = milk.find((m) => String(m.id) === oProduct);
  const head = subs[0];
  const skippedCount = head ? head.skippedDays.length : 0;
  const lastEnd = subs.reduce((m, s) => (s.endDate > m ? s.endDate : m), "");
  const totalAmount = subs.reduce((t, s) => t + Number(s.amount), 0);
  const extMonths = head ? Math.round((head.total_days - head.months * 30) / 30) : 0;
    const adding = subs.length > 0;
  const lastEndDay = String(lastEnd).slice(0, 10);
  const aligned = adding && lastEndDay >= start;
  let planDays = months * 30;
  if (aligned) {
    const span = Math.round((new Date(lastEndDay + "T00:00:00") - new Date(start + "T00:00:00")) / 86400000) + 1;
    const skipInSpan = (head.skippedDays || []).map((d) => String(d).slice(0, 10)).filter((d) => d >= start && d <= lastEndDay).length;
    planDays = span - skipInSpan;
  }
  const planCost = perDay * planDays;

  const setLine = (i, patch) => setLines(lines.map((l, k) => (k === i ? { ...l, ...patch } : l)));

  async function createPlan() {
    setErr(""); setMsg("");
    try {
      for (const l of lines)
        await api("/subscriptions", { method: "POST", body: { months, productId: Number(l.productId), qty: l.qty, startDate: start, slot, addressId: Number(addrId) } });
      setMsg("Subscription created!");
      first.current = false;
      await loadAll();
      setTab("plan");
    } catch (e) { setErr(e.message); try { await loadAll(); } catch (x) {} }
  }

  const addrBlock = (
    <div>
      <label className={lbl}>Delivery address</label>
      <select className={box} value={addrId} onChange={(e) => setAddrId(e.target.value)}>
        {addrs.length === 0 && <option value="">No address yet</option>}
        {addrs.map((a) => <option key={a.id} value={a.id}>{a.label}: {a.text}</option>)}
      </select>
      {showAdd ? (
        <div className="mt-2 space-y-2">
          <select className={box} value={newAddr.label} onChange={(e) => setNewAddr({ ...newAddr, label: e.target.value })}><option>Home</option><option>Office</option><option>Other</option></select>
                    <PinPicker onPick={(p) => setNewAddr((a) => ({ ...a, lat: p.lat, lng: p.lng, text: p.text || a.text, pincode: p.pincode || a.pincode }))} />
          <textarea className={box} rows={2} placeholder="House no, street, area" value={newAddr.text} onChange={(e) => setNewAddr({ ...newAddr, text: e.target.value })} />
          <input className={box} placeholder="6-digit pincode (e.g. 560034)" value={newAddr.pincode} onChange={(e) => setNewAddr({ ...newAddr, pincode: e.target.value })} />
          <button className={"bg-[#1E2A5E] text-white " + btn}
            onClick={() => run(async () => { const r = await api("/addresses", { method: "POST", body: newAddr }); setAddrId(String(r.address.id)); setShowAdd(false); setNewAddr({ label: "Home", text: "", pincode: "" }); }, "Address saved")}>
            Save address
          </button>
        </div>
      ) : (
        <button className="mt-2 text-sm underline" onClick={() => setShowAdd(true)}>+ Add new address</button>
      )}
    </div>
  );

  return (
    <main className="min-h-screen bg-[#FAF7F2] font-serif text-[#1E2A5E]">
      <div className="max-w-5xl mx-auto px-6 py-10">
        <h1 className="text-4xl font-extrabold">Daily milk</h1>
        <p className="mt-1 opacity-70">Delivered fresh between 6 AM and 12 PM. Changes close at 9 PM the evening before.</p>

        <div className="mt-6 flex flex-wrap gap-2">
          {[["plan", "My plan"], ["new", subs.length ? "Add milk / new plan" : "Subscribe"], ["once", "One-time order"]].map(([k, l]) => (
            <button key={k} onClick={() => setTab(k)} className={btn + " border " + (tab === k ? "bg-[#1E2A5E] text-white border-[#1E2A5E]" : "border-[#1E2A5E]/30")}>{l}</button>
          ))}
        </div>

        {err && <p className="mt-4 rounded bg-red-50 text-red-700 p-3 text-sm">{err}</p>}
        {msg && <p className="mt-4 rounded bg-green-50 text-green-800 p-3 text-sm">{msg}</p>}

        {tab === "new" && (
          <div className="mt-8 grid md:grid-cols-2 gap-8">
            <div className="space-y-4">
              {aligned ? (
  <div className="rounded-lg bg-[#1E2A5E]/5 p-3 text-sm">
    This milk is added to your current plan and will <b>end on {nice(lastEnd)}</b> together with your other milk.
    You pay only for the days from your start date until then ({planDays} days).
  </div>
) : (
  <div>
    <label className={lbl}>Plan length</label>
    <div className="mt-2 flex flex-wrap gap-2">
      {(cfg ? cfg.plans : [1, 2, 3, 6, 12]).map((m) => (
        <button key={m} onClick={() => setMonths(m)} className={btn + " border " + (months === m ? "bg-[#D32F2F] text-white border-[#D32F2F]" : "border-[#1E2A5E]/30")}>{m} {m === 1 ? "month" : "months"}</button>
      ))}
    </div>
  </div>
)}
              <div>
                <label className={lbl}>Your milk every day</label>
                <div className="mt-2 space-y-2">
                  {lines.map((l, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <select className={box} value={l.productId} onChange={(e) => setLine(i, { productId: e.target.value })}>
                        {milk.map((m) => <option key={m.id} value={m.id}>{m.name} {m.unit}: ₹{m.price}</option>)}
                      </select>
                      <button className="border rounded-full w-9 h-9 shrink-0" onClick={() => setLine(i, { qty: Math.max(1, l.qty - 1) })}>−</button>
                      <span className="font-bold w-5 text-center">{l.qty}</span>
                      <button className="border rounded-full w-9 h-9 shrink-0" onClick={() => setLine(i, { qty: Math.min(10, l.qty + 1) })}>+</button>
                      {lines.length > 1 && <button className="text-[#D32F2F] text-lg px-1" onClick={() => setLines(lines.filter((_, k) => k !== i))}>✕</button>}
                    </div>
                  ))}
                </div>
                {lines.length < milk.length && (
                  <button className="mt-2 text-sm underline" onClick={() => {
                    const used = lines.map((l) => l.productId);
                    const next = milk.find((m) => !used.includes(String(m.id)));
                    if (next) setLines([...lines, { productId: String(next.id), qty: 1 }]);
                  }}>+ Add another milk (e.g. toned and cow)</button>
                )}
              </div>
              <div>
                <label className={lbl}>Start date</label>
                <input type="date" className={box} value={start} min={tmrw()} onChange={(e) => setStart(e.target.value)} />
              </div>
              <div>
                <label className={lbl}>Time slot</label>
                <select className={box} value={slot} onChange={(e) => setSlot(e.target.value)}>{slots.map((s) => <option key={s}>{s}</option>)}</select>
              </div>
              {addrBlock}
            </div>
            <div className="border border-[#1E2A5E]/10 rounded-2xl p-6 bg-white h-fit space-y-3">
              <h2 className="text-2xl font-extrabold">Plan summary</h2>
              <div className="text-sm space-y-1">
                {lines.map((l, i) => (
                  <div key={i} className="flex justify-between"><span>{(milk.find((m) => String(m.id) === l.productId) || {}).name} × {l.qty}/day</span><span>₹{priceOf(l.productId) * l.qty}/day</span></div>
                ))}
                <div className="flex justify-between pt-1 border-t"><span>{planDays} days</span><span>₹{planCost}</span></div>
                <div className="flex justify-between font-extrabold text-lg pt-2 border-t"><span>Total</span><span>₹{planCost}</span></div>
              </div>
              <p className="text-xs opacity-60">Skipped or paused days are added to the end of your plan, so you never lose a day you paid for. No delivery charge on subscriptions.</p>
              <button disabled={!addrId || lines.length === 0} className={"w-full bg-[#D32F2F] text-white py-3 " + btn + " disabled:opacity-50"} onClick={createPlan}>
                Start subscription
              </button>
            </div>
          </div>
        )}

        {tab === "plan" && subs.length === 0 && (
          <p className="mt-8 opacity-70">You have no active plan. Open the <b>Subscribe</b> tab to start one.</p>
        )}

        {tab === "plan" && head && (
          <div className="mt-8 space-y-6">
            <div className="border border-[#1E2A5E]/10 rounded-2xl p-6 bg-white">
              <h2 className="text-2xl font-extrabold">Your daily milk</h2>
              <div className="mt-3 space-y-2">
                {subs.map((s) => (
                  <div key={s.id} className="text-sm border-b pb-3">
                    <div className="flex flex-wrap justify-between gap-2">
                     <span><b>{s.product_name}</b> <span className="opacity-60">#{s.code}</span></span>
                                           <span>starts {nice(s.start_date)} · {s.deliveriesLeft} left · ends {nice(s.endDate)} · ₹{s.amount} ({s.payment_status})</span>
                  </div>
              <div className="mt-2 flex items-center gap-3">
                <button disabled={busy || s.qty <= 1} className="border rounded-full w-8 h-8 disabled:opacity-40" onClick={() => changeQty(s, s.qty - 1)}>−</button>
                <span className="font-bold">{s.qty}/day</span>
                <button disabled={busy || s.qty >= 10} className="border rounded-full w-8 h-8 disabled:opacity-40" onClick={() => changeQty(s, s.qty + 1)}>+</button>
                <button disabled={busy} className="ml-auto text-xs text-[#D32F2F] underline" onClick={() => cancelOne(s)}>Cancel this milk</button>
                                {s.payment_status !== "Paid" && <button disabled={busy} className="text-xs bg-[#D32F2F] text-white rounded-full px-3 py-1" onClick={() => pay("subscription", s.id)}>Pay ₹{s.amount} online</button>}
              </div>
            </div>
          ))}
              </div>
              <div className="mt-4 grid sm:grid-cols-2 gap-1 text-sm">
                <div>Slot: <b>{head.slot}</b></div>
                                <div>First milk starts: <b>{nice(subs.reduce((m, s) => (String(s.start_date).slice(0, 10) < m ? String(s.start_date).slice(0, 10) : m), String(head.start_date).slice(0, 10)))}</b></div>
                <div>Plan ends: <b>{nice(lastEnd)}</b></div>
                <div>Total amount: <b>₹{totalAmount}</b></div>
                <div className="sm:col-span-2">
                  {skippedCount > 0
                    ? <span className="text-[#D32F2F]">+{skippedCount} day{skippedCount > 1 ? "s" : ""} added to the end because you skipped or paused {skippedCount} day{skippedCount > 1 ? "s" : ""}.</span>
                    : <span className="opacity-60">Skip or pause a day and the end date moves later by the same number of days.</span>}
                </div>
                <div className="sm:col-span-2">Address: {head.address_text}</div>
              </div>
            </div>

            <div className="border border-[#1E2A5E]/10 rounded-2xl p-6 bg-white">
              <h3 className="text-xl font-extrabold">Upcoming deliveries</h3>
              <div className="mt-3 grid sm:grid-cols-2 gap-2">
                {head.upcoming.map((u) => (
                  <div key={u.date} className={"flex items-center justify-between border rounded-lg px-3 py-2 text-sm " + (u.skipped ? "bg-red-50" : "")}>
                    <span>{nice(u.date)}{u.isToday ? " (today)" : ""}{u.skipped ? " · skipped" : ""}</span>
                    {u.isToday ? <span className="text-xs opacity-60">on the way</span>
                      : u.locked ? <span title="Changes closed at 9 PM">🔒</span>
                      : u.skipped ? <button className="underline text-xs" onClick={() => forAll((s) => api(`/subscriptions/${s.id}/skip/${u.date}`, { method: "DELETE" }), "Day restored")}>Undo</button>
                      : <button className="underline text-xs text-[#D32F2F]" onClick={() => forAll((s) => api(`/subscriptions/${s.id}/skip`, { method: "POST", body: { date: u.date } }), "Day skipped. One day was added to the end of your plan.")}>Skip</button>}
                  </div>
                ))}
              </div>
              <p className="mt-3 text-xs opacity-60">🔒 = locked. Changes close at 9 PM the evening before the delivery.</p>
            </div>

            <div className="grid md:grid-cols-2 gap-6">
              <div className="border border-[#1E2A5E]/10 rounded-2xl p-6 bg-white space-y-3">
                <h3 className="text-xl font-extrabold">Pause</h3>
                <div className="grid grid-cols-2 gap-2">
                  <input type="date" className={box} value={pause.from} min={tmrw()} onChange={(e) => setPause({ ...pause, from: e.target.value })} />
                  <input type="date" className={box} value={pause.to} min={pause.from} onChange={(e) => setPause({ ...pause, to: e.target.value })} />
                </div>
                <button className={"bg-[#1E2A5E] text-white " + btn} onClick={() => forAll((s) => api(`/subscriptions/${s.id}/pause`, { method: "POST", body: pause }), "Paused. Those days were added to the end of your plan.")}>Pause these days</button>
              </div>
                            <div className="border border-[#1E2A5E]/10 rounded-2xl p-6 bg-white space-y-3">
                <h3 className="text-xl font-extrabold">Extend plan</h3>
                {extMonths > 0 && (
                  <div className="rounded-lg bg-green-50 text-green-800 text-sm p-3">
                    ✅ Extended by <b>{extMonths} month{extMonths > 1 ? "s" : ""}</b> (+{extMonths * 30} days). New end date: <b>{nice(lastEnd)}</b>
                    <button disabled={busy} className="ml-2 underline text-xs text-[#D32F2F]"
                      onClick={() => { if (confirm("Remove 1 month of extension?")) forAll((s) => api(`/subscriptions/${s.id}/unextend`, { method: "POST", body: { months: 1 } }), "Removed 1 month of extension."); }}>
                      Remove 1 month
                    </button>
                  </div>
                )}
                <div className="flex gap-2 flex-wrap">
                  {[1, 3, 6].map((m) => {
                    const extra = subs.reduce((t, s) => t + s.unit_price * s.qty * 30 * m, 0);
                    return (
                      <button key={m} disabled={busy} className={"border border-[#1E2A5E]/30 disabled:opacity-50 " + btn}
                        onClick={() => { if (confirm(`Extend by ${m} month(s)? ₹${extra} will be added to your plan.`)) forAll((s) => api(`/subscriptions/${s.id}/extend`, { method: "POST", body: { months: m } }), `Extended by ${m} month(s). ₹${extra} added to your plan.`); }}>
                        +{m} month{m > 1 ? "s" : ""}
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs opacity-60">Each click adds that many months, so you will be asked to confirm first.</p>
                <button className="text-xs text-[#D32F2F] underline" onClick={() => { if (confirm("Cancel all your milk subscriptions?")) forAll((s) => api(`/subscriptions/${s.id}/cancel`, { method: "POST" }), "Subscription cancelled"); }}>Cancel subscription</button>
              </div>
            </div>
          </div>
        )}

        {tab === "once" && (
          <div className="mt-8 grid md:grid-cols-2 gap-8">
            <div className="space-y-4">
              <div className="rounded-xl bg-[#1E2A5E]/5 p-4 text-sm">
                Want <b>different milks, or milk with vegetables and fruits</b>? Add them all from <a href="/products" className="underline font-bold">Shop → Dairy</a>. It goes in <b>one order with one delivery charge</b>, which is free above ₹{cfg ? cfg.freeDeliveryAbove : 199}.
              </div>
              <div>
                <label className={lbl}>Milk</label>
                <select className={box} value={oProduct} onChange={(e) => setOProduct(e.target.value)}>
                  {milk.map((m) => <option key={m.id} value={m.id}>{m.name} {m.unit}: ₹{m.price}</option>)}
                </select>
              </div>
              <div>
                <label className={lbl}>Packets</label>
                <div className="mt-2 flex items-center gap-4">
                  <button className="border rounded-full w-9 h-9" onClick={() => setOQty(Math.max(1, oQty - 1))}>−</button>
                  <span className="text-xl font-bold">{oQty}</span>
                  <button className="border rounded-full w-9 h-9" onClick={() => setOQty(Math.min(20, oQty + 1))}>+</button>
                </div>
              </div>
              <div>
                <label className={lbl}>Delivery date</label>
                <input type="date" className={box} value={oDate} min={tmrw()} onChange={(e) => setODate(e.target.value)} />
              </div>
              <div>
                <label className={lbl}>Time slot</label>
                <select className={box} value={slot} onChange={(e) => setSlot(e.target.value)}>{slots.map((s) => <option key={s}>{s}</option>)}</select>
              </div>
              {addrBlock}
              <div className="text-sm">Total: <b>₹{oprod ? oprod.price * oQty + (cfg ? cfg.oneTimeMilkFee : 0) : 0}</b> <span className="opacity-60">(includes ₹{cfg ? cfg.oneTimeMilkFee : 0} delivery)</span></div>
              <button disabled={!addrId || !oProduct} className={"bg-[#D32F2F] text-white " + btn + " disabled:opacity-50"}
                onClick={() => run(() => api("/milk/onetime", { method: "POST", body: { productId: Number(oProduct), qty: oQty, date: oDate, slot, addressId: Number(addrId) } }), "One-time order placed")}>
                Order milk only
              </button>
            </div>
            <div>
              <h2 className="text-2xl font-extrabold">Your one-time milk orders</h2>
              <div className="mt-3 space-y-3">
                {oneTime.length === 0 && <p className="opacity-60 text-sm">No one-time milk orders yet.</p>}
                {oneTime.map((o) => (
                  <div key={o.id} className="border border-[#1E2A5E]/10 rounded-xl p-4 bg-white">
                    <div className="flex justify-between"><b>{o.product_name}</b><span className="text-xs uppercase tracking-[0.15em]">{o.status}</span></div>
                    <div className="text-sm opacity-70">{nice(o.delivery_date)} · {o.slot} · ₹{o.amount}</div>
                    <div className="mt-2 flex items-center gap-3">
                      <span className="text-sm">Qty: <b>{o.qty}</b></span>
                                            {o.payment_status !== "Paid" && o.status === "Scheduled" && <button disabled={busy} className="text-xs bg-[#D32F2F] text-white rounded-full px-3 py-1" onClick={() => pay("milk", o.id)}>Pay ₹{o.amount}</button>}
                      {o.status === "Scheduled" && (o.locked ? <span title="Changes closed at 9 PM">🔒 locked</span> : (
                        <>
                          <button className="border rounded-full w-7 h-7" onClick={() => run(() => api(`/milk/onetime/${o.id}`, { method: "PATCH", body: { qty: Math.max(1, o.qty - 1) } }))}>−</button>
                          <button className="border rounded-full w-7 h-7" onClick={() => run(() => api(`/milk/onetime/${o.id}`, { method: "PATCH", body: { qty: Math.min(20, o.qty + 1) } }))}>+</button>
                          <button className="ml-auto text-xs text-[#D32F2F] underline" onClick={() => run(() => api(`/milk/onetime/${o.id}`, { method: "DELETE" }), "Order cancelled")}>Cancel</button>
                        </>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}