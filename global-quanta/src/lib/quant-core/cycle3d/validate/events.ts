// @gq/quant-core · cycle3d v1.3 · kiểm định — sự kiện và kết cục của một mã (đặc tả mục 7.3). Thuần: không đọc tệp, không ngẫu nhiên ngoài hạt giống.
import type { Cong0Analysis } from "../../cong0/analyze";
import { CAU_HINH_V04, type Cong0Config } from "../../cong0/config";
import { indexReturn, simulateTrade } from "../../cong0/gate1/execution";
import { placeboMean } from "../../cong0/gate1/placebo";
import { isPositiveSuit } from "../../cong0/suit";
import type { Cong0Bar } from "../../cong0/types";
import { atr as atrOf, aggregate } from "../../mtf3/series";
import { STRUCT, swings3 } from "../../mtf3/structure";
import type { ConsRow } from "./panel";

export type Variant = "a" | "b";
export const COOLDOWN_W = 4;
export const COSTS = { primary: 0.0035, secondary: 0.006 } as const;

/** Một sự kiện đã chấm: lợi suất vượt sau phí so với VN-Index, giả dược cùng mã cùng năm, value = vượt − giả dược. */
export interface EvObs {
  ma: string; date: string; t: number; wi: number; kind: string;
  excess: number; placebo: number | null; value: number;
  excess2: number | null; value2: number | null;   // ở phí phụ 0,6%
  adv: number | null;                               // GTGD TB 20 phiên tại t (VND)
  entry: number; exit: number;                      // chỉ số phiên vào / ra của lệnh gốc
}

export interface SymbolCtx {
  ma: string; bars: Cong0Bar[]; c0: Cong0Analysis; dates: string[]; idx: Map<string, Cong0Bar>;
  cfg: Cong0Config; draws: number; seed: number;
  valueAt(j: number, cost?: number): number | null;
  trade(j: number, cost?: number): { entry: number; exit: number; net: number; ir: number } | null;
  adv20(t: number): number | null;
}

export function symbolCtx(ma: string, c0: Cong0Analysis, idx: Map<string, Cong0Bar>, o: { cfg?: Cong0Config; draws?: number; seed?: number } = {}): SymbolCtx {
  const cfg = o.cfg ?? CAU_HINH_V04, bars = c0.bars, dates = bars.map((b) => b.date.slice(0, 10));
  const cache = new Map<string, { entry: number; exit: number; net: number; ir: number } | null>();
  const trade = (j: number, cost: number = COSTS.primary) => {
    const key = `${j}|${cost}`;
    if (cache.has(key)) return cache.get(key)!;
    const r = simulateTrade(bars, c0.limits, j, cfg, cost);
    let v: { entry: number; exit: number; net: number; ir: number } | null = null;
    if (r.ok) { const ir = indexReturn(idx, dates[r.trade.entry], dates[r.trade.exit]); if (ir !== null) v = { entry: r.trade.entry, exit: r.trade.exit, net: r.trade.net, ir }; }
    cache.set(key, v);
    return v;
  };
  const val = new Array<number>(bars.length + 1).fill(0);
  for (let i = 0; i < bars.length; i++) val[i + 1] = val[i] + (bars[i].closeNominal ?? bars[i].close) * bars[i].volume;
  return {
    ma, bars, c0, dates, idx, cfg, draws: o.draws ?? 1000, seed: o.seed ?? 20261212,
    trade, valueAt: (j, cost) => { const x = trade(j, cost); return x ? x.net - x.ir : null; },
    adv20: (t) => (t >= 19 ? (val[t + 1] - val[t - 19]) / 20 : null),
  };
}

