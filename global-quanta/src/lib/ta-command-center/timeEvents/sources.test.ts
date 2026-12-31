// T-314 (cờ taTimeSources): quyền mới một nguồn được nhắc tới nhưng không tính hạn mua; nhãn trạng thái; tắt cờ y như trước.
import { describe, expect, it } from "vitest";
import { makeVnTradingCalendar } from "../../cotuc/vn-trading-calendar";
import type { CorpEvent } from "../../events/calendar";
import { buildLanes, type LaneExtras } from "./lanes";
import { buildTimeEvents, readEntry, readLot, upcoming, type SessionCalendar } from "./model";
import { sayEntry } from "./say";
import { mergeEvents, statusOf, type CafefRight, type MoreEvents } from "./sources";

const base = makeVnTradingCalendar({ from: "2026-01-01", to: "2027-12-31", holidays: new Set(["2026-01-01", "2027-01-01"]), rules: new Set() } as never), cal: SessionCalendar = { isTradingDay: (n) => base.isTradingDay(n), guessed: () => false };
const ev = (o: Partial<CorpEvent> = {}) => ({ id: "x", t: "AAA", cat: "STOCK", type: "", title: "", disclosed: "2026-12-10", date: "2027-01-05", ex: "2027-01-05", record: null, pay: null, meeting: null, end: null, cash: null, ratio: 5, ...o }) as CorpEvent;
const cf = (o: Partial<CafefRight> = {}): CafefRight => ({ ex: "2027-01-05", cat: "RIGHTS", cash: null, ratio: 50, reported: "2026-12-25", title: "tin", ...o });
const more = (cafef: CafefRight[], events: CorpEvent[] = []): MoreEvents => ({ at: "2026-12-31T07:00:00Z", events, cafef });
const make = (events: CorpEvent[], sources = true, today = "2026-12-31") => buildTimeEvents({ ticker: "AAA", today, minute: 600, exchange: "HOSE", events, corpError: null, kqkd: null, cal, refine: true, sources });
const D = "2026-12-31", lanes = (m: ReturnType<typeof make>, compact = false) => buildLanes(m, dates, "D", { mode: "entry", sel: null, buy: null, compact }, { v2: { clear: 0, stop: null } } as LaneExtras);
const dates = Array.from({ length: 306 }, (_, i) => new Date(Date.parse("2026-03-01T00:00:00Z") + i * 864e5)).filter((d) => ![0, 6].includes(d.getUTCDay())).map((d) => d.toISOString().slice(0, 10));
const old = ev({ id: "o", cat: "LISTING" as never, ex: null, date: "2020-01-01", ratio: null });
const warn = (o: Partial<CorpEvent> = {}) => ev({ id: "w", cat: "WARNING" as never, ex: null, date: "2026-11-30", disclosed: "2026-11-28", ratio: null, title: "Tổ chức kiểm toán có ý kiến ngoại trừ", ...o });

describe("VSC: nguồn chính có cổ tức cổ phiếu, CafeF ghi thêm quyền mua", () => {
  const evs = mergeEvents("AAA", [ev()], more([cf()])), m = make(evs), plain = make([ev()]);
  it("hạn mua và kết luận giống hệt khi chưa có phần CafeF, chỉ thêm câu", () => {
    const a = readEntry(m, D), b = readEntry(plain, D); expect(a.chips).toEqual(b.chips); expect(a.main.startsWith(b.main)).toBe(true); expect(a.main).toMatch(/CafeF còn ghi .*quyền mua.* nguồn lịch chính chưa có/);
    expect(sayEntry(m, D, a)).toEqual(sayEntry(plain, D, b));
  });
  it("làn một: nhãn đã xác nhận giữ chữ, phần chờ nguồn tách riêng có dấu hỏi", () => {
    const r = lanes(m).rights.find((x) => x.active)!; expect(r.ask).toMatch(/quyền mua.*\?/); expect(r.label).not.toMatch(/quyền mua/); expect(r.one).toBeUndefined(); expect(r.conflict).toBeFalsy();
  });
  it("thẻ Mốc ghi rõ nguồn", () => expect(JSON.stringify(upcoming(m))).toMatch(/CafeF còn ghi/));
});

