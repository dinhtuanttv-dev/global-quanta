// UX-r1 (docs/universe/UX-r1-prereg.md): bậc Mở rộng vs danh sách chính — engine production, point-in-time, bộ phát triển 2020-06 → 2024-12.
import fs from "node:fs";
const B = new URL("../../backend/src/market/scanner/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const { runScan, scoreCustom } = await import("file:///" + B + "scanEngine.js");
const { spearman, blockBootstrapMean } = await import("file:///" + B + "scannerValidate.js");
const DIR = process.argv[2];
const START = "2020-06-01", END = "2024-12-31", STEP = 5, HS = [5, 10, 20], HIST = 260;
const CORE_MIN = 1e9, CORE_MAX = 300, EXT_MIN = 3e8, EXT_SESS = 18, EXT_MAX = 200, COSTS = [0.006, 0.01, 0.015];
const index = JSON.parse(fs.readFileSync(`${DIR}/vnindex.json`));
const dates = index.map((b) => b.date);
const di = new Map(dates.map((d, i) => [d, i]));
// Ma trận theo mã: mảng theo chỉ số phiên (null = không có dòng).
const series = new Map();
for (const d of dates) {
  const rows = JSON.parse(fs.readFileSync(`${DIR}/days/${d}.json`));
  const i = di.get(d);
  for (const [c, ex, o, h, l, cl, v, val] of rows) {
    if (!(cl > 0)) continue;
    let s = series.get(c); if (!s) { s = { ex: [], bars: new Array(dates.length).fill(null) }; series.set(c, s); }
    s.bars[i] = { date: d, open: o, high: h, low: l, close: cl, closeAdj: cl, volume: v || 0, value: val || 0, exchange: ex };
  }
}
console.error("mã", series.size, "phiên", dates.length);
const barsUpTo = (s, i) => { const out = []; for (let k = Math.max(0, i - HIST * 2); k <= i; k++) if (s.bars[k]) out.push(s.bars[k]); return out.slice(-HIST); };
const fwd = (s, i, h) => { const a = s.bars[i + 1], b = s.bars[i + h]; return a?.open > 0 && b?.close > 0 ? b.close / a.open - 1 : null; };
const rec = { core: { ic: {}, }, ext: { ic: {} }, diff: {}, top: {}, sizes: [] };
for (const h of HS) { rec.core.ic[h] = []; rec.ext.ic[h] = []; rec.diff[h] = []; rec.top[h] = []; }
const t0 = Date.now();
for (let i = di.get(dates.find((d) => d >= START)); i + 20 < dates.length && dates[i] <= END; i += STEP) {
  const date = dates[i];
  const liq = [];
  for (const [c, s] of series) {
    let tot = 0, n = 0; for (let k = i - 19; k <= i; k++) { const b = s.bars[k]; if (b && b.value > 0) { tot += b.value; n++; } }
    if (tot > 0) liq.push({ c, avg: tot / 20, n, s });
  }
  liq.sort((a, b) => b.avg - a.avg);
  const core = [], ext = [];
  for (const x of liq) {
    if (x.avg >= CORE_MIN && core.length < CORE_MAX) core.push(x);
    else if (x.avg >= EXT_MIN && x.n >= EXT_SESS && ext.length < EXT_MAX) ext.push(x);
  }
  const barsByTicker = new Map(), uni = (xs) => xs.map((x) => ({ ticker: x.c, sector: null }));
  for (const x of [...core, ...ext]) barsByTicker.set(x.c, barsUpTo(x.s, i));
  let scan;
  try { scan = runScan({ universe: uni(core), barsByTicker, fundamentals: new Map(), indexBars: index.slice(Math.max(0, i - 249), i + 1), events: [], foreignNetBuySet: new Set(), eventsAvailable: false, now: new Date(`${date}T09:00:00Z`) }); } catch (e) { console.error(date, e.message); continue; }
  const extScored = scoreCustom({ tickers: uni(ext), barsByTicker, fundamentals: new Map(), context: scan.context, now: new Date(`${date}T09:00:00Z`) }).items;
  rec.sizes.push({ date, core: scan.items.length, ext: extScored.length, extAvgValue: ext.length ? ext.reduce((a, x) => a + x.avg, 0) / ext.length : 0 });
  const sOf = new Map([...core, ...ext].map((x) => [x.c, x.s]));
  for (const h of HS) {
    const pairs = (items) => items.map((it) => [it.smartScore, fwd(sOf.get(it.ticker), i, h)]).filter(([a, b]) => Number.isFinite(a) && b !== null);
    const pc = pairs(scan.items), pe = pairs(extScored);
    const ic = (p) => (p.length >= 30 ? spearman(p.map((x) => x[0]), p.map((x) => x[1])) : null);
    const icC = ic(pc), icE = ic(pe);
    if (icC !== null) rec.core.ic[h].push({ date, ic: icC });
    if (icE !== null) rec.ext.ic[h].push({ date, ic: icE });
    if (icC !== null && icE !== null) rec.diff[h].push({ date, ic: icE - icC });
    if (pe.length >= 30) { const srt = [...pe].sort((a, b) => b[0] - a[0]); const q = Math.floor(srt.length / 5); const m = (xs) => xs.reduce((a, x) => a + x[1], 0) / xs.length; rec.top[h].push({ date, ex: m(srt.slice(0, q)) - m(pe) }); }
  }
}
const r4 = (x) => (x === null || x === undefined ? null : Math.round(x * 1e4) / 1e4);
const boot = (rows, h, key = "ic", shift = 0) => { const m = blockBootstrapMean(rows.map((r) => r[key] - shift), Math.ceil(h / STEP), { iters: 2000, seed: 11 }); return { mean: r4(m.mean), lo: r4(m.lo), hi: r4(m.hi), n: m.n }; };
const out = { prereg: "UX-r1", ranAt: new Date().toISOString(), window: [rec.sizes[0]?.date, rec.sizes[rec.sizes.length - 1]?.date], dates: rec.sizes.length,
  avgCore: Math.round(rec.sizes.reduce((a, s) => a + s.core, 0) / rec.sizes.length), avgExt: Math.round(rec.sizes.reduce((a, s) => a + s.ext, 0) / rec.sizes.length),
  avgExtValueBn: r4(rec.sizes.reduce((a, s) => a + s.extAvgValue, 0) / rec.sizes.length / 1e9), byH: {} };
for (const h of HS) out.byH[h] = { M1core: boot(rec.core.ic[h], h), M1ext: boot(rec.ext.ic[h], h), M2diff: boot(rec.diff[h], h), M3topExcess: Object.fromEntries(COSTS.map((c) => [c, boot(rec.top[h], h, "ex", c)])) };
const p = out.byH[20];
out.verdict = p.M2diff.hi < 0 ? "KHONG_DAT" : (Math.sign(p.M1ext.mean) === Math.sign(p.M1core.mean) ? "DAT" : "KHONG_DAT");
console.log(JSON.stringify(out, null, 1));
console.error("giây", Math.round((Date.now() - t0) / 1000));
