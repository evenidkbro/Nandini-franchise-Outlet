const router = require("express").Router();
const bcrypt = require("bcryptjs");
const db = require("../db");
const { signToken, authRequired } = require("../middleware/auth");
const { ah, bad, conflict, unauthorized } = require("../utils/http");
const { isPhone, isEmail, str } = require("../utils/validate");

// Very small in-memory brake against password guessing (per email + IP).
const attempts = new Map();
function tooMany(key) {
  const now = Date.now();
  const list = (attempts.get(key) || []).filter((t) => now - t < 15 * 60 * 1000);
  attempts.set(key, list);
  return list.length >= 8;
}
const noteFail = (key) => attempts.set(key, [...(attempts.get(key) || []), Date.now()]);

const publicUser = (u) => ({ id: u.id, name: u.name, phone: u.phone, email: u.email, role: u.role });

// Public sign-up always creates a CUSTOMER. Staff accounts are created by the admin.
router.post(
  "/register",
  ah(async (req, res) => {
    const name = str(req.body.name, "Name", { max: 80 });
    const phone = String(req.body.phone || "").trim();
    const email = str(req.body.email, "Email", { max: 120 }).toLowerCase();
    const password = String(req.body.password || "");
    if (!isPhone(phone)) throw bad("Enter a valid 10-digit mobile number");
    if (!isEmail(email)) throw bad("Enter a valid email");
    if (password.length < 6 || password.length > 72) throw bad("Password must be 6 to 72 characters");

    const hash = await bcrypt.hash(password, 10);
    try {
      const { rows } = await db.query(
        "INSERT INTO users (name, phone, email, password_hash) VALUES ($1,$2,$3,$4) RETURNING *",
        [name, phone, email, hash]
      );
      res.status(201).json({ token: signToken(rows[0]), user: publicUser(rows[0]) });
    } catch (e) {
      if (e.code === "23505") throw conflict("This email is already registered. Please login.");
      throw e;
    }
  })
);

router.post(
  "/login",
  ah(async (req, res) => {
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    const key = `${email}|${req.ip}`;
    if (tooMany(key)) throw new (require("../utils/http").HttpError)(429, "Too many attempts. Try again in 15 minutes.");

    const { rows } = await db.query("SELECT * FROM users WHERE email = $1", [email]);
    const user = rows[0];
    const ok = user && user.active && (await bcrypt.compare(password, user.password_hash));
    if (!ok) {
      noteFail(key);
      throw unauthorized("Wrong email or password");
    }
    attempts.delete(key);
    res.json({ token: signToken(user), user: publicUser(user) });
  })
);

router.get(
  "/me",
  authRequired,
  ah(async (req, res) => {
    const { rows } = await db.query("SELECT id, name, phone, email, role FROM users WHERE id = $1", [req.user.id]);
    res.json({ user: rows[0] });
  })
);

router.post(
  "/change-password",
  authRequired,
  ah(async (req, res) => {
    const { oldPassword, newPassword } = req.body;
    if (String(newPassword || "").length < 6) throw bad("New password must be at least 6 characters");
    const { rows } = await db.query("SELECT password_hash FROM users WHERE id = $1", [req.user.id]);
    if (!(await bcrypt.compare(String(oldPassword || ""), rows[0].password_hash))) throw unauthorized("Old password is wrong");
    await db.query("UPDATE users SET password_hash = $1 WHERE id = $2", [await bcrypt.hash(newPassword, 10), req.user.id]);
    res.json({ ok: true });
  })
);

module.exports = router;
