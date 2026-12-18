// Trích sự kiện Pring 2014-01-01..2024-12-31 (KHÔNG nạp nến 2025+) — chỉ để đếm chuỗi mô hình (bảng chuyển tiếp), không xem lợi suất.
import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url";
const { extractEvents, eligibility } = await import(pathToFileURL("C:/Users/HP/gq-pi/global-quanta/backend/src/market/strategies/pring/validate.js").href);
const SNAP = "C:/Users/HP/ihs-r1-data/snap-2026-12-15-v2";
const CUT = "2024-12-31";
const [shard, nShards, outDir] = [Number(process.argv[2]), Number(process.argv[3]), process.argv[4]];
const tickers = JSON.parse(fs.readFileSync(path.join(SNAP, "universe.json"), "utf8")).tickers;
const out = []; const t0 = Date.now();
tickers.forEach((sym, i) => {
  if (i % nShards !== shard) return;
  const j = JSON.parse(fs.readFileSync(path.join(SNAP, "stocks", `${sym}.json`), "utf8"));
  const bars = j.rows.filter((r) => r.date <= CUT).map((r) => ({ date: r.date, open: r.open * 1000, high: r.high * 1000, low: r.low * 1000, close: r.close * 1000, volume: r.volume, value: r.value }));
  if (bars.length < 260) return;
  const elig = eligibility(bars).map((ok, t) => ok && bars[t].date >= "2014-01-01");
  for (const e of extractEvents(sym, bars, elig, { lastT: bars.length - 1 })) if (e.kind === "CONFIRMED") out.push({ ...e, n: bars.length });
});
fs.writeFileSync(path.join(outDir, `ev-${shard}.json`), JSON.stringify(out));
console.error(`shard ${shard}: ${out.length}, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
