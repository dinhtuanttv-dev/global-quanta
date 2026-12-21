// Bộ não AI Thần đèn (T-105, FEATURE_BRAIN_SCHOLAR) — /api/brain/knowledge: Người học và hàng thẻ kiến thức chờ duyệt. Tắt = 404 như main.
// Mọi route CHỈ cho chủ dự án (BRAIN_DOCS_OWNERS): thẻ rút từ sách là nội dung riêng, có thể có bản quyền.
//   GET  /status                       trạng thái học từng tài liệu + ngân sách hôm nay
//   GET  /pending                      thẻ chờ duyệt (mới nhất trước)
//   GET  /card?path=…                  một thẻ chờ duyệt
//   POST /learn    { docId }           xếp hàng học một tài liệu đã tải lên (202)
//   POST /edit     { path, concept?, statement?, conditions? }   sửa thẻ nháp, vẫn chờ duyệt
//   POST /approve  { path, concept?, statement?, conditions? }   duyệt (kèm sửa nếu có) → 85-Kien-thuc/<sách>/
//   POST /reject   { path }            bỏ thẻ nháp
//   GET  /questions?docId=…            câu hỏi kiểm tra Người học sinh cho một tài liệu (để thêm vào bộ đánh giá)
import express from "express";
import { ownersFromEnv } from "./brainDocs.js";

export function createBrainKnowledgeRouter({ getScholar, verifyUser, getFeatures = () => null, owners = () => ownersFromEnv() }) {
  const router = express.Router();
  const on = () => { try { return getFeatures()?.brainScholar === true; } catch { return false; } };
  router.use((req, res, next) => { if (!on()) return next("router"); res.set("Cache-Control", "private, no-store"); next(); });
  router.use(express.json({ limit: "32kb" }));
  router.use(async (req, res, next) => {
    let u = null;
    try { u = verifyUser ? await verifyUser(req.get("authorization")) : null; } catch { u = null; }
    if (typeof u !== "string" || !u) return res.status(401).json({ error: "Cần đăng nhập." });
    if (!owners().includes(u)) return res.status(403).json({ error: owners().length ? "Chỉ chủ dự án xem và duyệt được thẻ kiến thức." : "Chưa đặt BRAIN_DOCS_OWNERS trên Gateway." });
    next();
  });
  const send = (res, r, ok = 200) => {
    if (r?.error === "bad-path") return res.status(400).json({ error: "Đường dẫn thẻ không hợp lệ." });
    if (r?.error === "not-found") return res.status(404).json({ error: "Không có thẻ này (có thể đã duyệt hoặc đã bỏ)." });
    return res.status(ok).json(r);
  };
  const wrap = (fn) => async (req, res) => { try { await fn(req, res); } catch (e) { console.warn(`[brain-knowledge] ${e?.message}`); res.status(500).json({ error: "Lỗi xử lý thẻ kiến thức." }); } };

  router.get("/status", wrap(async (_req, res) => res.json(await getScholar().status())));
  router.get("/pending", wrap(async (_req, res) => res.json({ cards: await getScholar().pending() })));
  router.get("/card", wrap(async (req, res) => send(res, await getScholar().card(String(req.query.path ?? "")))));
  router.post("/learn", wrap(async (req, res) => {
    const r = await getScholar().enqueue(req.body?.docId);
    if (!r.ok) return res.status(400).json({ error: r.error });
    res.status(202).json(r);
  }));
  router.post("/edit", wrap(async (req, res) => send(res, await getScholar().edit(req.body?.path, req.body ?? {}))));
  router.post("/approve", wrap(async (req, res) => send(res, await getScholar().approve(req.body?.path, req.body ?? {}))));
  router.post("/reject", wrap(async (req, res) => send(res, await getScholar().reject(req.body?.path))));
  router.get("/questions", wrap(async (req, res) => {
    const st = await getScholar().status();
    const d = st.docs?.[String(req.query.docId ?? "")];
    if (!d) return res.status(404).json({ error: "Chưa học tài liệu này." });
    res.json({ docId: req.query.docId, title: d.title ?? null, questions: d.questions ?? [], terms: d.terms ?? [] });
  }));
  return router;
}
