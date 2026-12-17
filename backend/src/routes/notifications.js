const router = require("express").Router();
const db = require("../db");
const { authRequired } = require("../middleware/auth");
const { ah } = require("../utils/http");

router.use(authRequired);

router.get(
  "/",
  ah(async (req, res) => {
    const { rows } = await db.query("SELECT * FROM notifications WHERE user_id = $1 ORDER BY id DESC LIMIT 50", [req.user.id]);
    res.json({ notifications: rows, unread: rows.filter((n) => !n.read).length });
  })
);

router.post(
  "/read-all",
  ah(async (req, res) => {
    await db.query("UPDATE notifications SET read = TRUE WHERE user_id = $1", [req.user.id]);
    res.json({ ok: true });
  })
);

module.exports = router;
