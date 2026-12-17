"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { getUser, logout } from "../lib/api";

export default function UserBadge() {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  useEffect(() => { setUser(getUser()); setReady(true); }, []);
  if (!ready) return null;

  return (
    <div className="bg-blue-900 px-4 py-2 text-sm text-white">
      <div className="mx-auto flex max-w-6xl items-center justify-end gap-4">
        {user ? (
          <>
            <span>Hi, <b>{user.name}</b> <span className="opacity-70">({user.role.replace("_", " ")})</span></span>
            <button onClick={logout} className="rounded bg-red-600 px-3 py-1 font-semibold">Logout</button>
          </>
        ) : (
          <>
            <Link href="/login" className="font-semibold">Login</Link>
            <Link href="/register" className="rounded bg-red-600 px-3 py-1 font-semibold">Register</Link>
          </>
        )}
      </div>
    </div>
  );
}