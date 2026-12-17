import { api } from "./api";

function loadCheckout() {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined") return reject(new Error("Not in browser"));
    if (window.Razorpay) return resolve();
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Could not load the payment window. Check your internet."));
    document.body.appendChild(s);
  });
}

// kind: "order" | "subscription" | "milk", refId: the id of that order / plan / milk delivery
export async function payNow(kind, refId, user) {
  const o = await api("/payments/razorpay/create", { method: "POST", body: { kind, refId } });
  if (o.demo) {
    if (!confirm(`DEMO PAYMENT\n\nPay ₹${o.amount / 100} to Nandini?\n(No real money is used.)`)) throw new Error("Payment cancelled");
    await api("/payments/razorpay/verify", { method: "POST", body: { razorpay_order_id: o.razorpayOrderId } });
    return true;
  }
  await loadCheckout();
  return new Promise((resolve, reject) => {
    const rz = new window.Razorpay({
      key: o.keyId,
      amount: o.amount,
      currency: o.currency,
      order_id: o.razorpayOrderId,
      name: "Nandini",
      description: "Milk and groceries",
      prefill: { name: user ? user.name : "", email: user ? user.email : "", contact: user ? user.phone : "" },
      theme: { color: "#D32F2F" },
      handler: async (resp) => {
        try {
          await api("/payments/razorpay/verify", { method: "POST", body: resp });
          resolve(true);
        } catch (e) { reject(e); }
      },
      modal: { ondismiss: () => reject(new Error("Payment cancelled")) },
    });
    rz.on("payment.failed", (r) => reject(new Error((r.error && r.error.description) || "Payment failed")));
    rz.open();
  });
}