// @gq/quant-core · Nền giá — nến Tuần. Gộp bằng aggregate của MTF v3 rồi đổi ngày sang THỨ HAI của tuần, trùng khoá nến tuần trên biểu đồ
// (aggregateToWeekly trong ta-command-center/TimeframeController.ts); aggregate gốc ghi ngày PHIÊN CUỐI tuần nên không ghim được vào trục.
import type { Bar } from "../math";
import { aggregate } from "../mtf3/series";
import { cleanBars } from "./clean";

/** Thứ Hai của tuần chứa `date` (YYYY-MM-DD). */
export function mondayOf(date: string): string {
  const d = new Date(`${date.slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

export interface WeeklyOptions {
  /** Ngày của phiên gần nhất ĐÃ ĐÓNG CỬA. Bỏ trống = mọi nến ngày truyền vào đều đã đóng. */
  lastDate?: string;
  /** Người gọi biết chắc tuần cuối đã hết hay chưa — thắng mọi suy đoán. */
  weekClosed?: boolean;
}

/**
 * Nến tuần và trạng thái tuần cuối. Không truyền `weekClosed` thì tuần cuối chỉ coi là hết khi (a) nến ngày cuối là thứ Sáu (hoặc muộn hơn) và phiên
 * đó đã đóng, hoặc (b) `lastDate` đã sang tuần sau. TUẦN NGHỈ LỄ kết thúc trước thứ Sáu: hàm này KHÔNG có lịch nghỉ nên trả lastClosed = false;
 * người gọi có lịch giao dịch phải truyền weekClosed = true.
 */
export function weeklyBars(daily: Bar[], opts: WeeklyOptions = {}): { bars: Bar[]; lastClosed: boolean } {
  const { bars: clean } = cleanBars(daily);
  const bars = aggregate(clean, "W").map((b) => ({ ...b, date: mondayOf(b.date) }));
  const last = clean[clean.length - 1]?.date.slice(0, 10);
  if (!last) return { bars, lastClosed: opts.weekClosed ?? false };
  const closedTo = opts.lastDate?.slice(0, 10) ?? last, dow = new Date(`${last}T00:00:00Z`).getUTCDay();
  return { bars, lastClosed: opts.weekClosed ?? (mondayOf(closedTo || "1970-01-01") > mondayOf(last) || ((dow === 5 || dow === 6 || dow === 0) && closedTo >= last)) };
}
