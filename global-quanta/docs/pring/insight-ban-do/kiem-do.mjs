// T-065: hai phép đo để phân xử phản biện chéo. Mô tả, chưa kiểm định. Dữ liệu snapshot 2026-12-15, cắt 2024-12-31.
//  M1  độ nhạy với nến đầu chuỗi: so mô hình (khoá type|start|end|dir) của chuỗi 750 nến với chuỗi cắt/thêm ở đầu
//  M2  nến "mơ hồ": cùng một nến vừa High ≥ T1 vừa Close dưới mức thất bại (insight.js xét T1 trước, lifecycle xét thất bại trước)
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const B = path.join(HERE, "../../../backend/src/market/strategies/");
const { pringInsightDetail, cleanPatternBars } = await import(pathToFileURL(path.join(B, "pring/insightTask.js")).href);
const { preparePattern, scanPatterns } = await import(pathToFileURL(path.join(B, "pring/index.js")).href);
const SNAP = "C:/Users/HP/ihs-r1-data/snap-2026-12-15-v2", CUT = "2024-12-31";
const tickers = JSON.parse(fs.readFileSync(path.join(SNAP, "universe.json"), "utf8")).tickers.slice(0, Number(process.env.N ?? 60));
const load = (sym) => JSON.parse(fs.readFileSync(path.join(SNAP, "stocks", `${sym}.json`), "utf8")).rows
  .filter((r) => r.date <= CUT && r.open > 0 && r.high > 0 && r.low > 0 && r.close > 0)
  .map((r) => ({ date: r.date, open: r.open * 1000, high: Math.max(r.high, r.open, r.close) * 1000, low: Math.min(r.low, r.open, r.close) * 1000, close: r.close * 1000, volume: r.volume, value: r.value }));
const keys = (g) => ({ c: new Set(g.patterns.filter((p) => p.kind === "confirmed").map((p) => p.key)), f: new Set(g.patterns.filter((p) => p.kind === "forming").map((p) => p.key)) });
const VAR = [["+10", 760], ["-50", 700], ["-150", 600]];
const m1 = Object.fromEntries(VAR.map(([n]) => [n, { cBase: 0, cLost: 0, fBase: 0, fLost: 0, series: 0, seriesDiff: 0 }]));
const m2 = { confirmed: 0, withOutcomeBar: 0, ambiguous: 0, ambiguousFirst: 0, dirs: { bull: 0, bear: 0 } };
for (const sym of tickers) {
  const all = load(sym); if (all.length < 1000) continue;
  for (const end of [all.length, all.length - 250, all.length - 500]) {
    const cut = all.slice(0, end); if (cut.length < 800) continue;
    const g0 = pringInsightDetail(sym, { bars: cut.slice(-750) }, { v2: true })?.geometry; if (!g0) continue;
    const k0 = keys(g0);
    for (const [n, len] of VAR) {
      const g = pringInsightDetail(sym, { bars: cut.slice(-len) }, { v2: true })?.geometry; if (!g) continue;
      const k = keys(g), r = m1[n]; r.series++;
      r.cBase += k0.c.size; r.fBase += k0.f.size;
      for (const x of k0.c) if (!k.c.has(x)) r.cLost++;
      for (const x of k0.f) if (!k.f.has(x)) r.fLost++;
      if ([...k0.c].some((x) => !k.c.has(x)) || [...k0.f].some((x) => !k.f.has(x))) r.seriesDiff++;
    }
    // M2 trên chuỗi 750
    const S = preparePattern(cleanPatternBars({ bars: cut.slice(-750) })), t = S.n - 1, di = new Map(S.date.map((d, i) => [d, i]));
    for (const p of g0.patterns) {
      if (p.kind !== "confirmed" || !p.targets?.[0] || !(p.failLevel > 0)) continue;
      m2.confirmed++; const bull = p.dir === "bull"; const i0 = di.get(p.confirmDate); if (i0 == null) continue;
      let first = null, amb = false;
      for (let i = i0 + 1; i <= Math.min(t, i0 + 20); i++) {
        const hit = bull ? S.H[i] >= p.targets[0] : S.L[i] <= p.targets[0], fail = bull ? S.C[i] < p.failLevel : S.C[i] > p.failLevel;
        if (hit || fail) { first = i; amb = hit && fail; break; }
      }
      if (first != null) { m2.withOutcomeBar++; if (amb) { m2.ambiguous++; m2.ambiguousFirst++; m2.dirs[p.dir]++; } }
    }
  }
}
console.log(JSON.stringify({ M1: m1, M2: m2 }, null, 1));
