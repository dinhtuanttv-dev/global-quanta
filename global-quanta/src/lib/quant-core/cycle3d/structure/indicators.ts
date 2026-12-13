// @gq/quant-core · Chu kỳ 3D v1.2 — từ điển công thức (mục "Từ điển công thức chuẩn" của đặc tả). Một chỉ báo tính khác công thức là lỗi.
import type { Bar } from "../../math";
import type { Cycle3dParams } from "./params";
import type { DailySeries, WeekRow } from "./types";
import { atr, daysBetween, ema, finite, rankPct, rollingMax, rollingMin, sma, weeklyBars } from "./series";

/** Điểm sắp xếp MA: 10 cặp trong MA10 (EMA), MA20, MA50, MA100, MA200 (SMA); cặp ngắn > dài +1, ngược lại −1, chia 10. */
export function alignmentSeries(mas: number[][]): number[] {
  const n = mas[0].length, out = new Array<number>(n).fill(NaN);
  for (let t = 0; t < n; t++) {
    let s = 0, ok = true;
    for (let a = 0; a < mas.length && ok; a++) for (let b = a + 1; b < mas.length; b++) {
      const x = mas[a][t], y = mas[b][t];
      if (!finite(x, y)) { ok = false; break; }
      s += x > y ? 1 : x < y ? -1 : 0;
    }
    if (ok) out[t] = s / 10;
  }
  return out;
}

/** Số điều kiện GIÁ của Trend Template đạt (v1.2 dùng 7 điều kiện giá; điều kiện RS rating thay bằng RS > 0 ở quy tắc 2B). */
export function trendTemplateCount(c: number, ma50: number, ma150: number, ma200: number, ma200Prev: number, hi52: number, lo52: number): number {
  if (!finite(c, ma50, ma150, ma200, ma200Prev, hi52, lo52)) return NaN;
  return [c > ma150 && c > ma200, ma150 > ma200, ma200 > ma200Prev, ma50 > ma150 && ma50 > ma200, c > ma50, c >= 1.3 * lo52, c >= 0.75 * hi52]
    .filter(Boolean).length;
}

/** Chuỗi chỉ báo theo ngày: alignment, P, Y, ATR14, VR, H52/L52, Trend Template. */
export function dailySeries(bars: Bar[], p: Cycle3dParams): DailySeries {
  const c = bars.map((b) => b.close), v = bars.map((b) => b.volume);
  const ema10 = ema(c, 10), sma20 = sma(c, 20), sma50 = sma(c, 50), sma100 = sma(c, 100), sma150 = sma(c, 150), sma200 = sma(c, 200);
  const atr14 = atr(bars, 14), volMa50 = sma(v, 50);
  const vr = v.map((x, i) => (volMa50[i] > 0 ? x / volMa50[i] : NaN));
  const alignment = alignmentSeries([ema10, sma20, sma50, sma100, sma200]);
  // P = 2·rank₇₅₆(C/SMA150 − 1) − 1, cửa sổ gồm giá trị hiện tại, tối thiểu 200 phiên
  const ext = c.map((x, i) => (sma150[i] > 0 ? x / sma150[i] - 1 : NaN));
  const pp = rankPct(ext, p.rankWindow, p.rankMin);
  const y = alignment.map((a, i) => (finite(a, pp[i]) ? 0.5 * a + 0.5 * pp[i] : NaN));
  const hi52 = rollingMax(bars.map((b) => b.high), 252, 200), lo52 = rollingMin(bars.map((b) => b.low), 252, 200);
  const tt = c.map((x, i) => trendTemplateCount(x, sma50[i], sma150[i], sma200[i], i >= 20 ? sma200[i - 20] : NaN, hi52[i], lo52[i]));
  return { ema10, sma20, sma50, sma100, sma150, sma200, atr14, volMa50, vr, alignment, p: pp, y, hi52, lo52, tt };
}

/** Giá đóng cửa chỉ số tại ngày `date` hoặc phiên gần nhất trước đó (tìm tiến, hai con trỏ). */
function alignIndexCloses(dates: string[], index: Bar[]): number[] {
  const out = new Array<number>(dates.length).fill(NaN);
  let j = -1;
  for (let i = 0; i < dates.length; i++) {
    while (j + 1 < index.length && index[j + 1].date.slice(0, 10) <= dates[i].slice(0, 10)) j++;
    if (j >= 0 && index[j].close > 0) out[i] = index[j].close;
  }
  return out;
}

/** V±_n: (KL tuần tăng − KL tuần giảm) / tổng KL trong n tuần, ∈ [−1, 1]. Tuần đứng giá không tính vào tử số. */
export function signedVolume(bars: Bar[], t: number, n: number): number {
  if (t - n < 0) return NaN;
  let up = 0, dn = 0, tot = 0;
  for (let k = t - n + 1; k <= t; k++) {
    const d = bars[k].close - bars[k - 1].close, vol = bars[k].volume;
    tot += vol;
    if (d > 0) up += vol; else if (d < 0) dn += vol;
  }
  return tot > 0 ? (up - dn) / tot : NaN;
}

