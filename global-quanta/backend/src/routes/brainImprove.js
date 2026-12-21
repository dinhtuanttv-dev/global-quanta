// Bộ não AI Thần đèn (T-134, FEATURE_BRAIN_SELF_IMPROVE) — /api/brain/improve: vòng tự cải thiện. Tắt = 404 như main. Chỉ chủ dự án.
//   GET  /                         → { report, maxChecks, toGrade, checks, fixes }
//   POST /run                      → chạy ngay (hỏi lại câu kiểm, đề xuất sửa thẻ; tốn phí mô hình)
//   POST /grade { id, verdict }    → verdict = "dung" | "sai"
//   POST /fix { id, decision }     → decision = "approved" (ghi đè thẻ) | "dismissed"
import express from "express";
import { ownersFromEnv } from "./brainDocs.js";

export function createBrainImproveRouter({ getImprove, verifyUser, getFeatures = () => null, owners = () => ownersFromEnv() }) {
  const router = express.Router();
  const on = () => { try { const f = getFeatures(); return f?.brainSelfImprove === true && f?.brainAssist === true && f?.brainFeedback === true; } catch { return false; } };
  router.use((req, res, next) => { if (!on()) return next("router"); res.set("Cache-Control", "private, no-store"); next(); });
  router.use(express.json({ limit: "4kb" }));
  router.use(async (req, res, next) => {
    let u = null;
    try { u = verifyUser ? await verifyUser(req.get("authorization")) : null; } catch { u = null; }
    if (typeof u !== "string" || !u) return res.status(401).json({ error: "Cần đăng nhập." });
    if (!owners().includes(u)) return res.status(403).json({ error: "Chỉ chủ dự án dùng được vòng tự cải thiện." });
    next();
  });
  const fail = (res, e, msg) => { console.warn(`[brain-improve] ${e?.message}`); res.status(500).json({ error: msg }); };
  const ERR = { "not-found": [404, "Không có mục này."], gone: [410, "Thẻ không còn."], stale: [409, "Thẻ đã đổi từ lúc đề xuất, nên bản sửa này không dùng được nữa."], verdict: [400, "verdict phải là dung hoặc sai."], decision: [400, "decision phải là approved hoặc dismissed."] };
  const send = (res, r) => (r.ok ? res.json(r) : res.status(ERR[r.error]?.[0] ?? 400).json({ error: ERR[r.error]?.[1] ?? "Không hợp lệ." }));
  router.get("/", async (req, res) => { try { res.json(await getImprove().state()); } catch (e) { fail(res, e, "Không đọc được."); } });
  router.post("/run", async (req, res) => { try { res.json((await getImprove().run()) ?? {}); } catch (e) { fail(res, e, "Không chạy được."); } });
  router.post("/grade", async (req, res) => { try { send(res, await getImprove().grade(String(req.body?.id ?? "").slice(0, 80), req.body?.verdict)); } catch (e) { fail(res, e, "Không lưu được."); } });
  router.post("/fix", async (req, res) => { try { send(res, await getImprove().decideFix(String(req.body?.id ?? "").slice(0, 80), req.body?.decision)); } catch (e) { fail(res, e, "Không lưu được."); } });
  return router;
}
