// THĂM DÒ 7 (chỉ DEV): độ chọn lọc của xếp hạng biến động trong ngày (top 1–10%), lift theo từng năm, kèm khoảng tin cậy bootstrap theo khối ngày.
import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url";
const R = "C:/Users/HP/gq-quant/global-quanta/backend/src/market/quant/"; const imp = (f) => import(pathToFileURL(R + f).href);
const { buildPanel } = await imp("riskFeatures.js"); const { PREREG, FEATURES } = await imp("riskDefs.js");
const dir = "C:/Users/HP/gq-data/risk-r1";
const load = (t) => { const f = path.join(dir, "bars", `${t}.json`); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null; };
const bench = load("VNINDEX"); const seriesOf = new Map();
for (const { ticker } of JSON.parse(fs.readFileSync(path.join(dir, "universe.json"), "utf8"))) { const s = load(ticker); if (s?.priceBasis === "ADJUSTED_CUMULATIVE" && s.bars.length) seriesOf.set(ticker, s.bars); }
const pct = (x) => (100 * x).toFixed(1) + "%";
const panel = buildPanel({ benchBars: bench.bars, seriesOf }); const P = PREREG.phases.dev;
const dev = panel.samples.filter((s) => s.y && s.date >= P.from && s.y.endDate <= P.lastOutcome);
const by = new Map(); for (const s of dev) { if (!by.has(s.c)) by.set(s.c, []); by.get(s.c).push(s); }
const PK = FEATURES.indexOf("lnPK22");
const days = [...by.keys()].sort((a, b) => a - b);
function lift(frac, key) { // lift theo ngày, rồi bootstrap theo khối 20 ngày
  const per = days.map((c) => { const a = by.get(c), k = Math.max(1, Math.round(a.length * frac)), top = [...a].sort((x, y) => key(y) - key(x) || (x.ticker < y.ticker ? -1 : 1)).slice(0, k); return { h: top.reduce((x, s) => x + s.y.d, 0), n: top.length, H: a.reduce((x, s) => x + s.y.d, 0), N: a.length, date: a[0].date }; });
  const agg = (ps) => { const h = ps.reduce((x, p) => x + p.h, 0), n = ps.reduce((x, p) => x + p.n, 0), H = ps.reduce((x, p) => x + p.H, 0), N = ps.reduce((x, p) => x + p.N, 0); return { rate: h / n, base: H / N, n }; };
  const blocks = []; for (let i = 0; i < per.length; i += 20) blocks.push(per.slice(i, i + 20));
  let seed = 20261222; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296; const ls = [];
  for (let b = 0; b < 1000; b++) { const ps = []; for (let i = 0; i < blocks.length; i++) ps.push(...blocks[Math.floor(rnd() * blocks.length)]); const g = agg(ps); ls.push(g.rate / g.base); }
  ls.sort((a, b) => a - b); const all = agg(per);
  const yr = ["2022", "2023", "2024"].map((y) => { const g = agg(per.filter((p) => p.date.startsWith(y))); return `${y}:${(g.rate / g.base).toFixed(2)}`; }).join(" ");
  return `n=${String(all.n).padStart(5)} /ngày=${(all.n / days.length).toFixed(1).padStart(4)} trúng=${pct(all.rate).padStart(6)} lift=${(all.rate / all.base).toFixed(2)} KTC95[${ls[25].toFixed(2)};${ls[975].toFixed(2)}]  lift theo năm ${yr}`;
}
for (const [n, k] of [["RV22", (s) => s.rv22], ["lnPK22", (s) => s.x[PK]]]) for (const f of [0.01, 0.02, 0.03, 0.05, 0.1]) console.log(`${n.padEnd(7)} top ${pct(f).padStart(5)}: ${lift(f, k)}`);
