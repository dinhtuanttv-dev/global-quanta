// Phần tính của "Của bạn" (T-258): giá hỏng của từng lệnh theo kế hoạch đã dùng, và tổng tiền của mã đang mở. Hàm thuần.
import { moneyOf, nextRange, tickUp } from "../../../../lib/quant-core/base-map/ladderMoney";
import { trackLot, type HeldLot, type LotPlan, type LotState, type PlanSeries } from "../../../../lib/quant-core/base-map/birth";
import type { StepsDoc } from "../../../../lib/quant-core/base-map/steps";
import type { Venue } from "../../../../lib/price-action/market";

export interface MineInput {
  ticker: string; venue: Venue | null; /** Chuỗi nến ngày ĐÃ ĐÓNG và thang 4 bước trên đó. */ steps: StepsDoc;
  /** Cắt lỗ tham chiếu của lớp Nền giá theo từng phiên của `steps`. */ ref: PlanSeries;
  /** Ngày quyền đã điều chỉnh trong chuỗi giá. */ actions: readonly string[];
  /** Sàn tại một phiên (mã đổi sàn giữa chuỗi); bỏ trống = `venue`. */ venueAt?: (date: string) => Venue | null;
}
/** Dấu hiệu từng gắn với kẹt sàn: ≥ 10 phiên đóng cửa giá trần trong 250 phiên. null khi không đủ dữ liệu hoặc không phải HOSE / HNX (UPCoM chưa đủ mẫu). */
export const HOT = Object.freeze({ days: 250, min: 10 });
export function ceilingDays(a: MineInput): number | null {
  const b = a.steps.bars, n = b.length - 1;
  if (n < HOT.days || (a.venue !== "HOSE" && a.venue !== "HNX")) return null;
  let k = 0;
  for (let i = n - HOT.days + 1; i <= n; i++) { const r = nextRange(a.venueAt ? a.venueAt(b[i].date) : a.venue, b[i - 1].close); if (r && b[i].close >= r.ceil) k++; }
  return k;
}
export const planSeries = (a: MineInput, plan: LotPlan): PlanSeries => (plan === "step" ? a.steps.days.map((d) => d.stop) : plan === "stop" ? a.ref : []);
export interface LotRow { lot: HeldLot; state: LotState }
export const lotRows = (a: MineInput, lots: readonly HeldLot[]): LotRow[] => { const closes = a.steps.bars.map((b) => b.close); return lots.map((lot) => ({ lot, state: trackLot(lot, a.steps.dates, closes, planSeries(a, lot.plan), a.actions) })); };
export interface Holding { qty: number; stuck: number; atStop: number; failed: LotRow[]; stale: LotRow[]; stop: number | null }
/** Gộp các lệnh còn tính được. Lệnh đã hỏng tính tiếp từ giá đóng cửa hiện tại. */
export function holdingOf(a: MineInput, rows: readonly LotRow[]): Holding {
  const ok = rows.filter((r) => !r.state.stale), close = a.steps.bars[a.steps.bars.length - 1].close, live = ok.filter((r) => !r.state.failed);
  const m = moneyOf(ok.map(({ lot, state }) => ({ qty: lot.qty, price: lot.price, stop: state.failed ? Infinity : tickUp(a.venue, state.stop) })), close, a.venue);
  return { qty: ok.reduce((s, r) => s + r.lot.qty, 0), stuck: m.stuck, atStop: m.atStop, failed: ok.filter((r) => r.state.failed), stale: rows.filter((r) => r.state.stale), stop: live.length ? tickUp(a.venue, Math.max(...live.map((r) => r.state.stop))) : null };
}
