// T-249 — ĐƯỜNG XU HƯỚNG TỰ KIỂM (hàm thuần): đếm số lần giá chạm và số lần đóng cửa thủng đường, tính từ chính nến trên chart.
// MÔ TẢ quá khứ của đường vừa vẽ, không phải tín hiệu; "chạm" = râu nến vào trong 0,3 ATR14 của đường, hai lần chạm cách nhau hơn 2 nến.
import type { DomainPoint } from "../DrawingManager";
import { barPosition } from "../chart/futureDates";
import type { SnapBar } from "./snap";

export interface LineCheck { role: "support" | "resistance"; touches: number; breaks: number; /** Đóng cửa cuối cách đường bao nhiêu %; null khi đoạn đã kết thúc từ lâu. */ gapPct: number | null }

function atrAt(bars: readonly SnapBar[], i: number): number {
  let sum = 0, n = 0;
  for (let k = Math.max(1, i - 13); k <= i; k++) { const b = bars[k], c = bars[k - 1].close; sum += Math.max(b.high - b.low, Math.abs(b.high - c), Math.abs(b.low - c)); n++; }
  return n ? sum / n : 0;
}

/** `extend` = tia / đường mở rộng: xét tới nến cuối; đường xu hướng: chỉ trong đoạn đã vẽ. Dưới 3 nến -> null. */
export function lineCheck(p1: DomainPoint, p2: DomainPoint, bars: readonly SnapBar[], extend: boolean): LineCheck | null {
  let a = p1, b = p2, ia = barPosition(bars, a.date), ib = barPosition(bars, b.date);
  if (ia > ib) { [a, b] = [b, a]; [ia, ib] = [ib, ia]; }
  const last = bars.length - 1, from = Math.max(0, ia), to = extend ? last : Math.min(last, ib);
  if (ib - ia < 3 || to - from < 3) return null;
  const k = (b.price - a.price) / (ib - ia), at = (i: number) => a.price + k * (i - ia);
  let bias = 0;
  for (let i = from; i <= to; i++) bias += bars[i].close >= at(i) ? 1 : -1;
  const side = bias >= 0 ? 1 : -1;
  let touches = 0, breaks = 0, lastTouch = -9, out = false;
  for (let i = from; i <= to; i++) {
    const tol = atrAt(bars, i) * 0.3, y = at(i), wick = ((side > 0 ? bars[i].low : bars[i].high) - y) * side, close = (bars[i].close - y) * side;
    if (close < -tol) { if (!out) breaks++; out = true; continue; }
    if (close > 0) out = false;
    if (!out && wick <= tol && wick >= -2 * tol) { if (i - lastTouch > 2) touches++; lastTouch = i; }
  }
  const end = at(last);
  return { role: side > 0 ? "support" : "resistance", touches, breaks, gapPct: end > 0 && (extend || ib >= last - 10) ? (bars[last].close / end - 1) * 100 : null };
}
const pct = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
export const lineCheckText = (c: LineCheck): string =>
  `${c.role === "support" ? "Đỡ" : "Cản"}: chạm ${c.touches} lần, thủng ${c.breaks} lần${c.gapPct === null ? "" : ` · giá cách ${pct(c.gapPct)}`}`;
