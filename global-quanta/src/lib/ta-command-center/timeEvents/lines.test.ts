// T-301/T-302/T-303: vạch dọc nhỏ lại, cổ phiếu mới trên làn quyền, Timeline trên làn mua. Ca thật cuối 12/2026: ABB, TCB, MWG, BMP, IDC, FPT.
import { describe, expect, it } from "vitest";
import { makeVnTradingCalendar } from "../../cotuc/vn-trading-calendar";
import type { TimelineRow } from "../../cotuc/buy-timeline";
import type { CorpEvent } from "../../events/calendar";
import type { KqkdCalendar } from "../../kqkd/types";
import { buildLanes, paintGuides, paintLanes, paintTet, type LaneScene } from "./lanes";
import { buildTimeEvents, shift, upcoming, type SessionCalendar, type TimeEvents } from "./model";
import { readPlan, type ToEvent } from "./plan";
import { shareNote, shareUpcoming, usable, type Issue } from "./shares";

const base = makeVnTradingCalendar({ from: "2026-01-01", to: "2027-12-31", holidays: new Set(["2026-01-01", "2027-01-01"]), rules: new Set() } as never), cal: SessionCalendar = { isTradingDay: (n) => base.isTradingDay(n), guessed: () => false };
const ev = (o: Partial<CorpEvent>) => ({ id: "x", t: "ABB", type: "", title: "", disclosed: "2026-11-27", date: "2026-12-03", ex: "2026-12-03", record: null, pay: null, meeting: null, end: null, cash: null, ratio: null, ...o }) as CorpEvent;
const kq = (row: object = {}, t = "ABB") => ({ current: { quarter: { label: "Q4/2026" }, rows: [{ t, status: "UPCOMING", date: null, expected: "2027-01-28", band: ["2027-01-26", "2027-02-01"], ...row }] }, next: { quarter: { label: "Q1/2027" }, rows: [] } }) as unknown as KqkdCalendar;
const make = (events: CorpEvent[], o: { today?: string; kqkd?: KqkdCalendar | null; minute?: number } = {}) => buildTimeEvents({ ticker: "ABB", today: o.today ?? "2026-12-28", minute: o.minute ?? 600, exchange: "HOSE", events, kqkd: o.kqkd === undefined ? kq() : o.kqkd, cal });
const bonus = ev({ cat: "BONUS", ratio: 12 }), rights = ev({ cat: "RIGHTS", ratio: 50, end: "2027-01-15" }), m = make([bonus, rights]);
const issue = (o: Partial<Issue> = {}): Issue => ({ ex: "2026-12-03", cat: "BONUS", ratio: 12, disclosed: "2026-11-27", due: null, price: null, listing: "2027-01-25", basis: "ESTIMATED_OWN", listed: false, late: false, skipLoss: null, ...o });
const abb = [issue(), issue({ cat: "RIGHTS", ratio: 50, due: "2027-01-15", price: 10000, listing: "2027-03-22", basis: "ESTIMATED_MARKET", skipLoss: 0.131 })];
const dates = (() => { const out: string[] = []; for (let d = "2026-10-15"; d <= "2026-12-28"; d = shift(cal, d, 1)) out.push(d); return out; })(), at = { mode: "entry" as const, sel: null, buy: null, compact: false };
const scene = (e: Parameters<typeof buildLanes>[4] = {}, o: object = {}, t: TimeEvents = m) => buildLanes(t, dates, "D", { ...at, ...o }, e);

/** Canvas giả: ghi lại chữ và mọi nét dọc (x, chiều cao). */
function rec(H: number) {
  const texts: string[] = [], tall: number[] = []; let from: [number, number] | null = null, seg: number[] = [];
  const ctx = new Proxy({} as Record<string, unknown>, { get: (o, k: string) => k === "measureText" ? (s: string) => ({ width: s.length * 6 }) : k === "createLinearGradient" ? () => ({ addColorStop: () => {} }) : k === "fillText" ? (s: string) => texts.push(s) : k === "beginPath" ? () => { seg = []; }
    : k === "moveTo" ? (x: number, y: number) => { from = [x, y]; } : k === "lineTo" ? (x: number, y: number) => { if (from && from[0] === x) seg.push(Math.abs(y - from[1])); from = [x, y]; } : k === "stroke" ? () => { tall.push(...seg); seg = []; } : k in o ? o[k] : () => {}, set: (o, k: string, v) => { o[k] = v; return true; } });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, texts, tall, H };
}
const W = 840, last = dates.length - 1, xAt = (step: number, right: number) => (p: number) => W - right * step + (p - last) * step, guides = (s: LaneScene, price: boolean) => { const r = rec(400); paintGuides(r.ctx, W, 400, s, xAt(10, 30), price); paintTet(r.ctx, W, 400, s, xAt(10, 30), price); return r; };
const tet = { before: "2027-02-03", label: "Nghỉ Tết", far: "Nghỉ Tết ›" } as never;

