// Bộ não AI Thần đèn (T-129, FEATURE_BRAIN_SUGGEST) — /api/brain/suggest: đề xuất chờ duyệt và công tắc từng loại tin. Tắt = 404 như main.
// Chỉ chủ dự án, mỗi người chỉ thấy và quyết đề xuất của chính mình. Gateway KHÔNG tự làm việc được đề xuất: "Đồng ý" chỉ đổi trạng thái,
// việc thêm mã vào ★ danh sách do giao diện làm qua đồng bộ sẵn có.
//   GET  /                         → { items (chờ duyệt trước), prefs }
//   POST /decide { id, decision }  → { ok, item }   decision = "approved" | "dismissed"
//   POST /propose                  → { items }       tìm đề xuất mới ngay cho người hỏi
//   POST /prefs { changes }        → { prefs }       changes = { [key]: boolean }
import express from "express";
import { ownersFromEnv } from "./brainDocs.js";

export function createBrainSuggestRouter({ getSuggester, getPrefs, verifyUser, getFeatures = () => null, owners = () => ownersFromEnv() }) {
  const router = express.Router();
  const on = () => { try { return getFeatures()?.brainSuggest === true; } catch { return false; } };
  router.use((req, res, next) => { if (!on()) return next("router"); res.set("Cache-Control", "private, no-store"); next(); });
  router.use(express.json({ limit: "4kb" }));
  router.use(async (req, res, next) => {
    let u = null;
    try { u = verifyUser ? await verifyUser(req.get("authorization")) : null; } catch { u = null; }
    if (typeof u !== "string" || !u) return res.status(401).json({ error: "Cần đăng nhập." });
    if (!owners().includes(u)) return res.status(403).json({ error: "Chỉ chủ dự án dùng được đề xuất." });
    req.brainUser = u;
    next();
  });
  const fail = (res, e, msg) => { console.warn(`[brain-suggest] ${e?.message}`); res.status(500).json({ error: msg }); };
  router.get("/", async (req, res) => {
    try {
      const items = await getSuggester().list(req.brainUser);
      res.json({ items: [...items.filter((x) => x.status === "pending"), ...items.filter((x) => x.status !== "pending").slice(0, 10)], prefs: await getPrefs().get(req.brainUser) });
    } catch (e) { fail(res, e, "Không đọc được đề xuất."); }
  });
  router.post("/decide", async (req, res) => {
    const id = typeof req.body?.id === "string" ? req.body.id.slice(0, 80) : "", decision = req.body?.decision;
    if (!id || (decision !== "approved" && decision !== "dismissed")) return res.status(400).json({ error: "Cần id và decision = approved | dismissed." });
    try {
      const r = await getSuggester().decide(req.brainUser, id, decision);
      if (!r.ok) return res.status(r.error === "not-found" ? 404 : 409).json({ error: r.error === "not-found" ? "Không có đề xuất này." : "Đề xuất đã được quyết.", item: r.item ?? null });
      res.json(r);
    } catch (e) { fail(res, e, "Không lưu được quyết định."); }
  });
  router.post("/propose", async (req, res) => {
    try { res.json({ items: await getSuggester().propose(req.brainUser) }); } catch (e) { fail(res, e, "Không tìm được đề xuất."); }
  });
  router.post("/prefs", async (req, res) => {
    const c = req.body?.changes;
    if (!c || typeof c !== "object" || Array.isArray(c)) return res.status(400).json({ error: "Cần changes = { khoá: true | false }." });
    try { res.json({ prefs: await getPrefs().set(req.brainUser, c) }); } catch (e) { fail(res, e, "Không lưu được công tắc."); }
  });
  return router;
}
