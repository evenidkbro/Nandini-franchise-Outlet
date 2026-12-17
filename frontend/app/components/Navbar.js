"use client";
import { useState, useEffect } from "react";
import { usePathname } from "next/navigation";
import { getUser, logout } from "../lib/api";

const LINKS = [
  { href: "/", label: "Home" },
  { href: "/products", label: "Shop" },
  { href: "/subscription", label: "Milk" },
  { href: "/track", label: "Track" },
  { href: "/orders", label: "Orders" },
  { href: "/complaints", label: "Help" },
  { href: "/#contact", label: "Contact" },
];

const ROLE_LABEL = {
  customer: "Customer",
  milk_staff: "Milk delivery",
  grocery_staff: "Grocery delivery",
  admin: "Admin",
};

export default function Navbar() {
  const pathname = usePathname();
  const [count, setCount] = useState(0);
  const [user, setUser] = useState(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    function read() {
      try {
        const cart = JSON.parse(localStorage.getItem("nandini_cart")) || {};
        setCount(Object.values(cart).reduce((a, b) => a + b, 0));
        setUser(getUser());
      } catch (e) {}
    }
    read();
    const t = setInterval(read, 700);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  const first = user ? user.name.split(" ")[0] : "";

  const link = (href) =>
    "text-xs uppercase tracking-[0.2em] pb-1 border-b " +
    (pathname === href
      ? "border-[#D32F2F] text-[#1E2A5E]"
      : "border-transparent text-[#1E2A5E]/70 hover:text-[#1E2A5E]");

  return (
    <header className="sticky top-0 z-[2000] bg-[#FAF7F2]/95 backdrop-blur border-b border-[#1E2A5E]/10 font-serif text-[#1E2A5E]">
      <nav className="max-w-6xl mx-auto flex items-center justify-between px-6 py-4">
        <a href="/" className="text-3xl md:text-4xl font-extrabold tracking-tight">
          Nandini{" "}
          <span className="text-xl md:text-2xl font-extrabold text-[#D32F2F]">ನಂದಿನಿ</span>
        </a>

        <div className="hidden md:flex items-center gap-7">
          {LINKS.map((l) => (
            <a key={l.label} href={l.href} className={link(l.href)}>
              {l.label}
            </a>
          ))}
        </div>

        <div className="flex items-center gap-4">
          <a
            href="/cart"
            className="bg-[#1E2A5E] text-white text-xs uppercase tracking-[0.15em] px-4 py-2 rounded-full"
          >
            Cart ({count})
          </a>
          {user ? (
            <div className="hidden md:flex items-center gap-3 text-xs">
              <span>
                Hi, <b>{first}</b>{" "}
                <span className="opacity-60">({ROLE_LABEL[user.role] || user.role})</span>
              </span>
                {user.role !== "customer" && <a href={user.role === "admin" ? "/admin" : "/staff"} className="underline uppercase tracking-[0.15em]">Dashboard</a>}
              <button onClick={logout} className="underline uppercase tracking-[0.15em] text-[#D32F2F]">
                Logout
              </button>
            </div>
          ) : (
            <div className="hidden md:flex items-center gap-3 text-xs">
              <a href="/login" className="uppercase tracking-[0.2em] underline">Login</a>
              <a href="/register" className="bg-[#D32F2F] text-white uppercase tracking-[0.15em] px-3 py-2 rounded-full">
                Register
              </a>
            </div>
          )}
          <button
            className="md:hidden text-2xl leading-none"
            onClick={() => setOpen(!open)}
            aria-label="Menu"
          >
            {open ? "✕" : "☰"}
          </button>
        </div>
      </nav>

      {open && (
        <div className="md:hidden px-6 pb-4 flex flex-col gap-3 border-t border-[#1E2A5E]/10 pt-3">
          {LINKS.map((l) => (
            <a key={l.label} href={l.href} className="text-sm uppercase tracking-[0.15em]">
              {l.label}
            </a>
          ))}
          {user ? (
            <button onClick={logout} className="text-left text-sm uppercase tracking-[0.15em] underline">
              Logout ({first})
            </button>
          ) : (
            <>
              <a href="/login" className="text-sm uppercase tracking-[0.15em] underline">Login</a>
              <a href="/register" className="text-sm uppercase tracking-[0.15em] underline">Register</a>
            </>
          )}
        </div>
      )}
    </header>
  );
}