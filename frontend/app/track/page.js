"use client";
import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import "leaflet/dist/leaflet.css";
import { api, getUser, getToken, SOCKET_URL } from "../lib/api";

const FLOW = ["Placed", "Packed", "Out for delivery", "Delivered"];
const nice = (s) =>
  new Date(String(s).slice(0, 10) + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });

export default function Track() {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [orders, setOrders] = useState([]);
  const [orderId, setOrderId] = useState("");
  const [info, setInfo] = useState(null);
  const [status, setStatus] = useState("");
  const [loc, setLoc] = useState(null);
  const [err, setErr] = useState("");
  const [mapReady, setMapReady] = useState(false);
  const mapDiv = useRef(null);
  const lf = useRef(null);

  // 1. my orders
  useEffect(() => {
    const u = getUser();
    setUser(u);
    setReady(true);
    if (!u) return;
    api("/orders")
      .then((d) => {
        const list = d.orders.filter((o) => o.status !== "Cancelled");
        setOrders(list);
        const active = list.find((o) => o.status !== "Delivered") || list[0];
        if (active) setOrderId(String(active.id));
      })
      .catch((e) => setErr(e.message));
  }, []);

  // 2. snapshot + live updates for the chosen order
  useEffect(() => {
    if (!orderId) return;
    setInfo(null); setLoc(null); setErr("");
    api(`/orders/${orderId}/tracking`)
      .then((d) => { setInfo(d); setStatus(d.status); setLoc(d.location); })
      .catch((e) => setErr(e.message));

    const socket = io(SOCKET_URL, { auth: { token: getToken() } });
    socket.on("connect", () => socket.emit("track:join", { orderId: Number(orderId) }, () => {}));
    socket.on("location", (p) => { if (String(p.orderId) === String(orderId)) setLoc(p); });
    socket.on("status", (s) => { if (String(s.orderId) === String(orderId)) setStatus(s.status); });
    return () => socket.disconnect();
  }, [orderId]);

  // 3. create the map once
  const hasDest = info && info.destination && info.destination.lat !== null && info.destination.lat !== undefined;
  useEffect(() => {
    if (!hasDest || !mapDiv.current || lf.current) return;
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !mapDiv.current || lf.current) return;
      const map = L.map(mapDiv.current).setView([info.destination.lat, info.destination.lng], 14);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 19,
      }).addTo(map);
      lf.current = { L, map, home: null, partner: null, line: null };
      setMapReady(true);
    })();
    return () => { cancelled = true; };
  }, [hasDest]);

  useEffect(() => () => { if (lf.current) { lf.current.map.remove(); lf.current = null; } }, []);

  // 4. keep markers in step with the data
  useEffect(() => {
    if (!mapReady || !lf.current || !hasDest) return;
    const { L, map } = lf.current;
    const icon = (emoji) => L.divIcon({ html: `<div style="font-size:30px;line-height:30px">${emoji}</div>`, className: "", iconSize: [30, 30], iconAnchor: [15, 15] });
    const dest = [info.destination.lat, info.destination.lng];
    if (lf.current.home) lf.current.home.setLatLng(dest);
    else lf.current.home = L.marker(dest, { icon: icon("🏠") }).addTo(map).bindPopup("Your delivery address");
    if (loc && loc.lat !== undefined && loc.lat !== null) {
      const p = [loc.lat, loc.lng];
      if (lf.current.partner) lf.current.partner.setLatLng(p);
      else lf.current.partner = L.marker(p, { icon: icon("🛵") }).addTo(map).bindPopup("Your delivery partner");
      if (lf.current.line) lf.current.line.setLatLngs([p, dest]);
      else lf.current.line = L.polyline([p, dest], { color: "#D32F2F", dashArray: "6 8" }).addTo(map);
      map.fitBounds([p, dest], { padding: [50, 50], maxZoom: 16 });
    } else {
      if (lf.current.partner) { lf.current.partner.remove(); lf.current.partner = null; }
      if (lf.current.line) { lf.current.line.remove(); lf.current.line = null; }
      map.setView(dest, 14);
    }
  }, [mapReady, info, loc, hasDest]);

  if (!ready) return null;
  if (!user)
    return (
      <main className="min-h-screen bg-[#FAF7F2] px-6 py-16 font-serif text-[#1E2A5E]">
        <div className="max-w-xl mx-auto">
          <h1 className="text-3xl font-extrabold">Track your order</h1>
          <p className="mt-3">Please login to track your delivery.</p>
          <a href="/login" className="inline-block mt-5 bg-[#1E2A5E] text-white rounded-full px-6 py-3 text-xs uppercase tracking-[0.15em]">Login</a>
        </div>
      </main>
    );

  const step = FLOW.indexOf(status);
  const eta = loc && loc.etaMinutes ? loc.etaMinutes : null;

  return (
    <main className="min-h-screen bg-[#FAF7F2] font-serif text-[#1E2A5E]">
      <div className="max-w-5xl mx-auto px-6 py-10">
        <h1 className="text-4xl font-extrabold">Track your order</h1>
        {err && <p className="mt-4 rounded bg-red-50 text-red-700 p-3 text-sm">{err}</p>}

        {orders.length === 0 && !err && (
          <p className="mt-6 opacity-70">You have no orders to track yet. <a href="/products" className="underline text-[#D32F2F]">Start shopping</a></p>
        )}

        {orders.length > 0 && (
          <>
            <div className="mt-5">
              <label className="text-xs uppercase tracking-[0.15em] opacity-70">Order</label>
              <select className="mt-1 w-full md:w-96 border border-[#1E2A5E]/20 rounded-lg p-3 bg-white" value={orderId} onChange={(e) => setOrderId(e.target.value)}>
                {orders.map((o) => (
                  <option key={o.id} value={o.id}>#{o.code} · {nice(o.delivery_date)} · {o.status}</option>
                ))}
              </select>
            </div>

            {info && (
              <div className="mt-6 grid md:grid-cols-5 gap-6">
                <div className="md:col-span-2 space-y-4">
                  <div className="border border-[#1E2A5E]/10 rounded-2xl p-5 bg-white">
                    <div className="flex items-center justify-between">
                      <b className="text-lg">#{info.code}</b>
                      <span className="text-xs uppercase tracking-[0.15em] bg-[#1E2A5E] text-white rounded-full px-3 py-1">{status}</span>
                    </div>
                    <ol className="mt-4 space-y-3">
                      {FLOW.map((s, i) => (
                        <li key={s} className="flex items-center gap-3">
                          <span className={"w-6 h-6 rounded-full flex items-center justify-center text-xs " + (i <= step ? "bg-[#D32F2F] text-white" : "border border-[#1E2A5E]/30")}>{i <= step ? "✓" : i + 1}</span>
                          <span className={i <= step ? "font-bold" : "opacity-50"}>{s}</span>
                        </li>
                      ))}
                    </ol>
                  </div>

                  {status === "Out for delivery" && (
                    <div className="rounded-2xl p-5 bg-[#1E2A5E] text-white">
                      <div className="text-xs uppercase tracking-[0.15em] opacity-70">Estimated arrival</div>
                      <div className="text-3xl font-extrabold mt-1">{eta ? `~${eta} min` : "Calculating..."}</div>
                      {!loc && <div className="text-xs opacity-70 mt-1">Waiting for the delivery partner's location...</div>}
                    </div>
                  )}
                  {status === "Delivered" && <div className="rounded-2xl p-5 bg-green-50 text-green-800 font-bold">✅ Delivered. Thank you for shopping with Nandini!</div>}

                  <div className="border border-[#1E2A5E]/10 rounded-2xl p-5 bg-white text-sm space-y-2">
                    <div>Delivery: <b>{nice(info.deliveryDate)}, {info.slot}</b></div>
                    <div>To: {info.destination.text}</div>
                    {info.partner ? (
                      <div className="pt-2 border-t">
                        Delivery partner: <b>{info.partner.name}</b>
                        <a href={`tel:${info.partner.phone}`} className="ml-2 underline text-[#D32F2F]">Call {info.partner.phone}</a>
                      </div>
                    ) : <div className="pt-2 border-t opacity-60">A delivery partner will be assigned soon.</div>}
                  </div>
                </div>

                <div className="md:col-span-3">
                  {hasDest ? (
                    <div ref={mapDiv} className="w-full h-[460px] rounded-2xl overflow-hidden border border-[#1E2A5E]/10 z-0" />
                  ) : (
                    <div className="h-[460px] rounded-2xl border border-dashed flex items-center justify-center p-6 text-center opacity-70">
                      This order has no map position (it was placed before location was set up). Place a new order to see live tracking.
                    </div>
                  )}
                  {loc && loc.updatedAt && <p className="mt-2 text-xs opacity-60">Last updated {new Date(loc.updatedAt).toLocaleTimeString("en-IN")}</p>}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </main>
  );
}