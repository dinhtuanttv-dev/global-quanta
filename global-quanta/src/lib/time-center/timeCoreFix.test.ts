// T-291 (cờ timeCoreFix): 6 lỗi lõi lịch, trên ca thật IDC chuyển HNX sang HOSE 12/2026. Mỗi ca kiểm cả khi tắt cờ (y như trước).
import { describe, expect, it } from "vitest";
import { makeVnTradingCalendar } from "../cotuc/vn-trading-calendar";
import { OPEN_END, arrivalOf, exitKind, suspendSpans } from "./corpFacts";
import { buildTimeContext, calendarV2, settlementTime, type SourceSnapshot, type TimeCenterInput } from "./index";

const at = Date.parse("2026-12-28T10:00:00+07:00");
const ev = (over: Record<string, unknown>) => ({ id: "x", t: "IDC", ex: null, record: null, pay: null, meeting: null, end: null, disclosed: "2026-12-23", changed: null, ...over });
const ROWS = [
  ev({ id: "last", type: "lastTradeHnx", cat: "LAST_TRADE", label: "Ngày giao dịch cuối", title: "Ngày giao dịch cuối cùng trên HNX", date: "2026-12-23", end: "2026-12-23" }),
  ev({ id: "halt", type: "suspend", cat: "HALT", label: "Tạm ngừng giao dịch", title: "Tạm ngừng giao dịch cổ phiếu trên HNX từ ngày 24/12/2026 để chuyển sang niêm yết trên HOSE", date: "2026-12-24", end: "2026-12-25" }),
  ev({ id: "list", type: "listedHose", cat: "LISTING", label: "Niêm yết HOSE", title: "Ngày giao dịch đầu tiên trên HOSE", date: "2026-12-28", disclosed: "2026-12-25" }),
  ev({ id: "div", type: "DIVIDEND", cat: "CASH", label: "Cổ tức tiền", date: "2027-01-05", ex: "2027-01-05", record: "2027-01-06", pay: "2027-01-29", cash: 2000, check: { level: "CONFIRMED_2" } }),
] as never[];
const HALTS = suspendSpans(ROWS, "2026-12-28").map((s) => ({ ...s, knownAt: 0, reason: "Tạm ngừng giao dịch" }));
const corp = (rows = ROWS): SourceSnapshot => ({ source: "corporate", ticker: "IDC", archived: false, knownAt: at - 10, rows });
const kqkd = (band: [string, string]): SourceSnapshot => ({ source: "earnings", ticker: "IDC", archived: false, knownAt: at - 10, rows: [{ t: "IDC", fiscal: "2026Q3", status: "UPCOMING", date: null, source: null, expected: band[0], band, ownN: 8 }] });
const input = (over: Partial<TimeCenterInput> = {}): TimeCenterInput => ({
  ticker: "IDC", observedAt: at, priceBasis: "", v2: true, coreFix: true, halts: HALTS, sourceSnapshots: [corp()],
  calendar: { knownAt: at - 10, version: "g", from: "2026-01-01", to: "2027-12-31", holidays: new Set(["2026-01-01", "2027-01-01"]), rules: new Set(["2027-01-01"]) },
  bars: ["2026-12-22", "2026-12-23"].map((date) => ({ date, open: 34, high: 35, low: 33, close: 34, volume: 1000 })), ...over,
});
const run = (over: Partial<TimeCenterInput> = {}) => { const i = input(over), ctx = buildTimeContext(i); return { ctx, ...calendarV2(ctx, i) }; };
const kinds = (r: ReturnType<typeof run>) => r.agenda.events.map((e) => e.kind);

