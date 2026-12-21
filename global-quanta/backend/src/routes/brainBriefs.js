// Bộ não AI Thần đèn (T-124, FEATURE_BRAIN_BRIEFS) — /api/brain/briefs: bản tin theo lịch của nhà phân tích AI. Tắt = 404 như main.
// Chỉ chủ dự án (BRAIN_DOCS_OWNERS).
//   GET  /?limit=10       → { status, items: [{ key, date, slot, titleVi, status, path, dataDate, markdown }] }
//   POST /run { slot }    → chạy tay một khung (mỗi lần là một lượt AI trả phí); đã chạy hôm nay thì 409 trừ khi force: true
import express from "express";
import { ownersFromEnv } from "./brainDocs.js";
import { BRIEF_SLOT_IDS } from "../market/brain/briefs.js";

export function createBrainBriefsRouter({ getBriefs, verifyUser, getFeatures = () => null, owners = () => ownersFromEnv(), getLedger = null }) {
  const router = express.Router();
  const on = () => { try { return getFeatures()?.brainBriefs === true; } catch { return false; } };
  router.use((req, res, next) => { if (!on()) return next("router"); res.set("Cache-Control", "private, no-store"); next(); });
  router.use(express.json({ limit: "4kb" }));
  router.use(async (req, res, next) => {
    let u = null;
    try { u = verifyUser ? await verifyUser(req.get("authorization")) : null; } catch { u = null; }
    if (typeof u !== "string" || !u) return res.status(401).json({ error: "Cần đăng nhập." });
    if (!owners().includes(u)) return res.status(403).json({ error: "Chỉ chủ dự án xem được bản tin." });
    next();
  });
  router.get("/", async (req, res) => {
    try { const b = getBriefs(); res.json({ status: b.status(), items: await b.list({ limit: req.query.limit }) }); }
    catch (e) { console.warn(`[brain-briefs] ${e?.message}`); res.status(500).json({ error: "Không đọc được bản tin." }); }
  });
  // T-128: GET /ledger → sổ chấm bản tin (MÔ TẢ). Chỉ khi FEATURE_BRAIN_BRIEF_LEDGER bật.
  router.get("/ledger", async (req, res) => {
    const l = getLedger?.();
    if (!l?.enabled?.()) return res.status(404).json({ error: "Sổ chấm bản tin chưa bật." });
    try { res.json(await l.summary()); } catch (e) { console.warn(`[brain-briefs] ${e?.message}`); res.status(500).json({ error: "Không đọc được sổ chấm." }); }
  });
  router.post("/run", async (req, res) => {
    const slot = typeof req.body?.slot === "string" ? req.body.slot : "";
    if (!BRIEF_SLOT_IDS.includes(slot)) return res.status(400).json({ error: `slot là một trong ${BRIEF_SLOT_IDS.join(", ")}.` });
    try {
      const r = await getBriefs().runSlot(slot, { force: req.body?.force === true });
      if (!r.ok) return res.status(r.error === "done" || r.error === "wait" ? 409 : r.error === "no-ai" ? 503 : 502).json({ error: r.error === "done" ? "Khung này đã chạy hôm nay (gửi force: true để chạy lại)." : r.error === "wait" ? "Lần chạy trước lỗi; chờ 15 phút." : r.error === "no-ai" ? "AI chưa sẵn sàng (công tắc bậc D hoặc khoá)." : "AI chưa viết được bản tin.", run: r.run ?? null });
      res.status(201).json({ run: r.run, path: r.brief.path, stale: r.brief.stale });
    } catch (e) { console.warn(`[brain-briefs] ${e?.message}`); res.status(500).json({ error: "Lỗi chạy bản tin." }); }
  });
  return router;
}
