// T-047 L0 / T-051: sự kiện Pring cho sổ PRL-v1 — hàm THUẦN, point-in-time (chỉ nến ≤ ngày ghi).
//   * Quét KHÔNG giới hạn 3 mô hình (scanPatterns maxOut: Infinity) -> FAILED không bị cắt; đầu ra tab Pring không đổi (mặc định 3).
//   * Sự kiện: CONFIRMED (bull/bear) và FAILED, ghi ở lần ĐẦU thấy (tDetect) theo khoá `${symbol}|${key}|${kind}` (tập `seen`).
//   * Hình học đóng băng (mốc, mức, failLevel, T1, chiều cao) + vector đặc trưng point-in-time.
//   * 10 giả dược chọn ngay tại tDetect: cùng ngày, cùng sàn, cùng bậc ba RS / r20 / GTGD20, không có sự kiện Pring trong [t−20, t]
//     (theo sổ của chính nó; KHÔNG dùng ±20 — nửa sau t là nhìn trước). Thiếu thì nới lần lượt: sàn -> GTGD -> r20 (ghi `match`).
//   * Vector tập đủ điều kiện (11 số/mã) để sau này tính đặc trưng mới (ngành, khối ngoại) mà không cần dữ liệu lịch sử.
import { createHash } from "node:crypto";
import { preparePattern, scanPatterns, PATTERN_ENGINE } from "./index.js";
import { eligibility, groupOf } from "./validate.js";
import { rsRatings, rsRawScore } from "../sepa/indicators.js";

export const LEDGER2_ENGINE = "pring-ledger/PRL-v1";
export const PLACEBOS = 10;
export const SEEN_WINDOW_BARS = 5; // sự kiện có ngày ≤ 5 phiên trước nhưng mới thấy hôm nay vẫn ghi (tDetect = hôm nay)
export const UNIVERSE_FIELDS = Object.freeze(["close", "r1", "r5", "r20", "r60", "v20bn", "atrPct", "aboveMa50", "rs", "dist52", "exch"]);
const EXCH = { HOSE: 1, HNX: 2, UPCOM: 3 };

const r4 = (x) => (Number.isFinite(x) ? Math.round(x * 1e4) / 1e4 : null);
const ret = (C, t, k) => (t >= k && C[t - k] > 0 ? C[t] / C[t - k] - 1 : null);
const tercile = (v, cuts) => (v == null || !cuts ? null : v <= cuts[0] ? 0 : v <= cuts[1] ? 1 : 2);
function cutsOf(vals) {
  const a = vals.filter(Number.isFinite).sort((x, y) => x - y);
  if (a.length < 3) return null;
  return [a[Math.floor(a.length / 3)], a[Math.floor((2 * a.length) / 3)]];
}
const h8 = (s) => createHash("sha256").update(s).digest("hex").slice(0, 16);

/** Đặc trưng một mã tại phiên cuối (null khi chưa đủ nến / không đạt eligibility). */
export function symbolFeatures(bars) {
  const n = bars.length;
  if (n < 260) return null;
  const elig = eligibility(bars), t = n - 1;
  if (!elig[t]) return null;
  const C = bars.map((b) => b.close);
  let v20 = 0, ma50 = 0, atr = 0, hi = 0;
  for (let i = t - 19; i <= t; i++) v20 += Number(bars[i].value) > 0 ? Number(bars[i].value) : bars[i].close * bars[i].volume;
  for (let i = t - 49; i <= t; i++) ma50 += C[i];
  for (let i = t - 13; i <= t; i++) atr += Math.max(bars[i].high, C[i - 1]) - Math.min(bars[i].low, C[i - 1]);
  for (let i = Math.max(0, t - 251); i <= t; i++) hi = Math.max(hi, bars[i].high);
  return {
    close: C[t], r1: ret(C, t, 1), r5: ret(C, t, 5), r20: ret(C, t, 20), r60: ret(C, t, 60),
    v20bn: v20 / 20 / 1e9, atrPct: atr / 14 / C[t], aboveMa50: C[t] > ma50 / 50 ? 1 : 0, dist52: hi > 0 ? C[t] / hi - 1 : null,
    rsRaw: rsRawScore(C, t),
  };
}

/** Sự kiện mới tại phiên cuối của một mã (CONFIRMED + FAILED), bỏ những khoá đã có trong `seen`. */
export function detectSymbolEvents(symbol, bars, seen) {
  const S = preparePattern(bars), t = S.n - 1, date = S.date[t];
  if (t < 60) return [];
  const out = [];
  for (const p of scanPatterns(S, t, { maxOut: Infinity })) {
    const group = groupOf(p.family);
    if (!group) continue;
    const base = `${p.type}|${p.startDate}|${p.endDate}|${p.dir}`;
    const confirmDate = p.breakout?.confirmDate ?? null, failDate = p.failure?.date ?? null;
    const recent = (d) => d && S.date.lastIndexOf(d) >= t - SEEN_WINDOW_BARS;
    const geom = {
      type: p.type, label: p.label, family: p.family, group, dir: p.dir, score: p.score, startDate: p.startDate, endDate: p.endDate,
      heightPct: r4(p.heightPct), level: r4(p.levelAtBreakout), opposite: r4(p.opposite), invalidation: r4(p.invalidation),
      breakoutDate: p.breakout?.date ?? null, confirmDate, failLevel: r4(p.failLevel), target1: r4(p.targets?.[0]), withTrend: p.context?.withTrend ?? null,
    };
    if (confirmDate && recent(confirmDate) && !seen.has(`${symbol}|${base}|CONFIRMED`)) out.push({ symbol, kind: "CONFIRMED", key: base, eventDate: confirmDate, tDetect: date, ...geom });
    if (p.state === "FAILED" && recent(failDate) && !seen.has(`${symbol}|${base}|FAILED`)) {
      out.push({ symbol, kind: "FAILED", key: base, eventDate: failDate, tDetect: date, failReason: p.failure?.reason ?? null, afterConfirm: Boolean(confirmDate), ...geom });
    }
  }
  return out;
}

