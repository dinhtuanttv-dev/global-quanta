// T-292 (cờ taTimeEvents) — chỉ báo "Thời điểm và sự kiện": phần thuần. Đặc tả: docs/ta-thoi-diem-su-kien/01_HOP_NHAT.md.
// Đợt 2 chỉ nói về THỜI GIAN (hàng về, hạn vào, phiên cần quyết). Không có vùng giá, không phải tín hiệu mua bán. Ngày ước tính không đổi trạng thái nào.
import type { TradingCalendarLike } from "../../cotuc/vn-trading-calendar";
import { dayNumberToIso, toDayNumber } from "../../quant-cotuc";
import { OPEN_END, arrivalOf, exitKind, inSpans, suspendSpans, type Arrival, type DaySpan } from "../../time-center/corpFacts";
import type { CorpEvent } from "../../events/calendar";
import type { KqkdCalendar } from "../../kqkd/types";
import type { Issue } from "./shares";
import { statusOf, type SourcedEvent, type Status } from "./sources";

export type Tone = "ok" | "late" | "sell" | "neutral";
export interface Right { ex: string; lastCum: string; disclosed: string | null; pay: string | null; cash: number; /** Phần không phải tiền: "cổ phiếu 20%", "quyền mua". */ extra: string[]; conflict: boolean; /** T-314: cả đợt mới chỉ CafeF đưa tin; luôn đi cùng `conflict` nên không tính hạn mua. */ one?: boolean; /** T-314: phần CafeF ghi thêm cùng ngày mà nguồn chính chưa có. */ ask?: string[] }
export interface Earnings { label: string; from: string; to: string; expected: string; overdue: boolean; /** Ngày đã công bố; null = chưa. */ reported: string | null }
export interface TimeEvents {
  ticker: string; today: string; /** Phiên gần nhất còn đặt lệnh được: hôm nay, hoặc phiên kế khi hôm nay nghỉ hay đã hết giờ. */ next: string;
  /** Đã sang phiên chiều (từ 13:00): hàng về T+2 mới bán được. */ pm: boolean;
  rights: Right[]; earnings: Earnings[]; halts: DaySpan[]; /** Phiên cuối trước khi rời sàn mà không phải chuyển sàn. */ exit: { date: string; sure: boolean } | null;
  listing: string | null; meetings: string[]; /** Thiếu nguồn nào; null = đủ. */ missing: { corp: string | null; earnings: string | null }; cal: SessionCalendar; /** T-312 (cờ taTimeRefine). Thiếu = y như trước. */ fix?: boolean; /** T-314 (cờ taTimeSources). */ status?: Status[];
}
export interface SessionCalendar extends TradingCalendarLike { /** Khoảng này có ngày nghỉ mới suy theo quy tắc hoặc nằm ngoài lịch Gateway. */ guessed(from: string, to: string): boolean }

export const day = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
export const vnd = (n: number) => `${Math.round(n).toLocaleString("vi-VN")} đ`;
const num = (d: string) => toDayNumber(d)!;
const isOpen = (cal: TradingCalendarLike, d: string) => cal.isTradingDay(num(d));
/** Phiên thứ k tính từ ngày `d` (k > 0: sau, k < 0: trước), không tính chính `d`. */
export function shift(cal: TradingCalendarLike, d: string, k: number): string {
  let n = num(d); const s = Math.sign(k);
  for (let left = Math.abs(k), i = 0; left > 0 && i < 800; i++) { n += s; if (cal.isTradingDay(n)) left--; }
  return dayNumberToIso(n);
}
/** Số phiên trong (a, b]; âm khi b trước a. */
export function sessions(cal: TradingCalendarLike, a: string, b: string): number {
  const x = num(a), y = num(b), lo = Math.min(x, y), hi = Math.min(Math.max(x, y), lo + 800); let c = 0;
  for (let n = lo + 1; n <= hi; n++) if (cal.isTradingDay(n)) c++;
  return y >= x ? c : -c;
}

