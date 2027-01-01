import { analogStats, excessReturns, microFlags } from "./outcomes.js";
import { coilingRadar } from "./coilingRadar.js";
import { scales, volumeWindow, logVolumes, volumeCurve, profiles } from "./analogPro.js";
import { listing } from "./listing.js";
import { sessions } from "./sessions.js";
import { validate, prepare, evaluate, indicators, match, templates, version } from "./engine.js";
export function indexMarket({ audit, seriesOf, universe, benchBars, sectorOf, expected }, asOf) {
  const observed = [
    ...new Set(
      benchBars
        .filter((b) => !b.partial)
        .map((b) => b.date)
        .filter((d) => d <= asOf),
    ),
  ]
    .sort()
    .slice(-760);
  const calendar = expected ?? sessions(observed, asOf),
    hasIndex = new Set(observed);
  if (calendar.at(-1) !== asOf) throw new Error("Kho chưa đóng phiên đích");
  const globalPos = new Map(calendar.map((d, i) => [d, i])),
    stocks = new Map();
  for (const u of universe) {
    const symbol = u.ticker,
      info = listing(symbol, u.exchange ?? "", calendar, globalPos, asOf),
      pos = info.pos,
      raw = (seriesOf.get(symbol) ?? []).filter((b) => pos.has(b.date) && hasIndex.has(b.date) && !b.partial);
    // Quarantine inconsistent candles without fabricating OHLC or compressing time.
    // The calendar position check below still forbids any window crossing a gap.
    if (raw.some((b, i) => i > 0 && b.date <= raw[i - 1].date)) continue;
    const bars = raw.filter(
      (b) =>
        [b.open, b.high, b.low, b.close].every((x) => Number.isFinite(x) && x > 0) &&
        b.low <= Math.min(b.open, b.close) &&
        b.high >= Math.max(b.open, b.close),
    );
    if (!bars.length) continue;
    const prices = bars.map((b) => b.close);
    stocks.set(symbol, {
      symbol,
      bars,
      prices,
      name: u.name ?? "",
      exchange: info.exchange,
      exchangeAt: info.at,
      pos,
      sector: u.sector || sectorOf?.get(symbol) || "—",
    });
  }
  const bench = new Map();
  for (const { date, close, partial } of benchBars) {
    if (partial || !globalPos.has(date)) continue;
    bench.set(date, bench.has(date) && bench.get(date) !== close ? null : close);
  }
  return {
    confirmedZero: new Set(audit?.zero),
    bench,
    asOf,
    calendar,
    pos: globalPos,
    stocks,
    total: universe.length,
  };
}
// Extend only a contiguous prefix. Keep pattern-specific pivots at the selected scale.
function context(bars, pos, i, n, needed) {
  const start = i + 1 - Math.max(n, needed);
  const enough = start >= 0 && pos.get(bars[i].date) - pos.get(bars[start].date) === i - start;
  return bars.slice(enough ? start : i - n + 1, i + 1);
}
export function search(index, query) {
  const q = validate(query),
    { stocks, pos: globalPos, calendar, asOf } = index;
  let path = q.series ?? templates[q.preset],
    sourceEnd,
    volumes = profiles[q.preset];
  if (q.symbol) {
    const pos = stocks.get(q.symbol)?.pos;
    const source =
      stocks.get(q.symbol)?.bars.filter((b) => (!q.from || b.date >= q.from) && (!q.to || b.date <= q.to)) ?? [];
    const sample = q.from ? source : source.slice(-q.window);
    sourceEnd = sample.at(-1)?.date;
    if (
      !sample.length ||
      pos.get(sourceEnd) - pos.get(sample[0].date) !== sample.length - 1 ||
      sample.length < (q.from ? 5 : q.window) ||
      sample.length > 512 ||
      (!q.to && sourceEnd !== asOf)
    )
      throw new Error("Kiểm tra lại mã nguồn, ngày và độ dài mẫu (5–512 phiên)");
    volumes = sample.map((b) => (b.missingVolume ? null : b.volume));
    path = sample.map((b) => b.close);
  }
  const ref = prepare(path),
    result = [],
    near = [];
  const covered = [],
    pending = [];
  let scanned = 0,
    windows = 0,
    miss = 0;
  const sizes = scales(q.window, q.proOptions?.multiScale);
  const weight = q.proOptions?.volumeWeight ?? 0,
    volRef = weight ? volumeCurve(volumes) : null;
  const symbols = q.scope ?? Array.from(stocks.keys());
  for (const symbol of symbols) {
    const item = stocks.get(symbol);
    if (!item || symbol === q.symbol) continue;
    const { bars, prices, pos, sector } = item;
    const logVol = volRef ? (item.logVol ??= logVolumes(bars)) : null;
    let best,
      closest,
      unknown = false,
      valid = false;
    if (q.filters.length && !item.ema) item.ema = indicators(bars, pos);
    for (const n of sizes)
      for (let i = bars.length - 1; i >= n - 1; i--) {
        const t = pos.get(bars[i].date),
          start = i - n + 1;
        if (globalPos.get(bars[i].date) < calendar.length - (q.where === "now" ? 1 : 252)) break;
        if (t - pos.get(bars[start].date) !== n - 1) continue;

        windows++;
        const checks = evaluate(q.filters, bars, i, item.ema),
          states = Object.values(checks);
        const any = q.logic === "any";
        if (states.includes("UNKNOWN") && !states.includes(any ? "PASS" : "FAIL")) {
          unknown = true;
          continue;
        }
        if (states.length && (any ? !states.includes("PASS") : states.includes("FAIL"))) {
          valid = true;
          continue;
        }
        const volume = volRef ? volumeWindow(volRef, logVol, start, n) : null;
        // Missing evidence must not turn a two-channel failure into a price-only hit.
        if (volRef && volume.volScore == null) {
          unknown = true;
          continue;
        }
        valid = true;
        const w = volume?.volScore != null ? weight : 0;
        const priceFloor = (value) =>
          value == null || w === 1 ? undefined : (value - w * (volume?.volScore ?? 0)) / (1 - w);
        const radar = q.where === "now" && q.proOptions?.radar;
        const coiling = radar ? coilingRadar(context(bars, pos, i, n, 21), n) : null;
        const hit = match(
          ref,
          prices.slice(start, i + 1),
          q.mode,
          q.preset,
          priceFloor(best?.score),
          priceFloor(closest?.score),
          coiling,
        );
        if (hit && weight) {
          hit.priceScore = hit.score;
          hit.volScore = volume?.volScore ?? null;
          hit.volumeSlope = volume?.volumeSlope ?? null;
          hit.scorePro = hit.score = (1 - w) * hit.score + w * (hit.volScore ?? 0);
        }
        if (!hit) continue;
        if (hit.score < q.min) hit.reasons.push("Dưới ngưỡng");
        const ok = !hit.reasons.length;
        if (ok ? best && best.score >= hit.score : best || (closest && closest.score >= hit.score)) continue;
        const row = {
          symbol,
          name: item.name,
          sector,
          exchange: item.exchangeAt(bars[i].date),
          start: bars[start].date,
          end: bars[i].date,
          checks,
          ...hit,
          ...(radar ? { coiling } : {}),
          ...(q.proOptions?.multiScale ? { matchedWindow: n } : {}),
          index: i,
        };
        if (ok) best = row;
        else closest = row;
      }
    if (valid) {
      scanned++;
      covered.push(symbol);
    } else {
      miss++;
      const need = Math.min(...sizes) - 1;
      const last = pos.get(asOf);
      const late =
        q.proOptions &&
        q.where === "now" &&
        last != null &&
        bars.length >= need &&
        last - pos.get(bars.at(-1).date) === 1 &&
        last - pos.get(bars.at(-need).date) === need &&
        !index.confirmedZero.has(symbol + "@" + asOf);
      if (unknown || late) pending.push(symbol);
    }
    if (best) result.push(best);
    else if (closest) near.push(closest);
  }
  const sort = (a, b) => b.score - a.score || a.symbol.localeCompare(b.symbol);
  const rows = (result.length ? result : near).sort(sort);
  // Resolve only the chosen windows before reading any subsequent observations.
  const cards = rows.slice(0, result.length ? 60 : 6).map(({ index: i, ...r }) => {
    const n = r.matchedWindow ?? q.window;
    const { bars, pos } = stocks.get(r.symbol),
      c = bars[i].close,
      t = pos.get(r.end);
    const future =
      q.where === "history"
        ? [5, 10, 20, 60].map((h) => {
            const next = bars.slice(i + 1, i + h + 1);
            if (next.length !== h || pos.get(next.at(-1).date) !== t + h) return null;
            return {
              h,
              ret: next.at(-1).close / c - 1,
              mae: Math.min(...next.map((x) => x.low)) / c - 1,
              mfe: Math.max(...next.map((x) => x.high)) / c - 1,
            };
          })
        : [];
    const extra = {};
    if (q.proOptions) {
      extra.microFlags = microFlags(context(bars, pos, i, n, 24), n);
      if (q.where === "history")
        for (const [j, h] of [5, 10, 20, 60].entries()) {
          extra["excess" + h] = future[j]
            ? excessReturns(index.bench, r.end, bars[i + h].date, future[j].ret)
            : null;
        }
    }
    return {
      ...r,
      ...extra,
      before: bars
        .slice(Math.max(0, i - n - 29), i - n + 1)
        .filter((b, k, a) => pos.get(b.date) === t - n - (a.length - 1 - k))
        .map((b) => b.close),
      fallbackDates: bars
        .slice(i - n + 1, i + 1)
        .filter((b) => b.fallback)
        .map((b) => b.date),
      price: c,
      change: c / bars[i - 1].close - 1,
      bars: bars.slice(i - n + 1, i + 1).map((b) => [b.open, b.high, b.low, b.close, b.volume]),
      future,
      after:
        q.where === "history"
          ? bars
              .slice(i + 1, i + 21)
              .filter((b, k) => pos.get(b.date) === t + k + 1)
              .map((b) => b.close)
          : [],
    };
  });
  return {
    ...(q.proOptions && q.where === "history" ? analogStats(result.length ? cards : []) : {}),
    pending,
    covered,
    asOf,
    sourceEnd,
    version,
    priceBasis: "ADJUSTED_CUMULATIVE",
    template: ref.x,
    scanned,
    windows,
    skipped: miss + (q.scope ? symbols.filter((s) => !stocks.has(s)).length : index.total - stocks.size),
    total: result.length,
    near: !result.length,
    rows: cards,
    all: result.map((r) => [r.symbol, r.score]),
  };
}
