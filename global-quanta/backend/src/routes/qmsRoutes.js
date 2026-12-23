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
  // KV (Upstash) của Project A dùng CHUNG cơ sở với bản sao lưu sổ của Gateway (đã kiểm cùng máy chủ 23/12): dùng lại thông tin đăng nhập
  // LEDGER_BACKUP_REDIS_* sẵn có, không đặt biến mới. Gateway không đọc KV_REST_API_* ở chỗ nào khác.
  if (!env.KV_REST_API_URL && !env.KV_REST_API_TOKEN && env.LEDGER_BACKUP_REDIS_URL && env.LEDGER_BACKUP_REDIS_TOKEN) {
    env.KV_REST_API_URL = env.LEDGER_BACKUP_REDIS_URL; env.KV_REST_API_TOKEN = env.LEDGER_BACKUP_REDIS_TOKEN;
  }
  const hadGw = Object.prototype.hasOwnProperty.call(env, "MARKET_GATEWAY_URL") && env.MARKET_GATEWAY_URL;
  if (!hadGw) env.MARKET_GATEWAY_URL = self;
  try { return await importer(); } finally { if (!hadGw) delete env.MARKET_GATEWAY_URL; }
}

/** s-maxage / stale-while-revalidate từ Vercel-CDN-Cache-Control hoặc Cache-Control (đúng các tiêu đề route Project A đặt cho CDN). */
export function parseCdnTtl(headers) {
  const h = headers.get("vercel-cdn-cache-control") || headers.get("cdn-cache-control") || headers.get("cache-control") || "";
  const m = /s-maxage=(\d+)/i.exec(h);
  if (!m) return null;
  const sw = /stale-while-revalidate=(\d+)/i.exec(h);
  return { fresh: Number(m[1]) * 1000, stale: Math.min(sw ? Number(sw[1]) : 0, 3600) * 1000 };
}

/**
 * Bộ đệm trong bộ nhớ thay CDN của Vercel (Gateway không có CDN): route nào tự đặt s-maxage thì được đệm theo đúng thời gian đó,
 * quá hạn trong cửa sổ stale-while-revalidate (tối đa 1 giờ) thì trả bản cũ rồi làm mới ngầm. Chỉ đệm 200. Giới hạn số mục và
 * dung lượng (đẩy mục cũ nhất) để không làm tăng bộ nhớ Gateway; gộp các yêu cầu đồng thời cùng URL.
 */
export function createQmsCache({ maxEntries = 300, maxBytes = 12 * 1024 * 1024, now = Date.now } = {}) {
  const map = new Map(); // khoá -> { status, headers[], body, at, ttl, bytes }
  const inflight = new Map();
  let bytes = 0;
  const drop = (k) => { const e = map.get(k); if (e) { bytes -= e.bytes; map.delete(k); } };
  const put = (k, e) => {
    drop(k); map.set(k, e); bytes += e.bytes;
    while ((map.size > maxEntries || bytes > maxBytes) && map.size > 1) drop(map.keys().next().value);
  };
  const api = {
    get size() { return map.size; },
    get bytes() { return bytes; },
    async run(key, compute) {
      const e = map.get(key);
      if (e) {
        const age = now() - e.at;
        if (age <= e.ttl.fresh) { map.delete(key); map.set(key, e); return { ...e, state: "HIT" }; }
        if (age <= e.ttl.fresh + e.ttl.stale) { api.refresh(key, compute); return { ...e, state: "STALE" }; }
        drop(key);
      }
      return { ...(await api.refresh(key, compute)), state: "MISS" };
    },
    refresh(key, compute) {
      let p = inflight.get(key);
      if (!p) {
        p = compute().then((r) => {
          const ttl = r.status === 200 ? parseCdnTtl(new Headers(r.headers)) : null;
          if (ttl && ttl.fresh > 0) put(key, { ...r, at: now(), ttl, bytes: r.body.length + 256 });
          return r;
        }).finally(() => inflight.delete(key));
        inflight.set(key, p);
        p.catch(() => {});
      }
      return p;
    },
  };
  return api;
}

