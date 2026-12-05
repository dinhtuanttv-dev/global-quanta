// T-011 P4 (05/12/2026) — dải 4 chỉ số của nến gần nhất, tính THẲNG từ chính các nến đang vẽ trên chart.
// Không gọi mạng, không thêm số ngoài dữ liệu; thiếu dữ liệu → null (giao diện hiện "—"). Chỉ mô tả, không phải tín hiệu.
import type { OhlcvBar } from "../../../../lib/ta-command-center/types";
import { atr } from "../../../../lib/ta-command-center/detectors/extraIndicators";

export interface SessionKpis {
  date: string;
  close: number;
  /** Thay đổi so với giá đóng cửa nến trước (null nếu chỉ có 1 nến). */
  chg: number | null;
  chgPct: number | null;
  /** Cao − thấp của nến gần nhất. */
  range: number;
  /** Biên độ theo % giá đóng cửa nến trước. */
  rangePct: number | null;
  volume: number | null;
  /** Trung bình KL 20 nến TRƯỚC nến gần nhất (không gồm nến gần nhất). */
  volAvg20: number | null;
  volRatio: number | null;
  atr14: number | null;
  atrPct: number | null;
}

const ok = (v: number) => Number.isFinite(v);

export function sessionKpis(bars: readonly OhlcvBar[]): SessionKpis | null {
  const n = bars.length;
  if (!n) return null;
  const last = bars[n - 1], prev = n >= 2 ? bars[n - 2] : null;
  if (!ok(last.close)) return null;
  const chg = prev && ok(prev.close) && prev.close > 0 ? last.close - prev.close : null;
  const chgPct = chg != null && prev ? (chg / prev.close) * 100 : null;
  const range = last.high - last.low;
  const rangePct = prev && prev.close > 0 && ok(range) ? (range / prev.close) * 100 : null;
  const volume = ok(last.volume) && last.volume > 0 ? last.volume : null;
  let volAvg20: number | null = null;
  if (n >= 21) {
    const win = bars.slice(n - 21, n - 1).map((b) => b.volume);
    if (win.every((v) => ok(v) && v > 0)) volAvg20 = win.reduce((a, v) => a + v, 0) / 20;
  }
  const volRatio = volume != null && volAvg20 ? volume / volAvg20 : null;
  const a = n >= 15 ? atr(bars as OhlcvBar[], 14)[n - 1] : null;
  const atr14 = a != null && ok(a) ? a : null;
  const atrPct = atr14 != null && last.close > 0 ? (atr14 / last.close) * 100 : null;
  return { date: last.date, close: last.close, chg, chgPct, range, rangePct, volume, volAvg20, volRatio, atr14, atrPct };
}

/** Giá: ≥ 10.000 không lẻ (cổ phiếu, đồng); dưới đó tối đa 2 chữ số lẻ (chỉ số). */
export const fmtPrice = (v: number) => v.toLocaleString("vi-VN", { maximumFractionDigits: Math.abs(v) >= 10000 ? 0 : 2 });
export const fmtPct = (v: number, sign = false) => `${sign && v > 0 ? "+" : ""}${v.toLocaleString("vi-VN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
export function fmtVol(v: number): string {
  const f = (x: number, u: string) => `${x.toLocaleString("vi-VN", { maximumFractionDigits: 1 })} ${u}`;
  if (v >= 1e9) return f(v / 1e9, "tỷ");
  if (v >= 1e6) return f(v / 1e6, "tr");
  if (v >= 1e3) return f(v / 1e3, "N");
  return v.toLocaleString("vi-VN");
}
