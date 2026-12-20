// T-065 (Sổ phiên đối soát) kiểm ngược trên dữ liệu thật CÔNG KHAI của Gateway: chạy ĐÚNG hàm ledgerRowsFor / reconSummary của mã production
// trên nến phút (/ta-intraday, 20 phiên) + nến ngày (/ohlcv). Chỉ đọc. Mô tả, chưa kiểm định. Dùng: node so-phien-backtest.mjs <thư mục ra>
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const R = path.join(HERE, "../../backend/src/market/");
const { ledgerRowsFor, reconSummary } = await import(pathToFileURL(path.join(R, "research/sessionLedger.js")).href);
const { groupSessions } = await import(pathToFileURL(path.join(R, "scanner/intradayService.js")).href);
const G = "https://gateway-production-1da0.up.railway.app/api/market", H = { origin: "https://dinhtuan-ck.vercel.app" };
const HOSE = "HPG VIC VNM FPT MWG VCB BID CTG TCB MBB ACB VPB STB SSI VND HCM GAS PLX DIG DXG NVL PDR KDH REE PNJ GMD HDB SHB TPB".split(" ");
const HNX = "SHS PVS MBS CEO IDC".split(" ");
const get = async (u) => { const r = await fetch(G + u, { headers: H }); return r.ok ? r.json() : null; };
const rows = [], miss = [];
for (const [ex, list] of [["HOSE", HOSE], ["HNX", HNX]]) for (const sym of list) {
  const [mi, dd] = [await get(`/ta-intraday?ticker=${sym}&days=20`), await get(`/ohlcv?ticker=${sym}&range=3mo`)];
  if (!mi?.bars?.length || !dd?.bars?.length) { miss.push(sym); continue; }
  const grouped = groupSessions(mi.bars);
  const daily = dd.bars.map((b) => ({ ...b, exchange: ex }));
  for (const r of ledgerRowsFor(sym, grouped, daily)) rows.push({ ...r, _ex: ex });
}
const sum = reconSummary(rows), by = {};
for (const r of rows) { const k = r._ex; (by[k] ??= []).push(r); }
const ratios = rows.filter((r) => r.recon_ratio != null).map((r) => r.recon_ratio);
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const phase = rows.filter((r) => r.recon_status === "OK" && r.minute_volume > 0);
const mean = (f) => phase.length ? phase.reduce((s, r) => s + f(r), 0) / phase.length : null;
const out = { symbols: HOSE.length + HNX.length - miss.length, missingData: miss, sessions: rows.length, recon: sum,
  bySan: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, reconSummary(v)])),
  reconRatio: { median: q(ratios, 0.5), p05: q(ratios, 0.05), p95: q(ratios, 0.95), absP95: q(ratios.map(Math.abs), 0.95) },
  phaseShareOkSessions: { n: phase.length, ATOpct: mean((r) => (100 * (r.vol_ato ?? 0)) / r.minute_volume), ATCpct: mean((r) => (100 * (r.vol_atc ?? 0)) / r.minute_volume), otherPct: mean((r) => (100 * (r.vol_other ?? 0)) / r.minute_volume) },
  withVwap: rows.filter((r) => r.vwap != null).length, limitLock: rows.filter((r) => r.limit_lock).length,
  worst: rows.filter((r) => r.recon_ratio != null).sort((a, b) => Math.abs(b.recon_ratio) - Math.abs(a.recon_ratio)).slice(0, 5).map((r) => `${r.symbol} ${r.trading_date} ${r.recon_status} ${(r.recon_ratio * 100).toFixed(1)}%`) };
fs.mkdirSync(process.argv[2], { recursive: true }); fs.writeFileSync(path.join(process.argv[2], "so-phien-backtest.json"), JSON.stringify({ ...out, rows: rows.map(({ _ex, updated_at, ...r }) => r) }, null, 1));
console.log(JSON.stringify(out, null, 1));
