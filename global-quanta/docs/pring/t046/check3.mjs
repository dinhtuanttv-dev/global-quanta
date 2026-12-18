// Kiểm phụ (mô tả): (a) trần 3 mô hình/phiên làm mất bao nhiêu sự kiện; (b) KTC bootstrap khối THÁNG cho x gộp/ròng.
import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url";
import { loadBars, WIN } from "./extract.mjs";
const V = await import(pathToFileURL("C:/Users/HP/gq-c7/global-quanta/backend/src/market/strategies/pring/validate.js").href);
const SNAP = "C:/Users/HP/ihs-r1-data/snap-2026-12-15-v2";
const tickers = JSON.parse(fs.readFileSync(path.join(SNAP, "universe.json"), "utf8")).tickers;
const uni = new Map();
for (const s of tickers) { const bars = loadBars(s); if (bars.length < 260) continue; const elig = V.eligibility(bars).map((ok, t) => ok && bars[t].date >= WIN.from && bars[t].date <= WIN.to); uni.set(s, { bars, elig, fwd: { 20: V.forward(bars, 20) } }); }
const bench = V.benchmark([...uni.values()], 20);
const load = (d) => { let ev = []; for (const f of fs.readdirSync(d)) ev.push(...JSON.parse(fs.readFileSync(path.join(d, f), "utf8"))); return V.dedup(ev).filter((e) => e.kind === "CONFIRMED" && e.group && e.dir === "bull").map((e) => ({ ...e, x: V.excessOf(e, uni.get(e.symbol), bench, 20) })).filter((e) => e.x != null); };
function blockCi(rows, add = 0, iters = 4000, seed = 9) {
  const by = new Map(); for (const r of rows) { const k = r.date.slice(0, 7); if (!by.has(k)) by.set(k, []); by.get(k).push(r.x + add); }
  const cl = [...by.values()]; let a = seed; const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const ms = []; for (let k = 0; k < iters; k++) { let s = 0, n = 0; for (let c = 0; c < cl.length; c++) for (const v of cl[Math.floor(rnd() * cl.length)]) { s += v; n++; } ms.push(s / n); }
  ms.sort((x, y) => x - y); const m = rows.reduce((p, r) => p + r.x + add, 0) / rows.length;
  return { n: rows.length, months: cl.length, mean: +m.toFixed(2), ci: [+ms[Math.floor(0.025 * iters)].toFixed(2), +ms[Math.floor(0.975 * iters)].toFixed(2)] };
}
const cap = load("ev"), nc = load("evnc");
const key = (e) => `${e.symbol}|${e.key}`; const capK = new Set(cap.map(key));
const extra = nc.filter((e) => !capK.has(key(e)));
console.log("có trần 3:", cap.length, "| không trần:", nc.length, "| thêm", extra.length, `(${(extra.length / cap.length * 100).toFixed(1)}%)`);
console.log("có trần  ròng", JSON.stringify(blockCi(cap)), "gộp", JSON.stringify(blockCi(cap, 0.6)));
console.log("không trần ròng", JSON.stringify(blockCi(nc)), "gộp", JSON.stringify(blockCi(nc, 0.6)));
console.log("sự kiện bị trần cắt: ròng", JSON.stringify(blockCi(extra)));
for (const g of ["G1","G2","G3","G4"]) console.log(g, "không trần", JSON.stringify(blockCi(nc.filter((e) => e.group === g))));
