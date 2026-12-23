// Danh sách route Project A chạy trên Gateway (đợt 1). Dùng chung cho bộ đóng gói, Gateway và test; KHÔNG có tác dụng phụ.
export const ROUTES = [
  "/api/catalysts/domestic-events", "/api/catalysts/latest",
  "/api/cotuc/annual-earnings-calendar", "/api/cotuc/cycle-paths", "/api/cotuc/earnings",
  "/api/cotuc/earnings-cycle-paths", "/api/cotuc/earnings-cycle-stats", "/api/cotuc/earnings-signal",
  "/api/cotuc/earnings-signals", "/api/cotuc/fundamentals", "/api/cotuc/quality-score", "/api/cotuc/seasonal-opportunities",
  "/api/locnganh/signal-tracking",
  "/api/market-data", "/api/market-data/breadth", "/api/ohlcv", "/api/proxy/yahoo", "/api/universe",
  // Đợt 2a (23/12): route chỉ cần KV (Upstash, dùng chung thông tin đăng nhập LEDGER_BACKUP_REDIS_* của Gateway) và/hoặc Gemini.
  "/api/catalysts/vn30-review-latest", "/api/catalysts/unmapped-sectors",
  "/api/cotuc/signal-tracking", "/api/cotuc/timing-signals", "/api/cotuc/event-study", "/api/cotuc/decision-states", "/api/cotuc/buy-timeline",
  // Ghi khoá vn30/msci/sbv trong KV (thay workflow GitHub vn30-review-watch của repo A); yêu cầu Bearer CRON_SECRET.
  "/api/catalysts/vn30-review-watch", "/api/catalysts/msci-upgrade-watch", "/api/catalysts/sbv-rate-watch",
];

// Đợt 2b (23/12): route đọc CSDL Neon qua Prisma 7 — gói riêng qmsRoutesDb.mjs, nạp lười, cần QMS_DATABASE_URL (nên là vai trò CHỈ ĐỌC).
export const DB_ROUTES = [
  "/api/sieu-quet-ai/scanner", "/api/sieu-quet-ai/events",
  "/api/cotuc/events", "/api/cotuc/universe-scores", "/api/cotuc/cycle-stats",
  // Đợt 2c: Supabase được thay bằng client giả ném lỗi (mã đã có nhánh dự phòng); đọc CSDL Neon + kho Cổ tức trên Gateway.
  "/api/locnganh/sector-timing-signals",
];

/**
 * Đợt 2c (23/12): lịch chạy nền thay cron Vercel + workflow GitHub của repo Project A, chạy trong worker của Gateway (gói qmsCronsDb.mjs).
 * Giờ UTC, đúng như vercel.json / .github/workflows của repo A (484bf38). db:true = cần QMS_DATABASE_RW_URL; ai:true = gọi Gemini.
 * KHÔNG gồm: timing-signals-scan, earnings-seasonality-scan, sector-timing-scan, catalysts/scan (Gateway đã tự lập lịch);
 * refresh-macro, refresh-lowfreq, sector-top20-scan (cần Supabase; Supabase đang bị hạn chế băng thông) — để đợt sau.
 */
export const CRON_JOBS = [
  // sieu-quet-scan: Gateway có bản scanEngine riêng nhưng KHÔNG ghi các bảng SieuQuet* của Neon mà /api/sieu-quet-ai/* đọc -> phải giữ cron này.
  { id: "sieu-quet-scan", path: "/api/cron/sieu-quet-scan", cron: "30 22 * * *", db: true },
  { id: "dividend-universe-scan", path: "/api/cron/dividend-universe-scan", cron: "0 18 * * *", db: true },
  { id: "dividend-events-scan", path: "/api/cron/dividend-events-scan", cron: "0 19 * * *", db: true },
  { id: "dividend-universe-score", path: "/api/cron/dividend-universe-score", cron: "0 20 * * *", db: true },
  { id: "dividend-ai-analysis", path: "/api/cron/dividend-ai-analysis", cron: "0 21 * * *", db: true, ai: true },
  { id: "dividend-cycle-scan", path: "/api/cron/dividend-cycle-scan", cron: "0 23 * * 0", db: true },
  { id: "elite10-agm-cycle-scan", path: "/api/cron/elite10-agm-cycle-scan", cron: "0 0 * * 0", db: true },
  { id: "sieu-quet-event-discover", path: "/api/cron/sieu-quet-event-discover", cron: "0 1 * * *", db: true, ai: true },
  { id: "sieu-quet-universe-sync", path: "/api/cron/sieu-quet-universe-sync", cron: "30 23 * * 0", db: true },
  { id: "resolve-insight-outcomes", path: "/api/cron/resolve-insight-outcomes", cron: "15 23 * * *", db: true },
  // 5 workflow GitHub của repo A (xoá/lưu trữ repo A sẽ tắt chúng):
  { id: "catalyst-ingest-hnx", path: "/api/catalysts/ingest-hnx", cron: "0 8 * * 1-5", db: true },
  { id: "catalyst-ingest-hose", path: "/api/catalysts/ingest-hose", cron: "1 8 * * 1-5", db: true },
  { id: "catalyst-fill-signal-prices", path: "/api/catalysts/fill-signal-prices", cron: "30 8 * * 1-5" },
  { id: "catalyst-evaluate-signals", path: "/api/catalysts/evaluate-signals", cron: "31 8 * * 1-5" },
  { id: "macro-calendar-sync", path: "/api/catalysts/macro-calendar-sync", cron: "0 1 * * *", db: true },
  { id: "market-data-scan", path: "/api/market-data/scan", cron: "*/15 2-8 * * 1-5" },
  { id: "vn30-review-watch", path: "/api/catalysts/vn30-review-watch", cron: "0 2 * * 1", ai: true },
  { id: "msci-upgrade-watch", path: "/api/catalysts/msci-upgrade-watch", cron: "1 2 * * 1", ai: true },
  { id: "sbv-rate-watch", path: "/api/catalysts/sbv-rate-watch", cron: "2 2 * * 1", ai: true },
];
