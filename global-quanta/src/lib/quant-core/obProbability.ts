// @gq/quant-core · OBP-r1 (docs/smc-ob-probability/01_PREREG_OBP-r1.md): kết cục Order Block + xác suất GIỮ vùng theo thời điểm.
// Hàm thuần. KHÔNG dùng status / tests của detectOrderBlocks để gán nhãn (prereg §1). Mọi hằng số dưới đây khoá bởi prereg.

import { computeStructure, type StructureEvent } from "./structure";
import { detectOrderBlocks, type OrderBlockZone } from "./zones";
import type { Bar, Dir } from "./math";

export const OBP_ENGINE = "ob-prob-1.0.0";
export const OBP_TOUCH_WINDOW = 120;   // [t+1, t+120]
export const OBP_RESOLVE_WINDOW = 40;  // [k, k+39]
export const OBP_FOLLOW_UP = OBP_TOUCH_WINDOW + OBP_RESOLVE_WINDOW - 1; // t + 159 ≤ L
export const OBP_PRIOR_WEIGHT = 20;    // α + β
export const OBP_HP = 0.7;
export const OBP_MIN_CELL = 50;
export const OBP_WARMUP = 30;
export const OBP_DISP_ATR = 1.5;
export const OBP_VOLZ = 1;
export const OBP_SPLIT = "2025-07-01";
export const OBP_BOOT_N = 2000;
export const OBP_BOOT_SEED = 20261205;

export type ObOutcomeKind = "HOLD" | "BREAK" | "NO_TOUCH" | "EXPIRED" | "CENSORED";
export interface ObOutcome {
  kind: ObOutcomeKind;
  y: 0 | 1 | null;
  touchIndex: number | null;
  resolvedIndex: number | null;
}

export interface ObZoneLike { dir: Dir; top: number; bottom: number; confirmedIndex: number }

/** Kết cục một OB (prereg §2). CENSORED = dữ liệu chưa đủ dài để biết (cắt cuối chuỗi). */
export function obOutcome(bars: Bar[], atr: number[], z: ObZoneLike): ObOutcome {
  const t = z.confirmedIndex;
  const last = bars.length - 1;
  const bull = z.dir === "bullish";
  let k = -1;
  for (let i = t + 1; i <= Math.min(last, t + OBP_TOUCH_WINDOW); i++) {
    const b = bars[i];
    if (bull ? b.low <= z.top : b.high >= z.bottom) { k = i; break; }
  }
  if (k < 0) {
    return { kind: t + OBP_TOUCH_WINDOW <= last ? "NO_TOUCH" : "CENSORED", y: null, touchIndex: null, resolvedIndex: null };
  }
  const a = atr[k];
  for (let i = k; i <= Math.min(last, k + OBP_RESOLVE_WINDOW - 1); i++) {
    const c = bars[i].close;
    if (bull ? c < z.bottom : c > z.top) return { kind: "BREAK", y: 0, touchIndex: k, resolvedIndex: i };
    if (bull ? c >= z.top + a : c <= z.bottom - a) return { kind: "HOLD", y: 1, touchIndex: k, resolvedIndex: i };
  }
  return { kind: k + OBP_RESOLVE_WINDOW - 1 <= last ? "EXPIRED" : "CENSORED", y: null, touchIndex: k, resolvedIndex: null };
}

export interface ObCell { d: boolean; v: boolean; kind: "BOS" | "CHoCH" }
export const cellKey = (c: ObCell) => `D${+c.d}V${+c.v}${c.kind}`;
export const cellKeyDV = (c: ObCell) => `D${+c.d}V${+c.v}`;
export function obCell(ev: Pick<StructureEvent, "displacementATR" | "volZ" | "kind">): ObCell {
  return { d: ev.displacementATR >= OBP_DISP_ATR, v: ev.volZ != null && ev.volZ >= OBP_VOLZ, kind: ev.kind };
}

export interface ObRecord {
  symbol: string;
  t: number;            // confirmedIndex
  date: string;         // ngày xác nhận
  dir: Dir;
  top: number;
  bottom: number;
  cell: ObCell;
  outcome: ObOutcome;
  resolvedDate: string | null;
  /** t + 159 ≤ L: đủ 120 + 40 nến theo dõi (tập chấm ngoài mẫu, prereg §4). */
  followUpOk: boolean;
}

/** Mọi OB (sau khởi động) của một mã, kèm đặc trưng của sự kiện sinh OB và kết cục. */
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
/** Ngày phiên phải là YYYY-MM-DD, tăng dần (so ngày giữa các mã bằng chuỗi — T-014 #7). */
export function assertSessionDates(bars: Bar[]): void {
  for (let i = 0; i < bars.length; i++) {
    if (!DATE_RE.test(bars[i].date)) throw new Error(`OBP: ngày phiên không hợp lệ "${bars[i].date}" (cần YYYY-MM-DD)`);
    if (i > 0 && !(bars[i].date > bars[i - 1].date)) throw new Error(`OBP: ngày phiên không tăng dần tại ${bars[i].date}`);
  }
}

