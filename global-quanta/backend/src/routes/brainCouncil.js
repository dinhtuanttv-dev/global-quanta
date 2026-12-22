// Bộ não AI Thần đèn (Hội đồng phương pháp M3, FEATURE_BRAIN_COUNCIL) — /api/brain/council. Tắt = 404 như main. Chỉ chủ dự án (kèm câu trích sách riêng).
//   GET  /?ticker=HPG   → { council, text }   bảng Hội đồng của một mã (mã tính, không gọi AI)
//   GET  /?ticker=HPG&ai=1 → thêm phần biện chứng (M4) khi FEATURE_BRAIN_COUNCIL_AI bật và còn trần ngày
//   GET  /status        → phương pháp, phiên bản, giờ chạy
//   GET  /ledger        → sổ chấm M5 (MÔ TẢ, gồm cả ca sai), khi có
//   POST /run           → { tickers, events }  chạy ngay lượt theo lịch cho chính người gọi (mã ★ + Elite HL)
import express from "express";
import { ownersFromEnv } from "./brainDocs.js";
import { renderCouncilText } from "../market/brain/council/council.js";

export function createBrainCouncilRouter({ getCouncil, getLedger = () => null, verifyUser, getFeatures = () => null, owners = () => ownersFromEnv() }) {
  const router = express.Router();
  const on = () => { try { return getFeatures()?.brainCouncil === true; } catch { return false; } };
  router.use((req, res, next) => { if (!on()) return next("router"); res.set("Cache-Control", "private, no-store"); next(); });
  router.use(async (req, res, next) => {
    let u = null;
    try { u = verifyUser ? await verifyUser(req.get("authorization")) : null; } catch { u = null; }
    if (typeof u !== "string" || !u) return res.status(401).json({ error: "Cần đăng nhập." });
    if (!owners().includes(u)) return res.status(403).json({ error: "Chỉ chủ dự án xem được Hội đồng phương pháp." });
    req.brainUser = u;
    next();
  });
  router.get("/status", (req, res) => res.json(getCouncil().status()));
  router.get("/ledger", async (req, res) => {
    try { const L = getLedger(); if (!L) return res.status(404).json({ error: "Chưa có sổ chấm." }); res.json(await L.summary()); }
    catch (e) { console.warn(`[brain-council] ${e?.message}`); res.status(500).json({ error: "Không đọc được sổ chấm." }); }
  });
  router.get("/", async (req, res) => {
    const t = String(req.query.ticker ?? "").toUpperCase();
    if (!/^[A-Z][A-Z0-9]{2}$/.test(t)) return res.status(400).json({ error: "Cần mã 3 ký tự." });
    try { const c = await getCouncil().lookup(t, { ai: req.query.ai === "1" }); if (!c) return res.status(404).json({ error: "Hội đồng phương pháp đang tắt." }); res.json({ council: c, text: renderCouncilText(c) }); }
    catch (e) { console.warn(`[brain-council] ${e?.message}`); res.status(500).json({ error: "Không dựng được bảng Hội đồng." }); }
  });
  router.post("/run", async (req, res) => {
    try { res.json(await getCouncil().runFor(req.brainUser)); }
    catch (e) { console.warn(`[brain-council] ${e?.message}`); res.status(500).json({ error: "Không chạy được." }); }
  });
  return router;
}
