// Copy this file to:  C:\Nandini\frontend\app\lib\api.js
// It is the ONE place the website talks to the backend. Pages import it like:
//   import { api, saveSession, getUser, logout } from "../lib/api";
//   const { products } = await api("/products");
//   await api("/orders", { method: "POST", body: { items, addressId, deliveryDate, slot, paymentMethod } });

export const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api";
export const SOCKET_URL = API_URL.replace(/\/api$/, "");

export function getToken() {
  try { return localStorage.getItem("nandini_token"); } catch (e) { return null; }
}
export function getUser() {
  try { return JSON.parse(localStorage.getItem("nandini_user")); } catch (e) { return null; }
}
export function saveSession({ token, user }) {
  localStorage.setItem("nandini_token", token);
  localStorage.setItem("nandini_user", JSON.stringify(user));
}
export function logout() {
  localStorage.removeItem("nandini_token");
  localStorage.removeItem("nandini_user");
  window.location.href = "/";
}

// Throws an Error whose message is the server's message, so pages can show it directly.
export async function api(path, { method = "GET", body } = {}) {
  const token = getToken();
  const res = await fetch(API_URL + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = {};
  try { data = await res.json(); } catch (e) {}
  if (res.status === 401 && token) {           // session expired
    localStorage.removeItem("nandini_token");
    localStorage.removeItem("nandini_user");
  }
  if (!res.ok) throw new Error(data.error || "Something went wrong");
  return data;
}

// ---- Examples ----------------------------------------------------------------------------
// Login page:     const data = await api("/auth/login", { method: "POST", body: { email, password } });
//                 saveSession(data);  window.location.href = "/";
// Register page:  const data = await api("/auth/register", { method: "POST", body: { name, phone, email, password } });
// Live tracking (after:  npm install socket.io-client  in the frontend folder):
//   import { io } from "socket.io-client";
//   const socket = io(SOCKET_URL, { auth: { token: getToken() } });
//   socket.emit("track:join", { orderId }, (r) => r.location && moveMarker(r.location));
//   socket.on("location", (p) => moveMarker(p));          // p = { lat, lng, etaMinutes }
//   socket.on("status", (s) => setStatus(s.status));
// Razorpay (online payment) after creating an order:
//   const pay = await api("/payments/razorpay/create", { method: "POST", body: { kind: "order", refId: order.id } });
//   // load https://checkout.razorpay.com/v1/checkout.js, open it with { key: pay.keyId, order_id: pay.razorpayOrderId,
//   //   amount: pay.amount, handler: (r) => api("/payments/razorpay/verify", { method: "POST", body: r }) }
