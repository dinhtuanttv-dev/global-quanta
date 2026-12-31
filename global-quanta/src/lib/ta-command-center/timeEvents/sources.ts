// T-314 (cờ taTimeSources) — nguồn bổ sung cho lịch quyền của một mã và nhãn trạng thái giao dịch. Hàm thuần.
import type { CorpEvent } from "../../events/calendar";

/** Quyền mới chỉ CafeF đưa tin. */
export interface CafefRight { ex: string; cat: "CASH" | "STOCK" | "BONUS" | "RIGHTS"; cash: number | null; ratio: number | null; reported: string; title: string }
/** Phần Gateway trả riêng, không trộn vào `events` để các nơi khác dùng chung địa chỉ này không đổi. */
export interface MoreEvents { at: string; events: CorpEvent[]; cafef: CafefRight[] }
/** Sự kiện chỉ có một nguồn báo chí: được nhắc tới, không dùng để tính hạn mua. */
export type SourcedEvent = CorpEvent & { oneSource?: boolean };

export function mergeEvents(t: string, events: readonly CorpEvent[], more: MoreEvents | undefined): SourcedEvent[] {
  if (!more) return events as SourcedEvent[];
  const by = new Map<string, SourcedEvent>(events.map((e) => [e.id, e])); for (const e of more.events ?? []) by.set(e.id, e);
  for (const c of more.cafef ?? []) { const id = `cafef|${c.ex}|${c.cat}|${c.ratio ?? c.cash ?? ""}`; by.set(id, { id, t, type: "CAFEF", cat: c.cat, title: c.title, disclosed: c.reported, date: c.ex, ex: c.ex, record: null, pay: null, meeting: null, end: null, cash: c.cash, ratio: c.ratio, oneSource: true } as unknown as SourcedEvent); }
  return [...by.values()];
}

export interface Status { key: string; /** Chữ ngắn trên thanh một. */ short: string; title: string; sub: string }
const dm = (d: string, today: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}${d.slice(0, 4) === today.slice(0, 4) ? "" : `/${d.slice(2, 4)}`}`, add = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const NAMES: Record<string, [string, string]> = { HALT: ["hạn chế giao dịch", "Hạn chế giao dịch"], CONTROL: ["kiểm soát", "Diện kiểm soát"], WARNING: ["cảnh báo", "Diện cảnh báo"], NO_MARGIN: ["chưa đủ 6 tháng", "Niêm yết dưới 6 tháng, chưa được ký quỹ"] };
/**
 * Trạng thái chưa thấy tin gỡ, nặng trước nhẹ sau. "Tạm ngừng" đã có hình riêng trên các làn. Ký quỹ chỉ lấy lý do niêm yết dưới 6 tháng (tự hết hạn được),
 * các lý do khác nguồn không cập nhật đều. Không thấy tin gỡ không có nghĩa là chắc còn hiệu lực, nên luôn nói rõ điều đó.
 */
export function statusOf(events: readonly CorpEvent[], today: string): Status[] {
  const moved = events.filter((e) => e.cat === "LISTING" && e.date <= today).map((e) => e.date).sort().pop() ?? "", out: Status[] = [];
  for (const cat of Object.keys(NAMES)) {
    const on = events.filter((e) => (e.cat as string) === cat && e.type !== "suspend" && e.date <= today && (!e.disclosed || e.disclosed <= today) && (!e.end || e.end >= today) && (cat !== "NO_MARGIN" || (/dưới 0?6 tháng/i.test(e.title ?? "") && add(e.date, 184) >= today))).sort((a, b) => b.date.localeCompare(a.date))[0];
    if (!on) continue; const [short, title] = NAMES[cat], from = dm(on.date, today);
    out.push({ key: `st-${cat}`, short: `! ${short} từ ${from}`, title: `${title} từ ${from}`, sub: on.end ? `tới ${dm(on.end, today)}` : `chưa thấy tin gỡ${moved > on.date ? `, mã đã chuyển sàn ${dm(moved, today)}` : ""}` });
  }
  return out;
}
