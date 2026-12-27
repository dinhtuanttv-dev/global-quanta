// @gq/quant-core · Nền giá — giá hỏng đi theo lệnh (T-258). Lệnh giữ giá hỏng lúc mua của kế hoạch đã dùng; về sau CHỈ NÂNG, không hạ và không
// nhảy sang mức của kế hoạch khác. Tính lại từ nến mỗi lần nên mở máy muộn vẫn thấy đúng phiên hỏng. Hàm thuần, giá bằng ĐỒNG.
export type LotPlan = "step" | "stop" | "own";
export interface HeldLot {
  id: string; qty: number; price: number; /** Ngày mua. */ bought: string; plan: LotPlan;
  /** Giá hỏng lúc mua (đồng). */ stop0: number;
  /** Ngày nhập các con số: có ngày quyền SAU ngày này thì giá vốn và giá hỏng không còn cùng gốc với giá đã điều chỉnh. */ basis: string;
}
export interface LotState {
  /** Phiên đầu tiên giữ lệnh trong chuỗi nến; dates.length khi chưa có nến của ngày mua. */ from: number;
  /** Giá hỏng đang dùng (đã nâng). */ stop: number;
  failed: { index: number; date: string; close: number } | null;
  /** Lệnh đã về tài khoản tới phiên kế: bán sớm nhất chiều T+2. */ sellable: boolean;
  /** Ngày quyền khiến phải nhập lại; null = dùng được. */ stale: string | null;
}
/** Mức của kế hoạch sau giờ đóng cửa từng phiên; null = kế hoạch không có mức ở phiên đó (giá hỏng giữ nguyên). */
export type PlanSeries = readonly (number | null)[];

/** Giá hỏng lúc mua: mức của tối hôm TRƯỚC ngày mua (lúc quyết định); không có thì mức của chính ngày mua. */
export function stopAtBuy(dates: readonly string[], plan: PlanSeries, bought: string): number | null {
  const k = dates.findIndex((d) => d.slice(0, 10) >= bought), from = k < 0 ? dates.length : k;
  return plan[from - 1] ?? plan[from] ?? null;
}
export function trackLot(lot: HeldLot, dates: readonly string[], closes: readonly number[], plan: PlanSeries, actions: readonly string[] = []): LotState {
  const k = dates.findIndex((d) => d.slice(0, 10) >= lot.bought), from = k < 0 ? dates.length : k, asOf = dates[dates.length - 1]?.slice(0, 10) ?? "";
  const stale = actions.map((d) => d.slice(0, 10)).filter((d) => d > lot.basis && d <= asOf).sort().pop() ?? null;
  let stop = lot.stop0, failed: LotState["failed"] = null;
  for (let i = from; i < dates.length && !failed && !stale; i++) {
    if (closes[i] < stop) failed = { index: i, date: dates[i], close: closes[i] };
    else { const p = lot.plan === "own" ? null : plan[i]; if (p != null && p > stop) stop = p; }
  }
  return { from, stop, failed, sellable: dates.length >= from + 2, stale };
}
