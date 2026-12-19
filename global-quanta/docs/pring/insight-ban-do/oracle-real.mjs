// T-066 PR3: phát lại tiền tố trên DỮ LIỆU THẬT (snapshot 2026-12-15 cắt 2024-12-31). Với mỗi mã và mỗi t mẫu: scanPatterns trên chuỗi ĐẦY ĐỦ
// phải trùng scanPatterns trên chuỗi CẮT tại t (không nhìn trước). Thống kê theo loại mô hình. Mô tả, chưa kiểm định.
// Dùng: node oracle-real.mjs <thư mục ra>
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const B = path.join(HERE, "../../../backend/src/market/strategies/");
const { preparePattern, scanPatterns } = await import(pathToFileURL(path.join(B, "pring/index.js")).href);
const SNAP = "C:/Users/HP/ihs-r1-data/snap-2026-12-15-v2", CUT = "2024-12-31";
const tickers = JSON.parse(fs.readFileSync(path.join(SNAP, "universe.json"), "utf8")).tickers.slice(0, Number(process.env.N ?? 60));
const load = (sym) => JSON.parse(fs.readFileSync(path.join(SNAP, "stocks", `${sym}.json`), "utf8")).rows
  .filter((r) => r.date <= CUT && r.open > 0 && r.high > 0 && r.low > 0 && r.close > 0)
  .map((r) => ({ date: r.date, open: r.open * 1000, high: Math.max(r.high, r.open, r.close) * 1000, low: Math.min(r.low, r.open, r.close) * 1000, close: r.close * 1000, volume: r.volume, value: r.value }));
const res = { series: 0, probes: 0, probesWithPattern: 0, diffProbes: 0, byType: {}, diffs: [] };
for (const sym of tickers) {
  const bars = load(sym).slice(-750); if (bars.length < 700) continue;
  res.series++;
  const full = preparePattern(bars);
  for (let t = bars.length - 330; t < bars.length; t += 11) {
    res.probes++;
    const a = scanPatterns(full, t, { includeStale: true, maxOut: 50 });
    const b = scanPatterns(preparePattern(bars.slice(0, t + 1)), t, { includeStale: true, maxOut: 50 });
    if (a.length) res.probesWithPattern++;
    for (const p of a) { const o = (res.byType[p.type] ??= { n: 0, diff: 0 }); o.n++; }
    const sa = JSON.stringify(a), sb = JSON.stringify(b);
    if (sa !== sb) {
      res.diffProbes++;
      const kb = new Map(b.map((p) => [`${p.type}|${p.startDate}|${p.endDate}|${p.dir}`, JSON.stringify(p)]));
      for (const p of a) { const k = `${p.type}|${p.startDate}|${p.endDate}|${p.dir}`; if (kb.get(k) !== JSON.stringify(p)) { res.byType[p.type].diff++; if (res.diffs.length < 8) res.diffs.push({ sym, t: bars[t].date, type: p.type, key: k, inPrefix: kb.has(k) }); } }
      for (const [k] of kb) if (!a.some((p) => `${p.type}|${p.startDate}|${p.endDate}|${p.dir}` === k)) { const ty = k.split("|")[0]; (res.byType[ty] ??= { n: 0, diff: 0 }).diff++; if (res.diffs.length < 8) res.diffs.push({ sym, t: bars[t].date, type: ty, key: k, onlyInPrefix: true }); }
    }
  }
}
fs.mkdirSync(process.argv[2], { recursive: true });
fs.writeFileSync(path.join(process.argv[2], "oracle-real.json"), JSON.stringify(res, null, 1));
console.log(JSON.stringify({ ...res, byType: Object.fromEntries(Object.entries(res.byType).sort((x, y) => y[1].diff - x[1].diff).slice(0, 30)) }, null, 1));
