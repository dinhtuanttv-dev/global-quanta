// Nền giá · nến Tuần và hai khung: khoá thứ Hai trùng biểu đồ, tuần chưa hết là tạm tính, LCP chiếu từ Ngày.
import { describe, expect, it } from "vitest";
import { aggregateToWeekly } from "../../ta-command-center/TimeframeController";
import { buildBaseMaps, ruleNotes } from "./frames";
import { FPT, MRNA, PICTURE_DAY, fromCloses, upTo } from "./testkit";
import { mondayOf, weeklyBars } from "./weekly";

describe("Nền giá · nến Tuần", () => {
  it("trùng từng nến với nến tuần của biểu đồ", () => {
    for (const bars of [FPT, MRNA]) expect(weeklyBars(bars).bars).toEqual(aggregateToWeekly(bars));
  });
  it("ngày của tuần = thứ Hai, kể cả qua năm mới", () => {
    expect(["2026-12-14", "2026-12-18", "2026-12-20", "2025-01-01"].map(mondayOf)).toEqual(["2026-12-14", "2026-12-14", "2026-12-14", "2024-12-30"]);
  });
  it("tuần cuối đã hết hay chưa", () => {
    const fri = upTo(FPT, "2026-12-18"), thu = upTo(FPT, "2026-12-17"), closed = (b: typeof FPT, o = {}) => weeklyBars(b, o).lastClosed;
    expect(closed(fri)).toBe(true);
    expect(closed(fri, { lastDate: "2026-12-17" })).toBe(false);   // phiên thứ Sáu còn chạy
    expect(closed(thu)).toBe(false);                               // có thể còn thứ Sáu, hoặc nghỉ lễ: không đoán
    expect(closed(thu, { weekClosed: true })).toBe(true);          // người gọi biết là tuần nghỉ lễ
    expect(closed(thu, { lastDate: "2026-12-21" })).toBe(true);    // đã sang tuần sau
    expect(closed(fri, { weekClosed: false })).toBe(false);
    expect(weeklyBars([])).toEqual({ bars: [], lastClosed: false });
  });
  it("nến ngày hỏng không làm hỏng cả tuần", () => {
    const dirty = [...FPT]; dirty.splice(300, 0, { ...FPT[300], date: "2024-10-19", high: NaN });
    expect(weeklyBars(dirty).bars).toEqual(weeklyBars(FPT).bars);
    expect(buildBaseMaps(dirty).W.warnings.find((w) => w.code === "BAD_BARS")?.dates).toEqual(["2024-10-19"]);
  });
});

describe("Nền giá · hai khung", () => {
  const { D, W } = buildBaseMaps(upTo(MRNA, PICTURE_DAY), { priceBasis: "ADJUSTED_CUMULATIVE" });
  it("MRNA 18/12/2026 khung Tuần", () => {
    expect([D.tf, W.tf, W.asOf, W.lastClosed, W.stage.now]).toEqual(["D", "W", "2026-12-14", true, "S2"]);
    expect(W.bases.map((b) => [b.label, b.startDate, b.endDate, b.hv])).toEqual([["Nền 1", "2026-01-19", "2026-06-15", true], ["Nền 2", "2026-07-06", "2026-08-17", true]]);
    expect(W.current?.label).toBe("Nền 3 · 5 tuần · 32%");
    expect(W.stop.now).toBeCloseTo(216.72, 2);
    expect(W.stop.now!).toBeLessThan(D.stop.now!);
    expect([W.hl52?.hi, W.hl52?.lo]).toEqual([D.hl52?.hi, D.hl52?.lo]);
  });
  it("LCP của khung Tuần là LCP khung Ngày ghim vào tuần chứa nó", () => {
    expect(D.lcp.length).toBe(5);
    expect(W.lcp.map((x) => [x.date, x.spreadPct])).toEqual(D.lcp.map((x) => [mondayOf(x.date), x.spreadPct]));
    expect(W.lcp.map((x) => W.dates[x.index])).toEqual(W.lcp.map((x) => x.date));
    expect(W.events.filter((e) => e.type === "lcp").length).toBe(5);
    expect(W.events.every((e, i) => i === 0 || W.events[i - 1].index <= e.index)).toBe(true);
  });
  it("tuần chưa hết: phá vỡ tuần là tạm tính, khung Ngày cùng lúc đã chắc", () => {
    // FPT vượt pivot 106,07 ngày thứ Sáu 29/11/2024; nền tuần 103,77 bị vượt trong cùng tuần
    const bars = upTo(FPT, "2024-11-29"), done = buildBaseMaps(bars), open = buildBaseMaps(bars, { weekClosed: false });
    expect(done.W.bases.map((b) => [b.endDate, b.provisional])).toEqual([["2024-11-25", false]]);
    expect(open.W.bases.map((b) => [b.endDate, b.provisional])).toEqual([["2024-11-25", true]]);
    expect(open.W.warnings.map((w) => w.code)).toContain("LAST_BAR_OPEN");
    expect(open.W.events.filter((e) => e.type === "breakout").map((e) => e.provisional)).toEqual([true]);
    expect(open.D.bases.map((b) => b.provisional)).toEqual([false, false]);
    expect(open.W.lcp.map((x) => x.provisional)).toEqual(done.W.lcp.map(() => false));
  });
  it("phiên cuối còn chạy thì tuần cũng chưa hết, dù người gọi nói đã hết", () => {
    const r = buildBaseMaps(upTo(FPT, "2024-11-29"), { lastClosed: false, weekClosed: true });
    expect([r.D.lastClosed, r.W.lastClosed]).toEqual([false, false]);
  });
  it("nền IPO ở cả hai khung; điều kiện ngày niêm yết xét trên nến ngày", () => {
    const closes = [...Array.from({ length: 11 }, (_, i) => 100 + 4 * i), ...Array.from({ length: 25 }, (_, i) => 125 + (i % 4))], bars = fromCloses(closes, "2024-01-11"); // thứ Năm
    const kinds = (listingDate: string) => { const r = buildBaseMaps(bars, { listingDate }); return [r.D.current?.label ?? null, r.W.current?.label ?? null]; };
    expect(kinds("2024-01-11")).toEqual(["Nền IPO · 5 tuần · 12%", "Nền IPO · 5 tuần · 12%"]);
    expect(kinds("2024-01-03")).toEqual([null, null]); // hụt 8 ngày đầu
  });
  it("chuỗi rỗng", () => {
    const r = buildBaseMaps([]);
    expect([r.D.asOf, r.W.asOf, r.D.dates.length, r.W.dates.length]).toEqual([null, null, 0, 0]);
    expect(r.W.warnings.map((w) => w.code)).toContain("EMPTY");
  });
  it("ghi chú quy tắc theo khung", () => {
    expect(ruleNotes("D")).toEqual([]);
    expect(ruleNotes("W").join(" ")).toMatch(/30 tuần.*10 tuần.*LCP chiếu từ khung Ngày.*ATR 14 tuần/);
    expect(ruleNotes("M").join(" ")).toContain("chiếu từ khung Tuần");
    expect(ruleNotes("5m")).toEqual(ruleNotes("1H"));
    expect(ruleNotes("5m").join(" ")).toContain("Không tính nền trong ngày");
  });
});
