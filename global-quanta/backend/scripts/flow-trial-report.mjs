// T-065 ĐĐ PR 7 — báo cáo thử ghi nền (tick + sổ lệnh theo phút) sau ~10 phiên. CHỈ ĐỌC kho (Supabase hoặc kho cục bộ theo
// cấu hình của Gateway), KHÔNG ghi gì, KHÔNG in khoá. Chạy ở nơi Gateway đã có biến môi trường kho:
//   node scripts/flow-trial-report.mjs <out.json> [--sessions 10] [--symbols HPG,FPT,...]
// Không truyền --symbols: lấy các mã có dòng trong market_book_minutes của các phiên đó.
import fs from "node:fs";

const args = process.argv.slice(2);
const out = args[0];
const opt = (k, d) => { const i = args.indexOf(k); return i > 0 ? args[i + 1] : d; };
if (!out) { console.error("Cách dùng: node scripts/flow-trial-report.mjs <out.json> [--sessions 10] [--symbols A,B]"); process.exit(1); }
const N = Number(opt("--sessions", 10));

const { createStore } = await import("../src/market/store/index.js");
const { tradingDatesBack, KV } = await import("../src/market/scanner/scannerJobs.js");
const { lastCompletedSessionDate } = await import("../src/market/calendar.js");
const { trialReport } = await import("../src/market/research/flowTrial.js");

const store = createStore();
const dates = tradingDatesBack(lastCompletedSessionDate(new Date()), N);
const from = dates[0], to = dates.at(-1);
const bookRows = await store.selectRows("market_book_minutes", { gte: { trading_date: from }, lte: { trading_date: to } });
const symbols = opt("--symbols", null)?.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean) ?? [...new Set(bookRows.map((r) => r.symbol))].sort();
if (!symbols.length) { console.error(`Không có dòng sổ lệnh nào từ ${from} tới ${to}. Thử đã bật chưa?`); process.exit(1); }
const flowRows = (await store.selectRows("market_flow_daily", { gte: { trading_date: from }, lte: { trading_date: to }, in: { symbol: symbols } }));
const tickByKey = new Map();
for (const symbol of symbols) {
  const rows = await store.getTickFlowRange({ symbol, from, to });
  for (const r of rows) tickByKey.set(`${symbol}|${r.date}`, (tickByKey.get(`${symbol}|${r.date}`) ?? 0) + r.buy + r.sell + r.unknown);
}
const universe = (await store.getKv(KV.universe).catch(() => null))?.value?.tickers ?? [];
const exOf = new Map(universe.map((t) => [t.ticker, t.exchange ?? null]));
const report = trialReport({ symbols, dates, exchangeOf: (s) => exOf.get(s) ?? null, flowRows, tickByKey, bookRows });
fs.writeFileSync(out, JSON.stringify({ from, to, ...report }, null, 2));
for (const c of report.checks) console.log(`${c.ok ? "ĐẠT " : "CHƯA"}  ${c.text}`);
console.log(report.pass ? "=> Đạt mọi tiêu chí đề xuất." : "=> Chưa đạt đủ tiêu chí. Xem chi tiết trong tệp báo cáo.");