/**
 * Gói CSDL (Prisma + pg, ~5,7 MB, +~46 MB RSS khi nạp): chỉ nạp khi có người gọi route CSDL. QMS_DATABASE_URL (nên là vai trò CHỈ ĐỌC của
 * Neon) được ánh xạ sang DATABASE_URL mà mã Project A đọc; Gateway không dùng DATABASE_URL ở chỗ nào khác. Thiếu biến -> trả 503, KHÔNG nạp Prisma.
 */
export function qmsDbReady(env = process.env) {
  return env.QMS_DATABASE_URL || env.DATABASE_URL ? null : "Chưa cấu hình QMS_DATABASE_URL trên Gateway.";
}
export async function loadQmsDbBundle({ importer, env = process.env, port } = {}) {
  if (!env.DATABASE_URL && env.QMS_DATABASE_URL) env.DATABASE_URL = env.QMS_DATABASE_URL;
  return loadQmsBundle({ importer, env, port });
}

export function createQmsRoutes({ gate, load, extra = [], env = process.env, timeoutMs = TIMEOUT_MS, now = Date.now, cacheMaxBytes } = {}) {
  const cache = createQmsCache({ now, ...(cacheMaxBytes ? { maxBytes: cacheMaxBytes } : {}) });
  let routesP = null;
  const extraByPath = new Map();
  for (const e of extra) { e.p = null; for (const path of e.paths) extraByPath.set(path, e); }
  const getExtra = (e) => (e.p ??= Promise.resolve().then(e.load).then((m) => m.routes ?? m).catch((err) => { e.p = null; throw err; }));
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
    const ex = extraByPath.get(fullPath);
    if (ex) {
      const why = ex.ready?.();
      if (why) return res.status(503).json({ error: why });
      try { routes = await getExtra(ex); } catch (e) { return res.status(503).json({ error: "Không nạp được gói CSDL của Project A.", detail: String(e?.message ?? e).slice(0, 160) }); }
    } else {
      try { routes = await getRoutes(); } catch (e) { return res.status(503).json({ error: "Không nạp được gói route Project A.", detail: String(e?.message ?? e).slice(0, 160) }); }
    }
    const handler = routes[fullPath]?.GET;
    if (typeof handler !== "function") return next();

    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string" && !HOP.has(k)) headers.set(k, v);
    const url = `http://${req.headers.host || "gateway.local"}${req.originalUrl}`;
    const compute = async () => {
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), timeoutMs);
      timer.unref?.();
      try {
        const request = new Request(url, { method: "GET", headers, signal: ac.signal });
        const response = await Promise.race([
          handler(request),
          new Promise((_, rej) => ac.signal.addEventListener("abort", () => rej(new Error("QMS_TIMEOUT")), { once: true })),
        ]);
        const hs = [];
        response.headers.forEach((v, k) => { if (!HOP.has(k.toLowerCase())) hs.push([k, v]); });
        return { status: response.status, headers: hs, body: Buffer.from(await response.arrayBuffer()) };
      } finally { clearTimeout(timer); }
    };
    try {
      const r = await cache.run(req.originalUrl, compute);
      res.status(r.status);
      for (const [k, v] of r.headers) res.setHeader(k, v);
      res.setHeader("X-QMS-Route", "gateway");
      res.setHeader("X-QMS-Cache", r.state);
      res.end(r.body);
    } catch (e) {
      if (res.headersSent) return;
      const timedOut = String(e?.message) === "QMS_TIMEOUT";
      res.status(timedOut ? 504 : 502).json({ error: timedOut ? "Route Project A quá thời gian." : "Route Project A lỗi.", detail: String(e?.message ?? e).slice(0, 160) });
    }
  };
}
