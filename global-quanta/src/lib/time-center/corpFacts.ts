// T-291: dữ kiện suy từ kho sự kiện doanh nghiệp, dùng chung cho bảng Thời gian (cờ timeCoreFix) và chỉ báo "Thời điểm và sự kiện" (cờ taTimeEvents).
// Hàm thuần. "Tạm ngừng" (suspend) khác "hạn chế / kiểm soát đặc biệt" (halt): chỉ tạm ngừng mới là không giao dịch được.
import type { TradingCalendarLike } from "../cotuc/vn-trading-calendar";
import { dayNumberToIso, toDayNumber } from "../quant-cotuc";

export interface CorpFact { readonly type?: string; readonly cat?: string; readonly date?: string | null; readonly end?: string | null; readonly disclosed?: string | null; readonly title?: string }
export interface DaySpan { readonly from: string; readonly to: string }

const ISO = (d: unknown): d is string => typeof d === "string" && toDayNumber(d) !== null;
const plus = (d: string, n: number) => dayNumberToIso(toDayNumber(d)! + n);
/** Chưa có ngày giao dịch lại. */
export const OPEN_END = "9999-12-31";

/** Các đợt tạm ngừng giao dịch, bao gồm hai đầu. Thiếu ngày cuối: tới trước ngày giao dịch đầu tiên ở sàn mới, chưa có thì để ngỏ. */
export function suspendSpans(rows: readonly CorpFact[], today: string): DaySpan[] {
  const known = rows.filter((e) => !e.disclosed || e.disclosed <= today);
  return known.filter((e) => e.type === "suspend" && ISO(e.date)).map((e) => {
    const from = e.date!;
    if (ISO(e.end) && e.end >= from) return { from, to: e.end };
    const back = known.filter((x) => x.cat === "LISTING" && ISO(x.date) && x.date > from).map((x) => x.date!).sort()[0];
    return { from, to: back ? plus(back, -1) : OPEN_END };
  }).sort((a, b) => a.from.localeCompare(b.from));
}
export const inSpans = (spans: readonly DaySpan[], d: string) => spans.some((s) => s.from <= d && d <= s.to);

/** Vì sao có "ngày giao dịch cuối" hoặc "huỷ niêm yết": chuyển sàn thì mã vẫn giao dịch tiếp, huỷ hẳn thì không. */
export type ExitKind = "transfer" | "delist" | "unknown";
export function exitKind(rows: readonly CorpFact[], e: CorpFact): ExitKind {
  if (!ISO(e.date)) return "unknown";
  const lo = plus(e.date, -10), hi = plus(e.date, 90);
  const near = rows.filter((x) => ISO(x.date) && x.date >= lo && x.date <= hi);
  if (near.some((x) => x.cat === "LISTING" && x.date! >= e.date! || /chuyển sang niêm yết|chuyển sàn|chuyển sang (giao dịch|đăng ký)/i.test(x.title ?? ""))) return "transfer";
  return /giải thể|phá sản|huỷ tư cách|hủy tư cách|sáp nhập/i.test(e.title ?? "") ? "delist" : "unknown";
}

export interface Arrival { readonly lag: number; /** Ngày hàng về theo lịch thị trường. */ readonly arrive: string; /** Mã tạm ngừng đúng ngày hàng về. */ readonly halted: boolean; /** Phiên sớm nhất bán được; null = chưa có ngày giao dịch lại. */ readonly sellable: string | null }
/** Hàng về và phiên sớm nhất bán được của lệnh mua ngày `buy`. Nhận cả ngày tương lai; null nếu ngày đó mã không giao dịch. */
export function arrivalOf(cal: TradingCalendarLike, spans: readonly DaySpan[], buy: string): Arrival | null {
  if (!ISO(buy) || !cal.isTradingDay(toDayNumber(buy)!) || inSpans(spans, buy)) return null;
  const lag = buy >= "2022-08-29" ? 2 : 3, start = toDayNumber(buy)!;
  let n = start;
  for (let left = lag; left > 0; ) { if (++n - start > 370) return null; if (cal.isTradingDay(n)) left--; }
  const arrive = dayNumberToIso(n), halted = inSpans(spans, arrive);
  let s = n;
  while (!cal.isTradingDay(s) || inSpans(spans, dayNumberToIso(s))) if (++s - start > 370) return { lag, arrive, halted, sellable: null };
  return { lag, arrive, halted, sellable: dayNumberToIso(s) };
}