const EXTRA: Record<string, (e: CorpEvent) => string> = {
  STOCK: (e) => `cổ tức cổ phiếu${e.ratio ? ` ${e.ratio.toLocaleString("vi-VN")}%` : ""}`, BONUS: (e) => `cổ phiếu thưởng${e.ratio ? ` ${e.ratio.toLocaleString("vi-VN")}%` : ""}`, RIGHTS: (e) => (e.ratio ? `quyền mua ${e.ratio.toLocaleString("vi-VN")}%` : "quyền mua cổ phiếu mới"),
};
/** Các đợt quyền làm điều chỉnh giá (tiền, cổ phiếu, thưởng, quyền mua), gộp theo ngày GDKHQ. Chốt quyền họp không nằm ở đây vì không đổi giá. */
export function rightsOf(events: readonly CorpEvent[], cal: TradingCalendarLike, halts: readonly DaySpan[], today: string): Right[] {
  const by = new Map<string, Right>();
  for (const e of [...events].sort((a, b) => Number(Boolean((a as SourcedEvent).oneSource)) - Number(Boolean((b as SourcedEvent).oneSource)))) {
    const one = (e as SourcedEvent).oneSource === true;
    if (!e.ex || !["CASH", "STOCK", "BONUS", "RIGHTS"].includes(e.cat) || (e.disclosed && e.disclosed > today)) continue;
    let r = by.get(e.ex);
    if (one && r && !r.one) { (r.ask ??= []).push(e.cat === "CASH" ? vnd(e.cash ?? 0) : EXTRA[e.cat](e)); continue; }
    if (!r) { let cum = shift(cal, e.ex, -1); for (let i = 0; i < 60 && inSpans(halts, cum); i++) cum = shift(cal, cum, -1); by.set(e.ex, r = { ex: e.ex, lastCum: cum, disclosed: null, pay: null, cash: 0, extra: [], conflict: one, ...(one ? { one } : {}) }); }
    if (e.disclosed && (!r.disclosed || e.disclosed < r.disclosed)) r.disclosed = e.disclosed;
    if (e.cat === "CASH") { r.cash += e.cash ?? 0; if (e.pay && (!r.pay || e.pay < r.pay)) r.pay = e.pay; } else r.extra.push(EXTRA[e.cat](e));
    if (e.check?.level === "CONFLICT") r.conflict = true;
  }
  return [...by.values()].sort((a, b) => a.ex.localeCompare(b.ex));
}
/** Người giữ qua ngày quyền nhận được gì. */
export const gets = (r: Right) => [r.cash ? vnd(r.cash) : "", ...r.extra].filter(Boolean).join(" và ") || "quyền";

export function earningsOf(k: KqkdCalendar | null, ticker: string, today: string): Earnings[] {
  if (!k) return [];
  return [k.current, k.next].flatMap((s) => (s?.rows ?? []).filter((r) => r.t === ticker).flatMap((r): Earnings[] => {
    const label = `KQKD ${s.quarter.label}`;
    if (r.status === "REPORTED" || r.status === "DISCLOSED") return r.date ? [{ label, from: r.date, to: r.date, expected: r.date, overdue: false, reported: r.date }] : [];
    if (!r.expected) return [];
    const from = r.band?.[0] ?? r.expected, to = r.band?.[1] ?? r.expected;
    return [{ label, from, to, expected: r.expected, overdue: to < today, reported: null }];
  }));
}

