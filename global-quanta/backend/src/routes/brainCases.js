// Bộ não AI Thần đèn (T-132, FEATURE_BRAIN_CASES) — /api/brain/cases: sổ tình huống (máy đo Cycle3D đổi nhãn → giá sau 5 / 20 phiên). Tắt = 404.
// Chỉ chủ dự án (kèm định nghĩa sách riêng).
//   GET  /?school=&group=&ticker=&since=   → { summary, examples }
//   POST /run                              → { run, score }   ghi tình huống mới và chấm ngay
import express from "express";
import { ownersFromEnv } from "./brainDocs.js";

export function createBrainCasesRouter({ getCases, verifyUser, getFeatures = () => null, owners = () => ownersFromEnv() }) {
  const router = express.Router();
  const on = () => { try { const f = getFeatures(); return f?.brainCases === true && f?.cycle3d === true; } catch { return false; } };
  router.use((req, res, next) => { if (!on()) return next("router"); res.set("Cache-Control", "private, no-store"); next(); });
  router.use(async (req, res, next) => {
    let u = null;
    try { u = verifyUser ? await verifyUser(req.get("authorization")) : null; } catch { u = null; }
    if (typeof u !== "string" || !u) return res.status(401).json({ error: "Cần đăng nhập." });
    if (!owners().includes(u)) return res.status(403).json({ error: "Chỉ chủ dự án xem được sổ tình huống." });
    next();
  });
  const q = (r) => ({ school: r.query.school ? String(r.query.school) : null, group: r.query.group ? String(r.query.group).slice(0, 20) : null,
    ticker: /^[A-Z][A-Z0-9]{2}$/.test(String(r.query.ticker ?? "").toUpperCase()) ? String(r.query.ticker).toUpperCase() : null, since: /^\d{4}-\d{2}-\d{2}$/.test(String(r.query.since ?? "")) ? String(r.query.since) : null });
  router.get("/", async (req, res) => {
    try { const L = getCases(), x = q(req); res.json({ summary: await L.summary(x), examples: await L.examples(x) }); }
    catch (e) { console.warn(`[brain-cases] ${e?.message}`); res.status(500).json({ error: "Không đọc được sổ tình huống." }); }
  });
  router.post("/run", async (req, res) => {
    try { const L = getCases(); res.json({ run: await L.run(), score: await L.score() }); }
    catch (e) { console.warn(`[brain-cases] ${e?.message}`); res.status(500).json({ error: "Không chạy được." }); }
  });
  return router;
}
