// /api/genie/* — Thần Đèn ĐĂNG (docs/than-den). Công khai, không dữ liệu cá nhân. Hỏi đáp giới hạn 30 lượt/giờ/IP.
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

export function createGenieRouter({ getService, limiter = createRateLimiter() }) {
  const router = express.Router();
  const wrap = (fn) => async (req, res) => {
    try { await fn(req, res); }
    catch (e) { res.status(503).json({ error: "Thần Đèn tạm thời không lấy được dữ liệu.", detail: String(e?.message ?? e).slice(0, 200) }); }
  };
  router.get("/wishes", wrap(async (_req, res) => { res.set("Cache-Control", "public, max-age=120"); res.json(await getService().wishes()); }));
  router.get("/mood", wrap(async (_req, res) => { res.set("Cache-Control", "public, max-age=5"); res.json(await getService().mood()); }));
  router.get("/ledger", wrap(async (_req, res) => {
    const doc = await getService().ledger();
    if (!doc) return res.status(404).json({ error: "Sổ điều ước chưa bật." });
    res.set("Cache-Control", "public, max-age=600"); res.json(doc);
  }));
  router.post("/ask", wrap(async (req, res) => {
    res.set("Cache-Control", "no-store");
    const q = typeof req.body?.question === "string" ? req.body.question.slice(0, ASK_LIMIT.maxLen) : "";
    const gate = limiter(req.ip ?? "unknown");
    if (!gate.ok) { res.set("Retry-After", String(gate.retryAfterSec)); return res.status(429).json({ error: `Bạn đã hỏi ${ASK_LIMIT.perHour} câu trong một giờ. Thử lại sau ít phút.` }); }
    res.json(await getService().ask(q));
  }));
  return router;
}
