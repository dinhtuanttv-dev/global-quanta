// T-065 Sổ phiên PR 2 — báo cáo chênh giữa bản cũ (giờ HOSE cho mọi mã) và bản sổ phiên (giờ theo sàn và ngày)
// trên N mã thanh khoản cao nhất × M phiên gần nhất. Chỉ đọc SSI, KHÔNG ghi DB.
//   node scripts/flow-ledger-diff.mjs <out.json> [--env path/.env] [--top 300] [--sessions 20] [--conc 2]
// Nghiệm thu: mã HOSE chênh 0 ở KL liên tục và delta; mã HNX/UPCoM chênh đúng phần KL 9:00–9:15 (và 14:30–15:00 với UPCoM).
import fs from "node:fs";

const args = process.argv.slice(2);
const out = args[0];
const opt = (k, d) => { const i = args.indexOf(k); return i > 0 ? args[i + 1] : d; };
if (!out) { console.error("Cách dùng: node scripts/flow-ledger-diff.mjs <out.json> [--env .env] [--top 300] [--sessions 20] [--conc 2]"); process.exit(1); }
const envFile = opt("--env", null);
if (envFile) {
  for (const l of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(l);
    if (m && /^SSI|^MARKET_SSI/.test(m[1])) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
  }
}
const TOP = Number(opt("--top", 300));
const N = Number(opt("--sessions", 20));
const CONC = Number(opt("--conc", 2));

const { createSsiFcV2Provider } = await import("../src/market/providers/ssiFcV2Provider.js");
const { fetchMarketDay } = await import("../src/market/scanner/marketDaily.js");
const { groupSessions } = await import("../src/market/scanner/intradayService.js");
const { summarizeSessions } = await import("../src/market/research/flowHistory.js");
const { tradingDatesBack } = await import("../src/market/scanner/scannerJobs.js");
const { lastCompletedSessionDate } = await import("../src/market/calendar.js");
const { mapLimit } = await import("../src/market/util.js");

const p = createSsiFcV2Provider();
if (!p.isConfigured()) { console.error("Thiếu SSI_CONSUMER_ID / SSI_CONSUMER_SECRET"); process.exit(1); }
const dates = tradingDatesBack(lastCompletedSessionDate(new Date()), N);
const lastDay = await fetchMarketDay(dates.at(-1));
const pick = [...lastDay.rows].sort((a, b) => (b.value ?? 0) - (a.value ?? 0)).slice(0, TOP);
const days = new Map();
for (const d of dates) days.set(d, new Map((await fetchMarketDay(d)).rows.map((r) => [r.symbol, r])));

const rows = [];
await mapLimit(pick, CONC, async ({ symbol }) => {
  try {
    const sessions = groupSessions(await p.getIntradayRange(symbol, dates[0], dates.at(-1))).filter((s) => dates.includes(s.date));
    const exchangeByDate = new Map(sessions.map((s) => [s.date, days.get(s.date)?.get(symbol)?.exchange ?? "HOSE"]));
    const refByDate = new Map(sessions.map((s) => [s.date, days.get(s.date)?.get(symbol)?.refPrice]).filter(([, v]) => v > 0));
    const a = summarizeSessions(sessions, { refByDate }).flow;
    const b = new Map(summarizeSessions(sessions, { refByDate, exchangeByDate }).flow.map((f) => [f.date, f]));
    for (const f of a) {
      const g = b.get(f.date);
      if (!g) continue;
      rows.push({ symbol, date: f.date, exchange: g.exchange, dContVol: g.continuousVolume - f.continuousVolume, dDelta: g.delta - f.delta, matchVolume: days.get(f.date)?.get(symbol)?.volume ?? null });
    }
  } catch (error) { console.error(`${symbol}: ${error.message}`); }
});

const by = {};
for (const r of rows) {
  const e = (by[r.exchange] ??= { sessions: 0, changed: 0, sumAbsContVol: 0, sumMatch: 0 });
  e.sessions++;
  if (r.dContVol !== 0 || Math.abs(r.dDelta) > 1e-6) e.changed++;
  e.sumAbsContVol += Math.abs(r.dContVol);
  e.sumMatch += r.matchVolume ?? 0;
}
const summary = Object.fromEntries(Object.entries(by).map(([ex, e]) => [ex, { sessions: e.sessions, changedSessions: e.changed, contVolShiftPctOfMatch: e.sumMatch ? Math.round(e.sumAbsContVol / e.sumMatch * 10_000) / 100 : null }]));
fs.writeFileSync(out, JSON.stringify({ generatedAt: new Date().toISOString(), symbols: pick.length, sessions: dates, summary, rows }, null, 1));
console.log(JSON.stringify(summary, null, 1));
