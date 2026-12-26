// T-250, T-252 — VỊ THẾ KIỂU VIỆT NAM (hàm thuần): R:R sau phí và thuế, ngày bán được (T+2) và kết quả đọc từ chính NẾN NGÀY của mã.
// MÔ TẢ quá khứ của hình vừa đặt, không phải khuyến nghị. Quy ước:
// - Khớp giá vào ở nến ngày đầu tiên (từ ngày đặt tới hết hộp) có giá vào nằm trong thấp – cao; chưa có nến nào như vậy thì chưa có kết quả.
// - Mua cổ phiếu: bán được từ CHIỀU T+2 tính từ nến khớp. Trước T+2 không có lệnh bán nào; giá qua mức dừng lúc đó báo riêng.
//   Nến T+2: mở cửa, cao, thấp có thể rơi vào buổi sáng (chưa bán được) nên dừng tính theo giá xấu hơn giữa mức dừng và đóng cửa, mục tiêu chỉ
//   tính khi đóng cửa đạt; chỉ kết luận khi nến đã đóng.
// - Từ T+3 (chỉ số, bán: từ nến sau nến khớp): mở cửa đã qua mức nào thì lệnh đó khớp ngay ở giá mở cửa; còn lại, một nến chạm cả hai mức thì tính là dừng.
import type { DomainPoint } from "../DrawingManager";
import { barPosition, dateAtPosition } from "../chart/futureDates";
import type { SnapBar } from "./snap";

/** Phí 0,15% mỗi chiều + thuế bán 0,1% (cùng mặc định với quant-core/eventStudy). */
export const FEE_SIDE = 0.0015, SELL_TAX = 0.001;
export interface MarketRule {
  /** Chỉ số / phái sinh: không có T+2, không trừ phí. */ index: boolean;
  /** Đang xem khung Ngày: chỉ khung này hiện T+2 và kết quả. */ daily: boolean;
  /** Bước giá tại một mức vào ngày đặt lệnh (mã đổi sàn thì bước giá đổi theo ngày); null = chưa biết sàn. */ tick?: ((price: number, day: string) => number) | null;
  /** Nến ngày để xét kết quả (không phụ thuộc khung đang xem, không gồm nến tạm từ luồng giá). */ dailyBars?: readonly SnapBar[];
  /** Nến ngày cuối còn đang chạy. */ forming?: boolean;
  /** Chuỗi giá đã điều chỉnh sự kiện quyền; false = giá có bước nhảy vào ngày quyền nên không xét kết quả. */ adjusted?: boolean;
  /** Ngày các sự kiện quyền đã vào chuỗi giá. */ actions?: readonly string[];
}
export interface PositionInfo {
  rr: number; netRr: number | null;
  /** Nến khớp giá vào; null = chưa khớp (hoặc không xét). */
  filled: string | null; sellFrom: string | null;
  result: { hit: "target" | "stop"; date: string; r: number } | null;
  /** Giá đã qua mức dừng khi hàng chưa về. */
  trapped: boolean;
  /** Vì sao không có kết quả: khung khác Ngày / giá điều chỉnh sau khi vẽ / chưa khớp giá vào. */
  why: "frame" | "adjusted" | "unfilled" | null;
}
/** Ngày theo giờ Việt Nam của một thời điểm. */
const vnDay = (ms: number) => new Date(ms + 7 * 3_600_000).toISOString().slice(0, 10);

