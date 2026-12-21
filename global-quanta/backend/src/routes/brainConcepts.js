// Bộ não AI Thần đèn (T-131, FEATURE_BRAIN_CONCEPTS) — /api/brain/concepts: bản đồ khái niệm từ thẻ kiến thức đã duyệt. Tắt = 404 như main.
// Chỉ chủ dự án (sách là nguồn riêng).
//   GET  /             → { builtAt, concepts: [{ key, name, books, differences, path }] }
//   GET  /lookup?q=    → { concepts: [...] }   (đủ sách, trang, liên quan, chỗ khác nhau)
//   POST /rebuild      → { builtAt, concepts, differences }
import express from "express";
import { ownersFromEnv } from "./brainDocs.js";

export function createBrainConceptsRouter({ getConcepts, verifyUser, getFeatures = () => null, owners = () => ownersFromEnv() }) {
  const router = express.Router();
  const on = () => { try { return getFeatures()?.brainConcepts === true; } catch { return false; } };
  router.use((req, res, next) => { if (!on()) return next("router"); res.set("Cache-Control", "private, no-store"); next(); });
  router.use(async (req, res, next) => {
    let u = null;
    try { u = verifyUser ? await verifyUser(req.get("authorization")) : null; } catch { u = null; }
    if (typeof u !== "string" || !u) return res.status(401).json({ error: "Cần đăng nhập." });
    if (!owners().includes(u)) return res.status(403).json({ error: "Chỉ chủ dự án xem được bản đồ khái niệm." });
    next();
  });
  const fail = (res, e, msg) => { console.warn(`[brain-concepts] ${e?.message}`); res.status(500).json({ error: msg }); };
  router.get("/", async (req, res) => { try { res.json(await getConcepts().list()); } catch (e) { fail(res, e, "Không đọc được bản đồ."); } });
  router.get("/lookup", async (req, res) => {
    const q = String(req.query.q ?? "").slice(0, 80);
    if (!q.trim()) return res.status(400).json({ error: "Cần q." });
    try { res.json({ concepts: await getConcepts().lookup(q) }); } catch (e) { fail(res, e, "Không tra được."); }
  });
  router.post("/rebuild", async (req, res) => { try { res.json((await getConcepts().rebuild()) ?? { error: "Chưa dựng được." }); } catch (e) { fail(res, e, "Không dựng được."); } });
  return router;
}
