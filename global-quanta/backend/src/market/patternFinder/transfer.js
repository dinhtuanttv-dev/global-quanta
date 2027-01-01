import { sessions } from "./sessions.js";
// Transfer numeric columns instead of cloning a second object graph on the Gateway heap.
const fields = ["open", "high", "low", "close", "volume", "value", "fallback"];
const stride = 1 + fields.length;
export async function pack({ audit, universe, sectorOf, benchBars, seriesOf }, day) {
  const dates = [...new Set(benchBars.filter((b) => !b.partial && b.date <= day).map((b) => b.date))]
    .sort()
    .slice(-760);
  const pos = new Map(dates.map((d, i) => [d, i])),
    columns = new Map();
  for (const [symbol, bars] of seriesOf) {
    const a = bars.filter((b) => !b.partial && pos.has(b.date));
    if (!a.length || a.length > dates.length) continue;
    const col = new Float64Array(a.length * stride);
    let j = 0;
    for (const b of a) {
      col[j++] = pos.get(b.date);
      for (const field of fields)
        col[j++] =
          field === "fallback"
            ? Number(b.fallback === true)
            : !(field === "volume" && b.missingVolume) && Number.isFinite(b[field])
              ? b[field]
              : NaN;
    }
    columns.set(symbol, col);
    if (columns.size % 32 === 0) await new Promise((resolve) => setImmediate(resolve));
  }
  const benchmark = benchBars.filter((b) => !b.partial && pos.has(b.date)).map((b) => [b.date, b.close]);
  return { zero: audit?.zero, universe, sectorOf, dates, benchmark, columns, expected: sessions(dates, day) };
}
export function unpack({ zero, universe, sectorOf, dates, benchmark, columns, expected }) {
  const seriesOf = new Map();
  for (const [symbol, col] of columns) {
    const bars = [];
    for (let i = 0; i < col.length; i += stride) {
      bars.push({
        date: dates[col[i]],
        fallback: col[i + 7] === 1,
        open: col[i + 1],
        high: col[i + 2],
        low: col[i + 3],
        close: col[i + 4],
        volume: Number.isFinite(col[i + 5]) ? col[i + 5] : null,
        value: Number.isFinite(col[i + 6]) ? col[i + 6] : null,
      });
    }
    seriesOf.set(symbol, bars);
  }
  return {
    audit: { zero },
    universe,
    sectorOf,
    expected,
    benchBars: benchmark?.map(([date, close]) => ({ date, close })) ?? dates.map((date) => ({ date })),
    seriesOf,
  };
}