export interface BuildInput { ticker: string; today: string; /** Phút trong ngày, giờ VN. */ minute: number; exchange?: string | null; /** Phiên gần nhất có giá: mã còn giao dịch sau "ngày cuối" thì ngày đó không phải rời sàn. */ traded?: string | null; events: CorpEvent[] | null; corpError?: string | null; kqkd: KqkdCalendar | null; kqkdError?: string | null; cal: SessionCalendar; /** T-312. */ refine?: boolean; /** T-314. */ sources?: boolean }
export function buildTimeEvents(a: BuildInput): TimeEvents {
  const { cal, today } = a, events = (a.events ?? []).filter((e) => e.t === a.ticker), halts = suspendSpans(events, today);
  // HOSE, HNX khớp ATC tới 14:45; UPCoM tới 15:00.
  const over = a.minute >= (a.exchange?.toUpperCase() === "UPCOM" ? 900 : 885), next = isOpen(cal, today) && !over ? today : shift(cal, today, 1);
  // Phiên cuối đã qua vẫn giữ: sau ngày đó mã không còn mua bán được, không phải trở lại bình thường.
  const leaves = events.filter((e) => e.cat === "LAST_TRADE" && !(a.traded && a.traded > e.date) && (!e.disclosed || e.disclosed <= today)).map((e) => ({ date: e.date, kind: exitKind(events, e) })).filter((e) => e.kind !== "transfer").sort((x, y) => x.date.localeCompare(y.date));
  const leave = leaves.find((e) => e.date >= today) ?? leaves[leaves.length - 1];
  const lists = events.filter((e) => e.cat === "LISTING" && e.date >= shift(cal, today, -5)).map((e) => e.date).sort();
  return {
    ticker: a.ticker, today, next, pm: a.minute >= 780, halts, rights: rightsOf(events, cal, halts, today), earnings: earningsOf(a.kqkd, a.ticker, today), exit: leave ? { date: leave.date, sure: leave.kind === "delist" } : null,
    listing: lists[0] ?? null, meetings: [...new Set(events.flatMap((e) => (e.meeting && e.meeting >= today ? [e.meeting] : [])))].sort(),
    missing: { corp: a.events ? (events.length ? null : "Kho sự kiện chưa có dữ liệu của mã này") : a.corpError ? "Không tải được lịch sự kiện" : "Đang tải lịch sự kiện", earnings: a.kqkd ? null : a.kqkdError ? "Không tải được lịch KQKD" : "Đang tải lịch KQKD" }, cal, ...(a.refine ? { fix: true } : {}), ...(a.sources ? { status: statusOf(events, today) } : {}),
  };
}

/** Đợt quyền đầu tiên mà lệnh ở phiên `at` còn liên quan (ngày GDKHQ từ `at` trở đi, kể cả đúng ngày). */
export const rightFrom = (m: TimeEvents, at: string) => m.rights.find((r) => r.ex >= at) ?? null;
/** T-312: đợt quyền còn ở phía trước. Khác `rightFrom` đúng một ngày: vào ngày GDKHQ thì bỏ đợt vừa hết quyền để không che đợt sau. */
export const rightAhead = (m: TimeEvents, at: string) => (m.fix ? m.rights.find((r) => r.ex > at) ?? null : rightFrom(m, at));
/** Phiên cuối cùng còn mua được mà hàng vẫn về kịp để bán trước GDKHQ; null nếu không còn phiên nào trong 15 phiên trước đó. */
export function lastEntry(m: TimeEvents, r: Right): string | null {
  let d = r.lastCum;
  for (let i = 0; i < 15; i++, d = shift(m.cal, d, -1)) { const v = arrivalOf(m.cal, m.halts, d); if (v?.sellable && v.sellable <= r.lastCum) return d; }
  return null;
}
export type EntryTone = "ok" | "late" | "none" | "halt" | "unknown";
/** Mua phiên `d` thì có kịp bán trước đợt quyền kế tiếp không. */
export function entryTone(m: TimeEvents, d: string, limit?: { r: Right; last: string | null }): EntryTone {
  if (inSpans(m.halts, d) || m.exit) return "halt";
  const r = limit?.r ?? rightFrom(m, d); if (!r || d >= r.ex) return "none";
  if (r.conflict) return "unknown";
  const last = limit ? limit.last : lastEntry(m, r); return last && d <= last ? "ok" : "late";
}

export interface Read { chips: { tone: Tone; text: string }[]; /** Câu chính. */ main: string; /** Phần phụ, chữ nhạt. */ note: string }
const SOURCE = "nguồn lịch chính chưa có", oneText = (r: Right) => `CafeF ghi GDKHQ ${day(r.ex)} (${gets(r)}), ${SOURCE}`, askText = (r: Right) => (r.ask?.length ? ` CafeF còn ghi ${r.ask.join(" và ")} cùng ngày, ${SOURCE}.` : "");
const kqText = (e: Earnings) => `${e.label} dự kiến ≈${day(e.from)}–${day(e.to)}`;
const pending = (m: TimeEvents) => m.earnings.find((e) => !e.reported && !e.overdue) ?? null;
const kqNote = (m: TimeEvents) => { const late = m.earnings.find((e) => e.overdue), k = pending(m); return late ? `${late.label} đã quá khoảng dự kiến, chưa ghi nhận công bố.` : k ? `Mốc sau: ${kqText(k)}.` : m.missing.earnings ? `${m.missing.earnings}.` : "Chưa có ngày dự kiến KQKD."; };
const guess = (m: TimeEvents, a: string, b: string) => (m.cal.guessed(a, b) ? " Lịch nghỉ lễ trong khoảng này là dự kiến." : "");