describe("T-301 vạch dọc", () => {
  it("pane giá: không còn vạch chạy suốt chiều cao; phiên đang rê không có vạch", () => {
    const hover = guides(scene({ tet }, { sel: "2026-12-10" }), true), pin = guides(scene({ tet }, { sel: "2026-12-10", pinned: true }), true);
    expect(hover.tall).toEqual([24, 10, 10]); expect(Math.max(...pin.tall)).toBe(24); expect(pin.tall).toContain(14);
  });
  it("pane làn: đang rê chỉ có vạch hôm nay; ghim thêm một vạch và chữ ghim", () => {
    expect(guides(scene({}, { sel: "2026-12-10" }), false).tall.length).toBe(1); expect(guides(scene({}, { sel: "2026-12-10", pinned: true }), false).tall.length).toBe(2);
    expect(scene({}, { sel: "2026-12-10", pinned: true }).bridge!.label).toBe("ghim 10/12 · bán được từ 14/12"); expect(scene({}, { sel: "2026-12-10" }).bridge!.label).toBe("bán được từ 14/12");
  });
  it("Ẩn vạch: không vẽ vạch, không chữ", () => { const r = guides(scene({ tet, lines: false }, { sel: "2026-12-10", pinned: true }), true); expect([r.tall, r.texts]).toEqual([[], []]); });
});