export function buildObRecords(symbol: string, bars: Bar[]): ObRecord[] {
  if (bars.length <= OBP_WARMUP) return [];
  assertSessionDates(bars);
  const st = computeStructure(bars);
  const zones: OrderBlockZone[] = detectOrderBlocks(bars, st.events, st.atr);
  const last = bars.length - 1;
  const out: ObRecord[] = [];
  for (const z of zones) {
    if (z.confirmedIndex < OBP_WARMUP) continue;
    const ev = st.events.find((e) => e.index === z.createdByIndex && e.dir === z.dir);
    if (!ev) continue;
    const outcome = obOutcome(bars, st.atr, z);
    out.push({
      symbol, t: z.confirmedIndex, date: bars[z.confirmedIndex].date, dir: z.dir, top: z.top, bottom: z.bottom,
      cell: obCell(ev), outcome,
      resolvedDate: outcome.resolvedIndex != null ? bars[outcome.resolvedIndex].date : null,
      followUpOk: z.confirmedIndex + OBP_FOLLOW_UP <= last,
    });
  }
  return out;
}

export interface BaseRates {
  before: string;
  n: number;
  hold: number;
  r0: number | null;
  cells: Record<string, { n: number; hold: number }>;
  dv: Record<string, { n: number; hold: number }>;
}

/** Tỉ lệ nền từ các nhãn có ngày phân định TRƯỚC `before` (prereg §3, sửa theo T-013 #1). */
export function baseRates(records: ObRecord[], before: string): BaseRates {
  const cells: BaseRates["cells"] = {};
  const dv: BaseRates["dv"] = {};
  let n = 0;
  let hold = 0;
  for (const r of records) {
    if (r.outcome.y == null || r.resolvedDate == null || !(r.resolvedDate < before)) continue;
    n++; hold += r.outcome.y;
    const a = (cells[cellKey(r.cell)] ??= { n: 0, hold: 0 });
    a.n++; a.hold += r.outcome.y;
    const b = (dv[cellKeyDV(r.cell)] ??= { n: 0, hold: 0 });
    b.n++; b.hold += r.outcome.y;
  }
  return { before, n, hold, r0: n > 0 ? hold / n : null, cells, dv };
}

export type PriorSource = "CELL" | "DV" | "R0" | "NONE";
/** Nền của ô theo quy tắc gộp: ô ≥ 50 nhãn → gộp K (D×V) ≥ 50 → r₀ → không đủ dữ liệu. */
export function priorRate(rates: BaseRates, cell: ObCell): { r: number | null; source: PriorSource; hold: number; n: number } {
  const c = rates.cells[cellKey(cell)];
  if (c && c.n >= OBP_MIN_CELL) return { r: c.hold / c.n, source: "CELL", hold: c.hold, n: c.n };
  const d = rates.dv[cellKeyDV(cell)];
  if (d && d.n >= OBP_MIN_CELL) return { r: d.hold / d.n, source: "DV", hold: d.hold, n: d.n };
  if (rates.r0 != null) return { r: rates.r0, source: "R0", hold: rates.hold, n: rates.n };
  return { r: null, source: "NONE", hold: 0, n: 0 };
}

export interface ObProbability { p: number | null; g: number; h: number; r: number | null; source: PriorSource; hp: boolean }

/**
 * p = (g + α) / (g + h + α + β), α = 20·r, β = 20·(1 − r).
 * g, h: OB cùng mã đã phân định TRƯỚC phiên xác nhận (resolvedIndex < t). `sameSymbol` phải cùng một chuỗi nến với `rec`.
 */
export function obProbability(rec: ObRecord, sameSymbol: ObRecord[], rates: BaseRates): ObProbability {
  let g = 0;
  let h = 0;
  for (const o of sameSymbol) {
    if (o.symbol !== rec.symbol || o.outcome.y == null || o.outcome.resolvedIndex == null) continue;
    if (o.outcome.resolvedIndex < rec.t) { if (o.outcome.y === 1) g++; else h++; }
  }
  const pr = priorRate(rates, rec.cell);
  if (pr.r == null) return { p: null, g, h, r: null, source: pr.source, hp: false };
  const p = (g + OBP_PRIOR_WEIGHT * pr.r) / (g + h + OBP_PRIOR_WEIGHT);
  // HP so bằng số nguyên (T-014 #2): (g·n + 20·hold) / ((g+h+20)·n) ≥ 7/10
  const hp = 10 * (g * pr.n + OBP_PRIOR_WEIGHT * pr.hold) >= 7 * (g + h + OBP_PRIOR_WEIGHT) * pr.n;
  return { p, g, h, r: pr.r, source: pr.source, hp };
}