/** Câu đọc khi CHƯA CÓ HÀNG, hỏi về phiên `d` (mặc định phiên kế tiếp còn đặt lệnh được). */
export function readEntry(m: TimeEvents, d = m.next): Read {
  if (m.missing.corp) return { chips: [{ tone: "neutral", text: "Thiếu dữ liệu" }], main: `${m.missing.corp}, nên chưa thể nói có mốc nào gần hay không.`, note: kqNote(m) };
  if (!isOpen(m.cal, d)) return { chips: [{ tone: "neutral", text: "Thị trường nghỉ" }], main: `${day(d)} không có phiên giao dịch.`, note: "" };
  if (inSpans(m.halts, d)) { const s = m.halts.find((x) => x.from <= d && d <= x.to)!; return { chips: [{ tone: "sell", text: "Đứng ngoài" }], main: `Mã tạm ngừng giao dịch từ ${day(s.from)}${s.to === OPEN_END ? ", chưa có ngày trở lại" : s.to === s.from ? "" : ` tới ${day(s.to)}`}, không mua được.`, note: "" }; }
  if (m.exit && d > m.exit.date) return { chips: [{ tone: "sell", text: "Đứng ngoài" }], main: `Phiên giao dịch cuối là ${day(m.exit.date)}, sau đó ${m.exit.sure ? "mã không còn giao dịch" : "chưa rõ mã giao dịch ở đâu"}.`, note: "" };
  if (m.exit) return { chips: [{ tone: "sell", text: "Đứng ngoài" }], main: `${day(m.exit.date)} là phiên giao dịch cuối${m.exit.sure ? " vì mã rời sàn" : ", chưa rõ mã chuyển sang sàn nào"}.`, note: "" };
  const v = arrivalOf(m.cal, m.halts, d); if (!v) return { chips: [], main: "", note: "" };
  const past = d < m.next, when = d === m.today ? `hôm nay ${day(d)}` : d === m.next ? `phiên kế ${day(d)}` : day(d), part = v.lag === 2 ? "chiều " : "";
  let main = `${past ? "Nếu đã mua" : "Mua"} ${when}, ${v.halted ? `hàng về ${day(v.arrive)} nhưng mã tạm ngừng, ${v.sellable ? `bán được sớm nhất ${day(v.sellable)}` : "chưa có ngày giao dịch lại"}` : `hàng về ${part}${day(v.arrive)}`}.`;
  const chips: Read["chips"] = [], r = rightFrom(m, d); let to = v.sellable ?? v.arrive;
  if (r && d < r.ex) {
    const last = lastEntry(m, r), tone = entryTone(m, d, { r, last }); if (r.ex > to) to = r.ex;
    if (tone === "unknown") { chips.push({ tone: "neutral", text: r.one ? "Quyền mới một nguồn" : "Ngày quyền lệch nguồn" }); main += r.one ? ` ${oneText(r)}, nên chưa tính hạn vào.` : ` Hai nguồn ghi ngày GDKHQ khác nhau (bản này: ${day(r.ex)}), nên chưa tính hạn vào.`; }
    else if (tone === "ok") { chips.push({ tone: "ok", text: "Kịp bán trước mốc" }); main += ` Hạn vào cuối để còn bán trước GDKHQ ${day(r.ex)}: ${day(last!)}.`; }
    else { chips.push({ tone: "late", text: "Không kịp bán trước mốc" }); main += ` Không kịp bán trước GDKHQ ${day(r.ex)}. Mua để giữ thì vẫn được nhận ${gets(r)}.`; }
    main += askText(r);
  } else {
    const gone = r && d === r.ex ? r : null;
    if (gone) { chips.push({ tone: "neutral", text: "Không còn quyền" }); main += ` Từ ${day(gone.ex)} mua không được nhận đợt quyền này.`; } else chips.push({ tone: "neutral", text: "Chưa ghi nhận mốc quyền" });
  }
  const k = pending(m), hit = k && v.sellable && d <= k.to && v.sellable >= k.from;
  const note = `${hit ? `Khoảng chờ hàng chạm ${kqText(k)}.` : kqNote(m)}${chips[0]?.text === "Chưa ghi nhận mốc quyền" ? " Đây không phải tín hiệu mua." : ""}${guess(m, d, to)}`;
  return { chips, main, note };
}

