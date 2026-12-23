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
];
