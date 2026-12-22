// THĂM DÒ 6 (chỉ DEV): thêm điều kiện "đã giảm từ đỉnh 22 phiên" / "lợi suất vượt chỉ số âm" lên xếp hạng biến động trong ngày.
import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url";
const R = "C:/Users/HP/gq-quant/global-quanta/backend/src/market/quant/"; const imp = (f) => import(pathToFileURL(R + f).href);
const { buildPanel, cleanBars } = await imp("riskFeatures.js"); const { PREREG } = await imp("riskDefs.js");
const dir = "C:/Users/HP/gq-data/risk-r1";
const load = (t) => { const f = path.join(dir, "bars", `${t}.json`); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null; };
const bench = load("VNINDEX"); const seriesOf = new Map();
for (const { ticker } of JSON.parse(fs.readFileSync(path.join(dir, "universe.json"), "utf8"))) { const s = load(ticker); if (s?.priceBasis === "ADJUSTED_CUMULATIVE" && s.bars.length) seriesOf.set(ticker, s.bars); }
const pct = (x) => (100 * x).toFixed(1) + "%";
const panel = buildPanel({ benchBars: bench.bars, seriesOf });
const dd = new Map(), r5 = new Map();
for (const [t, bars] of seriesOf) { const xs = cleanBars(bars); xs.forEach((b, i) => { if (i >= 22) { let mx = 0; for (let k = i - 21; k <= i; k++) mx = Math.max(mx, xs[k].close); dd.set(t + "|" + b.date, xs[i].close / mx - 1); } if (i >= 5) r5.set(t + "|" + b.date, xs[i].close / xs[i - 5].close - 1); }); }
const P = PREREG.phases.dev; const dev = panel.samples.filter((s) => s.y && s.date >= P.from && s.y.endDate <= P.lastOutcome && dd.has(s.ticker + "|" + s.date));
const by = new Map(); for (const s of dev) { if (!by.has(s.c)) by.set(s.c, []); by.get(s.c).push(s); }
const rate = (a) => a.reduce((x, s) => x + s.y.d, 0) / a.length, base = rate(dev);
const topRV = (frac) => { const out = new Set(); for (const a of by.values()) { const k = Math.max(1, Math.round(a.length * frac)); for (const s of [...a].sort((x, y) => y.rv22 - x.rv22).slice(0, k)) out.add(s); } return out; };
const yrs = (a) => ["2022", "2023", "2024"].map((yr) => { const b = a.filter((s) => s.date.startsWith(yr)), all = dev.filter((s) => s.date.startsWith(yr)); return b.length > 200 ? `${yr}:${pct(rate(b))}/${pct(rate(all))}` : `${yr}:n=${b.length}`; }).join(" ");
console.log(`nền DEV ${pct(base)} n=${dev.length}`);
const T = topRV(0.1); const row = (n, a) => console.log(`${n.padEnd(52)} n=${String(a.length).padStart(6)} trúng=${pct(rate(a)).padStart(6)} lift=${(rate(a) / base).toFixed(2)}  ${yrs(a)}`);
row("top 10% RV22 trong ngày", [...T]);
row("  ∧ đã giảm >=10% từ đỉnh 22 phiên", [...T].filter((s) => dd.get(s.ticker + "|" + s.date) <= -0.10));
row("  ∧ đã giảm >=15% từ đỉnh 22 phiên", [...T].filter((s) => dd.get(s.ticker + "|" + s.date) <= -0.15));
row("  ∧ KHÔNG giảm (từ đỉnh > −5%)", [...T].filter((s) => dd.get(s.ticker + "|" + s.date) > -0.05));
row("  ∧ giảm 5 phiên gần nhất >=7%", [...T].filter((s) => r5.get(s.ticker + "|" + s.date) <= -0.07));
row("chỉ: đã giảm >=15% từ đỉnh 22 phiên (mọi mã)", dev.filter((s) => dd.get(s.ticker + "|" + s.date) <= -0.15));
