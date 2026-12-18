// T-046 chẩn đoán: trích sự kiện Pring (CONFIRMED + BREAKOUT + PULLBACK) cho tín hiệu 2022-01-01..2024-12-31.
//   node extract.mjs <shard> <nShards> <outDir>
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const REPO = "C:/Users/HP/gq-c7/global-quanta/backend/src/market/strategies/pring/validate.js";
const { extractEvents, eligibility } = await import(pathToFileURL(REPO).href);
const SNAP = "C:/Users/HP/ihs-r1-data/snap-2026-12-15-v2";
export const WIN = { from: "2022-01-01", to: "2024-12-31", feedTo: "2025-03-31" };

export function loadBars(sym) {
  const j = JSON.parse(fs.readFileSync(path.join(SNAP, "stocks", `${sym}.json`), "utf8"));
  return j.rows.filter((r) => r.date <= WIN.feedTo).map((r) => ({
    date: r.date, open: r.open * 1000, high: r.high * 1000, low: r.low * 1000, close: r.close * 1000,
    volume: r.volume, value: r.value, floor: r.floor, closeNominal: r.closeNominal * 1000,
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [shard, nShards, outDir] = [Number(process.argv[2]), Number(process.argv[3]), process.argv[4]];
  const tickers = JSON.parse(fs.readFileSync(path.join(SNAP, "universe.json"), "utf8")).tickers;
  const out = [];
  const t0 = Date.now();
  tickers.forEach((sym, i) => {
    if (i % nShards !== shard) return;
    const bars = loadBars(sym);
    if (bars.length < 260) return;
    const elig = eligibility(bars).map((ok, t) => ok && bars[t].date >= WIN.from && bars[t].date <= WIN.to);
    for (const e of extractEvents(sym, bars, elig)) out.push(e);
  });
  fs.writeFileSync(path.join(outDir, `ev-${shard}.json`), JSON.stringify(out));
  console.error(`shard ${shard}: ${out.length} sự kiện, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
