"use client";
import { useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";

// Shows a map. The customer taps the map, drags the pin, or presses "Use my location".
// onPick({ lat, lng, text, pincode }) is called every time the pin moves.
export default function PinPicker({ onPick }) {
  const box = useRef(null);
  const state = useRef({ map: null, marker: null, L: null });
  const pick = useRef(onPick);
  pick.current = onPick;
  const [note, setNote] = useState("Tap the map to drop your pin, or use your location.");

  async function place(lat, lng, move) {
    const { map, marker } = state.current;
    if (!map) return;
    marker.setLatLng([lat, lng]);
    if (move) map.setView([lat, lng], 17);
    setNote("Finding the address...");
    let text = "", pincode = "";
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`);
      const d = await r.json();
      text = d.display_name || "";
      pincode = String((d.address && d.address.postcode) || "").replace(/\s/g, "");
      setNote("Pin set" + (pincode ? ` (pincode ${pincode})` : "") + ". Now add your flat or house number in the address box.");
    } catch (e) {
      setNote("Pin set. Type your address below.");
    }
    pick.current({ lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)), text, pincode });
  }

  useEffect(() => {
    let dead = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (dead || !box.current || state.current.map) return;
      const map = L.map(box.current).setView([12.9716, 77.5946], 13);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "© OpenStreetMap" }).addTo(map);
      const icon = L.divIcon({ html: '<div style="font-size:32px;line-height:32px">📍</div>', className: "", iconSize: [32, 32], iconAnchor: [16, 32] });
      const marker = L.marker([12.9716, 77.5946], { draggable: true, icon }).addTo(map);
      state.current = { map, marker, L };
      map.on("click", (e) => place(e.latlng.lat, e.latlng.lng, false));
      marker.on("dragend", () => { const p = marker.getLatLng(); place(p.lat, p.lng, false); });
    })();
    return () => { dead = true; if (state.current.map) { state.current.map.remove(); state.current = { map: null, marker: null, L: null }; } };
  }, []);

  function here() {
    if (!navigator.geolocation) return setNote("Your browser cannot share location.");
    setNote("Getting your location...");
    navigator.geolocation.getCurrentPosition(
      (p) => place(p.coords.latitude, p.coords.longitude, true),
      () => setNote("Location blocked. Tap the map instead."),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  return (
    <div className="mt-2">
      <div ref={box} style={{ height: 260 }} className="rounded-lg border border-[#1E2A5E]/20 z-0" />
      <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
        <button type="button" onClick={here} className="rounded-full border border-[#1E2A5E]/40 px-4 py-2 uppercase tracking-[0.15em]">📍 Use my location</button>
        <span className="opacity-70">{note}</span>
      </div>
    </div>
  );
}