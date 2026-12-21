// /api/genie/* — AI Thần đèn (docs/than-den). Công khai, không dữ liệu cá nhân. Hỏi đáp giới hạn 30 lượt/giờ/IP.
// B4: /ask nhận Authorization (tuỳ chọn) để mở bậc C cho người đã đăng nhập; GET /health = bậc C + sổ QA-r1.
import express from "express";

export const ASK_LIMIT = Object.freeze({ perHour: 30, maxKeys: 5000, maxLen: 300 });

/** Bộ đếm cửa sổ trượt theo khoá (IP); tự dọn để không phình RAM. */
export function createRateLimiter({ perHour = ASK_LIMIT.perHour, maxKeys = ASK_LIMIT.maxKeys, now = Date.now } = {}) {
  const hits = new Map();
  return (key) => {
    const t = now(), from = t - 3_600_000;
    const list = (hits.get(key) ?? []).filter((x) => x > from);
    if (list.length >= perHour) { hits.set(key, list); return { ok: false, retryAfterSec: Math.ceil((list[0] + 3_600_000 - t) / 1000) }; }
    list.push(t); hits.delete(key); hits.set(key, list);
    if (hits.size > maxKeys) hits.delete(hits.keys().next().value);
    return { ok: true, remaining: perHour - list.length };
  };
}

export function createGenieRouter({ getService, limiter = createRateLimiter(), verifyUser = null }) {
  const router = express.Router();
  const wrap = (fn) => async (req, res) => {
    try { await fn(req, res); }
    catch (e) { res.status(503).json({ error: "AI Thần đèn tạm thời không lấy được dữ liệu.", detail: String(e?.message ?? e).slice(0, 200) }); }
  };
  router.get("/wishes", wrap(async (_req, res) => { res.set("Cache-Control", "public, max-age=120"); res.json(await getService().wishes()); }));
  router.get("/mood", wrap(async (_req, res) => { res.set("Cache-Control", "public, max-age=5"); res.json(await getService().mood()); }));
  router.get("/ledger", wrap(async (_req, res) => {
    const doc = await getService().ledger();
    if (!doc) return res.status(404).json({ error: "Sổ điều ước chưa bật." });
    res.set("Cache-Control", "public, max-age=600"); res.json(doc);
  }));
  router.get("/health", wrap(async (_req, res) => {
    const svc = getService();
    res.set("Cache-Control", "no-store");
    res.json(svc.health ? await svc.health() : { version: "genie-health-1", tierC: { enabled: false }, qa: null });
  }));
  router.post("/ask", wrap(async (req, res) => {
    res.set("Cache-Control", "no-store");
    const q = typeof req.body?.question === "string" ? req.body.question.slice(0, ASK_LIMIT.maxLen) : "";
    const gate = limiter(req.ip ?? "unknown");
    if (!gate.ok) { res.set("Retry-After", String(gate.retryAfterSec)); return res.status(429).json({ error: `Bạn đã hỏi ${ASK_LIMIT.perHour} câu trong một giờ. Thử lại sau ít phút.` }); }
    // R30: có token hợp lệ → userId (mở bậc C); không có / hết hạn → vẫn trả lời bậc A/B như cũ, không báo lỗi.
    let userId = null;
    if (verifyUser && req.headers.authorization) { try { userId = (await verifyUser(req.headers.authorization)) ?? null; } catch { userId = null; } }
    // T-108: mã mở khoá Nhật ký (nếu trình duyệt đang mở Nhật ký) chỉ đi kèm người đã xác thực; bậc D kiểm lại phiên trước mỗi lần đọc.
    const jt = userId && typeof req.headers["x-journal-token"] === "string" ? req.headers["x-journal-token"].slice(0, 100) : null;
    // T-118: Authorization của người đã xác thực đi kèm để công cụ riêng (my_*) của bậc D đọc đúng tài khoản; Gateway kiểm lại ở mỗi route.
    const auth = userId ? { authorization: String(req.headers.authorization).slice(0, 4096) } : {};
    // T-120: mã cuộc hỏi (trình duyệt sinh) cho nhớ hội thoại của bậc D; chỉ người đã xác thực, sai dạng thì bỏ.
    if (userId && typeof req.body?.conversationId === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(req.body.conversationId)) auth.conversationId = req.body.conversationId;
    res.json(await getService().ask(q, jt ? { userId, journalToken: jt, ...auth } : { userId, ...auth }));
  }));
  return router;
}
