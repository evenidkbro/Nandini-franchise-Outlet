const router = require("express").Router();
const db = require("../db");
const { authRequired } = require("../middleware/auth");
const { ah, bad, notFound } = require("../utils/http");
const { str, pincodeOf, coord } = require("../utils/validate");

router.use(authRequired);

async function checkServiceable(pincode) {
  const { rows } = await db.query("SELECT 1 FROM service_areas WHERE pincode = $1 AND active", [pincode]);
  if (!rows[0]) throw bad(`Sorry, we do not deliver to ${pincode} yet.`);
}

function readBody(body) {
  const label = ["Home", "Office", "Other"].includes(body.label) ? body.label : "Other";
  const text = str(body.text, "Address", { min: 5, max: 300 });
  const pincode = String(body.pincode || pincodeOf(text));
  if (!/^\d{6}$/.test(pincode)) throw bad("Please include a 6-digit pincode in the address");
  const [lat, lng] = coord(body.lat, body.lng);
  return { label, text, pincode, lat, lng };
}

router.get(
  "/",
  ah(async (req, res) => {
    const { rows } = await db.query("SELECT * FROM addresses WHERE user_id = $1 ORDER BY id", [req.user.id]);
    res.json({ addresses: rows });
  })
);

router.post(
  "/",
  ah(async (req, res) => {
    const a = readBody(req.body);
    await checkServiceable(a.pincode);
    const { rows } = await db.query(
      "INSERT INTO addresses (user_id, label, text, pincode, lat, lng) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *",
      [req.user.id, a.label, a.text, a.pincode, a.lat, a.lng]
    );
    res.status(201).json({ address: rows[0] });
  })
);

router.put(
  "/:id",
  ah(async (req, res) => {
    const a = readBody(req.body);
    await checkServiceable(a.pincode);
    const { rows } = await db.query(
      `UPDATE addresses SET label=$1, text=$2, pincode=$3, lat=$4, lng=$5
       WHERE id=$6 AND user_id=$7 RETURNING *`,
      [a.label, a.text, a.pincode, a.lat, a.lng, req.params.id, req.user.id]
    );
    if (!rows[0]) throw notFound("Address not found");
    res.json({ address: rows[0] });
  })
);

router.delete(
  "/:id",
  ah(async (req, res) => {
    const r = await db.query("DELETE FROM addresses WHERE id=$1 AND user_id=$2", [req.params.id, req.user.id]);
    if (!r.rowCount) throw notFound("Address not found");
    res.json({ ok: true });
  })
);

module.exports = router;