/**
 * p dùng cho HIỂN THỊ tại ngày xác nhận (prereg §3, T-014 #1): trước mốc chia, nền = nhãn toàn universe phân định trước ngày xác nhận;
 * từ mốc chia, nền cố định tại mốc chia (đúng như khi chấm).
 */
export function obProbabilityAt(rec: ObRecord, sameSymbol: ObRecord[], universe: ObRecord[], split = OBP_SPLIT): ObProbability {
  return obProbability(rec, sameSymbol, baseRates(universe, rec.date < split ? rec.date : split));
}

// ---------------- Chấm OBP-r1 (prereg §5) ----------------

export interface ScoredOb { symbol: string; p: number; y: 0 | 1; hp: boolean }

/** RNG tất định (mulberry32) cho bootstrap. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const brier = (xs: { p: number; y: number }[]) => xs.reduce((s, x) => s + (x.p - x.y) ** 2, 0) / xs.length;

/** Brier skill so với hằng r₀; null nếu không xác định. */
export function brierSkill(xs: ScoredOb[], r0: number): number | null {
  if (!xs.length) return null;
  const ref = brier(xs.map((x) => ({ p: r0, y: x.y })));
  if (!(ref > 0)) return null;
  return 1 - brier(xs) / ref;
}

/**
 * Hồi quy logistic y ~ a + b·logit(p): Newton–Raphson có giảm bước theo log-likelihood, khởi tạo a = logit(ȳ), b = 0, x chuẩn hoá (T-014 #3).
 * null nếu < 3 điểm, p ∉ (0,1), p hằng, một lớp, phân tách hoàn toàn / tựa hoàn toàn, hoặc không hội tụ.
 */
export function calibrationFit(xs: { p: number; y: number }[]): { a: number; b: number } | null {
  if (xs.length < 3) return null;
  if (xs.some((x) => !(x.p > 0 && x.p < 1))) return null;
  const xr = xs.map((x) => Math.log(x.p / (1 - x.p)));
  const ys: number[] = xs.map((x) => (x.y ? 1 : 0));
  const sy = ys.reduce((s, y) => s + y, 0);
  if (sy === 0 || sy === ys.length) return null;
  let min1 = Infinity, max1 = -Infinity, min0 = Infinity, max0 = -Infinity;
  xr.forEach((x, i) => { if (ys[i]) { min1 = Math.min(min1, x); max1 = Math.max(max1, x); } else { min0 = Math.min(min0, x); max0 = Math.max(max0, x); } });
  if (max0 <= min1 || max1 <= min0) return null; // phân tách (tựa) hoàn toàn trên 1 biến
  const mu = xr.reduce((s, x) => s + x, 0) / xr.length;
  const sd = Math.sqrt(xr.reduce((s, x) => s + (x - mu) ** 2, 0) / xr.length);
  if (!(sd > 1e-12)) return null;
  const xv = xr.map((x) => (x - mu) / sd);
  const ll = (a: number, b: number) => {
    let s = 0;
    for (let i = 0; i < xv.length; i++) { const e = a + b * xv[i]; s += ys[i] * e - (e > 0 ? e + Math.log1p(Math.exp(-e)) : Math.log1p(Math.exp(e))); }
    return s;
  };
  const ybar = sy / ys.length;
  let a = Math.log(ybar / (1 - ybar));
  let b = 0;
  let cur = ll(a, b);
  for (let it = 0; it < 200; it++) {
    let g0 = 0, g1 = 0, h00 = 0, h01 = 0, h11 = 0;
    for (let i = 0; i < xv.length; i++) {
      const m = 1 / (1 + Math.exp(-(a + b * xv[i])));
      const w = m * (1 - m);
      g0 += ys[i] - m; g1 += (ys[i] - m) * xv[i];
      h00 += w; h01 += w * xv[i]; h11 += w * xv[i] * xv[i];
    }
    const det = h00 * h11 - h01 * h01;
    if (!(det > 1e-300)) return null;
    const da = (h11 * g0 - h01 * g1) / det;
    const db = (h00 * g1 - h01 * g0) / det;
    let step = 1;
    let next = ll(a + da, b + db);
    while (!(next >= cur) && step > 1e-8) { step /= 2; next = ll(a + step * da, b + step * db); }
    if (!(next >= cur)) return null;
    a += step * da; b += step * db; cur = next;
    if (Math.abs(step * da) < 1e-12 && Math.abs(step * db) < 1e-12) {
      // về thang logit(p) gốc: a + b·(x − mu)/sd
      const B = b / sd;
      return { a: a - B * mu, b: B };
    }
  }
  return null;
}

