const db = require("../db");

// Saves an in-app notification. This is also the single place to plug in SMS / WhatsApp:
// add a call to your provider (Twilio, MSG91, WhatsApp Business API...) inside sendExternal().
async function sendExternal(userId, title, message) {
  // TODO: look up the user's phone and call your SMS/WhatsApp provider here.
  console.log(`[notify user ${userId}] ${title}: ${message}`);
}

async function notify(userId, title, message, client = db) {
  try {
    await client.query("INSERT INTO notifications (user_id, title, message) VALUES ($1,$2,$3)", [
      userId,
      title,
      message,
    ]);
    await sendExternal(userId, title, message);
  } catch (e) {
    // A failed notification must never break the order itself.
    console.error("notify failed:", e.message);
  }
}

module.exports = { notify };
