// Bộ não AI Thần đèn (T-110, FEATURE_BRAIN_FEEDBACK) — /api/brain/feedback: Đúng / Sai cho câu trả lời bậc D. Tắt = 404 như main.
// Chỉ chủ dự án (BRAIN_DOCS_OWNERS), và chỉ người đã hỏi câu đó.
//   POST /       { answerId, verdict: "dung" | "sai", note? }  → 201
//   GET  /       tổng số Đúng / Sai + 20 phản hồi gần nhất (không kèm chữ trả lời)
//   GET  /export dòng JSONL cho bộ đánh giá (text/plain)
import express from "express";
import { ownersFromEnv } from "./brainDocs.js";

const ERR = Object.freeze({
  gone: [410, "Câu trả lời này đã cũ (Gateway giữ 2 giờ hoặc 50 câu gần nhất)."],
  forbidden: [403, "Chỉ người đã hỏi câu này đánh dấu được."],
  "bad-verdict": [400, "Chọn Đúng hoặc Sai."],
  off: [404, "Không có đường này."],
});

export function createBrainFeedbackRouter({ getFeedback, verifyUser, getFeatures = () => null, owners = () => ownersFromEnv() }) {
  const router = express.Router();
  const on = () => { try { return getFeatures()?.brainFeedback === true; } catch { return false; } };
  router.use((req, res, next) => { if (!on()) return next("router"); res.set("Cache-Control", "private, no-store"); next(); });
  router.use(express.json({ limit: "8kb" }));
  router.use(async (req, res, next) => {
    let u = null;
    try { u = verifyUser ? await verifyUser(req.get("authorization")) : null; } catch { u = null; }
    if (typeof u !== "string" || !u) return res.status(401).json({ error: "Cần đăng nhập." });
    if (!owners().includes(u)) return res.status(403).json({ error: "Chỉ chủ dự án đánh dấu được câu trả lời." });
    req.brainUser = u;
    next();
  });
  const wrap = (fn) => async (req, res) => { try { await fn(req, res); } catch (e) { console.warn(`[brain-feedback] ${e?.message}`); res.status(500).json({ error: "Lỗi lưu phản hồi." }); } };
  router.post("/", wrap(async (req, res) => {
    const r = await getFeedback().record({ userId: req.brainUser, answerId: req.body?.answerId, verdict: req.body?.verdict, note: req.body?.note });
    if (!r.ok) { const [code, error] = ERR[r.error] ?? [400, "Không lưu được."]; return res.status(code).json({ error }); }
    res.status(201).json(r);
  }));
  router.get("/", wrap(async (_req, res) => res.json(await getFeedback().summary())));
  router.get("/export", wrap(async (_req, res) => { res.type("text/plain; charset=utf-8"); res.send(await getFeedback().exportEval()); }));
  return router;
}