/** Cận dưới / trên khoảng 95% của Brier skill, bootstrap theo mã (rút mã có hoàn lại, giữ nguyên p và r₀). */
export function bootstrapSkill(xs: ScoredOb[], r0: number, n = OBP_BOOT_N, seed = OBP_BOOT_SEED): { lo: number; hi: number; undefinedDraws: number } | null {
  const bySym = new Map<string, ScoredOb[]>();
  for (const x of xs) { const arr = bySym.get(x.symbol); if (arr) arr.push(x); else bySym.set(x.symbol, [x]); }
  const syms = [...bySym.keys()].sort();
  if (!syms.length) return null;
  const rnd = mulberry32(seed);
  const vals: number[] = [];
  let undefinedDraws = 0;
  for (let i = 0; i < n; i++) {
    const sample: ScoredOb[] = [];
    for (let j = 0; j < syms.length; j++) sample.push(...bySym.get(syms[Math.floor(rnd() * syms.length)])!);
    const s = brierSkill(sample, r0);
    if (s == null) undefinedDraws++; else vals.push(s);
  }
  if (!vals.length) return null;
  vals.sort((a, b) => a - b);
  // Phân vị theo hạng (nghịch đảo hàm phân phối thực nghiệm): phần tử thứ ⌈f·n⌉ — với 2.000 lượt là thứ 50 và 1.950 (khoá ở prereg §5).
  const q = (f: number) => vals[Math.min(vals.length - 1, Math.max(0, Math.ceil(f * vals.length) - 1))];
  return { lo: q(0.025), hi: q(0.975), undefinedDraws };
}

export interface ObpVerdict {
  engine: string;
  split: string;
  r0: number | null;
  n: number;
  unscored: number;
  holdRate: number | null;
  skill: number | null;
  skillCi: { lo: number; hi: number; undefinedDraws: number } | null;
  calib: { a: number; b: number } | null;
  hpN: number;
  hpHoldRate: number | null;
  criteria: { a: boolean; b: boolean; c: boolean; d: boolean };
  pass: boolean;
}

/**
 * Chấm OBP-r1. `bySymbol`: toàn bộ OB của từng mã (đã buildObRecords). Tập nền = nhãn phân định trước `split`;
 * tập chấm = OB xác nhận từ `split`, followUpOk, có nhãn.
 */
export function scoreObp(bySymbol: Map<string, ObRecord[]>, split = OBP_SPLIT): ObpVerdict {
  const all = [...bySymbol.values()].flat();
  const rates = baseRates(all, split);
  const scored: ScoredOb[] = [];
  let n = 0;
  let nHold = 0;
  let unscored = 0; // có nhãn nhưng không có nền → không có p (T-014 #6)
  for (const [, recs] of bySymbol) {
    for (const rec of recs) {
      if (rec.date < split || !rec.followUpOk || rec.outcome.y == null) continue;
      n++; nHold += rec.outcome.y;
      const pr = obProbability(rec, recs, rates);
      if (pr.p == null) { unscored++; continue; }
      scored.push({ symbol: rec.symbol, p: pr.p, y: rec.outcome.y, hp: pr.hp });
    }
  }
  const r0 = rates.r0;
  const complete = unscored === 0 && n > 0;
  const holdRate = n ? nHold / n : null;
  const skill = complete && r0 != null ? brierSkill(scored, r0) : null;
  const skillCi = complete && r0 != null ? bootstrapSkill(scored, r0) : null;
  const calib = complete ? calibrationFit(scored) : null;
  const hp = scored.filter((x) => x.hp);
  const hpHold = hp.reduce((s, x) => s + x.y, 0);
  const hpHoldRate = hp.length ? hpHold / hp.length : null;
  const criteria = {
    a: n >= 300,
    b: skill != null && skill > 0 && skillCi != null && skillCi.undefinedDraws === 0 && skillCi.lo > 0,
    c: calib != null && calib.b >= 0.7 && calib.b <= 1.3,
    // hpHold/hpN ≥ nHold/n + 8/100, so bằng số nguyên (T-014 #2)
    d: complete && hp.length >= 100 && 100 * hpHold * n >= (100 * nHold + 8 * n) * hp.length,
  };
  return {
    engine: OBP_ENGINE, split, r0, n, unscored, holdRate, skill, skillCi, calib, hpN: hp.length, hpHoldRate, criteria,
    pass: criteria.a && criteria.b && criteria.c && criteria.d,
  };
}
