// URL mẫu dùng chung cho các bài đối chiếu route Project A.
export const SAMPLES = [
  "/api/ohlcv?ticker=FPT&range=3mo&limit=30", "/api/ohlcv?ticker=VNINDEX&limit=20", "/api/universe",
  "/api/market-data?limit=5", "/api/market-data/breadth", "/api/proxy/yahoo?symbols=SPY,%5EGSPC",
  "/api/catalysts/domestic-events", "/api/catalysts/latest",
  "/api/cotuc/annual-earnings-calendar?ticker=FPT", "/api/cotuc/cycle-paths?ticker=FPT", "/api/cotuc/earnings?ticker=FPT",
  "/api/cotuc/earnings-cycle-paths?ticker=FPT&quarter=1", "/api/cotuc/earnings-cycle-stats?ticker=FPT&quarter=1",
  "/api/cotuc/earnings-signal?ticker=FPT", "/api/cotuc/earnings-signals", "/api/cotuc/fundamentals?ticker=FPT",
  "/api/cotuc/quality-score", "/api/cotuc/seasonal-opportunities", "/api/locnganh/signal-tracking",
  // đợt 2a (chỉ đọc; bỏ 3 route ghi vn30/msci/sbv-watch vì tốn lượt Gemini)
  "/api/catalysts/vn30-review-latest", "/api/catalysts/unmapped-sectors", "/api/cotuc/signal-tracking", "/api/cotuc/timing-signals",
  "/api/cotuc/decision-states?ticker=FPT", "/api/cotuc/buy-timeline", "/api/cotuc/event-study?ticker=FPT&kind=DIVIDEND",
  // đợt 2b (CSDL Neon qua Prisma; cần QMS_DATABASE_URL khi chạy)
  "/api/sieu-quet-ai/scanner", "/api/sieu-quet-ai/events", "/api/cotuc/events", "/api/cotuc/universe-scores", "/api/cotuc/cycle-stats?ticker=FPT", "/api/locnganh/sector-timing-signals",
];
