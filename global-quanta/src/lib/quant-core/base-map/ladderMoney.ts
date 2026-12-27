// @gq/quant-core · Nền giá — tiền có thể mất (T-258). Hàm thuần, giá bằng ĐỒNG. Không dự báo, chỉ là phép tính:
// "hỏng rồi kẹt" = giá đóng cửa dưới giá hỏng, sau đó STUCK_SESSIONS phiên sàn liền không bán được.
import { venueLimitPct, venueTickSize, type Venue } from "../../price-action/market";

/** Phí hai chiều, thuế bán và chênh lệch giá, gộp 0,6% một vòng (cùng số với bộ đo). */
export const COST = Object.freeze({ buy: 0.002, sell: 0.004 });
export const STUCK_SESSIONS = 3;
export const LOT = 100;

const tick = (venue: Venue | null, p: number) => venueTickSize(venue ?? "HNX", p);
const snap = (venue: Venue | null, p: number, f: (x: number) => number) => { const t = tick(venue, p); return f(Number((p / t).toFixed(6))) * t; };
/** Làm tròn LÊN bước giá: dùng cho giá hỏng, để đóng cửa đúng giá in ra thì chưa hỏng. */
export const tickUp = (venue: Venue | null, p: number) => snap(venue, p, Math.ceil);
/** Làm tròn XUỐNG bước giá: dùng cho mốc phải vượt. */
export const tickDown = (venue: Venue | null, p: number) => snap(venue, p, Math.floor);

/** Biên độ dùng để tính sàn. UPCoM và sàn chưa rõ: 15%, chỉ là ước tính vì tham chiếu ở đó là giá bình quân. */
export const bandOf = (venue: Venue | null) => venueLimitPct(venue ?? "UPCOM");
/** Giá trần / sàn phiên kế từ giá đóng cửa. null khi tham chiếu không phải giá đóng cửa (UPCoM) hoặc chưa rõ sàn. */
export function nextRange(venue: Venue | null, close: number): { floor: number; ceil: number } | null {
  if (!venue || venue === "UPCOM") return null;
  const up = tickDown(venue, close * (1 + bandOf(venue))), dn = tickUp(venue, close * (1 - bandOf(venue)));
  return { ceil: up > close ? up : close + tick(venue, close), floor: dn < close ? dn : close - tick(venue, close) };
}
/** Giá sau `n` phiên sàn liền tính từ `p`. */
export function afterFloors(venue: Venue | null, p: number, n: number = STUCK_SESSIONS): number {
  const band = bandOf(venue);
  for (let i = 0; i < n; i++) { const q = tickUp(venue, p * (1 - band)); p = Math.max(1, q < p ? q : p - tick(venue, p)); }
  return p;
}
/** Lãi (dương) / lỗ (âm) của q cổ mua giá p, bán giá x, đã trừ phí. */
export const pnl = (q: number, p: number, x: number) => q * (x * (1 - COST.sell) - p * (1 + COST.buy));

export interface MoneyLot { qty: number; price: number; /** Giá hỏng của riêng lệnh này. */ stop: number }
export interface MoneyView {
  /** Bán được đúng giá hỏng. */ atStop: number;
  /** Hỏng rồi kẹt 3 phiên sàn. */ stuck: number;
  /** Giá sau khi kẹt, theo từng lệnh. */ exits: number[];
}
/** Lệnh đã hỏng (đóng cửa dưới giá hỏng) thì tính tiếp từ giá đóng cửa hôm nay. */
export function moneyOf(lots: readonly MoneyLot[], close: number, venue: Venue | null): MoneyView {
  let atStop = 0, stuck = 0;
  const exits = lots.map((l) => { const base = Math.min(l.stop, close), x = afterFloors(venue, base); atStop += pnl(l.qty, l.price, base); stuck += pnl(l.qty, l.price, x); return x; });
  return { atStop, stuck, exits };
}
/** Số cổ mua thêm nhiều nhất (tròn lô 100) để tổng mất khi kẹt không vượt `risk`; `used` = phần đang giữ đã chiếm (≥ 0). Chỉ đúng khi mua không quá `price`. */
export function maxQty(risk: number, used: number, price: number, stop: number, venue: Venue | null): number {
  const each = -pnl(1, price, afterFloors(venue, stop));
  if (!(risk > 0) || !(each > 0)) return 0;
  return Math.max(0, Math.floor(Math.max(0, risk - used) / each / LOT + 1e-9) * LOT);
}
