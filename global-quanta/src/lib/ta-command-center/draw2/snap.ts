// T-249 — BÁM GIÁ và GÓC CHẴN (hàm thuần, toạ độ px của khung chart).
import type { DomainPoint } from "../DrawingManager";

export interface Px { x: number; y: number }
/** off = không bám; weak = chỉ bám khi con trỏ đã gần giá mở / cao / thấp / đóng; strong = luôn bám giá gần nhất của nến đó. */
export type SnapMode = "off" | "weak" | "strong";
export const nextSnap: Record<SnapMode, SnapMode> = { off: "weak", weak: "strong", strong: "off" };
export const SNAP_LABEL: Record<SnapMode, string> = { off: "tắt", weak: "nhẹ", strong: "mạnh" };
export interface SnapBar { date: string; open: number; high: number; low: number; close: number }
/** Nến đúng ngày này (tìm nhị phân). */
export function barOn(bars: readonly SnapBar[], date: string): SnapBar | undefined {
  let lo = 0, hi = bars.length - 1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (bars[m].date === date) return bars[m]; if (bars[m].date < date) lo = m + 1; else hi = m - 1; }
  return undefined;
}
export interface Mapper { toPx: (p: DomainPoint) => Px | null; toDomain: (x: number, y: number) => DomainPoint | null }

/** Điểm miền tại (x, y) sau khi bám giá; `snapped` = đã bám vào một giá của nến. */
export function pickPoint(m: Mapper, at: Px, barAt: (date: string) => SnapBar | undefined, mode: SnapMode, tol: number, closeOnly = false): { point: DomainPoint; snapped: boolean } | null {
  const point = m.toDomain(at.x, at.y);
  if (!point) return null;
  const bar = mode === "off" ? undefined : barAt(point.date);
  if (!bar) return { point, snapped: false };
  let best: number | null = null, dist = mode === "strong" ? Infinity : tol;
  for (const price of closeOnly ? [bar.close] : [bar.high, bar.low, bar.close, bar.open]) {
    const q = m.toPx({ date: bar.date, price });
    if (q && Math.abs(q.y - at.y) < dist) { dist = Math.abs(q.y - at.y); best = price; }
  }
  return best === null ? { point, snapped: false } : { point: { date: bar.date, price: best }, snapped: true };
}

/** Giữ Shift khi kéo đường: ngang, dọc hoặc 45° so với điểm `from`. */
export function snapAngle(m: Mapper, from: DomainPoint, to: DomainPoint): DomainPoint {
  const a = m.toPx(from), b = m.toPx(to);
  if (!a || !b) return to;
  const dx = b.x - a.x, dy = b.y - a.y, oct = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
  if (oct % 4 === 0) return { date: to.date, price: from.price };
  if (oct % 2 === 0) return { date: from.date, price: to.price };
  const q = m.toDomain(b.x, a.y + Math.abs(dx) * Math.sign(dy || 1));
  return q ? { date: to.date, price: q.price } : to;
}
/** Giữ Shift khi kéo hộp: cạnh ngang và cạnh dọc bằng nhau trên màn hình (hình vuông). */
export function snapSquare(m: Mapper, from: DomainPoint, to: DomainPoint): DomainPoint {
  const a = m.toPx(from), b = m.toPx(to);
  if (!a || !b) return to;
  const q = m.toDomain(b.x, a.y + Math.abs(b.x - a.x) * Math.sign(b.y - a.y || 1));
  return q ? { date: to.date, price: q.price } : to;
}
