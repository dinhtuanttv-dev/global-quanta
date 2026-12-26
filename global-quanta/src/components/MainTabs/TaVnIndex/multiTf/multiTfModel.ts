// T-254 (cờ taMultiTf) — phần thuần của chế độ xem ĐA KHUNG: chọn khung cho các chart phụ, đổi chỗ với chart chính, và tìm nến tương ứng giữa hai khung.
import { INTRADAY_TIMEFRAMES, isIntradayTf, type Timeframe } from "../../../../lib/ta-command-center/TimeframeController";
import { lastAtOrBefore } from "../../../../lib/ta-command-center/chart/futureDates";

export const MULTI_TF_KEY = "gq.ta.multiTf.v1";
export const MAX_COMPANIONS = 3;
/** Thứ tự từ mịn tới thô (cũng là thứ tự trong danh sách chọn). */
export const TF_ORDER: readonly Timeframe[] = [...INTRADAY_TIMEFRAMES, "D", "W", "M"];
export interface MultiTfPrefs { on: boolean; frames: Timeframe[] }

export const availableFrames = (fourHour: boolean): Timeframe[] => TF_ORDER.filter((t) => t !== "4H" || fourHour);
/** Khung nên thêm trước: một khung lớn hơn để xem bối cảnh, một khung nhỏ hơn để xem chi tiết. */
const prefer = (fourHour: boolean): Timeframe[] => ["W", fourHour ? "4H" : "1H", "D", "M", ...availableFrames(fourHour)];
export const nextFrame = (used: readonly Timeframe[], fourHour: boolean): Timeframe => prefer(fourHour).find((t) => !used.includes(t))!;

export function parseMultiTf(raw: string | null): MultiTfPrefs {
  try {
    const o = JSON.parse(raw ?? "null") as { on?: unknown; frames?: unknown } | null;
    const frames = Array.isArray(o?.frames) ? [...new Set(o!.frames.filter((t): t is Timeframe => TF_ORDER.includes(t as Timeframe)))].slice(0, MAX_COMPANIONS) : [];
    return { on: o?.on === true, frames };
  } catch { return { on: false, frames: [] }; }
}
/** Bỏ khung không dùng được và khung trùng chart chính; luôn còn ít nhất một chart phụ (mới mở: hai). */
export function normalizeFrames(frames: readonly Timeframe[], main: Timeframe, fourHour: boolean): Timeframe[] {
  const out: Timeframe[] = [], ok = availableFrames(fourHour);
  for (const f of frames.length ? frames : [null, null]) {
    out.push(f && ok.includes(f) && f !== main && !out.includes(f) ? f : nextFrame([main, ...out, ...frames.filter((x) => ok.includes(x))], fourHour));
  }
  return out.slice(0, MAX_COMPANIONS);
}
/** Chart chính vừa đổi khung: chart phụ đang ở khung đó nhận khung cũ (đổi chỗ), các chart phụ khác giữ nguyên. */
export const swapFrames = (frames: readonly Timeframe[], from: Timeframe, to: Timeframe): Timeframe[] => frames.map((f) => (f === to ? from : f));

export interface Frame { tf: Timeframe; /** Ngày (hoặc ISO giờ VN) bắt đầu của từng nến, tăng dần. */ dates: readonly string[] }
/**
 * Nến của khung `to` ứng với nến `i` của khung `from`: khung lớn hơn -> nến CHỨA nến đó; khung nhỏ hơn -> nến CUỐI nằm trong nến đó
 * (giá đóng cửa hai bên cùng một thời điểm). −1 khi khung kia không có dữ liệu ở đoạn này.
 */
/** Ngày đầu tiên KHÔNG còn thuộc nến bắt đầu `start` của khung `tf` (nến ngày / giờ: ngày kế tiếp). */
function periodEnd(tf: Timeframe, start: string): string {
  const d = new Date(`${start.slice(0, 10)}T00:00:00Z`);
  if (tf === "M") d.setUTCMonth(d.getUTCMonth() + 1, 1);
  else d.setUTCDate(d.getUTCDate() + (tf === "W" ? 7 - ((d.getUTCDay() + 6) % 7) : 1));
  return d.toISOString().slice(0, 10);
}
export function linkedIndex(from: Frame, i: number, to: Frame): number {
  const start = from.dates[i];
  if (start == null || !to.dates.length) return -1;
  const day = start.slice(0, 10);
  if (TF_ORDER.indexOf(to.tf) >= TF_ORDER.indexOf(from.tf)) {
    const c = lastAtOrBefore(to.dates, isIntradayTf(to.tf) ? start : day);
    // T-257: khung kia trễ dữ liệu (chưa có nến chứa thời điểm này) -> không lấy nến của kỳ trước.
    return c >= 0 && day < periodEnd(to.tf, to.dates[c]) ? c : -1;
  }
  // T-257: nến cuối của khung nguồn không có nến kế tiếp -> chặn theo kỳ của chính nó, không nhảy sang dữ liệu mới hơn.
  const end = from.dates[i + 1] ?? (isIntradayTf(from.tf) ? undefined : periodEnd(from.tf, start));
  let k = to.dates.length - 1;
  // Nến ngày bắt đầu bằng "YYYY-MM-DD" đứng trước mọi nến giờ của ngày đó, nên so chuỗi là đúng thứ tự thời gian.
  if (end != null) { k = lastAtOrBefore(to.dates, end); if (k >= 0 && to.dates[k] >= end) k--; }
  // T-256: tháng -> tuần: tuần vắt sang tháng sau (thứ Sáu của nó thuộc tháng sau) không nằm trong tháng này.
  if (from.tf === "M" && to.tf === "W" && end != null && k >= 0 && new Date(Date.parse(to.dates[k].slice(0, 10)) + 4 * 864e5).toISOString().slice(0, 10) >= end.slice(0, 10)) k--;
  return k >= 0 && to.dates[k] >= start ? k : -1;
}
