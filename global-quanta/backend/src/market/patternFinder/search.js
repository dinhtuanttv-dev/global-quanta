import {
  FAN_MIN,
  FAN_DAYS,
  baseBeat,
  baseUnits,
  beatStats,
  dailyVol,
  excessReturns,
  fanFor,
  fanUnits,
  microFlags,
  scaledPath,
} from "./outcomes.js";
import { computeRsRating } from "../scanner/formulas.js";
import { coilingRadar } from "./coilingRadar.js";
import { scales, volumeWindow, logVolumes, volumeCurve, profiles } from "./analogPro.js";
import { listing } from "./listing.js";
import { sessions } from "./sessions.js";
import { validate, prepare, evaluate, indicators, match, templates, version } from "./engine.js";
export function indexMarket({ audit, seriesOf, universe, benchBars, sectorOf, expected, moved }, asOf) {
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
  const calendar = expected ?? sessions(observed, asOf);
  if (calendar.at(-1) !== asOf) throw new Error("Kho chưa đóng phiên đích");
  const globalPos = new Map(calendar.map((d, i) => [d, i])),
    stocks = new Map();
  for (const u of universe) {
    const symbol = u.ticker,
      info = listing(symbol, u.exchange ?? "", calendar, globalPos, asOf, moved),
      pos = info.pos,
      raw = (seriesOf.get(symbol) ?? []).filter((b) => pos.has(b.date) && !b.partial);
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
const refuse = (message) => Object.assign(new Error(message), { statusCode: 422 });
const DEADLINE_MS = 25_000;
/** Cửa sổ khớp tốt nhất của mỗi mã; `age` = [mới nhất, cũ nhất] tính bằng số phiên trước ngày chốt. */
function collect(index, q, ref, volumes, age, deadline) {
  const { stocks, pos: globalPos, calendar, asOf } = index;
  const result = [],
    near = [];
  const covered = [],
    pending = [],
    unsupported = [];
  let scanned = 0,
    windows = 0,
    miss = 0;
  const sizes = scales(q.window, q.proOptions?.multiScale);
  const weight = q.proOptions?.volumeWeight ?? 0,
    volRef = weight ? volumeCurve(volumes) : null;
  const first = Math.max(0, calendar.length - 1 - age[1]),
    last = calendar.length - 1 - age[0];
  const symbols = q.scope ?? Array.from(stocks.keys());
  for (const symbol of symbols) {
    const item = stocks.get(symbol);
    if (!item || symbol === q.symbol) continue;
    if (Date.now() > deadline) throw Object.assign(new Error("Lượt quét quá nặng. Thu hẹp phạm vi, bỏ quét nhiều độ dài hoặc chọn \"Đang hình thành\"."), { statusCode: 503 });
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
        const at = globalPos.get(bars[i].date);
        if (at < first) break;
        if (at > last) continue;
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
      const end = pos.get(asOf);
      const late =
        q.where === "now" &&
        end != null &&
        bars.length >= need &&
        end - pos.get(bars.at(-1).date) === 1 &&
        end - pos.get(bars.at(-need).date) === need &&
        !index.confirmedZero.has(symbol + "@" + asOf);
      // Nến phiên chốt đã có giá mà chưa có khối lượng cũng là dữ liệu về muộn.
      const fresh = bars.at(-1).date === asOf && !Number.isFinite(bars.at(-1).missingVolume ? null : bars.at(-1).volume);
      if (late || (unknown && q.where === "now" && fresh)) pending.push(symbol);
      else if (unknown) unsupported.push(symbol);
    }
    if (best) result.push(best);
    else if (closest) near.push(closest);
  }
  return { result, near, covered, pending, unsupported, scanned, windows, miss, symbols, volumeUsed: !!volRef };
}
/** Bảng RS và giá trị giao dịch TB 20 phiên của cả tập mã, tính một lần cho mỗi bản dữ liệu. RS dùng đúng công thức bộ quét (64 phiên). */
function strength(index) {
  if (index.strength) return index.strength;
  const gain = new Map(),
    out = new Map();
  for (const [symbol, { bars, prices, pos }] of index.stocks) {
    const i = bars.length - 1,
      whole = i >= 64 && bars[i].date === index.asOf && pos.get(bars[i].date) - pos.get(bars[i - 64].date) === 64;
    if (whole) gain.set(symbol, prices[i] / prices[i - 64] - 1);
    const values = bars.slice(-20).map((b) => b.value ?? b.close * b.volume);
    out.set(symbol, {
      value20: values.length === 20 && values.every(Number.isFinite) ? values.reduce((s, x) => s + x, 0) / 20 : null,
      last: prices[i],
    });
  }
  const all = [...gain.values()];
  for (const [symbol, g] of gain) if (all.length >= 50) out.get(symbol).rs = Math.round(computeRsRating(g, all));
  return (index.strength = out);
}
/** Dải 20 phiên chỉ cho mã có mẫu kết thúc ĐÚNG ngày chốt; mẫu tương tự phải kết thúc ít nhất 20 phiên trước đó. */
function buildFan(index, q, ref, volumes, deadline) {
  const pool = collect(index, { ...q, where: "history", symbol: undefined, scope: null, proOptions: { volumeWeight: q.proOptions?.volumeWeight ?? 0 } }, ref, volumes, [FAN_DAYS, 251], deadline);
  const paths = [],
    weeks = new Set();
  for (const hit of pool.result.sort(byScore)) {
    if (paths.length >= 60) break;
    const item = index.stocks.get(hit.symbol),
      path = scaledPath(item, hit.index);
    if (!path) continue;
    paths.push(path);
    weeks.add(Math.floor(index.pos.get(hit.end) / FAN_DAYS));
  }
  index.base ??= baseUnits(index);
  if (paths.length < FAN_MIN || !index.base) return { found: paths.length, of: () => null };
  const own = fanUnits(paths);
  return {
    found: paths.length,
    of(symbol) {
      const item = index.stocks.get(symbol),
        i = item ? item.bars.length - 1 : -1;
      if (i < 0 || item.bars[i].date !== index.asOf) return null;
      const vol = dailyVol(item.prices, i, item.bars, item.pos);
      return vol && fanFor(own, vol, paths.length, weeks.size, index.base);
    },
  };
}
const byScore = (a, b) => b.score - a.score || a.symbol.localeCompare(b.symbol);
export function search(index, query) {
  const q = validate(query),
    { stocks, asOf } = index,
    deadline = Date.now() + DEADLINE_MS;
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
      throw refuse("Kiểm tra lại mã nguồn, ngày và độ dài mẫu (5–512 phiên)");
    volumes = sample.map((b) => (b.missingVolume ? null : b.volume));
    path = sample.map((b) => b.close);
    if (Math.max(...path) / Math.min(...path) < 1.03) throw refuse("Đoạn mẫu gần như đi ngang, chưa đủ biên độ để so sánh");
  }
  const ref = prepare(path);
  const { result, near, covered, pending, unsupported, scanned, windows, miss, symbols, volumeUsed } = collect(
    index,
    q,
    ref,
    volumes,
    q.where === "now" ? [0, 0] : [0, 251],
    deadline,
  );
  const rows = (result.length ? result : near).sort(byScore);
  // Resolve only the chosen windows before reading any subsequent observations.
  const facts = strength(index),
    sourceLive = q.where === "history" && !!q.symbol && sourceEnd === asOf,
    live = result.length && (sourceLive || rows.some((r) => r.end === asOf)),
    fan = q.proOptions && live ? buildFan(index, q, ref, volumes, deadline) : null;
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
    const target = result.length && r.end === asOf ? fan?.of(r.symbol) : null,
      fact = facts.get(r.symbol);
    return {
      ...r,
      ...extra,
      ...(target ? { fan: target } : {}),
      rs: fact.rs ?? null,
      value20: fact.value20,
      last: fact.last,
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
    ...(q.proOptions && q.where === "history"
      ? { ...beatStats(result.length ? cards : []), baseRate: (index.beat ??= baseBeat(index)) }
      : {}),
    ...(fan ? { fanFound: fan.found, fanNeed: FAN_MIN } : {}),
    ...(fan && sourceLive ? { sourceFan: fan.of(q.symbol) } : {}),
    volumeIgnored: (q.proOptions?.volumeWeight ?? 0) > 0 && !volumeUsed,
    pending,
    unsupported,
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
