// SM4a (05/12/2026, docs/smc-ob-probability/00 §3.4): "Order Block gần giá" cho Smart Note — hàm thuần, chỉ mô tả.
// OBP-r1 KHÔNG ĐẠT (#491) nên không có xác suất: chỉ vị trí vùng so với giá và khoảng cách theo ATR(14).
import { atrSeries } from "../quant-core/math";
import type { ObMapView } from "./AnalysisController";
import type { OhlcvBar } from "./types";

export type ObPosition = "inside" | "below" | "above";
export interface ObNote {
  ob: ObMapView;
  /** Vùng so với giá đóng cửa cuối: trong vùng / nằm dưới giá / nằm trên giá. */
  position: ObPosition;
  /** Khoảng cách từ giá tới mép gần của vùng, đơn vị ATR(14); 0 khi giá trong vùng. */
  distAtr: number;
  atr: number;
  close: number;
}

/** OB còn hiệu lực (chưa thủng / chưa hết hạn) gần giá nhất; hoà thì lấy OB xác nhận muộn hơn. */
export function nearestActiveOb(obMap: ObMapView[], bars: OhlcvBar[], period = 14): ObNote | null {
  if (!bars.length) return null;
  const close = bars[bars.length - 1].close;
  const atr = atrSeries(bars, period)[bars.length - 1];
  if (!(atr > 0) || !Number.isFinite(close)) return null;
  let best: ObNote | null = null;
  for (const ob of obMap) {
    if (ob.endDate != null) continue;
    const position: ObPosition = close > ob.top ? "below" : close < ob.bottom ? "above" : "inside";
    const gap = position === "below" ? close - ob.top : position === "above" ? ob.bottom - close : 0;
    const n: ObNote = { ob, position, distAtr: gap / atr, atr, close };
    const later = (ob.confirmedDate ?? ob.date) > (best?.ob.confirmedDate ?? best?.ob.date ?? "");
    if (!best || n.distAtr < best.distAtr || (n.distAtr === best.distAtr && later)) best = n;
  }
  return best;
}
