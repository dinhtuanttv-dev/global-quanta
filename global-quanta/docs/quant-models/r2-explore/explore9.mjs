// THĂM DÒ 9 (chỉ DEV): chính sách ANOM-r2 (S2>=3, tối đa 4/ngày) so với xếp hạng khối lượng CÙNG số cảnh báo mỗi ngày; năng lực kiểm định.
import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url";
const R = "C:/Users/HP/gq-quant/global-quanta/backend/src/market/quant/"; const imp = (f) => import(pathToFileURL(R + f).href);
const { buildAnomPanel, anomPhase } = await imp("anomaly.js");
const dir = "C:/Users/HP/gq-data/risk-r1";
const load = (t) => { const f = path.join(dir, "bars", `${t}.json`); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null; };
const bench = load("VNINDEX"); const seriesOf = new Map();
for (const { ticker } of JSON.parse(fs.readFileSync(path.join(dir, "universe.json"), "utf8"))) { const s = load(ticker); if (s?.priceBasis === "ADJUSTED_CUMULATIVE" && s.bars.length) seriesOf.set(ticker, s.bars); }
const pct = (x) => (100 * x).toFixed(1) + "%";
const S = anomPhase(buildAnomPanel({ benchBars: bench.bars, seriesOf }).samples, "dev"); const base = S.reduce((a, s) => a + s.y.hit, 0) / S.length;
const Zs = (s) => [s.z.volume ?? -9, s.z.range ?? -9, Math.abs(s.z.excess ?? 0)].sort((a, b) => b - a);
const S2 = (s) => Zs(s)[1];
const by = new Map(); for (const s of S) { if (!by.has(s.c)) by.set(s.c, []); by.get(s.c).push(s); }
const cmp = (a, b) => (x, y) => b(y) - b(x) || (x.ticker < y.ticker ? -1 : 1);
const days = [...by.keys()].sort((a, b) => a - b), per = [];
for (const c of days) { const a = by.get(c); const r2 = [...a].filter((s) => S2(s) >= 3).sort((x, y) => S2(y) - S2(x) || (x.ticker < y.ticker ? -1 : 1)).slice(0, 4); const n = r2.length; const vol = [...a].sort((x, y) => (y.z.volume ?? -9) - (x.z.volume ?? -9) || (x.ticker < y.ticker ? -1 : 1)).slice(0, n); const r1 = [...a].sort((x, y) => y.score - x.score || (x.ticker < y.ticker ? -1 : 1)).slice(0, n); const h = (t) => t.reduce((x, s) => x + s.y.hit, 0); per.push({ n, h2: h(r2), hv: h(vol), h1: h(r1), date: a[0].date }); }
const N = per.reduce((a, p) => a + p.n, 0); const agg = (ps) => { const n = ps.reduce((a, p) => a + p.n, 0); return { n, p2: ps.reduce((a, p) => a + p.h2, 0) / n, pv: ps.reduce((a, p) => a + p.hv, 0) / n, p1: ps.reduce((a, p) => a + p.h1, 0) / n }; };
const A = agg(per); console.log(`ngày có cảnh báo: ${per.filter((p) => p.n > 0).length}/${per.length}; tổng ${N} cảnh báo; trung bình ${(N / per.length).toFixed(2)}/ngày; nền ${pct(base)}`);
console.log(`r2: ${pct(A.p2)} (lift ${(A.p2 / base).toFixed(2)}) | khối lượng cùng ngân sách: ${pct(A.pv)} | điểm r1 cùng ngân sách: ${pct(A.p1)} | sai/đúng r2=${((1 - A.p2) / A.p2).toFixed(2)} khối lượng=${((1 - A.pv) / A.pv).toFixed(2)} r1=${((1 - A.p1) / A.p1).toFixed(2)}`);
// bootstrap khối 20 ngày: hiệu r2−khối lượng, r2−r1, lift r2
const blocks = []; for (let i = 0; i < per.length; i += 20) blocks.push(per.slice(i, i + 20)); let seed = 20261222; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
const d2v = [], d21 = [], lf = []; for (let b = 0; b < 2000; b++) { const ps = []; for (let i = 0; i < blocks.length; i++) ps.push(...blocks[Math.floor(rnd() * blocks.length)]); const g = agg(ps); d2v.push(g.p2 - g.pv); d21.push(g.p2 - g.p1); lf.push(g.p2 / base); }
const q = (a, p) => [...a].sort((x, y) => x - y)[Math.floor(a.length * p)]; const se = (a) => { const m = a.reduce((x, y) => x + y, 0) / a.length; return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1)); };
console.log(`r2−khối lượng: ${(100 * (A.p2 - A.pv)).toFixed(1)} điểm, KTC95 [${(100 * q(d2v, 0.025)).toFixed(1)}; ${(100 * q(d2v, 0.975)).toFixed(1)}]`);
console.log(`r2−r1 (cùng ngân sách): ${(100 * (A.p2 - A.p1)).toFixed(1)} điểm, KTC95 [${(100 * q(d21, 0.025)).toFixed(1)}; ${(100 * q(d21, 0.975)).toFixed(1)}]`);
const SEv = se(d2v), delta = A.p2 - A.pv; console.log(`SE hiệu r2−khối lượng (${per.length} ngày) = ${(100 * SEv).toFixed(2)} điểm`);
for (const dl of [delta, delta / 2]) console.log(`ngày cần cho công suất 80% (α=0,05 hai phía) nếu hiệu thật = ${(100 * dl).toFixed(1)} điểm: ${Math.ceil(per.length * ((2.8 * SEv) / dl) ** 2)} phiên`);
const half = (ps) => { const g = agg(ps); return `${pct(g.p2)} (lift ${(g.p2 / base).toFixed(2)}, n=${g.n})`; };
console.log("nửa đầu DEV:", half(per.slice(0, Math.floor(per.length / 2))), "| nửa sau:", half(per.slice(Math.floor(per.length / 2))));
console.log(`lift r2 KTC95 [${q(lf, 0.025).toFixed(2)}; ${q(lf, 0.975).toFixed(2)}]`);