export interface Lot { /** Ngày mua. */ buy: string; /** Mức sai (đồng); null = chưa đặt. */ stop: number | null; /** Ngày đặt mức sai. */ setAt: string; /** T-312: phiên đã đóng cửa gần nhất lúc đặt mức sai, để biết sau này chuỗi giá có đổi gốc không. Lô cũ không có. */ at?: Anchor; /** T-312: ngày thấy giá tham chiếu lệch, tức giá đã đổi gốc sau khi đặt mức sai. */ moved?: string }
export interface Anchor { date: string; close: number; basis: string }
export interface Close { date: string; close: number }
/** T-312: dữ liệu để kiểm gốc giá. `ref` = giá tham chiếu của phiên hôm nay (null khi chưa vào phiên hoặc không có). */
export interface PriceCheck { basis: string | null; bars: readonly Close[]; ref: number | null; exchange: string | null; issues: readonly Issue[] }
const FULL = "ADJUSTED_CUMULATIVE", off = (a: number, b: number) => Math.abs(a / b - 1);
/** Giá tham chiếu hôm nay lệch đóng cửa phiên trước quá 1%: hôm nay là ngày đổi gốc. Không dùng cho UPCoM (tham chiếu là giá bình quân) và phiên đầu ở sàn mới. */
export function refMoved(m: TimeEvents, c: PriceCheck): boolean {
  if (!c.ref || !["HOSE", "HNX"].includes(c.exchange?.toUpperCase() ?? "") || m.listing === m.today) return false;
  const old = c.bars.filter((b) => b.date.slice(0, 10) < m.today), prev = old[old.length - 1], before = old[old.length - 2];
  if (!prev || prev.date.slice(0, 10) !== shift(m.cal, m.today, -1)) return false;
  // Bảng giá còn giữ số của phiên trước thì tham chiếu chính là đóng cửa của phiên trước nữa.
  return off(c.ref, prev.close) > 0.01 && !(before && off(c.ref, before.close) < 0.001);
}
/** Có phiên giảm sâu hơn biên độ sàn cho phép sau khi đặt mức sai: chỉ xảy ra khi giá đổi gốc mà chuỗi chưa điều chỉnh. */
function brokeLimit(m: TimeEvents, setAt: string, c: PriceCheck): boolean {
  const max = ["HOSE", "HNX"].includes(c.exchange?.toUpperCase() ?? "") ? 0.105 : 0.155;
  return c.bars.some((b, i) => { const d = b.date.slice(0, 10), p = c.bars[i - 1]; return d > setAt && p && d !== m.listing && p.date.slice(0, 10) === shift(m.cal, d, -1) && b.close < p.close * (1 - max); });
}
/** Quyền mua có giá phát hành từ giá đóng cửa phiên cuối trở lên thì sở không điều chỉnh giá tham chiếu, nên mức sai cũ vẫn dùng được. */
function keepsBase(r: Right, c: PriceCheck): boolean {
  if (r.cash || r.ask || !r.extra.length || !r.extra.every((x) => x.startsWith("quyền mua"))) return false;
  const close = c.bars.find((b) => b.date.slice(0, 10) === r.lastCum)?.close, list = c.issues.filter((i) => i.ex === r.ex && i.cat === "RIGHTS");
  return Boolean(close && list.length === r.extra.length && list.every((i) => i.price != null && i.price >= close));
}
/** Mốc giá để lưu cùng mức sai. Đúng ngày đổi gốc thì không lưu: chuỗi có thể đã hoặc chưa điều chỉnh phiên trước. */
export function anchorFor(m: TimeEvents, last: Close | null, c: PriceCheck | null): Anchor | null {
  if (!last || !c?.basis || (last.date.slice(0, 10) < m.today && (m.rights.some((r) => r.ex === m.today) || refMoved(m, c)))) return null;
  return { date: last.date.slice(0, 10), close: last.close, basis: c.basis };
}
export type StopState = { kind: "passed"; r: Right } | { kind: "moved"; by?: Right } | { kind: "unverified" } | null;
/** Mức sai còn so được với giá hiện tại không. `c` thiếu (tắt cờ): chỉ xét đợt quyền đã qua, như trước. */
export function stopState(m: TimeEvents, lot: Lot, c?: PriceCheck | null): StopState {
  if (!lot.stop) return null;
  const r = m.rights.find((x) => x.ex > lot.setAt && x.ex <= m.today && x.ex > lot.buy && !(c && keepsBase(x, c))); if (r) return r.one ? { kind: "moved", by: r } : { kind: "passed", r };
  if (!c) return null;
  if (lot.moved || (lot.setAt < m.today && refMoved(m, c)) || brokeLimit(m, lot.setAt, c)) return { kind: "moved" };
  if (!lot.at) return null;
  if (lot.at.basis !== FULL || c.basis !== FULL) return { kind: "unverified" };
  const now = c.bars.find((b) => b.date.slice(0, 10) === lot.at!.date)?.close; if (!now) return { kind: "unverified" };
  return off(now, lot.at.close) > 0.005 ? { kind: "moved" } : null;
}
/** Bán được lúc nào, tính từ `m.next`. Hàng T+2 về trong ngày nên chỉ bán được từ phiên chiều. */
function sellText(m: TimeEvents, v: Arrival): string {
  const at = m.next, live = at === m.today;
  if (m.exit && (at > m.exit.date || (v.sellable && v.sellable > m.exit.date))) return at > m.exit.date ? "Mã đã qua phiên giao dịch cuối." : `Hàng về sau phiên giao dịch cuối ${day(m.exit.date)}, không bán kịp.`;
  if (inSpans(m.halts, at)) { let d = at; for (let i = 0; i < 260 && inSpans(m.halts, d); i++) d = shift(m.cal, d, 1); if (v.sellable && v.sellable > d) d = v.sellable; return inSpans(m.halts, d) ? "Mã đang tạm ngừng, chưa có ngày giao dịch lại." : `Mã đang tạm ngừng, bán được sớm nhất ${day(d)}.`; }
  if (!v.sellable) return "Mã đang tạm ngừng, chưa có ngày giao dịch lại.";
  const noon = v.lag === 2 && !v.halted;
  if (v.sellable > at) return `Hàng chưa bán được, sớm nhất ${noon ? "chiều " : ""}${day(v.sellable)}.`;
  if (v.sellable === at && noon && !(live && m.pm)) return `Bán được từ chiều ${live ? "nay" : day(at)}.`;
  return live ? "Bán được ngay." : `Bán được từ phiên kế ${day(at)}.`;
}
/** Câu đọc khi ĐANG GIỮ lô `lot`. `last` = phiên đã đóng cửa gần nhất. */
export function readLot(m: TimeEvents, lot: Lot, last: Close | null, priceFirst = false, check?: PriceCheck | null): Read {
  const state = check && !m.missing.corp?.startsWith("Đang tải") ? stopState(m, lot, check) : null, doubt = state?.kind === "unverified" ? " Chưa đối chiếu được gốc giá." : "";
  if (state?.kind === "moved") return { chips: [{ tone: "late", text: "Kiểm lại mức sai" }], main: `Giá có thể đã đổi gốc sau ngày ${day(lot.setAt)} bạn đặt mức sai ${vnd(lot.stop!)}, nên chưa so được. Kiểm lại rồi nhập lại mức sai.`, note: m.missing.corp ? `${m.missing.corp}.` : state.by ? `${oneText(state.by)}.` : "Kho sự kiện chưa ghi nhận đợt quyền nào khớp." };
  // T-306: thiếu lịch sự kiện không được che cảnh báo giá. Đang tải thì chờ, vì lịch có thể cho biết giá vừa đổi gốc.
  if (priceFirst && m.missing.corp && !m.missing.corp.startsWith("Đang tải") && lot.stop && last && last.date >= lot.buy && last.close < lot.stop)
    return { chips: [{ tone: "sell", text: "Dưới mức sai" }], main: `Đóng cửa ${day(last.date)} là ${vnd(last.close)}, dưới mức sai ${vnd(lot.stop)} bạn đặt. ${m.missing.corp}, nên chưa kiểm được ngày hàng về và ngày quyền.${doubt}`, note: "Nếu mã vừa qua GDKHQ thì giá đã đổi gốc, cần nhập lại mức sai." };
  if (m.missing.corp) return { chips: [{ tone: "neutral", text: "Thiếu dữ liệu" }], main: `${m.missing.corp}, nên chưa kiểm được ngày hàng về và ngày quyền của lô này.`, note: kqNote(m) };
  const v = arrivalOf(m.cal, m.halts, lot.buy); if (!v) return { chips: [{ tone: "neutral", text: "Cần nhập lại" }], main: `${day(lot.buy)} mã không giao dịch. Chọn lại ngày mua.`, note: "" };
  const at = m.next, sell = sellText(m, v), bye = m.exit && at <= m.exit.date ? `${day(m.exit.date)} là phiên giao dịch cuối${m.exit.sure ? " vì mã rời sàn" : ", chưa rõ mã chuyển sang sàn nào"}.` : "";
  const st = state ?? stopState(m, lot, check), passed = st?.kind === "passed" ? st.r : null;
  if (passed) return { chips: [{ tone: "late", text: "Cần nhập lại mức sai" }], main: `Mức sai đặt trước ngày GDKHQ ${day(passed.ex)}, giá đã đổi gốc nên không so được nữa.`, note: sell };
  if (lot.stop && last && last.date >= lot.buy && last.close < lot.stop) return { chips: [{ tone: "sell", text: "Cảnh báo bán" }], main: `Đóng cửa ${day(last.date)} là ${vnd(last.close)}, dưới mức sai ${vnd(lot.stop)} bạn đặt. ${sell}${doubt}`, note: bye };
  if (m.exit) return { chips: [{ tone: "sell", text: bye ? "Mốc cần quyết" : "Đã hết phiên giao dịch" }], main: bye ? `${bye} ${sell}` : `Phiên giao dịch cuối là ${day(m.exit.date)}, ${m.exit.sure ? "mã không còn giao dịch" : "chưa rõ mã giao dịch ở đâu"}.`, note: "" };
  const r = rightAhead(m, at), left = r ? sessions(m.cal, at, r.lastCum) : 0, k = pending(m), stopNote = lot.stop ? "" : " Chưa đặt mức sai nên chưa cảnh báo theo giá.";
  if (r && at <= r.lastCum && !r.conflict) {
    if (v.sellable && v.sellable <= r.lastCum) {
      if (left <= 2) { const big = r.cash > 0 && last && r.cash / last.close >= 0.05; return { chips: [{ tone: "late", text: "Mốc cần quyết" }], main: `${r.lastCum === m.today ? "Hôm nay" : `Ngày ${day(r.lastCum)}`} là phiên cuối còn quyền: bán, hoặc giữ để nhận ${gets(r)}${r.cash ? " (trước thuế 5%)" : ""}.`, note: `${big ? "Các đợt từ 5% trở lên: giữ thêm 5 phiên kém VN-Index 2,5%, 108 đợt, số mô tả." : ""}${stopNote}`.trim() }; }
      return { chips: [{ tone: "neutral", text: "Theo dõi" }], main: `${sell} Phiên cần quyết: ${day(r.lastCum)}, bán hay giữ để nhận ${gets(r)}.${askText(r)}`, note: `${stopNote}${guess(m, at, r.ex)}`.trim() };
    }
    return { chips: [{ tone: "neutral", text: "Theo dõi" }], main: `${sell} Hàng về sau phiên cuối còn quyền ${day(r.lastCum)}, bạn sẽ nhận ${gets(r)}.`, note: stopNote.trim() };
  }
  return { chips: [{ tone: "neutral", text: "Theo dõi" }], main: `${sell}${r?.one ? ` ${oneText(r)}.` : r?.conflict ? ` Hai nguồn ghi ngày GDKHQ khác nhau (bản này: ${day(r.ex)}).` : k ? ` ${kqText(k)}.` : ""}`, note: stopNote.trim() };
}