describe("T-302 cổ phiếu mới", () => {
  it("ABB: một thanh hai điểm cuối, quyền mua có hạn nộp tiền; ngày ước tính có ≈", () => {
    const [b, ...more] = scene({ issues: abb }).shares; expect(more).toEqual([]); expect(b.ends.map((e) => [e.label, e.est, e.due != null])).toEqual([["+12% cổ phiếu · giao dịch ≈25/01", true, false], ["quyền mua +50% cổ phiếu · giao dịch ≈22/03", true, true]]);
    expect(b.ex).toBe(dates.indexOf("2026-12-03"));
  });
  it("nhãn của cả hai điểm cuối đều hiện, kể cả khi điểm sau nằm ngoài mép phải", () => { const r = rec(120); paintLanes(r.ctx, W, 120, scene({ issues: abb }), xAt(10, 26)); expect(r.texts.join("|")).toContain("+12% cổ phiếu · giao dịch ≈25/01"); expect(r.texts.join("|")).toMatch(/\+50%[^|]*≈22\/03 ›/); });
  it("TCB: đã công bố thì không có ≈; vừa giao dịch vẫn có nhãn, qua 5 phiên thì mờ", () => {
    const t = issue({ ex: "2026-10-29", cat: "STOCK", ratio: 50, listing: "2026-12-25", basis: "ANNOUNCED", listed: true }); expect(scene({ issues: [t] }).shares[0]).toMatchObject({ faded: false, ends: [{ label: "+50% cổ phiếu · giao dịch 25/12", est: false }] });
    const r = rec(120); paintLanes(r.ctx, W, 120, scene({ issues: [t] }), xAt(10, 26)); expect(r.texts).toContain("+50% cổ phiếu · giao dịch 25/12");
    expect(scene({ issues: [{ ...t, listing: "2026-12-18" }] }).shares[0]).toMatchObject({ faded: true, ends: [{ label: "" }] });
  });
  it("câu đọc: mua sau GDKHQ thì không nhận; giữ từ trước thì nói phần nào chưa bán được; đăng ký quyền là điều kiện", () => {
    expect(shareNote(m, abb, { at: "2026-12-28", buy: null })).toBe("Mua phiên này không nhận cổ phiếu mới của đợt GDKHQ 03/12.");
    const h = shareNote(m, abb, { at: "2026-12-28", buy: "2026-12-01" }); expect(h).toContain("Phần nhận thêm 12% chưa bán được tới ≈25/01; số cổ phiếu tăng, tỷ lệ sở hữu không đổi."); expect(h).toContain("Nếu bạn đã đăng ký quyền mua 50%, cổ phiếu mới chưa bán được tới ≈22/03."); expect(h).toContain("không đăng ký thì mất khoảng 13,1% giá trị");
    expect(shareNote(m, abb, { at: "2026-12-28", buy: "2026-12-03" })).toBe(""); expect(h).not.toMatch(/nên bán|bán ngay/);
  });
  it("hết hạn nộp tiền thì thôi nhắc mất giá trị; quá ngày ước tính thì nói chưa công bố", () => {
    expect(shareNote(make([bonus], { today: "2027-01-18" }), abb, { at: "2027-01-18", buy: "2026-12-01" })).not.toContain("mất khoảng");
    expect(shareNote(make([bonus], { today: "2027-01-28" }), [issue({ late: true })], { at: "2027-01-28", buy: null })).toContain("đã quá ngày ước tính ≈25/01, chưa thấy công bố");
  });
  it("dữ liệu của mã khác, Gateway bản cũ hay dưới 5% thì không vẽ", () => { expect([usable({ ticker: "SJS", issues: abb }, "ABB"), usable({ ticker: "ABB" }, "ABB"), usable({ ticker: "ABB", issues: [issue({ ratio: 4 })] }, "ABB")]).toEqual([[], [], []]); expect(scene().shares).toEqual([]); });
  it("danh sách mốc có thêm ngày giao dịch, đúng thứ tự", () => { expect(upcoming(m, shareUpcoming(m, abb)).map((u) => u.title)).toEqual(["Cổ phiếu mới giao dịch ≈25/01", "KQKD Q4/2026 ≈26/01–01/02", "Cổ phiếu mới giao dịch ≈22/03"]); });
  it("nhãn quyền: tiền kèm cổ phiếu thì nói đủ, quyền mua có tỷ lệ", () => { const r = make([ev({ cat: "CASH", cash: 500, ex: "2027-01-05" }), ev({ cat: "STOCK", ratio: 20, ex: "2027-01-05" })]); expect(scene({}, {}, r).rights[0].label).toBe("GDKHQ 05/01 · 500 đ và cổ tức cổ phiếu 20%"); expect(m.rights[0].extra).toEqual(["cổ phiếu thưởng 12%", "quyền mua 50%"]); });
});