/**
 * Z_n = ⅓[tanh(ΔC_n / (1,5·√(n/6)·ATR14w)) + tanh(ΔRS_n / (8·√(n/6))) + V±_n] trên nến tuần.
 * Không có RS (thiếu chỉ số so sánh) => trung bình của hai thành phần còn lại.
 */
export function zComponent(wb: Bar[], atr14w: number[], rs: number[], t: number, n: number, p: Cycle3dParams): number {
  if (t - n < 0) return NaN;
  const k = Math.sqrt(n / 6);
  const a = atr14w[t];
  if (!(a > 0)) return NaN;
  const price = Math.tanh((wb[t].close - wb[t - n].close) / (p.zAtrK * k * a));
  const vpm = signedVolume(wb, t, n);
  if (!finite(price, vpm)) return NaN;
  if (finite(rs[t], rs[t - n])) return (price + Math.tanh((rs[t] - rs[t - n]) / (p.zRsK * k)) + vpm) / 3;
  return (price + vpm) / 2;
}

/** Khung tuần đầy đủ: gộp nến, MA tuần, ATR tuần, S30, RS Mansfield, VR, Y (lấy ở phiên cuối tuần), Z6, Z13, Z1.2. */
export function buildWeeks(bars: Bar[], daily: DailySeries, p: Cycle3dParams, index?: Bar[], asOf?: string): WeekRow[] {
  const { bars: wb, lastDay, nDays } = weeklyBars(bars);
  const wc = wb.map((b) => b.close), wv = wb.map((b) => b.volume);
  const ma10w = sma(wc, 10), ma30w = sma(wc, 30), ma40w = sma(wc, 40), atr14w = atr(wb, 14), volMa10w = sma(wv, 10);
  // RS Mansfield tuần: R = giá mã / chỉ số tại phiên cuối tuần; RS = (R / TB 52 tuần của R − 1) × 100
  let rs = new Array<number>(wb.length).fill(NaN);
  if (index && index.length) {
    const ix = alignIndexCloses(wb.map((b) => b.date), index);
    const ratio = wc.map((x, i) => (ix[i] > 0 ? x / ix[i] : NaN));
    const rAvg = sma(ratio, p.rsWeeks);
    rs = ratio.map((r, i) => (finite(r, rAvg[i]) && rAvg[i] > 0 ? (r / rAvg[i] - 1) * 100 : NaN));
  }
  const s30 = ma30w.map((m, i) => (i >= 4 && finite(m, ma30w[i - 4]) && atr14w[i] > 0 ? (m - ma30w[i - 4]) / atr14w[i] : NaN));
  const lastDate = bars.length ? bars[bars.length - 1].date : "";
  return wb.map((b, i) => {
    const d = lastDay[i], first = d - nDays[i] + 1;
    let vrMaxDay = NaN, vrMaxDayRet = NaN;
    for (let j = first; j <= d; j++) {
      const vr = daily.vr[j];
      if (Number.isFinite(vr) && !(vr <= vrMaxDay)) { vrMaxDay = vr; vrMaxDayRet = j > 0 ? bars[j].close / bars[j - 1].close - 1 : NaN; }
    }
    // tuần cuối "đã đóng" nếu asOf đã sang tuần sau hoặc phiên cuối là thứ Sáu
    const isLast = i === wb.length - 1;
    const dow = new Date(b.date.slice(0, 10) + "T00:00:00Z").getUTCDay();
    const closed = !isLast || dow === 5 || (asOf ? daysBetween(lastDate.slice(0, 10), asOf.slice(0, 10)) >= 3 : false);
    const z6 = zComponent(wb, atr14w, rs, i, p.zShort, p), z13 = zComponent(wb, atr14w, rs, i, p.zLong, p);
    return {
      i, date: b.date, closed, dayIndex: d, nDays: nDays[i],
      open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume,
      ma10w: ma10w[i], ma30w: ma30w[i], ma40w: ma40w[i], atr14w: atr14w[i], s30: s30[i], rs: rs[i],
      vrW: volMa10w[i] > 0 ? b.volume / volMa10w[i] : NaN, vrMaxDay, vrMaxDayRet,
      y: daily.y[d], z6, z13, z: finite(z6, z13) ? 0.5 * (z6 + z13) : NaN,
      alignment: daily.alignment[d], p: daily.p[d], tt: daily.tt[d],
      hi52: daily.hi52[d], lo52: daily.lo52[d], ma50: daily.sma50[d], ma150: daily.sma150[d], ma200: daily.sma200[d],
    };
  });
}
