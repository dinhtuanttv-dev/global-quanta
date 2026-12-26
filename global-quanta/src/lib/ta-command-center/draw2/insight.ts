// T-249, T-251 — ĐƯỜNG XU HƯỚNG TỰ KIỂM (hàm thuần): đếm số lần giá chạm và số lần đóng cửa vượt qua đường, tính từ chính nến trên chart.
// MÔ TẢ quá khứ của đường vừa vẽ, không phải tín hiệu. "Chạm" = nến đi vào trong 0,3 ATR14 của đường (hoặc xuyên qua) rồi đóng cửa vẫn ở phía cũ;
// các nến chạm cách nhau không quá 2 nến là một lần. "Vượt" = đóng cửa sang phía bên kia quá 0,3 ATR14, tính cả hai chiều; phía ban đầu không tính là vượt.
import type { DomainPoint } from "../DrawingManager";
import { barPosition } from "../chart/futureDates";
import type { SnapBar } from "./snap";

export interface LineCheck { role: "support" | "resistance"; touches: number; breaks: number; /** Đóng cửa cuối cách đường bao nhiêu %; null khi đường không đi tới nến cuối. */ gapPct: number | null }
/** segment = đường xu hướng (chỉ trong đoạn đã vẽ); ray = từ điểm 1 qua điểm 2 rồi kéo mãi (có thể về bên trái); extended = cả hai phía. */
export type LineReach = "segment" | "ray" | "extended";

function atrAt(bars: readonly SnapBar[], i: number): number {
  let sum = 0, n = 0;
  for (let k = Math.max(1, i - 13); k <= i; k++) { const b = bars[k], c = bars[k - 1].close; sum += Math.max(b.high - b.low, Math.abs(b.high - c), Math.abs(b.low - c)); n++; }
  return n ? sum / n : bars[i] ? bars[i].high - bars[i].low : 0;
}

/** `log` = thang giá logarit: đường thẳng trên màn hình là đường cong theo giá. Dưới 3 nến, hoặc điểm neo nằm trước nến đầu đã tải -> null. */
export function lineCheck(p1: DomainPoint, p2: DomainPoint, bars: readonly SnapBar[], reach: LineReach, log = false): LineCheck | null {
  const i1 = barPosition(bars, p1.date), i2 = barPosition(bars, p2.date), last = bars.length - 1;
  if (i1 < 0 || i2 < 0 || Math.abs(i2 - i1) < 3 || (log && !(p1.price > 0 && p2.price > 0))) return null;
  const left = reach === "ray" && i2 < i1;
  const from = reach === "extended" || left ? 0 : Math.min(i1, i2), to = Math.min(last, left ? i1 : reach === "segment" ? Math.max(i1, i2) : last);
  if (to - from < 3) return null;
  const f = (v: number) => (log ? Math.log(v) : v), k = (f(p2.price) - f(p1.price)) / (i2 - i1), at = (i: number) => { const v = f(p1.price) + k * (i - i1); return log ? Math.exp(v) : v; };
  let side = 0, touches = 0, breaks = 0, lastTouch = -9;
  for (let i = from; i <= to; i++) {
    const b = bars[i], tol = atrAt(bars, i) * 0.3, y = at(i), d = b.close - y;
    if (Math.abs(d) > tol) {
      const now = d > 0 ? 1 : -1;
      if (side && now !== side) { breaks++; side = now; continue; }
      side = now;
    }
    if (b.low - tol <= y && y <= b.high + tol) { if (i - lastTouch > 2) touches++; lastTouch = i; }
  }
  const end = at(last), reaches = !left && (reach !== "segment" || Math.max(i1, i2) >= last - 10);
  return { role: bars[to].close >= at(to) ? "support" : "resistance", touches, breaks, gapPct: end > 0 && reaches ? (bars[last].close / end - 1) * 100 : null };
}
const pct = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
export const lineCheckText = (c: LineCheck): string =>
  `${c.role === "support" ? "Đỡ" : "Cản"}: chạm ${c.touches} lần, đóng cửa vượt ${c.breaks} lần${c.gapPct === null ? "" : ` · giá cách ${pct(c.gapPct)}`}`;
