// @gq/quant-core · Nền giá — hai khung tính (Ngày, Tuần) từ một chuỗi nến ngày. Khung Tháng và khung trong ngày KHÔNG tính riêng, chỉ chiếu mức
// (xem ruleNotes). Khung Tuần nhận thêm từ khung Ngày ba thứ mà nến gộp không còn thấy: nến hỏng đã bỏ, chỗ hở giá giữa tuần, và LCP.
import type { Bar } from "../math";
import type { Stage4 } from "../mtf3/structure";
import { cleanBars } from "./clean";
import { buildBaseMap, hasIpoHistory, sortEvents } from "./engine";
import type { BaseMapDoc, BaseMapOptions, BmConfigPatch, BmTf } from "./types";
import { mondayOf, weeklyBars } from "./weekly";

export interface BaseMapsOptions extends Pick<BaseMapOptions, "priceBasis" | "dailyLimitPct" | "dailyLimitBefore" | "listingDate" | "lastClosed"> {
  /** Tuần cuối đã hết chưa; bỏ trống -> suy ra theo weeklyBars (tuần nghỉ lễ phải truyền true). */
  weekClosed?: boolean;
  config?: Partial<Record<BmTf, BmConfigPatch>>;
  /** Giai đoạn tính sẵn: D dài bằng `daily`, W dài bằng số nến tuần của weeklyBars(daily). */
  stages?: Partial<Record<BmTf, readonly Stage4[] | null>>;
}

export function buildBaseMaps(daily: Bar[], opts: BaseMapsOptions = {}): { D: BaseMapDoc; W: BaseMapDoc } {
  const { priceBasis, dailyLimitPct, dailyLimitBefore, listingDate } = opts, limited = dailyLimitPct != null && dailyLimitPct > 0;
  const D = buildBaseMap(daily, { tf: "D", priceBasis, dailyLimitPct, dailyLimitBefore, listingDate, lastClosed: opts.lastClosed, config: opts.config?.D, stages: opts.stages?.D });
  const { bars } = cleanBars(daily), closedTo = D.lastClosed ? bars[bars.length - 1]?.date : (bars[bars.length - 2]?.date ?? "");
  // phiên cuối còn chạy thì tuần chứa nó không thể đã hết, dù người gọi nói gì
  const w = weeklyBars(bars, { lastDate: closedTo, weekClosed: D.lastClosed ? opts.weekClosed : false });
  const weekIndex = new Map(w.bars.map((b, i) => [b.date, i])), weekOf = (date: string) => weekIndex.get(mondayOf(date))!;
  const carried = D.warnings.filter((x) => x.code === "BAD_BARS" || x.code === "UNSORTED" || x.code === "PRICE_GAP"), gapDates = carried.find((x) => x.code === "PRICE_GAP")?.dates ?? [];
  // chỗ hở ngay phiên đầu tuần thì khung Tuần tự thấy (mở cửa tuần so với đóng cửa tuần trước); hở giữa tuần nằm khuất trong một nến. Xét theo biên độ sàn thì ngưỡng 40% của khung Tuần không thấy được -> chuyển hết
  const midWeekGaps = gapDates.filter((d) => { if (limited) return true; const i = D.dates.indexOf(d); return mondayOf(D.dates[i - 1]) === mondayOf(d); });
  const W = buildBaseMap(w.bars, {
    tf: "W", priceBasis, lastClosed: w.lastClosed, config: opts.config?.W, stages: opts.stages?.W,
    // điều kiện "đủ lịch sử từ niêm yết" xét trên nến NGÀY; thứ Hai của tuần đầu có thể lệch thêm vài ngày
    listingDate: hasIpoHistory(bars[0]?.date, listingDate) ? bars[0].date : null,
  }, { warnings: carried, gapInside: midWeekGaps.map(weekOf), limited });
  if (gapDates.length) W.warnings = W.warnings.filter((x) => x.code !== "PRICE_GAP" || carried.includes(x)); // chỗ hở đầu tuần: khung Ngày đã báo, đúng ngày hơn
  if (!W.config.lcp) {
    // LCP của khung Ngày, ghim vào tuần chứa nó; provisional theo khung NGÀY (phiên đã đóng thì tín hiệu đã chắc, dù tuần chưa hết)
    for (const x of D.lcp) { const p = { ...x, index: weekOf(x.date), date: mondayOf(x.date) }; W.lcp.push(p); W.events.push({ type: "lcp", ...p }); }
    sortEvents(W.events);
  }
  return { D, W };
}

export type BmNoteTf = BmTf | "M" | "1m" | "5m" | "15m" | "1H" | "4H";

/** Điều đổi nghĩa khi xem nền giá ở từng khung (hiện cạnh biểu đồ). Khung Ngày là khung gốc nên không có ghi chú. */
export function ruleNotes(tf: BmNoteTf): string[] {
  if (tf === "D") return [];
  if (tf === "W") return [
    "Giai đoạn theo MA 30 tuần thay cho MA150 ngày, độ dốc so với 4 tuần trước.",
    "Khối lượng phá vỡ so với trung bình 10 tuần thay cho 50 phiên.",
    "Phá vỡ chỉ tính khi giá đóng cửa cả tuần vượt pivot.",
    "LCP chiếu từ khung Ngày, không tính lại trên nến tuần.",
    "Cắt lỗ theo ATR 14 tuần nên cách giá xa hơn khung Ngày.",
    "Tuần chưa hết thì tín hiệu ở nến cuối là tạm tính.",
    "Ngưỡng khung Tuần quy đổi từ khung Ngày, chưa có mẫu đối chiếu.",
  ];
  if (tf === "M") return ["Giai đoạn, nền và pivot chiếu từ khung Tuần, không tính riêng cho khung Tháng; mức cắt lỗ xem ở khung Ngày hoặc Tuần.", "Một nến tháng có thể chứa cả nền ngắn: xem khung Tuần để biết điểm đầu và điểm phá vỡ."];
  return ["Chỉ vẽ mức giá từ khung Ngày đã đóng: pivot, mục tiêu, cắt lỗ, đỉnh đáy quan trọng.", "Không tính nền trong ngày. Giá vượt pivot trong phiên chưa phải phá vỡ, cần đóng cửa ngày trên pivot."];
}
