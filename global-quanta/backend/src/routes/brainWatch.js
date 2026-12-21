// Bộ não AI Thần đèn (T-125, FEATURE_BRAIN_WATCH) — /api/brain/watch: hộp sự kiện của luật theo dõi. Tắt = 404 như main.
// Chỉ chủ dự án (BRAIN_DOCS_OWNERS), mỗi người chỉ thấy sự kiện của chính mình.
//   GET  /events?limit=50   → { status, events }
//   POST /run               → chạy luật ngay cho người hỏi (không gọi AI ở B2) → { tickers, events }
import express from "express";
import { ownersFromEnv } from "./brainDocs.js";

export function createBrainWatchRouter({ getWatch, verifyUser, getFeatures = () => null, owners = () => ownersFromEnv() }) {
  const router = express.Router();
  const on = () => { try { return getFeatures()?.brainWatch === true; } catch { return false; } };
  router.use((req, res, next) => { if (!on()) return next("router"); res.set("Cache-Control", "private, no-store"); next(); });
  router.use(express.json({ limit: "4kb" }));
  router.use(async (req, res, next) => {
    let u = null;
    try { u = verifyUser ? await verifyUser(req.get("authorization")) : null; } catch { u = null; }
    if (typeof u !== "string" || !u) return res.status(401).json({ error: "Cần đăng nhập." });
    if (!owners().includes(u)) return res.status(403).json({ error: "Chỉ chủ dự án dùng được luật theo dõi." });
    req.brainUser = u;
    next();
  });
  router.get("/events", async (req, res) => {
    try { const w = getWatch(); res.json({ status: w.status(), events: await w.events(req.brainUser, { limit: req.query.limit }) }); }
    catch (e) { console.warn(`[brain-watch] ${e?.message}`); res.status(500).json({ error: "Không đọc được hộp sự kiện." }); }
  });
  router.post("/run", async (req, res) => {
    try { res.json(await getWatch().runFor(req.brainUser)); }
    catch (e) { console.warn(`[brain-watch] ${e?.message}`); res.status(500).json({ error: "Lỗi chạy luật theo dõi." }); }
  });
  return router;
}
