// C6 · tải dữ liệu backtest ngôi sao Danh mục từ các route công khai của Gateway. Không ghi DB, không tính thống kê ở đây.
//   node backend/scripts/watchlist-pulse-fetch.mjs <outDir> [--sessions 140] [--conc 4] [--symbols FPT,HPG]
// - Lịch phiên: nến ngày VNINDEX. Lấy <sessions> phiên gần nhất (120 phiên chạy lại + 20 phiên dựng đường cong F(m)).
// - Mã: mọi mã HOSE/HNX/UPCOM (/api/market/securities), chỉ giữ mã có GT trung vị 20 phiên ≥ 5 tỷ ở ít nhất một phiên trong cửa sổ
//   (mã chưa bao giờ đủ thì không thể vào backtest). Bộ chạy tự lọc lại từng ngày, chỉ bằng phiên trước.
// - Nến ngày: /ohlcv?resolution=1D. Nến phút: /ohlcv?resolution=1m&to=<ngày> cho từng phiên. Lee–Ready đã lưu: /ta-flow?days=30.
// Đầu ra: <outDir>/<MÃ>.json = { symbol, exchange, daily, minutes, leeReady } + <outDir>/manifest.json.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";

const outDir = process.argv[2];
const opt = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
if (!outDir || outDir.startsWith("--")) { console.error("Cách dùng: node backend/scripts/watchlist-pulse-fetch.mjs <outDir> [--sessions 140]"); process.exit(1); }
const SESSIONS = Number(opt("sessions", 140)) || 140;
const CONC = Number(opt("conc", 4)) || 4;
const ONLY = opt("symbols", "") ? new Set(opt("symbols").split(",").map((s) => s.trim().toUpperCase())) : null;
const GW = (process.env.MARKET_GATEWAY_URL || "https://gateway-production-1da0.up.railway.app").replace(/\/+$/, "");
const MIN_MEDIAN_VALUE = 5e9, WIN = 20;
fs.mkdirSync(outDir, { recursive: true });

async function getJson(url, tries = 5) {
  for (let k = 0; k < tries; k++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(60_000), headers: { accept: "application/json" } });
      if (r.ok) return r.json();
      if (r.status < 500 && r.status !== 429) throw new Error(`HTTP ${r.status}`);
    } catch (e) { if (k === tries - 1) throw e; }
    await new Promise((res) => setTimeout(res, 2000 * (k + 1)));
  }
  throw new Error("lỗi tải");
}
const q = (p, params) => `${GW}/api/market/${p}?${new URLSearchParams(params)}`;
const day = (s) => String(s).slice(0, 10);
const toVnd = (p) => (p < 500 ? p * 1000 : p);
const value = (b) => (Number(b.value) > 0 ? Number(b.value) : toVnd(Number(b.close)) * (Number(b.volume) || 0));
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; };

const index = (await getJson(q("ohlcv", { ticker: "VNINDEX", resolution: "1D", range: "2y" }))).bars.filter((b) => !b.partial && b.close > 0);
const calendar = index.map((b) => day(b.date));
const dates = calendar.slice(-SESSIONS);
const dailyFrom = calendar[Math.max(0, calendar.length - SESSIONS - 60)];
console.error(`${dates.length} phiên: ${dates[0]} → ${dates[dates.length - 1]}`);

const sec = (await getJson(q("securities", {}))).securities ?? [];
const universe = sec.filter((s) => /^[A-Z0-9]{3}$/.test(s.symbol) && ["HOSE", "HNX", "UPCOM"].includes(String(s.exchange).toUpperCase()) && (!ONLY || ONLY.has(s.symbol)))
  .map((s) => ({ symbol: s.symbol, exchange: String(s.exchange).toUpperCase() }));
console.error(`${universe.length} mã cần xét`);

const kept = [], failed = [];
let i = 0, done = 0, dropped = 0;
await Promise.all(Array.from({ length: CONC }, async () => {
  while (i < universe.length) {
    const { symbol, exchange } = universe[i++];
    try {
      const daily = (await getJson(q("ohlcv", { ticker: symbol, resolution: "1D", from: dailyFrom, to: dates[dates.length - 1] }))).bars
        .filter((b) => !b.partial && b.close > 0).map((b) => ({ date: day(b.date), open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume, value: b.value ?? null }));
      let ever = false;
      for (let k = WIN; k <= daily.length && !ever; k++) if (median(daily.slice(k - WIN, k).map(value)) >= MIN_MEDIAN_VALUE) ever = true;
      if (!ever) { dropped++; continue; }
      const minutes = [];
      for (const d of dates) {
        const r = await getJson(q("ohlcv", { ticker: symbol, resolution: "1m", to: d }));
        for (const b of r.bars ?? []) if (day(b.date) === d) minutes.push({ date: b.date, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume });
      }
      let leeReady = [];
      try {
        const f = await getJson(q("ta-flow", { ticker: symbol, days: 30 }));
        leeReady = (f.minutes ?? []).map((m) => ({ date: m.date, minute: m.minute, buy: m.buy, sell: m.sell, unknown: m.unknown }));
      } catch { /* không có Lee–Ready thì câu 3 bỏ mã này */ }
      const text = JSON.stringify({ symbol, exchange, daily, minutes, leeReady });
      fs.writeFileSync(path.join(outDir, `${symbol}.json`), text);
      kept.push({ symbol, exchange, daily: daily.length, minuteSessions: new Set(minutes.map((m) => day(m.date))).size, leeReadySessions: new Set(leeReady.map((m) => m.date)).size, sha256: createHash("sha256").update(text).digest("hex") });
    } catch (e) { failed.push(`${symbol}: ${e.message}`); }
    if (++done % 25 === 0) console.error(`${done}/${universe.length} · giữ ${kept.length}`);
  }
}));
kept.sort((a, b) => a.symbol.localeCompare(b.symbol));
const manifest = { fetchedAt: new Date().toISOString(), gateway: GW, sessions: dates.length, from: dates[0], to: dates[dates.length - 1], minMedianValue: MIN_MEDIAN_VALUE, kept, dropped, failed };
fs.writeFileSync(path.join(outDir, "manifest.json"), JSON.stringify(manifest, null, 1));
console.log(JSON.stringify({ kept: kept.length, dropped, failed: failed.length }));
