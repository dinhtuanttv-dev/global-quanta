import fs from "node:fs";
import { analyze3 } from "C:/Users/HP/gq-quant-rb/global-quanta/src/lib/quant-core/mtf3/frame";
import { wyckoffProScreen } from "C:/Users/HP/gq-quant-rb/global-quanta/src/lib/quant-core/wyckoffPro/screen";
const SNAP = "C:/Users/HP/ihs-r1-data/snap-2026-12-15-v2", CUT = "2021-12-31";
const tick: string[] = JSON.parse(fs.readFileSync(`${SNAP}/universe.json`, "utf8")).tickers;
let n = 0, stMis = 0, pvMis = 0, wyMis = 0, syms = 0;
for (const s of tick) {
  const j = JSON.parse(fs.readFileSync(`${SNAP}/stocks/${s}.json`, "utf8"));
  const bars = j.rows.filter((r: any) => r.date <= CUT).map((r: any) => ({ date: r.date, open: r.open * 1000, high: r.high * 1000, low: r.low * 1000, close: r.close * 1000, volume: r.volume }));
  if (bars.length < 1300) continue; syms++;
  const full = analyze3(bars);
  for (let t = 1000; t < bars.length; t += 60) {
    const sl = bars.slice(t - 749, t + 1), a = analyze3(sl), k = sl.length - 1;
    n++;
    if (a.D.stage.stage[k] !== full.D.stage.stage[t]) stMis++;
    const side = (x: number, e: number) => (x > e ? 1 : x < e ? -1 : 0);
    if (side(sl[k].close, a.D.r.ema50[k]) !== side(bars[t].close, full.D.r.ema50[t])) pvMis++;
    const w1 = wyckoffProScreen(sl)?.D?.side ?? null, w2 = wyckoffProScreen(bars.slice(0, t + 1))?.D?.side ?? null;
    if (w1 !== w2) wyMis++;
  }
}
console.log(JSON.stringify({ syms, points: n, stageMismatchPct: +(stMis / n * 100).toFixed(2), ema50SideMismatchPct: +(pvMis / n * 100).toFixed(2), wySideMismatchPct: +(wyMis / n * 100).toFixed(2) }));