export function positionInfo(kind: "long" | "short", points: readonly DomainPoint[], bars: readonly SnapBar[], m: MarketRule, createdAt?: number): PositionInfo | null {
  const [e, t, s] = points;
  if (!e || !t || !s) return null;
  const up = kind === "long" ? 1 : -1, risk = Math.abs(e.price - s.price), gain = Math.abs(t.price - e.price);
  if (!(risk > 0) || !(e.price > 0)) return null;
  const cost = m.index ? null : e.price * FEE_SIDE + t.price * (FEE_SIDE + SELL_TAX);
  const out: PositionInfo = { rr: gain / risk, netRr: cost === null ? null : Math.max(0, gain - cost) / (risk + e.price * FEE_SIDE + s.price * (FEE_SIDE + SELL_TAX)), filled: null, sellFrom: null, result: null, trapped: false, why: null };
  if (!((t.price - e.price) * up > 0) || !((e.price - s.price) * up > 0)) return out; // mục tiêu / dừng sai phía: không có gì để xét
  const D = m.dailyBars ?? bars, last = D.length - 1, from = barPosition(D, e.date), to = Math.min(last, barPosition(D, t.date));
  if (from < 0 || from > last) return out;
  if (!m.daily) return { ...out, why: "frame" };
  if (!m.index && m.adjusted === false) return out;
  // Giá quá khứ đã bị điều chỉnh sau ngày vẽ, còn ba mức vẫn là số cũ: so với nhau là sai.
  const drawn = createdAt ? vnDay(createdAt) : null;
  if (!m.index && drawn && m.actions?.some((d) => d > drawn && d <= D[last].date)) return { ...out, why: "adjusted" };
  let f = from;
  while (f <= to && !(D[f].low <= e.price && e.price <= D[f].high)) f++;
  if (f > to) return { ...out, why: "unfilled" };
  const wait = kind === "long" && !m.index, stopHit = (v: number) => (v - s.price) * up <= 0;
  out.filled = D[f].date;
  out.sellFrom = wait ? dateAtPosition(D, f + 2) : null;
  for (let k = f + 1; k <= to && !out.result; k++) {
    const b = D[k], worst = up > 0 ? b.low : b.high, best = up > 0 ? b.high : b.low, r = (v: number) => ((v - e.price) * up) / risk;
    if (wait && k < f + 2) { if (stopHit(worst)) out.trapped = true; continue; }
    if (wait && k === f + 2) {
      if (m.forming && k === last) continue;
      if (stopHit(worst)) out.result = { hit: "stop", date: b.date, r: r(Math.min(s.price, b.close)) };
      else if ((b.close - t.price) * up >= 0) out.result = { hit: "target", date: b.date, r: r(t.price) };
      continue;
    }
    if ((b.open - t.price) * up >= 0) out.result = { hit: "target", date: b.date, r: r(b.open) };
    else if (stopHit(worst)) out.result = { hit: "stop", date: b.date, r: r(stopHit(b.open) ? b.open : s.price) };
    else if ((best - t.price) * up >= 0) out.result = { hit: "target", date: b.date, r: r(t.price) };
  }
  return out;
}

/**
 * Làm tròn các mức theo bước giá của sàn. `kind`: vị thế ba mức thì mục tiêu và dừng luôn cách giá vào ít nhất một bước (làm tròn không được
 * làm hai mức trùng nhau). `keep`: giá đang trùng một giá thật của nến (vừa bám) thì giữ nguyên, vì giá quá khứ đã điều chỉnh không theo bước.
 */
export function roundToTick(points: DomainPoint[], tick: MarketRule["tick"], kind?: "long" | "short", keep?: (p: DomainPoint) => boolean): DomainPoint[] {
  if (!tick) return points;
  const day = points[0]?.date ?? "", fix = (v: number) => Number(v.toFixed(6));
  const out = points.map((p) => { const t = tick(p.price, day); return t > 0 && !keep?.(p) ? { ...p, price: fix(Math.round(p.price / t) * t) } : p; });
  if (!kind || out.length < 3) return out;
  const up = kind === "long" ? 1 : -1, [e, t, s] = out, step = tick(e.price, day);
  if (Math.abs(t.price - e.price) < step) out[1] = { ...t, price: fix(e.price + up * step) };
  if (Math.abs(e.price - s.price) < step) out[2] = { ...s, price: fix(e.price - up * step) };
  return out;
}