/**
 * Tài liệu một ngày của sổ PRL-v1.
 * @param input.date      ngày dữ liệu (phiên cuối của mọi chuỗi)
 * @param input.universe  [{ ticker, exchange }]
 * @param input.series    Map(symbol -> bars đã điều chỉnh ≤ date)
 * @param input.seen      Set khoá đã ghi (`${symbol}|${key}|${kind}`)
 * @param input.recent    Map(symbol -> [{ kind, dir, tDetect, eventDate }]) sự kiện của sổ trong ~30 phiên trước (cho bẫy giảm, loại giả dược)
 * @param input.calendar  ngày giao dịch tăng dần (đến date)
 * @param input.marketUp  hàm (date) -> boolean|null (marketContextM)
 * @param input.breadth   { chg10, br } của ngày (pring/breadth.js)
 */
export function buildLedgerDay({ date, universe, series, seen = new Set(), recent = new Map(), calendar = [], marketUp = () => null, breadth = null }) {
  const feats = new Map(), raws = {};
  for (const u of universe) {
    const bars = series.get(u.ticker);
    if (!bars?.length || bars.at(-1).date !== date) continue;
    const f = symbolFeatures(bars);
    if (!f) continue;
    feats.set(u.ticker, { ...f, exch: EXCH[u.exchange] ?? 0 });
    raws[u.ticker] = f.rsRaw;
  }
  const rs = rsRatings(raws);
  for (const [s, f] of feats) f.rs = rs[s] ?? null;
  const cut = { rs: cutsOf([...feats.values()].map((f) => f.rs)), r20: cutsOf([...feats.values()].map((f) => f.r20)), v20: cutsOf([...feats.values()].map((f) => f.v20bn)) };
  const ci = calendar.lastIndexOf(date), from20 = ci >= 20 ? calendar[ci - 20] : calendar[0] ?? date;
  const busy = new Set([...recent].filter(([, evs]) => evs.some((e) => e.tDetect >= from20)).map(([s]) => s));

  const events = [];
  for (const [s] of feats) for (const e of detectSymbolEvents(s, series.get(s), seen)) events.push(e);
  for (const e of events) busy.add(e.symbol);
  const lagOf = (sym) => {
    const bears = (recent.get(sym) ?? []).filter((x) => x.kind === "CONFIRMED" && x.dir === "bear" && x.tDetect >= from20);
    const last = bears.map((x) => x.tDetect).sort().at(-1);
    return last ? ci - calendar.lastIndexOf(last) : null;
  };
  const pool = [...feats].filter(([s]) => !busy.has(s));
  for (const e of events) {
    const f = feats.get(e.symbol);
    const lag = lagOf(e.symbol);
    e.features = {
      rs: f.rs, r5: r4(f.r5), r20: r4(f.r20), r60: r4(f.r60), v20bn: r4(f.v20bn), atrPct: r4(f.atrPct), aboveMa50: f.aboveMa50, dist52: r4(f.dist52),
      marketUp: marketUp(date), breadthChg10: breadth?.chg10 ?? null, bearLag: lag, bearTrap: lag != null && lag >= 1 && lag <= 20, bearTrapFast: lag != null && lag >= 1 && lag <= 5,
      exch: f.exch,
    };
    const want = { exch: f.exch, rs: tercile(f.rs, cut.rs), r20: tercile(f.r20, cut.r20), v20: tercile(f.v20bn, cut.v20) };
    const levels = [["exch", "rs", "r20", "v20"], ["rs", "r20", "v20"], ["rs", "r20"], ["rs"]];
    let picked = [], match = null;
    for (const keys of levels) {
      const ok = pool.filter(([, g]) => keys.every((k) => (k === "exch" ? g.exch === want.exch : tercile(k === "v20" ? g.v20bn : g[k], cut[k]) === want[k])));
      if (ok.length >= PLACEBOS) { picked = ok; match = keys.join("+"); break; }
      if (keys.length === 1) { picked = ok; match = `${keys.join("+")} (thiếu)`; }
    }
    e.placebos = picked.map(([s]) => s).sort((a, b) => h8(`${e.symbol}|${e.key}|${e.kind}|${a}`).localeCompare(h8(`${e.symbol}|${e.key}|${e.kind}|${b}`))).slice(0, PLACEBOS);
    e.placeboMatch = match;
  }
  const uni = {};
  for (const [s, f] of feats) uni[s] = UNIVERSE_FIELDS.map((k) => (k === "close" ? Math.round(f.close) : k === "exch" || k === "aboveMa50" || k === "rs" ? f[k] : r4(f[k])));
  return {
    engine: LEDGER2_ENGINE, patternEngine: PATTERN_ENGINE, date, label: "Mô tả, chưa kiểm định",
    market: { marketUp: marketUp(date), breadthChg10: breadth?.chg10 ?? null, breadth: breadth?.br ?? null },
    eligible: feats.size, events, universeFields: UNIVERSE_FIELDS, universe: uni,
  };
}
