class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const bad = (m) => new HttpError(400, m);
const unauthorized = (m = "Please login") => new HttpError(401, m);
const forbidden = (m = "You are not allowed to do this") => new HttpError(403, m);
const notFound = (m = "Not found") => new HttpError(404, m);
const conflict = (m) => new HttpError(409, m);

// Lets async route handlers throw errors without try/catch everywhere.
const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err && err.code === "23505") return res.status(409).json({ error: "That already exists" });
  if (err && err.code === "23503") return res.status(400).json({ error: "Related record not found" });
  if (err && err.type === "entity.parse.failed") return res.status(400).json({ error: "Invalid JSON" });
  console.error(err);
  res.status(500).json({ error: "Something went wrong on the server" });
}

module.exports = { HttpError, bad, unauthorized, forbidden, notFound, conflict, ah, errorHandler };
