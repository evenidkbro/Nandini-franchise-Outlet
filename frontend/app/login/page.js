"use client";
import { useState } from "react";
import Link from "next/link";
import { api, saveSession } from "../lib/api";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const data = await api("/auth/login", { method: "POST", body: { email, password } });
      saveSession(data);
      window.location.href = data.user.role === "admin" ? "/admin" : data.user.role === "customer" ? "/" : "/staff";
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  return (
    <main className="mx-auto max-w-md px-4 py-12">
      <h1 className="text-3xl font-bold text-blue-800">Welcome back</h1>
      <p className="mt-1 text-gray-600">Login to order groceries and manage your milk plan.</p>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <input className="w-full rounded-lg border p-3" type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <input className="w-full rounded-lg border p-3" type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <button disabled={busy} className="w-full rounded-lg bg-blue-800 p-3 font-semibold text-white disabled:opacity-60">
          {busy ? "Please wait..." : "Login"}
        </button>
      </form>
      <p className="mt-4 text-sm text-gray-600">
        New here? <Link href="/register" className="font-semibold text-red-600">Create an account</Link>
      </p>
      <p className="mt-6 rounded-lg bg-gray-50 p-3 text-xs text-gray-500">Demo customer: test@nandini.com / test123</p>
    </main>
  );
}