export interface Upcoming { key: string; title: string; sub: string; est: boolean }
/** Danh sách mốc sắp tới (bản chữ của làn sự kiện). */
/** T-312: cổ tức tiền so với giá đóng cửa mới nhất, chỉ cho đợt sắp tới. `small`: dưới 5% và không kèm phần nào khác. */
export function cashShare(m: TimeEvents, r: Right, price: number | null | undefined): { text: string; small: boolean } | null {
  if (!m.fix || !r.cash || r.ex <= m.today || !price || !(price > 0)) return null;
  const v = Math.round((r.cash / price) * 1000) / 10; return { text: `${v.toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`, small: v < 5 && !r.extra.length };
}
export function upcoming(m: TimeEvents, more: readonly (Upcoming & { at: string })[] = [], o: { /** Chưa có hàng: nhắc hạn mua cuối. */ entry?: boolean; price?: number | null } = {}): Upcoming[] {
  const out: (Upcoming & { at: string })[] = [...more], left = (d: string) => { const n = sessions(m.cal, m.today, d); return d === m.today ? "hôm nay" : n > 0 ? `còn ${n} phiên` : [0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay()) ? "cuối tuần này" : "ngày nghỉ tới"; }, add = (at: string, key: string, title: string, sub: string, est = false) => out.push({ at, key, title, sub, est });
  for (const r of m.rights) {
    const lim = m.fix && o.entry && !m.exit && !r.conflict && r.ex > m.today ? lastEntry(m, r) : null, pc = cashShare(m, r, o.price); if (lim && lim >= m.next) add(lim, `lim-${r.ex}`, `Phiên cuối mua còn kịp bán ${day(lim)}`, `${left(lim)} · trước GDKHQ ${day(r.ex)}`);
    if (r.lastCum >= m.today) add(r.lastCum, `cum-${r.ex}`, `Phiên cuối còn quyền ${day(r.lastCum)}`, `${left(r.lastCum)} · ${r.one ? "mới CafeF ghi" : r.conflict ? "lệch nguồn" : "đã công bố"}`);
    if (r.ex >= m.today) add(r.ex, `ex-${r.ex}`, `GDKHQ ${day(r.ex)}`, `${left(r.ex)} · ${gets(r)}${pc ? ` · ${pc.text} giá đóng cửa, trước thuế` : ""}${r.one ? " · mới CafeF ghi" : r.ask ? ` · CafeF còn ghi ${r.ask.join(" và ")}` : ""}`);
    if (r.pay && r.pay >= m.today) add(r.pay, `pay-${r.ex}`, `Tiền về ${day(r.pay)}`, `${left(r.pay)} · ${vnd(r.cash)}`);
  }
  for (const e of m.earnings) if (!e.reported) { const a = sessions(m.cal, m.today, e.from), b = sessions(m.cal, m.today, e.to); add(e.overdue ? m.today : e.from, `kq-${e.label}`, `${e.label} ≈${day(e.from)}–${day(e.to)}`, e.overdue ? "quá khoảng dự kiến, chưa công bố" : a <= 0 ? `đang trong khoảng, còn ${Math.max(0, b)} phiên · ước tính` : `${a}–${b} phiên · ước tính`, true); }
  for (const s of m.halts) if (s.to >= m.today) add(s.from, `halt-${s.from}`, `Tạm ngừng ${day(s.from)}${s.to === OPEN_END ? "" : `–${day(s.to)}`}`, s.to === OPEN_END ? "chưa có ngày trở lại" : "không mua bán được");
  if (m.listing) add(m.listing, "list", `Phiên đầu sàn mới ${day(m.listing)}`, m.listing > m.today ? left(m.listing) : "đã giao dịch");
  if (m.exit && m.exit.date >= m.today) add(m.exit.date, "exit", `Phiên giao dịch cuối ${day(m.exit.date)}`, left(m.exit.date));
  for (const d of m.meetings.slice(0, 1)) add(d, "agm", `Họp cổ đông ${day(d)}`, left(d));
  for (const s of m.status ?? []) add("", s.key, s.title, s.sub);
  return out.sort((a, b) => a.at.localeCompare(b.at)).map(({ at: _at, ...x }) => x);
}

/** "32,5", "32.500", "32500" -> 32500 đồng; rỗng hoặc sai -> null. Số dưới 1.000 hiểu là nghìn đồng, như trên bảng giá. */
export function parsePrice(text: string): number | null {
  const s = text.trim(); if (!/^\d[\d.,]*$/.test(s)) return null;
  const v = /^\d{1,3}([.,]\d{3})+$/.test(s) ? Number(s.replace(/[.,]/g, "")) : Number(s.replace(",", "."));
  return Number.isFinite(v) && v > 0 ? Math.round(v < 1000 ? v * 1000 : v) : null;
}
