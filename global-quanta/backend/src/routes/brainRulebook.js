// Bộ não AI Thần đèn (T-133, FEATURE_BRAIN_RULEBOOK) — /api/brain/rulebook: sổ tay quy tắc cá nhân, chờ bạn duyệt. Tắt = 404 như main.
// Chỉ chủ dự án, sổ tay của chính mình. Đề xuất từ Nhật ký chỉ khi gửi kèm X-Journal-Token (Nhật ký đang mở khoá) và FEATURE_JOURNAL bật.
//   GET  /                 → { rules, proposals }            (đề xuất từ câu chấm Sai và sổ điều ước)
//   POST /propose          → { journal, closedTrades, rules, proposals }   (thêm đề xuất từ Nhật ký; số chỉ trả về, không lưu)
//   POST /decide { key, kind, ruleVi, decision }  → { ok, rules }
//   POST /remove { key }   → { ok, rules }
import express from "express";
import { ownersFromEnv } from "./brainDocs.js";

export function createBrainRulebookRouter({ getRulebook, verifyUser, getFeatures = () => null, owners = () => ownersFromEnv() }) {
  const router = express.Router();
  const on = () => { try { return getFeatures()?.brainRulebook === true; } catch { return false; } };
  router.use((req, res, next) => { if (!on()) return next("router"); res.set("Cache-Control", "private, no-store"); next(); });
  router.use(express.json({ limit: "8kb" }));
  router.use(async (req, res, next) => {
    let u = null;
    try { u = verifyUser ? await verifyUser(req.get("authorization")) : null; } catch { u = null; }
    if (typeof u !== "string" || !u) return res.status(401).json({ error: "Cần đăng nhập." });
    if (!owners().includes(u)) return res.status(403).json({ error: "Chỉ chủ dự án có sổ tay." });
    req.brainUser = u;
    next();
  });
  const fail = (res, e, msg) => { console.warn(`[brain-rulebook] ${e?.message}`); res.status(500).json({ error: msg }); };
  router.get("/", async (req, res) => { try { res.json(await getRulebook().list(req.brainUser)); } catch (e) { fail(res, e, "Không đọc được sổ tay."); } });
  router.post("/propose", async (req, res) => {
    const jt = getFeatures()?.journal === true && typeof req.get("x-journal-token") === "string" ? req.get("x-journal-token").slice(0, 100) : null;
    try { res.json(await getRulebook().propose(req.brainUser, { journalToken: jt })); } catch (e) { fail(res, e, "Không rút được đề xuất."); }
  });
  router.post("/decide", async (req, res) => {
    try {
      const r = await getRulebook().decide(req.brainUser, req.body ?? {});
      if (!r.ok) return res.status(r.error === "full" ? 409 : 400).json({ error: r.error === "full" ? "Sổ tay đã đủ quy tắc. Bỏ bớt rồi thêm." : "Đề xuất không hợp lệ." });
      res.json(r);
    } catch (e) { fail(res, e, "Không lưu được."); }
  });
  router.post("/remove", async (req, res) => {
    try { res.json(await getRulebook().remove(req.brainUser, String(req.body?.key ?? "").slice(0, 80))); } catch (e) { fail(res, e, "Không xoá được."); }
  });
  return router;
}