describe("QNS: cả đợt mới chỉ CafeF đưa tin", () => {
  const m = make(mergeEvents("AAA", [old], more([cf({ cat: "CASH", cash: 1000, ratio: null, ex: "2027-01-08" })])));
  it("không nói kịp hay không kịp, nói rõ một nguồn", () => {
    const r = readEntry(m, D), s = sayEntry(m, D, r), all = [r.main, ...r.chips.map((c) => c.text), ...s.forms].join(" | ");
    expect(r.chips.some((c) => c.text === "Quyền mới một nguồn")).toBe(true); expect(all).not.toMatch(/kịp/i); expect(all).toMatch(/CafeF/); expect(s.tone).not.toBe("late");
  });
  it("nguồn chính có rồi thì trở lại đợt bình thường", () => {
    const x = make(mergeEvents("AAA", [ev({ cat: "CASH", cash: 1000, ratio: null, ex: "2027-01-08", date: "2027-01-08" })], more([]))), r = readEntry(x, D); expect(r.chips.some((c) => /một nguồn/.test(c.text))).toBe(false);
  });
  it("đang giữ, mức sai bị thủng vì quyền chưa xác nhận: không báo bán", () => {
    const x = make(mergeEvents("AAA", [old], more([cf({ cat: "STOCK", ratio: 100, ex: "2026-12-30" })]))), bars = [{ date: "2026-12-28", close: 17500 }, { date: "2026-12-31", close: 17600 }];
    const r = readLot(x, { buy: "2026-12-15", stop: 34000, setAt: "2026-12-29", at: { date: "2026-12-28", close: 35000, basis: "ADJUSTED_CUMULATIVE" } }, bars[1], true, { basis: "ADJUSTED_CUMULATIVE", bars, ref: null, exchange: "HOSE", issues: [] });
    expect(r.chips[0].text).toBe("Kiểm lại mức sai"); expect(r.main + r.note).toMatch(/CafeF ghi GDKHQ/);
  });
});

describe("nhãn trạng thái", () => {
  const t = "2026-12-31", s = (...e: CorpEvent[]) => statusOf(e, t).map((x) => [x.short, x.sub]);
  it("chưa thấy tin gỡ thì hiện, đã gỡ hoặc chưa tới ngày thì không", () => {
    expect(s(warn())).toEqual([["! cảnh báo từ 30/11", "chưa thấy tin gỡ"]]); expect(s(warn({ end: "2026-12-30" }))).toEqual([]); expect(s(warn({ end: "2027-02-01" }))[0][1]).toBe("tới 01/02/27");
    expect(s(warn({ date: "2027-01-10" }))).toEqual([]); expect(s(warn({ type: "suspend" }))).toEqual([]);
  });
  it("nặng xếp trước; cảnh báo có trước lần chuyển sàn thì nói rõ", () => {
    expect(s(warn(), warn({ id: "c", cat: "CONTROL" as never }))[0][0]).toMatch(/kiểm soát/); expect(s(warn(), ev({ cat: "LISTING" as never, ex: null, date: "2026-12-15" }))[0][1]).toMatch(/chuyển sàn 15\/12/);
  });
  it("ký quỹ chỉ lấy lý do dưới 6 tháng và tự hết sau 6 tháng", () => {
    const n = (date: string, title: string) => s(warn({ cat: "NO_MARGIN" as never, date, title })); expect(n("2026-07-07", "Thời gian niêm yết dưới 06 tháng.")).toHaveLength(1); expect(n("2026-06-01", "Thời gian niêm yết dưới 06 tháng.")).toEqual([]); expect(n("2026-07-07", "Chậm công bố BCTC")).toEqual([]);
  });
  it("lên làn một và thẻ Mốc khi bật cờ", () => { const m = make([old, warn()]); expect(lanes(m).status).toBe("! cảnh báo từ 30/11"); expect(JSON.stringify(upcoming(m))).toMatch(/Diện cảnh báo từ 30\/11/); });
});

it("tắt cờ: không có `more` thì trả đúng mảng cũ, mô hình không thêm trường nào", () => {
  const e = [ev(), warn()]; expect(mergeEvents("AAA", e, undefined)).toBe(e); const m = make(e, false); expect("status" in m).toBe(false); expect(JSON.stringify(lanes(m))).not.toMatch(/"(ask|one|status)"/);
});
