const config = require("../config");

function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// Straight-line estimate. For road distance later, swap in OSRM / OpenRouteService here.
function etaMinutes(lat, lng, destLat, destLng) {
  if ([lat, lng, destLat, destLng].some((v) => v === null || v === undefined)) return null;
  const km = haversineKm(lat, lng, destLat, destLng);
  return Math.max(1, Math.round((km / config.SPEED_KMPH) * 60));
}

// Approximate centre of each served pincode (used when the customer has not dropped a map pin)
const AREA_CENTER = {
  "560001": [12.9756, 77.6068], "560002": [12.9857, 77.6057], "560034": [12.9352, 77.6245], "560037": [12.9569, 77.7011],
  "560066": [12.9698, 77.75], "560076": [12.8913, 77.597], "560095": [12.9437, 77.6101], "560103": [12.9304, 77.6784],
};
const areaCenter = (pin) => AREA_CENTER[pin] || [12.9716, 77.5946];

module.exports = { haversineKm, etaMinutes, areaCenter };
