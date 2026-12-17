const jwt = require("jsonwebtoken");
const config = require("../config");
const db = require("../db");
const { unauthorized, forbidden, ah } = require("../utils/http");

function signToken(user) {
  return jwt.sign({ id: user.id, role: user.role, name: user.name }, config.JWT_SECRET, {
    expiresIn: config.JWT_EXPIRES_IN,
  });
}

function verifyToken(token) {
  return jwt.verify(token, config.JWT_SECRET);
}

// Reads "Authorization: Bearer <token>", checks the user still exists and is active.
const authRequired = ah(async (req, res, next) => {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) throw unauthorized();
  let payload;
  try {
    payload = verifyToken(token);
  } catch (e) {
    throw unauthorized("Session expired. Please login again.");
  }
  const { rows } = await db.query("SELECT id, name, role, active FROM users WHERE id = $1", [payload.id]);
  if (!rows[0] || !rows[0].active) throw unauthorized("Account not found or disabled");
  req.user = { id: rows[0].id, name: rows[0].name, role: rows[0].role };
  next();
});

// requireRole("admin") or requireRole("milk_staff", "admin")
const requireRole = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) return next(forbidden());
  next();
};

module.exports = { signToken, verifyToken, authRequired, requireRole };
