// Route của Project A (tuan-quant-scanner) chạy NGAY TRÊN Gateway — bước gỡ Project A (T-210).
// Bộ chuyển đổi mỏng: đổi yêu cầu Express thành Request chuẩn web, gọi đúng hàm GET của route Project A (đã đóng gói trong
// vendor/qmsRoutes.mjs từ backend/qms-src), rồi trả Response về. Không viết lại thuật toán.
//
// Công tắc FEATURE_QMS_ROUTES (mặc định tắt: mọi đường để trôi xuống 404 như trước). QMS_ROUTES_ALLOW (tuỳ chọn, danh sách đường dẫn
// cách nhau dấu phẩy) cho phép chuyển từng route một. Chỉ khớp ĐÚNG đường dẫn đã đóng gói và CHỈ GET; không đè route nào Gateway đã có
// (router này gắn sau cùng, ngay trước handler 404).
const HOP = new Set(["connection", "keep-alive", "transfer-encoding", "content-length", "content-encoding", "upgrade"]);
const TIMEOUT_MS = 55_000;

/**
 * Nạp gói route Project A với môi trường đúng cho việc chạy NGAY TRÊN Gateway: các route gọi lại kho Cổ tức / Chất xúc tác qua HTTP
 * (MARKET_GATEWAY_URL, COTUC_STORE_URL, Bearer CRON_SECRET) -> trỏ về chính Gateway (127.0.0.1) và dùng bí mật sẵn có
 * PROJECT_A_CRON_SECRET, KHÔNG cần đặt biến mới. MARKET_GATEWAY_URL chỉ được gói đọc lúc nạp nên đặt tạm rồi trả lại (Gateway có
 * mã khác đọc biến này); CRON_SECRET / COTUC_STORE_URL được gói đọc lúc gọi và Gateway không dùng ở chỗ nào khác nên giữ lại.
 * Biến đã đặt sẵn thì giữ nguyên (không ghi đè).
 */
export async function loadQmsBundle({ importer, env = process.env, port = env.PORT || 4000 } = {}) {
  // Mã Project A tính ngày bằng giờ địa phương và đã được kiểm chứng ở UTC (Vercel). Khác UTC -> lệch 1 ngày (vd. hạn công bố BCTC).
  const off = new Date().getTimezoneOffset();
  if (off !== 0) console.warn(`[qms-routes] CẢNH BÁO: múi giờ tiến trình lệch UTC ${-off} phút; một số ngày của route Project A có thể lệch 1 ngày. Bỏ biến TZ hoặc đặt TZ=UTC.`);
  const self = `http://127.0.0.1:${port}`;
  if (!env.COTUC_STORE_URL) env.COTUC_STORE_URL = self;
  if (!env.CRON_SECRET && env.PROJECT_A_CRON_SECRET) env.CRON_SECRET = env.PROJECT_A_CRON_SECRET;
  const hadGw = Object.prototype.hasOwnProperty.call(env, "MARKET_GATEWAY_URL") && env.MARKET_GATEWAY_URL;
  if (!hadGw) env.MARKET_GATEWAY_URL = self;
  try { return await importer(); } finally { if (!hadGw) delete env.MARKET_GATEWAY_URL; }
}

export function createQmsRoutes({ gate, load, env = process.env, timeoutMs = TIMEOUT_MS } = {}) {
  let routesP = null;
  const getRoutes = () => (routesP ??= Promise.resolve().then(load).then((m) => m.routes ?? m).catch((e) => { routesP = null; throw e; }));
  const allow = () => {
    const raw = String(env.QMS_ROUTES_ALLOW ?? "").trim();
    return raw ? new Set(raw.split(",").map((s) => s.trim()).filter(Boolean)) : null;
  };

  return async function qmsRoutes(req, res, next) {
    if (req.method !== "GET") return next();
    const fullPath = (req.baseUrl || "") + req.path;
    if (!fullPath.startsWith("/api/")) return next();
    if (gate?.()) return next(); // cờ tắt -> 404 chung
    const a = allow();
    if (a && !a.has(fullPath)) return next();
    let routes;
    try { routes = await getRoutes(); } catch (e) { return res.status(503).json({ error: "Không nạp được gói route Project A.", detail: String(e?.message ?? e).slice(0, 160) }); }
    const handler = routes[fullPath]?.GET;
    if (typeof handler !== "function") return next();

    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string" && !HOP.has(k)) headers.set(k, v);
    const url = `http://${req.headers.host || "gateway.local"}${req.originalUrl}`;
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), timeoutMs);
    timer.unref?.();
    try {
      const request = new Request(url, { method: "GET", headers, signal: ac.signal });
      const response = await Promise.race([
        handler(request),
        new Promise((_, rej) => ac.signal.addEventListener("abort", () => rej(new Error("QMS_TIMEOUT")), { once: true })),
      ]);
      res.status(response.status);
      response.headers.forEach((v, k) => { if (!HOP.has(k.toLowerCase())) res.setHeader(k, v); });
      res.setHeader("X-QMS-Route", "gateway");
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch (e) {
      if (res.headersSent) return;
      const timedOut = String(e?.message) === "QMS_TIMEOUT";
      res.status(timedOut ? 504 : 502).json({ error: timedOut ? "Route Project A quá thời gian." : "Route Project A lỗi.", detail: String(e?.message ?? e).slice(0, 160) });
    } finally {
      clearTimeout(timer);
    }
  };
}