const row = (o: Partial<TimelineRow> = {}) => ({ id: "1", ticker: "ABB", kind: "EARNINGS", tier: "NEAR", status: "UPCOMING", eventDate: "2027-01-28", eventDateBasis: "HISTORICAL_LAG", windowId: "e1", entryFromDate: "2027-01-07", entryToDate: "2027-01-14", exitDate: "2027-01-27", winRate: 0.79, decisionLevel: null, ...o }) as TimelineRow;
const plain = make([ev({ cat: "LISTING", ex: null, date: "2020-01-01" })]), plan = (rows: TimelineRow[], t = plain, to: ToEvent[] = []) => readPlan(t, rows, to, false);
describe("T-303 Timeline", () => {
  it("MWG: còn ≤ 10 phiên thì vẽ đúng ngày của tab Timeline, ghi tham khảo, không in tỷ lệ thắng, không gọi là tối ưu", () => {
    const p = plan([row()]); expect(p.rail).toMatchObject({ from: "2027-01-07", to: "2027-01-14", exit: "2027-01-27", label: "Timeline ≈07/01–14/01 · tham khảo", proven: false }); expect(p.line).toContain("chưa chứng minh được hiệu quả"); expect(p.line).not.toMatch(/79|thắng|tối ưu/);
    const s = scene({ rail: p.rail }, {}, plain); expect(s.rail).toMatchObject({ a: last + 7, b: last + 12 }); expect(scene({ rail: p.rail }, { mode: "hold" }, plain).rail).toBeNull(); expect(buildLanes(plain, dates, "W", at, { rail: p.rail }).rail).toBeNull();
  });
  it("còn xa thì chỉ có câu và nút Xem", () => { const p = plan([row({ entryFromDate: "2027-01-14", entryToDate: "2027-01-20" })]); expect([p.rail, p.far?.from]).toEqual([null, "2027-01-14"]); });
  it("E3, E4: không vẽ trước khi có công bố thật", () => {
    const e4 = row({ windowId: "e4", entryFromDate: "2026-12-29", entryToDate: "2026-12-31", eventDate: "2027-01-28" }), p = plan([e4]); expect([p.rail, p.far]).toEqual([null, null]); expect(p.line).toContain("sau khi công bố thật");
    const done = make([ev({ cat: "LISTING", ex: null, date: "2020-01-01" })], { today: "2027-01-28", kqkd: kq({ status: "REPORTED", date: "2027-01-28" }) }); expect(plan([row({ windowId: "e4", entryFromDate: "2027-01-29", entryToDate: "2027-02-02" })], done).rail).not.toBeNull(); expect(plan([row({ entryToDate: "2027-02-02" })], done).line).toBe("");
  });
  it("Tránh: chỉ có câu", () => { const p = plan([row({ kind: "DIVIDEND", windowId: "w3", eventDateBasis: "ESTIMATED", decisionLevel: "AVOID" })]); expect([p.rail, p.far, p.line]).toEqual([null, null, "Timeline đang xếp Tránh với mẫu trước GDKHQ."]); });
  it("ngày KQKD thiếu hoặc lệch từ 3 phiên thì không vẽ", () => { for (const p of [plan([row({ eventDate: "2027-01-20" })]), plan([row()], make([bonus], { kqkd: null }))]) { expect(p.rail).toBeNull(); expect(p.line).toContain("chưa khớp"); } expect(plan([row({ eventDate: "2027-01-22" })]).rail).not.toBeNull(); });
  it("BMP: đạt kiểm định nhưng ngày ước tính thì nói rõ cả hai", () => { const p = plan([row({ kind: "DIVIDEND", windowId: "w1", tier: "VALIDATED", eventDateBasis: "ESTIMATED", eventDate: "2027-05-11", exitDate: "2027-05-11" })]); expect(p.rail).toMatchObject({ proven: true, label: "Timeline ≈07/01–14/01 · ngày ước tính" }); expect(p.line).toContain("Mẫu đạt kiểm định, ngày còn ước tính."); });
  it("đã có GDKHQ công bố thì bỏ khung dựng trên ngày ước tính", () => { const t = make([ev({ cat: "CASH", cash: 1000, ex: "2027-01-12" })]); expect(plan([row({ kind: "DIVIDEND", windowId: "w3", eventDateBasis: "ESTIMATED" })], t)).toEqual({ rail: null, line: "", far: null }); });
  it("một ray mỗi mã: đang trong khung trước, còn lại chỉ đếm; qua ngày cuối thì bỏ", () => {
    const now = row({ id: "2", windowId: "e2", entryFromDate: "2026-12-24", entryToDate: "2026-12-29" }), p = plan([row(), now]); expect(p.rail!.to).toBe("2026-12-29"); expect(p.line).toContain("đang trong khung"); expect(p.line).toContain("Còn 1 khung khác");
    const late = make([ev({ cat: "LISTING", ex: null, date: "2020-01-01" })], { today: "2026-12-29", minute: 900 }); expect(plan([row(), now], late).rail!.from).toBe("2027-01-07");
  });
  it("săn cổ tức: chỉ đánh dấu đúng phiên đầu sau công bố; IDC đã qua phiên đó thì nói rõ", () => {
    const e = { ex: "2027-01-05", disclosed: "2026-12-25", qualifies: true, entryDate: "2026-12-28" }; expect(plan([row()], plain, [e]).rail).toMatchObject({ from: "2026-12-28", to: "2026-12-28", exit: "2027-01-04" }); expect(plan([], plain, [e]).line).toContain("năm 2026 −0,5%");
    const gone = plan([row()], plain, [{ ...e, entryDate: "2026-12-24" }]); expect(gone.rail!.from).toBe("2027-01-07"); expect(gone.line).toContain("đã qua phiên vào 24/12"); expect(plan([], plain, [{ ...e, qualifies: false }]).line).toBe("");
  });
});
