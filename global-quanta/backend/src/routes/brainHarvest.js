// Bộ não AI Thần đèn (T-109, FEATURE_BRAIN_HARVEST) — /api/brain/harvest: lưu câu trả lời bậc D vào 80-Thu-hoach. Tắt = 404 như main.
// Chỉ chủ dự án (BRAIN_DOCS_OWNERS), và chỉ người đã hỏi câu đó.
//   POST /save  { answerId, title? }   → 201 { path }
import express from "express";
import { ownersFromEnv } from "./brainDocs.js";

const ERR = Object.freeze({
  gone: [410, "Câu trả lời này đã cũ (Gateway giữ 2 giờ hoặc 50 câu gần nhất). Hỏi lại rồi lưu."],
  forbidden: [403, "Chỉ người đã hỏi câu này lưu được."],
  journal: [422, "Câu trả lời có số từ Nhật ký nên không lưu vào kho (Nhật ký được mã hoá, kho thì không)."],
  off: [404, "Không có đường này."],
});

export function createBrainHarvestRouter({ getHarvest, verifyUser, getFeatures = () => null, owners = () => ownersFromEnv() }) {
  const router = express.Router();
  const on = () => { try { return getFeatures()?.brainHarvest === true; } catch { return false; } };
  router.use((req, res, next) => { if (!on()) return next("router"); res.set("Cache-Control", "private, no-store"); next(); });
  router.use(express.json({ limit: "8kb" }));
  router.use(async (req, res, next) => {
    let u = null;
    try { u = verifyUser ? await verifyUser(req.get("authorization")) : null; } catch { u = null; }
    if (typeof u !== "string" || !u) return res.status(401).json({ error: "Cần đăng nhập." });
    if (!owners().includes(u)) return res.status(403).json({ error: "Chỉ chủ dự án lưu được vào Thu hoạch." });
    req.brainUser = u;
    next();
  });
  router.post("/save", async (req, res) => {
    try {
      const r = await getHarvest().save({ userId: req.brainUser, answerId: req.body?.answerId, title: req.body?.title });
      if (!r.ok) { const [code, error] = ERR[r.error] ?? [400, "Không lưu được."]; return res.status(code).json({ error }); }
      res.status(201).json({ path: r.path });
    } catch (e) { console.warn(`[brain-harvest] ${e?.message}`); res.status(500).json({ error: "Lỗi lưu Thu hoạch." }); }
  });
  return router;
}
