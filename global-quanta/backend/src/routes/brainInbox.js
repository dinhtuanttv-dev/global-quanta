// Bộ não AI Thần đèn (T-126) — /api/brain/inbox: hộp thư của nhà phân tích theo lịch (bản tin + sự kiện theo dõi). Chỉ chủ dự án, hộp của chính mình.
// Bật khi FEATURE_BRAIN_BRIEFS hoặc FEATURE_BRAIN_WATCH bật; tắt cả hai = 404 như main.
//   GET  /?limit=50          → { status, unread, items }
//   POST /read { ids | all } → { marked }
import express from "express";
import { ownersFromEnv } from "./brainDocs.js";

export function createBrainInboxRouter({ getNotifier, verifyUser, getFeatures = () => null, owners = () => ownersFromEnv() }) {
  const router = express.Router();
  const on = () => { try { const f = getFeatures(); return f?.brainBriefs === true || f?.brainWatch === true; } catch { return false; } };
  router.use((req, res, next) => { if (!on()) return next("router"); res.set("Cache-Control", "private, no-store"); next(); });
  router.use(express.json({ limit: "8kb" }));
  router.use(async (req, res, next) => {
    let u = null;
    try { u = verifyUser ? await verifyUser(req.get("authorization")) : null; } catch { u = null; }
    if (typeof u !== "string" || !u) return res.status(401).json({ error: "Cần đăng nhập." });
    if (!owners().includes(u)) return res.status(403).json({ error: "Chỉ chủ dự án có hộp thư." });
    req.brainUser = u;
    next();
  });
  router.get("/", async (req, res) => {
    try { const n = getNotifier(); const items = await n.list(req.brainUser, { limit: req.query.limit }); res.json({ status: n.status(), unread: await n.unread(req.brainUser), items }); }
    catch (e) { console.warn(`[brain-inbox] ${e?.message}`); res.status(500).json({ error: "Không đọc được hộp thư." }); }
  });
  router.post("/read", async (req, res) => {
    const ids = req.body?.all === true ? "all" : Array.isArray(req.body?.ids) ? req.body.ids.slice(0, 200).filter((x) => typeof x === "string") : [];
    try { res.json({ marked: await getNotifier().markRead(req.brainUser, ids) }); }
    catch (e) { console.warn(`[brain-inbox] ${e?.message}`); res.status(500).json({ error: "Không đánh dấu được." }); }
  });
  return router;
}
