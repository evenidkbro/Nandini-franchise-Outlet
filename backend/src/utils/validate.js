const { bad } = require("./http");

const isPhone = (v) => /^[6-9]\d{9}$/.test(String(v || ""));
const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || ""));
const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) && !Number.isNaN(Date.parse(v));
const pincodeOf = (text) => ((String(text || "").match(/\b\d{6}\b/) || [])[0]) || "";
const isInt = (v, min = 1, max = 1000) => Number.isInteger(v) && v >= min && v <= max;
const num = (v) => (v === null || v === undefined || v === "" ? null : Number(v));

function str(v, name, { min = 1, max = 500 } = {}) {
  const s = String(v === undefined || v === null ? "" : v).trim();
  if (s.length < min) throw bad(`${name} is required`);
  if (s.length > max) throw bad(`${name} is too long`);
  return s;
}

function coord(lat, lng) {
  const a = num(lat);
  const b = num(lng);
  if (a === null || b === null || Number.isNaN(a) || Number.isNaN(b)) return [null, null];
  if (a < -90 || a > 90 || b < -180 || b > 180) throw bad("Invalid map coordinates");
  return [a, b];
}

module.exports = { isPhone, isEmail, isDate, pincodeOf, isInt, num, str, coord };
