"use client";
import { useEffect, useState } from "react";
import { api } from "../lib/api";

function emojiFor(name) {
  const n = (name || "").toLowerCase();
  if (n.includes("marigold")) return "🌼";
  if (n.includes("sunflower")) return "🌻";
  if (n.includes("chilli")) return "🌶️";
  if (n.includes("seed")) return "🌱";
  const map = { pineapple: "🍍", watermelon: "🍉", muskmelon: "🍈", tomato: "🍅", potato: "🥔", onion: "🧅",
    banana: "🍌", apple: "🍎", mango: "🥭", curd: "🥣", butter: "🧈", paneer: "🧀", milk: "🥛",
    carrot: "🥕", grape: "🍇", orange: "🍊", cabbage: "🥬", spinach: "🥬", coriander: "🌿",
    cauliflower: "🥦", brinjal: "🍆", beans: "🫘", capsicum: "🫑", cucumber: "🥒", garlic: "🧄",
    corn: "🌽", lemon: "🍋", pumpkin: "🎃", pear: "🍐", peas: "🫛", kiwi: "🥝", coconut: "🥥",
    strawberry: "🍓", guava: "🍏", papaya: "🍈", pomegranate: "🍒", ginger: "🫚", beetroot: "🟣",
    "ladies finger": "🥒", sapota: "🟤" };
  for (const k in map) if (n.includes(k)) return map[k];
  return "🛒";
}
const TINT = { Vegetables: "#E6EFDC", Fruits: "#FBE6E2", Seeds: "#F3E8D2", Dairy: "#E4ECF7" };
const readCart = () => { try { return JSON.parse(localStorage.getItem("nandini_cart")) || {}; } catch (e) { return {}; } };

export default function Shop() {
  const [cats, setCats] = useState([]);
  const [cat, setCat] = useState("All");
  const [q, setQ] = useState("");
  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState({});
  const [error, setError] = useState("");

  useEffect(() => {
    if (!localStorage.getItem("nandini_cart_v2")) {
      localStorage.setItem("nandini_cart", "{}");
      localStorage.setItem("nandini_cart_v2", "1");
    }
    setCart(readCart());
    api("/categories").then((d) => setCats(d.categories)).catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      api(`/products?category=${encodeURIComponent(cat)}&q=${encodeURIComponent(q)}`)
        .then((d) => { setProducts(d.products); setError(""); })
        .catch((e) => setError(e.message));
    }, 250);
    return () => clearTimeout(t);
  }, [cat, q]);

  function change(id, delta, max) {
    const c = { ...readCart() };
    const next = Math.max(0, Math.min(max, (c[id] || 0) + delta));
    if (next === 0) delete c[id]; else c[id] = next;
    localStorage.setItem("nandini_cart", JSON.stringify(c));
    setCart(c);
  }

  return (
    <main className="min-h-screen bg-[#FAF7F2] max-w-6xl mx-auto px-6 py-10 font-serif text-[#1E2A5E]">
      <h1 className="text-4xl font-extrabold">Shop</h1>
      <p className="mt-1 text-[#1E2A5E]/70">Fresh groceries delivered between 6 AM and 12 PM.</p>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        {["All", ...cats.map((c) => c.name)].map((n) => (
          <button key={n} onClick={() => setCat(n)}
            className={"px-4 py-2 rounded-full border text-xs uppercase tracking-[0.15em] " +
              (cat === n ? "bg-[#1E2A5E] text-white border-[#1E2A5E]" : "border-[#1E2A5E]/30 text-[#1E2A5E]")}>
            {n}
          </button>
        ))}
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search..."
          className="ml-auto border border-[#1E2A5E]/20 rounded-full px-4 py-2 text-sm bg-white text-[#1E2A5E]" />
      </div>

      {error && <p className="mt-4 rounded bg-red-50 text-red-700 p-3 text-sm">{error}</p>}

      <div className="mt-8 grid grid-cols-2 md:grid-cols-4 gap-5">
        {products.map((p) => {
          const n = cart[p.id] || 0;
          return (
            <div key={p.id} className="rounded-2xl border border-[#1E2A5E]/10 bg-white overflow-hidden flex flex-col">
              <div className="aspect-[4/3] flex items-center justify-center text-6xl" style={{ background: TINT[p.category] || "#EEE" }}>
                {emojiFor(p.name)}
              </div>
              <div className="p-4 flex-1 flex flex-col">
                <div className="text-[10px] uppercase tracking-[0.2em] text-[#1E2A5E]/60">{p.category}</div>
                <div className="font-bold mt-1 text-lg">{p.name}</div>
                <div className="text-sm text-[#1E2A5E]/70">{p.unit}</div>
                <div className="mt-2 font-extrabold text-lg">₹{p.price}</div>
                <div className="mt-auto pt-3">
                  {!p.inStock ? (
                    <span className="text-xs text-[#D32F2F] font-semibold">Out of stock</span>
                  ) : n === 0 ? (
                    <button onClick={() => change(p.id, 1, p.stock)} className="w-full bg-[#1E2A5E] text-white rounded-full py-2 text-xs uppercase tracking-[0.15em]">Add</button>
                  ) : (
                    <div className="flex items-center justify-between border border-[#1E2A5E]/30 rounded-full px-3 py-1">
                      <button onClick={() => change(p.id, -1, p.stock)} className="text-xl px-2">−</button>
                      <span className="font-bold">{n}</span>
                      <button onClick={() => change(p.id, 1, p.stock)} className="text-xl px-2">+</button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {products.length === 0 && !error && <p className="mt-10 text-[#1E2A5E]/60">No products found.</p>}

      {Object.keys(cart).length > 0 && (
        <a href="/cart" className="fixed bottom-6 right-6 bg-[#D32F2F] text-white rounded-full px-6 py-3 text-xs uppercase tracking-[0.15em] shadow-lg">
          Go to cart ({Object.values(cart).reduce((a, b) => a + b, 0)})
        </a>
      )}
    </main>
  );
}