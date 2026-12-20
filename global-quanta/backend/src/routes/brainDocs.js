// Bộ não Obsidian (T-099, FEATURE_BRAIN_DOCS) — /api/brain/docs: tải tài liệu dự án lên bộ não. Tắt = không có route (404 như main).
//   GET    /api/brain/docs/me        đăng nhập: { userId, canUpload, kinds, limits }
//   GET    /api/brain/docs           đăng nhập: danh sách tài liệu + dung lượng
//   GET    /api/brain/docs/:id       đăng nhập: một tài liệu (kèm các thẻ đã ghi)
//   GET    /api/brain/docs/:id/file  chủ dự án: tải bản gốc
//   POST   /api/brain/docs           chủ dự án: thân là tệp thô (application/octet-stream), tên trong X-File-Name (encodeURIComponent);
//                                    ?title=…&ticker=… tuỳ chọn. 201 tài liệu mới, 200 nếu trùng nội dung.
//   DELETE /api/brain/docs/:id       chủ dự án: xoá bản gốc + thẻ.
// Chủ dự án = userId trong BRAIN_DOCS_OWNERS (cách nhau dấu phẩy). Chưa đặt → không ai tải lên được.
import express from "express";
import { DOC_LIMITS, DocError } from "../market/brain/docs/docConvert.js";

export const ownersFromEnv = (env = process.env) => String(env.BRAIN_DOCS_OWNERS ?? "").split(",").map((s) => s.trim()).filter(Boolean);

export function createBrainDocsRouter({ getService, verifyUser, getFeatures = () => null, owners = () => ownersFromEnv(), maxBytes = DOC_LIMITS.maxBytes }) {
  const router = express.Router();
  const on = () => { try { return getFeatures()?.brainDocs === true; } catch { return false; } };
  router.use((req, res, next) => { if (!on()) return next("router"); res.set("Cache-Control", "private, no-store"); next(); });

  const user = async (req) => { try { const u = verifyUser ? await verifyUser(req.get("authorization")) : null; return typeof u === "string" && u ? u : null; } catch { return null; } };
  const isOwner = (u) => Boolean(u) && owners().includes(u);
  const needUser = async (req, res) => { const u = await user(req); if (!u) res.status(401).json({ error: "Cần đăng nhập." }); return u; };
  const needOwner = async (req, res) => {
    const u = await needUser(req, res);
    if (!u) return null;
    if (!isOwner(u)) { res.status(403).json({ error: owners().length ? "Chỉ chủ dự án được tải lên hoặc xoá tài liệu." : "Chưa đặt BRAIN_DOCS_OWNERS trên Gateway nên chưa ai tải lên được." }); return null; }
    return u;
  };
  const fail = (res, e) => {
    if (e instanceof DocError) return res.status(e.status).json({ error: e.message, code: e.code });
    if (e?.type === "entity.too.large") return res.status(413).json({ error: `Tệp lớn hơn ${Math.round(maxBytes / 1048576)} MB.`, code: "too_big" });
    console.warn(`[brain-docs] ${e?.message}`);
    return res.status(500).json({ error: "Lỗi xử lý tài liệu." });
  };
  const fileName = (req) => { try { return decodeURIComponent(String(req.get("x-file-name") ?? "")).replace(/[\0\r\n]/g, "").slice(0, 200); } catch { return ""; } };

  router.get("/me", async (req, res) => {
    const u = await needUser(req, res);
    if (!u) return;
    const s = getService();
    res.json({ userId: u, canUpload: isOwner(u), kinds: s.kinds(), limits: s.limits() });
  });
  router.get("/", async (req, res) => {
    if (!(await needUser(req, res))) return;
    try { const s = getService(); res.json({ docs: await s.list(), usage: await s.usage() }); } catch (e) { fail(res, e); }
  });
  router.get("/:id", async (req, res) => {
    if (!(await needUser(req, res))) return;
    const d = await getService().get(req.params.id);
    if (!d) return res.status(404).json({ error: "Không có tài liệu này." });
    res.json({ doc: d });
  });
  router.get("/:id/file", async (req, res) => {
    if (!(await needOwner(req, res))) return;
    const f = await getService().original(req.params.id);
    if (!f) return res.status(404).json({ error: "Không có tài liệu này." });
    const name = `${f.meta.title}.${f.ext}`;
    res.set({ "Content-Type": f.mime, "X-Content-Type-Options": "nosniff", "Content-Disposition": `attachment; filename="${f.meta.id}.${f.ext}"; filename*=UTF-8''${encodeURIComponent(name)}` });
    res.send(f.buf);
  });
  // Kiểm chủ dự án TRƯỚC khi đọc thân tệp: người lạ không đẩy được 20 MB vào bộ nhớ Gateway.
  const ownerFirst = async (req, res, next) => { const u = await needOwner(req, res); if (u) { req.brainUser = u; next(); } };
  router.post("/", ownerFirst, express.raw({ type: () => true, limit: maxBytes }), async (req, res) => {
    const u = req.brainUser;
    try {
      const r = await getService().upload({ buf: Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0), fileName: fileName(req), title: req.query.title, ticker: req.query.ticker, userId: u });
      res.status(r.duplicate ? 200 : 201).json(r);
    } catch (e) { fail(res, e); }
  });
  router.delete("/:id", async (req, res) => {
    if (!(await needOwner(req, res))) return;
    try { res.status((await getService().remove(req.params.id)) ? 200 : 404).json({ ok: true }); } catch (e) { fail(res, e); }
  });
  // Lỗi của express.raw (quá lớn) đến đây.
  router.use((err, req, res, next) => (res.headersSent ? next(err) : fail(res, err)));
  return router;
}
