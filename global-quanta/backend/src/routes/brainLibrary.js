// Bộ não AI Thần đèn (T-130, FEATURE_BRAIN_LIBRARY, cần FEATURE_BRAIN_DOCS) — /api/brain/library: nạp hàng loạt thư viện sách. Tắt = 404 như main.
// Chỉ chủ dự án. Nội dung sách là dữ liệu.
//   GET  /             → { books: [{ id, title, sha256, fp, pages, needsOcr, source, volume }], rules, ocr }   (scripts/brain-library.mjs dùng để bỏ trùng)
//   POST /ingest       { title, fileName, sha256, bytes, totalPages, pages: [{ page, text }], force? } → { verdict, reason?, volumes }
//   POST /ocr/:id      → bắt đầu đọc chữ từ ảnh (Gemini trả phí) cho tài liệu tải lên là bản scan → 202 { status }
//   GET  /ocr/:id      → { status }
import express from "express";
import { ownersFromEnv } from "./brainDocs.js";

export function createBrainLibraryRouter({ getLibrary, verifyUser, getFeatures = () => null, owners = () => ownersFromEnv(), maxBody = "8mb" }) {
  const router = express.Router();
  const on = () => { try { const f = getFeatures(); return f?.brainLibrary === true && f?.brainDocs === true; } catch { return false; } };
  router.use((req, res, next) => { if (!on()) return next("router"); res.set("Cache-Control", "private, no-store"); next(); });
  router.use(async (req, res, next) => {
    let u = null;
    try { u = verifyUser ? await verifyUser(req.get("authorization")) : null; } catch { u = null; }
    if (typeof u !== "string" || !u) return res.status(401).json({ error: "Cần đăng nhập." });
    if (!owners().includes(u)) return res.status(403).json({ error: "Chỉ chủ dự án nạp được sách." });
    req.brainUser = u;
    next();
  });
  const fail = (res, e, msg) => {
    if (e?.status && e?.vi) return res.status(e.status).json({ error: e.vi });
    if (e?.status && e?.message && e?.code) return res.status(e.status).json({ error: e.message, code: e.code });
    console.warn(`[brain-library] ${e?.message}`); res.status(500).json({ error: msg });
  };
  router.get("/", async (req, res) => {
    try { const L = getLibrary(); res.json({ books: await L.books(), rules: L.rules, ocr: L.ocrAvailable() }); } catch (e) { fail(res, e, "Không đọc được thư viện."); }
  });
  router.post("/ingest", express.json({ limit: maxBody }), async (req, res) => {
    try { res.json(await getLibrary().ingest(req.body, req.brainUser)); } catch (e) { fail(res, e, "Không nạp được sách."); }
  });
  router.post("/ocr/:id", async (req, res) => {
    try { const r = await getLibrary().ocrDoc(String(req.params.id)); if (!r.ok) return res.status(r.error === "not-found" ? 404 : r.error === "budget" ? 429 : 409).json({ error: r.vi, code: r.error }); res.status(202).json({ status: r.status }); }
    catch (e) { fail(res, e, "Không bắt đầu được."); }
  });
  router.get("/ocr/:id", (req, res) => { res.json({ status: getLibrary().ocrStatus(String(req.params.id)) }); });
  return router;
}
