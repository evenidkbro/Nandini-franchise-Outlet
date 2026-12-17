"use client";
import { useState } from "react";
import Link from "next/link";
import { api, saveSession } from "../lib/api";

export default function Register() {
  const [f, setF] = useState({ name: "", phone: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const data = await api("/auth/register", { method: "POST", body: f });
      saveSession(data);
      window.location.href = "/";
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  return (
    <main className="mx-auto max-w-md px-4 py-12">
      <h1 className="text-3xl font-bold text-blue-800">Create your account</h1>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <input className="w-full rounded-lg border p-3" placeholder="Full name" value={f.name} onChange={set("name")} required />
        <input className="w-full rounded-lg border p-3" placeholder="10-digit mobile number" value={f.phone} onChange={set("phone")} required />
        <input className="w-full rounded-lg border p-3" type="email" placeholder="Email" value={f.email} onChange={set("email")} required />
        <input className="w-full rounded-lg border p-3" type="password" placeholder="Password (min 6 characters)" value={f.password} onChange={set("password")} required />
        {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <button disabled={busy} className="w-full rounded-lg bg-blue-800 p-3 font-semibold text-white disabled:opacity-60">
          {busy ? "Please wait..." : "Register"}
        </button>
      </form>
      <p className="mt-4 text-sm text-gray-600">
        Already registered? <Link href="/login" className="font-semibold text-red-600">Login</Link>
      </p>
    </main>
  );
}