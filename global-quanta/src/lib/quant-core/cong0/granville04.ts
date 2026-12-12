// @gq/quant-core · Cổng 0 v0.4 — Granville v0.4 loại trừ lẫn nhau + sự kiện sau COOLDOWN (mục 6).
// Bản dịch 1–1 của granville_v04_tham_chieu.py (bảng công bố). Biến thể đặt CẠNH mtf/signals.ts, không sửa hàm cũ (Q-14):
// Granville v0.4 là chuẩn chính cho TC-1; Granville của mtf chỉ để so sánh.
import type { Cong0Config } from "./config";
import { ALL_SIGNALS, BUY_SIGNALS, SELL_SIGNALS, type FrameSeries, type Signal } from "./types";

export type CondMap = Record<Signal, Record<string, boolean>>;

const ok = (x: number) => Number.isFinite(x);
const gt = (a: number, b: number) => ok(a) && ok(b) && a > b;
const lt = (a: number, b: number) => ok(a) && ok(b) && a < b;

/** Từng điều kiện có tên (khớp cột "Điều kiện thiếu" của VectorKiemThu) cho phiên t ≥ 1. */
export function granvilleConditions(s: FrameSeries, t: number, cfg: Cong0Config): CondMap {
  const C = (i: number) => s.bars[i].close, O = (i: number) => s.bars[i].open, H = (i: number) => s.bars[i].high, L = (i: number) => s.bars[i].low;
  const MA = s.ma, ATR = s.atr, DEV = s.dev, T = s.trend;
  const win = T.slice(Math.max(0, t - cfg.L_TURN), t);
  const dip: number[] = []; for (let j = Math.max(0, t - cfg.DIP_LOOKBACK); j < t; j++) dip.push(j);
  const na: number[] | null = t >= cfg.N_ABOVE ? Array.from({ length: cfg.N_ABOVE }, (_, i) => t - cfg.N_ABOVE + i) : null;
  const tt = T[t];
  return {
    M1: { cat_len: lt(C(t - 1), MA[t - 1]) && gt(C(t), MA[t]), ma_ngang_tang: tt === "NGANG" || tt === "TANG", co_giam_truoc: win.includes("GIAM") },
    M2: { xh_tang: tt === "TANG", khong_giam_truoc: !win.includes("GIAM"), cat_len: !gt(C(t - 1), MA[t - 1]) && gt(C(t), MA[t]), co_dong_duoi_ma: dip.some((j) => lt(C(j), MA[j])) },
    M3: {
      xh_tang: tt === "TANG", n_phien_tren_ma: na !== null && na.every((j) => gt(C(j), MA[j])), dong_tren_ma: gt(C(t), MA[t]), nen_tang: C(t) > O(t),
      thap_cham_ma: ok(MA[t]) && MA[t] - cfg.PEN_MAX * ATR[t] <= L(t) && L(t) <= MA[t] + cfg.TOUCH_TOL * ATR[t],
    },
    M4: { xh_giam_ngang: tt === "GIAM" || tt === "NGANG", lech_lon: ok(DEV[t]) && DEV[t] <= -cfg.DEV_THETA, vuot_dinh_truoc: C(t) > H(t - 1) },
    B1: { cat_xuong: gt(C(t - 1), MA[t - 1]) && lt(C(t), MA[t]), ma_ngang_giam: tt === "NGANG" || tt === "GIAM", co_tang_truoc: win.includes("TANG") },
    B2: { xh_giam: tt === "GIAM", khong_tang_truoc: !win.includes("TANG"), cat_xuong: !lt(C(t - 1), MA[t - 1]) && lt(C(t), MA[t]), co_dong_tren_ma: dip.some((j) => gt(C(j), MA[j])) },
    B3: {
      xh_giam: tt === "GIAM", n_phien_duoi_ma: na !== null && na.every((j) => lt(C(j), MA[j])), dong_duoi_ma: lt(C(t), MA[t]), nen_giam: C(t) < O(t),
      cao_cham_ma: ok(MA[t]) && MA[t] - cfg.TOUCH_TOL * ATR[t] <= H(t) && H(t) <= MA[t] + cfg.PEN_MAX * ATR[t],
    },
    B4: { xh_tang_ngang: tt === "TANG" || tt === "NGANG", lech_lon: ok(DEV[t]) && DEV[t] >= cfg.DEV_THETA, thung_day_truoc: C(t) < L(t - 1) },
  };
}

export interface GranvilleSeries {
  /** Tín hiệu thỏa tại t trước khi áp ưu tiên (trường `thoa` của JSON). */
  thoa: Signal[][];
  buy: (Signal | null)[]; sell: (Signal | null)[];
  /** Nhãn cuối: tín hiệu ưu tiên, "XUNG_DOT" khi mua và bán cùng phiên, null khi không có. */
  label: (Signal | "XUNG_DOT" | null)[];
  /** Sự kiện sau COOLDOWN (chỉ sự kiện vào thống kê TC-1). */
  event: (Signal | null)[];
}

/**
 * Nhãn Granville v0.4 cho cả chuỗi D1. Xét phiên t khi có xu hướng tại t và MA tại t−1.
 * `blocked[t]` = nến kẹt trần / sàn (QA-07): không được làm nến tín hiệu -> không gắn nhãn tại t (mục 8.2, KẸT GIÁ).
 */
export function granville04(s: FrameSeries, cfg: Cong0Config, blocked?: readonly boolean[]): GranvilleSeries {
  const n = s.bars.length;
  const thoa: Signal[][] = Array.from({ length: n }, () => []);
  for (let t = 1; t < n; t++) {
    if (s.trend[t] === null || !ok(s.ma[t - 1])) continue;
    if (blocked?.[t]) continue;
    const c = granvilleConditions(s, t, cfg);
    for (const k of ALL_SIGNALS) if (Object.values(c[k]).every(Boolean)) thoa[t].push(k);
  }
  const buy = thoa.map((x) => BUY_SIGNALS.find((k) => x.includes(k)) ?? null);
  const sell = thoa.map((x) => SELL_SIGNALS.find((k) => x.includes(k)) ?? null);
  const label = buy.map((b, t) => (b && sell[t] ? "XUNG_DOT" : (b ?? sell[t]))) as GranvilleSeries["label"];
  const event: (Signal | null)[] = new Array(n).fill(null);
  for (let t = 0; t < n; t++) {
    const l = label[t];
    if (!l || l === "XUNG_DOT") continue;
    const side = l[0] === "M" ? buy : sell;
    let prior = false;
    for (let j = Math.max(0, t - cfg.COOLDOWN); j < t; j++) if (side[j]) { prior = true; break; }
    if (!prior) event[t] = l;
  }
  return { thoa, buy, sell, label, event };
}

export const isBuy = (s: Signal | null | undefined): boolean => !!s && s[0] === "M";