/** Chấm một sự kiện tại phiên t (vào t + 1). null nếu không mô phỏng được (thiếu phiên, kẹt trần, thiếu chỉ số). */
export function scoreAt(ctx: SymbolCtx, t: number, kind: string, wi: number): EvObs | null {
  const base = ctx.trade(t, COSTS.primary);
  if (!base) return null;
  const pl = placeboMean(t, ctx.dates, (j) => ctx.valueAt(j, COSTS.primary), { draws: ctx.draws, seed: ctx.seed });
  const ex = base.net - base.ir;
  const t2 = ctx.trade(t, COSTS.secondary);
  const pl2 = t2 ? placeboMean(t, ctx.dates, (j) => ctx.valueAt(j, COSTS.secondary), { draws: ctx.draws, seed: ctx.seed }) : null;
  return { ma: ctx.ma, date: ctx.dates[t], t, wi, kind, excess: ex, placebo: pl, value: pl === null ? NaN : ex - pl,
    excess2: t2 ? t2.net - t2.ir : null, value2: t2 && pl2 !== null ? t2.net - t2.ir - pl2 : null, adv: ctx.adv20(t), entry: base.entry, exit: base.exit };
}

const isUp = (r: ConsRow, v: Variant) => (v === "a" ? r.e.label.startsWith("DONG_THUAN") && r.e.majority === "TANG" : r.e.huong === "TANG");
const isDown = (r: ConsRow, v: Variant) => (v === "a" ? r.e.label.startsWith("DONG_THUAN") && r.e.majority === "GIAM" : r.e.huong === "GIAM");

/**
 * Lần đầu đồng thuận: tuần thỏa trong khi tuần liền trước (hàng trước của bảng) không thỏa; sau mỗi sự kiện, cùng mã không tính sự kiện mới
 * trong COOLDOWN_W tuần. Trả chỉ số hàng của bảng.
 */
export function firstConsensus(rows: readonly ConsRow[], dir: "TANG" | "GIAM", v: Variant, range: { from: string; to: string | null }): number[] {
  const ok = (r: ConsRow) => (dir === "TANG" ? isUp(r, v) : isDown(r, v));
  const out: number[] = [];
  let lastWi = -Infinity;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (!ok(r) || (i > 0 && ok(rows[i - 1]) && rows[i - 1].wi === r.wi - 1)) continue;
    if (r.wi - lastWi <= COOLDOWN_W) continue;
    lastWi = r.wi;
    if (r.date < range.from || (range.to && r.date > range.to)) continue;
    out.push(i);
  }
  return out;
}

/** Hàng bảng có hiệu lực tại phiên D1 t: hàng cuối có r.t ≤ t (đồng thuận của tuần đã đóng gần nhất). */
export function rowAt(rows: readonly ConsRow[], t: number): ConsRow | null {
  let lo = 0, hi = rows.length - 1, ans = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (rows[m].t <= t) { ans = m; lo = m + 1; } else hi = m - 1; }
  return ans >= 0 ? rows[ans] : null;
}

/** Sự kiện mua của Cổng 0 (H-ENS-2): Granville sau COOLDOWN, mức phù hợp dương, đủ thanh khoản — như TC-1 của Cổng 0. */
export function cong0BuyEvents(c0: Cong0Analysis, range: { from: string; to: string | null }): number[] {
  const out: number[] = [];
  c0.granville.event.forEach((e, t) => {
    if (!e || e[0] !== "M" || c0.lowLiq[t] || !isPositiveSuit((c0.suit[t]?.goc ?? null) as never)) return;
    const d = c0.bars[t].date.slice(0, 10);
    if (d < range.from || (range.to && d > range.to)) return;
    out.push(t);
  });
  return out;
}

/** Đáy swing L lớn khung W (swings3, kMajor 3,5 ATR) trên chuỗi tuần của mã: chỉ số tuần. Xác nhận về sau là chấp nhận được (chấm kết cục). */
export function majorWeeklyLows(daily: Cong0Bar[]): { weeks: number; lows: number[] } {
  const wk = aggregate(daily, "W");
  const sw = swings3(wk, atrOf(wk, 14), STRUCT.kMajor);
  return { weeks: wk.length, lows: sw.filter((s) => s.kind === "L").map((s) => s.index) };
}
