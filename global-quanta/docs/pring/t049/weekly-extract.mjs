// PCF-1W: trích sự kiện Pring CONFIRMED trên nến TUẦN 2014–2024 (nến ≤ 31/12/2024). Chỉ đếm chuỗi, không lợi suất.
// Dùng: node weekly-extract.mjs <shard> <nShards> <thư mục ra>
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const B = path.join(HERE, "../../../backend/src/market/strategies/");
const V = await import(pathToFileURL(path.join(B, "pring/validate.js")).href);
const { preparePattern, scanPatterns } = await import(pathToFileURL(path.join(B, "pring/index.js")).href);
const { weeklyBars } = await import(pathToFileURL(path.join(B, "patternScan.js")).href);
const SNAP = "C:/Users/HP/ihs-r1-data/snap-2026-12-15-v2", CUT = "2024-12-31";
const [shard, nShards, outDir] = [Number(process.argv[2]), Number(process.argv[3]), process.argv[4]];
const tickers = JSON.parse(fs.readFileSync(path.join(SNAP, "universe.json"), "utf8")).tickers;
const out = []; const t0 = Date.now();
tickers.forEach((sym, i) => {
  if (i % nShards !== shard) return;
  const j = JSON.parse(fs.readFileSync(path.join(SNAP, "stocks", `${sym}.json`), "utf8"));
  const bars = j.rows.filter((r) => r.date <= CUT).map((r) => ({ date: r.date, open: r.open * 1000, high: r.high * 1000, low: r.low * 1000, close: r.close * 1000, volume: r.volume, value: r.value }));
  if (bars.length < 260) return;
  const eligD = V.eligibility(bars), endIdx = new Map(bars.map((b, k) => [b.date, k]));
  const wk = weeklyBars(bars); const elig = wk.map((w) => (eligD[endIdx.get(w.date)] ?? false) && w.date >= "2014-01-01");
  const S = preparePattern(wk), seen = new Set();
  for (let t = 60; t < wk.length; t++) {
    if (!elig[t]) continue;
    for (const p of scanPatterns(S, t)) {
      if (p.breakout?.confirmDate !== S.date[t]) continue;
      const key = `${p.type}|${p.startDate}|${p.endDate}|${p.dir}`; if (seen.has(key)) continue; seen.add(key);
      const group = V.groupOf(p.family); if (!group) continue;
      out.push({ symbol: sym, t, date: S.date[t], key, type: p.type, family: p.family, group, dir: p.dir, n: wk.length });
    }
  }
});
fs.writeFileSync(path.join(outDir, `evw-${shard}.json`), JSON.stringify(out));
console.error(`shard ${shard}: ${out.length}, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
