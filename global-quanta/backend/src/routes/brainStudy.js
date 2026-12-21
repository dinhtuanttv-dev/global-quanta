// Bộ não AI Thần đèn (T-135, FEATURE_BRAIN_STUDY) — /api/brain/study: chế độ học từ thẻ kiến thức đã duyệt. Tắt = 404 như main. Chỉ chủ dự án.
//   POST /quiz { topic, n }          → { id, questions: [{ q, options }] }   (không kèm đáp án)
//   POST /quiz/:id { answers }       → { score, total, results, reread }
//   GET  /due?limit=&topic=          → { today, due, unseen, cards }
//   POST /review { rel, remembered } → hộp ôn mới
//   GET  /stats                      → { cards, due, byBox }
import express from "express";
import { ownersFromEnv } from "./brainDocs.js";

export function createBrainStudyRouter({ getStudy, verifyUser, getFeatures = () => null, owners = () => ownersFromEnv() }) {
  const router = express.Router();
  const on = () => { try { return getFeatures()?.brainStudy === true; } catch { return false; } };
  router.use((req, res, next) => { if (!on()) return next("router"); res.set("Cache-Control", "private, no-store"); next(); });
  router.use(express.json({ limit: "4kb" }));
  router.use(async (req, res, next) => {
    let u = null;
    try { u = verifyUser ? await verifyUser(req.get("authorization")) : null; } catch { u = null; }
    if (typeof u !== "string" || !u) return res.status(401).json({ error: "Cần đăng nhập." });
    if (!owners().includes(u)) return res.status(403).json({ error: "Chỉ chủ dự án học được từ thư viện riêng." });
    req.brainUser = u;
    next();
  });
  const fail = (res, e, msg) => { console.warn(`[brain-study] ${e?.message}`); res.status(500).json({ error: msg }); };
  router.post("/quiz", async (req, res) => {
    try {
      const r = await getStudy().quiz(req.brainUser, { topic: req.body?.topic, n: req.body?.n });
      if (!r.ok) return res.status(422).json({ error: "Chưa đủ thẻ đã duyệt khớp chủ đề này (cần ít nhất 4 thẻ để có câu nhiễu)." });
      res.json(r);
    } catch (e) { fail(res, e, "Không tạo được bài kiểm tra."); }
  });
  router.post("/quiz/:id", async (req, res) => {
    try {
      const r = await getStudy().answer(req.brainUser, String(req.params.id).slice(0, 20), req.body?.answers);
      if (!r.ok) return res.status(r.error === "done" ? 409 : 404).json({ error: r.error === "done" ? "Bài này đã chấm." : "Không có bài kiểm tra này." });
      res.json(r);
    } catch (e) { fail(res, e, "Không chấm được."); }
  });
  router.get("/due", async (req, res) => { try { res.json(await getStudy().due(req.brainUser, { limit: req.query.limit, topic: String(req.query.topic ?? "").slice(0, 60) })); } catch (e) { fail(res, e, "Không đọc được thẻ ôn."); } });
  router.post("/review", async (req, res) => {
    try { const r = await getStudy().review(req.brainUser, String(req.body?.rel ?? "").slice(0, 300), req.body?.remembered === true); if (!r.ok) return res.status(404).json({ error: "Không có thẻ này." }); res.json(r); }
    catch (e) { fail(res, e, "Không lưu được."); }
  });
  router.get("/stats", async (req, res) => { try { res.json(await getStudy().stats(req.brainUser)); } catch (e) { fail(res, e, "Không đọc được."); } });
  return router;
}