describe("T-291 lõi lịch", () => {
  it("1. mua IDC 23/12: hàng về 25/12 đúng lúc mã tạm ngừng, bán sớm nhất 28/12", () => {
    const s = run({ purchaseDate: "2026-12-23" }).agenda.settlement;
    expect([s.settlementDate.value, s.haltedAtSettlement.value, s.sellableDate?.value]).toEqual(["2026-12-25", true, "2026-12-28"]);
    expect(run({ purchaseDate: "2026-12-23", coreFix: undefined }).agenda.settlement.sellableDate).toBeUndefined();
  });
  it("1b. ngày mua tương lai tính được; ngày mã tạm ngừng và ngày nghỉ thì không", () => {
    const { ctx } = run();
    expect(settlementTime(ctx, "2026-12-30", true).settlementDate.value).toBe("2027-01-04"); // qua 01/01 và cuối tuần
    expect(settlementTime(ctx, "2026-12-30").settlementDate.value).toBeNull();
    expect(settlementTime(ctx, "2026-12-24", true).settlementDate.reason).toContain("tạm ngừng");
    expect(settlementTime(ctx, "2027-01-01", true).settlementDate.value).toBeNull();
  });
  it("2 + 3. lịch có phiên cuối, tạm ngừng, niêm yết; chuyển sàn không bị gọi là huỷ hẳn, hạn chế không bị gọi là tạm ngừng", () => {
    const on = run(), label = (k: string) => on.agenda.events.find((e) => e.kind === k)?.label.value;
    expect(kinds(on)).toEqual(expect.arrayContaining(["LAST_TRADE", "SUSPEND", "LISTING", "GDKHQ"]));
    expect(label("LAST_TRADE")).toContain("chuyển sàn");
    expect(on.agenda.events.find((e) => e.kind === "SUSPEND")?.to.value).toBe("2026-12-25");
    const strict = run({ sourceSnapshots: [corp([ev({ id: "h", type: "halt", cat: "HALT", date: "2026-12-01", end: "2027-12-01" })] as never[])] });
    expect(kinds(strict)).toEqual(["RESTRICTED"]);
    expect(kinds(run({ coreFix: undefined }))).toEqual(["GDKHQ", "RECORD", "PAY"]);
    // Bảng v1 không biết các loại mới.
    expect((on.calendar.events.value ?? []).map((e) => e.kind)).toEqual(["GDKHQ", "RECORD", "PAY"]);
  });
  it("4. quá khoảng dự kiến mà chưa có công bố thì không ghi đã qua, và không chiếm chỗ mốc gần nhất", () => {
    const sourceSnapshots = [corp(), kqkd(["2026-12-10", "2026-12-15"])];
    const on = run({ sourceSnapshots }), e = on.agenda.events.find((x) => x.kind === "KQKD")!;
    expect(e.status.value).toBe("OVERDUE"); expect(e.countdownText.value).toContain("chưa ghi nhận công bố");
    expect(on.agenda.upcoming).toContain(e); expect(on.agenda.nearest.value?.kind).not.toBe("KQKD");
    expect(run({ sourceSnapshots, coreFix: undefined }).agenda.events.find((x) => x.kind === "KQKD")!.status.value).toBe("PAST");
  });
  it("5. khoảng có ngày lễ theo quy tắc luôn mang nhãn ước tính, khoảng không có thì không", () => {
    const ex = (r: ReturnType<typeof run>) => r.agenda.events.find((x) => x.kind === "GDKHQ")!.sessions;
    expect(ex(run()).value).toBe(5); expect(ex(run()).quality).toBe("partial");
    expect(ex(run({ coreFix: undefined })).quality).toBe("ok");
    expect(settlementTime(run().ctx, "2026-12-28", true).settlementDate.quality).toBe("ok");
  });
  it("6. mốc lệch nguồn đến sớm hơn được nói ra ở mốc gần nhất", () => {
    const sourceSnapshots = [corp([{ ...(ROWS[3] as object), check: { level: "CONFLICT" } }] as never[]), kqkd(["2027-01-26", "2027-02-11"])];
    const on = run({ sourceSnapshots }).agenda.nearest;
    expect(on.value?.kind).toBe("KQKD"); expect(on.quality).toBe("partial"); expect(on.reason).toContain("2027-01-05");
    expect(run({ sourceSnapshots, coreFix: undefined }).agenda.nearest.reason).not.toContain("2027-01-05");
  });
});

describe("dữ kiện doanh nghiệp", () => {
  const cal = makeVnTradingCalendar({ from: "2026-01-01", to: "2027-12-31", holidays: new Set(["2027-01-01"]) });
  it("tạm ngừng chưa có ngày trở lại: để ngỏ, không bịa phiên bán được", () => {
    const open = suspendSpans([ev({ type: "suspend", date: "2026-12-24" })], "2026-12-28");
    expect(open).toEqual([{ from: "2026-12-24", to: OPEN_END }]);
    expect(arrivalOf(cal, open, "2026-12-23")).toMatchObject({ arrive: "2026-12-25", halted: true, sellable: null });
  });
  it("tin tạm ngừng chưa công bố tại ngày xem thì chưa tính", () => expect(suspendSpans(ROWS, "2026-12-22")).toEqual([]));
  it("không rõ lý do rời sàn thì nói không rõ", () => {
    const e = ev({ cat: "LAST_TRADE", date: "2026-12-23", title: "Ngày giao dịch cuối cùng trên HNX" });
    expect(exitKind([e], e)).toBe("unknown"); expect(exitKind(ROWS, e)).toBe("transfer");
  });
  it("luật T+3 cho lệnh trước 29/08/2022", () => expect(arrivalOf(makeVnTradingCalendar(), [], "2022-08-22")).toMatchObject({ lag: 3, arrive: "2022-08-25" }));
});
