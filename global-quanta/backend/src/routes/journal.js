// /api/elite/journal/* — Nhật ký giao dịch (J3 + JK, 13/12/2026). Logic ở journal/journalHandlers.js; đây chỉ nối vào express.
//   Không cần mở khoá: GET /status · POST /setup · POST /unlock · POST /recover · POST /lock
//   Khoá nhận chỉ-ghi (header X-Journal-Intake): POST /intake/eod   ·   Quản trị (Bearer MARKET_ADMIN_TOKEN): POST /admin/reset {email}
//   Cần mở khoá (header X-Journal-Token): GET /fills · POST /fills/import · PATCH|DELETE /fills/:id · GET|PUT /settings · GET /eod ·
//     DELETE /eod/:id · GET /events · POST /password · POST /recovery/regenerate · POST /totp/begin|confirm|disable ·
//     GET /intake · POST|DELETE /intake/key · POST /signals · POST /risk
import express from "express";
import { createJournalHandlers } from "../journal/journalHandlers.js";
import { clientIp, isAdmin } from "./macro.js";

export function createJournalRouter({ getService, getFeatures, verifyUser, findUserIdByEmail }) {
  const h = createJournalHandlers({ getService, getFeatures, verifyUser, findUserIdByEmail, ipOf: clientIp, isAdminReq: (req) => isAdmin(req, process.env.MARKET_ADMIN_TOKEN) });
  const router = express.Router();
  router.use((req, res, next) => { res.set("Cache-Control", "no-store"); res.set("X-Content-Type-Options", "nosniff"); next(); });
  const send = (fn) => async (req, res) => {
    const { status, body } = await fn(req);
    if (body?.retryAfterSec) res.set("Retry-After", String(body.retryAfterSec));
    res.status(status).json(body ?? {});
  };
  router.get("/status", send(h.status));
  router.post("/setup", send(h.setup));
  router.post("/unlock", send(h.unlock));
  router.post("/recover", send(h.recover));
  router.post("/lock", send(h.lock));
  router.post("/admin/reset", send(h.adminReset));
  router.post("/intake/eod", send(h.intakeEod));
  router.get("/fills", send(h.fills));
  router.post("/fills/import", send(h.importFills));
  router.patch("/fills/:id", send(h.updateFill));
  router.delete("/fills/:id", send(h.deleteFill));
  router.get("/settings", send(h.getSettings));
  router.put("/settings", send(h.putSettings));
  router.get("/eod", send(h.eod));
  router.delete("/eod/:id", send(h.deleteEod));
  router.get("/events", send(h.events));
  router.post("/password", send(h.changePassword));
  router.post("/recovery/regenerate", send(h.regenerateRecovery));
  router.post("/totp/begin", send(h.totpBegin));
  router.post("/totp/confirm", send(h.totpConfirm));
  router.post("/totp/disable", send(h.totpDisable));
  router.get("/intake", send(h.intakeStatus));
  router.post("/intake/key", send(h.createIntakeKey));
  router.delete("/intake/key", send(h.revokeIntakeKey));
  router.post("/signals", send(h.signals));
  router.post("/risk", send(h.risk));
  router.use((req, res) => res.status(404).json({ error: "Không có đường này." }));
  return router;
}
