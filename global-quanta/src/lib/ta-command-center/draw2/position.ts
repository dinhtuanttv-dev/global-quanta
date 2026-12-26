// T-250 — VỊ THẾ KIỂU VIỆT NAM (hàm thuần): R:R sau phí và thuế, ngày bán được (T+2) và kết quả đọc từ chính nến trên chart.
// MÔ TẢ quá khứ của hình vừa đặt, không phải khuyến nghị. Quy ước: mua đúng giá vào ở nến đặt lệnh; cổ phiếu chỉ bán được từ chiều T+2 nên
// kết quả chỉ xét từ nến T+2; cùng một nến chạm cả hai mức thì tính là chạm dừng; mở cửa đã qua mức dừng thì tính theo giá mở cửa.
import type { DomainPoint } from "../DrawingManager";
import { barPosition, dateAtPosition } from "../chart/futureDates";
import type { SnapBar } from "./snap";

/** Phí 0,15% mỗi chiều + thuế bán 0,1% (cùng mặc định với quant-core/eventStudy). */
export const FEE_SIDE = 0.0015, SELL_TAX = 0.001;
export interface MarketRule { /** Chỉ số / phái sinh: không có T+2, không trừ phí. */ index: boolean; /** Nến ngày: mới tính được T+2. */ daily: boolean; /** Bước giá tại một mức; null = chưa biết sàn. */ tick?: ((price: number) => number) | null }
export interface PositionInfo {
  rr: number; netRr: number | null; sellFrom: string | null;
  result: { hit: "target" | "stop"; date: string; r: number } | null;
  /** Giá đã qua mức dừng khi hàng chưa về. */
  trapped: boolean;
}

export function positionInfo(kind: "long" | "short", points: readonly DomainPoint[], bars: readonly SnapBar[], m: MarketRule): PositionInfo | null {
  const [e, t, s] = points;
  if (!e || !t || !s) return null;
  const up = kind === "long" ? 1 : -1, risk = Math.abs(e.price - s.price), gain = Math.abs(t.price - e.price);
  if (!(risk > 0) || !(e.price > 0)) return null;
  const cost = m.index ? null : e.price * FEE_SIDE + t.price * (FEE_SIDE + SELL_TAX);
  const wait = kind === "long" && !m.index && m.daily, i = barPosition(bars, e.date), end = barPosition(bars, t.date);
  const sellFrom = wait && i >= 0 ? dateAtPosition(bars, i + 2) : null;
  let result: PositionInfo["result"] = null, trapped = false;
  const from = i + (wait ? 2 : 1), to = Math.min(bars.length - 1, end);
  for (let k = i + 1; k <= to && i >= 0 && !result; k++) {
    const b = bars[k], worst = up > 0 ? b.low : b.high, best = up > 0 ? b.high : b.low, stopped = (worst - s.price) * up <= 0;
    if (k < from) { if (stopped) trapped = true; continue; }
    if (stopped) {
      const out = (b.open - s.price) * up < 0 ? b.open : s.price;
      result = { hit: "stop", date: b.date, r: ((out - e.price) * up) / risk };
    } else if ((best - t.price) * up >= 0) result = { hit: "target", date: b.date, r: (((b.open - t.price) * up > 0 ? b.open : t.price) - e.price) * up / risk };
  }
  return { rr: gain / risk, netRr: cost === null ? null : Math.max(0, gain - cost) / (risk + e.price * FEE_SIDE + s.price * (FEE_SIDE + SELL_TAX)), sellFrom, result, trapped };
}
/** Làm tròn ba mức theo bước giá của sàn. */
export const roundToTick = (points: DomainPoint[], tick: MarketRule["tick"]): DomainPoint[] =>
  tick ? points.map((p) => { const t = tick(p.price); return t > 0 ? { ...p, price: Number((Math.round(p.price / t) * t).toFixed(6)) } : p; }) : points;
