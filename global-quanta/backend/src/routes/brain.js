// Bộ não Thần Đèn (B1): GET /api/brain/status (sức khoẻ kho + lượt ghi chép gần nhất), GET /api/brain/note?path=… (đọc một ghi chú .md).
// Chỉ đọc. Nội dung kho dựng từ dữ liệu vốn đã công khai qua /api/elite, /api/catalysts, /api/genie.
import express from "express";
import { BRAIN_ROOT } from "../market/brain/md.js";
import { safeRel } from "../market/brain/vault.js";

export function createBrainRouter({ getScribe, getVault, getSyncer = null }) {
  const router = express.Router();
  router.get("/status", async (req, res) => {
    try {
      res.set("Cache-Control", "no-store");
      const [st, sync] = await Promise.all([getScribe().status(), getSyncer ? getSyncer().status().catch(() => null) : null]);
      res.json(getSyncer ? { ...st, sync } : st);
    } catch (e) { res.status(500).json({ error: `Lỗi đọc kho: ${e.message}` }); }
  });
  router.get("/note", async (req, res) => {
    const raw = String(req.query.path ?? "");
    const rel = safeRel(raw.startsWith(`${BRAIN_ROOT}/`) ? raw : `${BRAIN_ROOT}/${raw}`);
    if (!rel || !rel.endsWith(".md")) return res.status(400).json({ error: "Đường dẫn ghi chú không hợp lệ." });
    const text = await getVault().read(rel);
    if (text == null) return res.status(404).json({ error: "Không có ghi chú này." });
    res.set("Cache-Control", "public, max-age=60");
    res.type("text/markdown; charset=utf-8").send(text);
  });
  router.get("/list", async (req, res) => {
    const prefix = String(req.query.prefix ?? "").replace(/\.\./g, "");
    res.set("Cache-Control", "public, max-age=60");
    res.json({ root: BRAIN_ROOT, notes: (await getVault().list(prefix)).slice(0, 2000) });
  });
  return router;
}
