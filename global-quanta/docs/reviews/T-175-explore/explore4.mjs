// THĂM DÒ 4 (chỉ DEV): cờ ANOM có làm tăng xác suất sụt mạnh 20 phiên (D) không? Ghép (mã, ngày) giữa hai bảng.
import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url";
const R = "C:/Users/HP/gq-quant/global-quanta/backend/src/market/quant/"; const imp = (f) => import(pathToFileURL(R + f).href);
const { buildAnomPanel } = await imp("anomaly.js"); const { buildPanel } = await imp("riskFeatures.js"); const { PREREG } = await imp("riskDefs.js");
const dir = "C:/Users/HP/gq-data/risk-r1";
const load = (t) => { const f = path.join(dir, "bars", `${t}.json`); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null; };
const bench = load("VNINDEX"); const seriesOf = new Map();
for (const { ticker } of JSON.parse(fs.readFileSync(path.join(dir, "universe.json"), "utf8"))) { const s = load(ticker); if (s?.priceBasis === "ADJUSTED_CUMULATIVE" && s.bars.length) seriesOf.set(ticker, s.bars); }
const pct = (x) => (100 * x).toFixed(1) + "%";
const rp = buildPanel({ benchBars: bench.bars, seriesOf }), ap = buildAnomPanel({ benchBars: bench.bars, seriesOf });
const P = PREREG.phases.dev;
const D = new Map(); for (const s of rp.samples) if (s.y && s.date >= P.from && s.y.endDate <= P.lastOutcome) D.set(s.ticker + "|" + s.date, s);
const A = ap.samples.filter((s) => D.has(s.ticker + "|" + s.date));
console.log("mẫu ghép được:", A.length, "| tỷ lệ sụt mạnh toàn mẫu ghép:", pct(A.reduce((a, s) => a + D.get(s.ticker + "|" + s.date).y.d, 0) / A.length));
const z = (s) => ({ v: s.z.volume ?? -9, r: s.z.range ?? -9, g: s.z.gap ?? -9, e: Math.abs(s.z.excess ?? 0), es: s.z.excess ?? 0 });
const base = A.reduce((a, s) => a + D.get(s.ticker + "|" + s.date).y.d, 0) / A.length;
const row = (name, f) => { const a = A.filter(f); const h = a.reduce((x, s) => x + D.get(s.ticker + "|" + s.date).y.d, 0); const days = new Set(a.map((s) => s.c)).size; console.log(`${name.padEnd(48)} n=${String(a.length).padStart(6)} sụt-mạnh-20p=${pct(h / a.length).padStart(6)} lift=${(h / a.length / base).toFixed(2)} ngày=${days}`); };
row("không điều kiện", () => true);
row("cờ r1", (s) => s.flag);
row("hai trong {v,r,e} >=3", (s) => ["v", "r", "e"].filter((k) => z(s)[k] >= 3).length >= 2);
row("v>=3 và (r>=3 hoặc e>=3)", (s) => z(s).v >= 3 && (z(s).r >= 3 || z(s).e >= 3));
row("  + lợi suất vượt chỉ số ÂM (z excess <= -3)", (s) => z(s).es <= -3);
row("  v>=3, (r|e>=3) VÀ excess ÂM", (s) => z(s).v >= 3 && (z(s).r >= 3 || z(s).e >= 3) && z(s).es < 0);
row("  v>=3, (r|e>=3) VÀ excess DƯƠNG", (s) => z(s).v >= 3 && (z(s).r >= 3 || z(s).e >= 3) && z(s).es > 0);
const sorted = [...A].sort((a, b) => D.get(a.ticker + "|" + a.date).x[0] - 0); // giữ để không lỗi
// so với top 10% theo xác suất D của r1 là không có ở đây; dùng quy tắc đơn giản: lnRV22 cao
const rv = A.map((s) => D.get(s.ticker + "|" + s.date).rv22 ?? D.get(s.ticker + "|" + s.date).x?.[2] ?? 0).sort((a, b) => a - b), q90 = rv[Math.floor(rv.length * 0.9)];
row("biến động 22 phiên thuộc 10% cao nhất", (s) => (D.get(s.ticker + "|" + s.date).rv22 ?? 0) >= q90);
