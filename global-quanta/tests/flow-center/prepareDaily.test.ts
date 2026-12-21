import { describe, expect, it } from "vitest";
import { prepareClosedDaily, GAP_BREAK_DAYS } from "../../src/lib/flow-center/prepareDaily";
import { series, dayStr } from "./_fixture";

describe("prepareClosedDaily", () => {
  it("giữ chuỗi sạch nguyên vẹn, segmentStart chỉ ở nến đầu", () => {
    const p = prepareClosedDaily({ bars: series(50) });
    expect(p.bars.length).toBe(50); expect(p.excluded).toEqual([]);
    expect(p.segmentStart.filter(Boolean).length).toBe(1); expect(p.segmentStart[0]).toBe(true);
    expect(p.asOf).toBe(p.bars[49].date);
  });
  it("loại nến dở (nến cuối) và ghi lý do", () => {
    const b = series(30), p = prepareClosedDaily({ bars: b, lastPartial: true });
    expect(p.bars.length).toBe(29); expect(p.excluded).toEqual([{ date: b[29].date, reason: "partial" }]); expect(p.asOf).toBe(b[28].date);
  });
  it("hồi phát: bỏ mọi nến sau replayDate", () => {
    const b = series(30), p = prepareClosedDaily({ bars: b, replayDate: b[19].date });
    expect(p.bars.length).toBe(20); expect(p.excluded.length).toBe(10); expect(p.excluded.every((e) => e.reason === "future")).toBe(true);
  });
  it("giá 0 / âm / NaN / H<L / KL âm bị loại (badPrice); ngày trùng giữ nến đầu", () => {
    const b = series(10);
    const bad = [{ ...b[1], close: 0 }, { ...b[2], high: NaN }, { ...b[3], volume: -1 }, { ...b[4], high: b[4].low - 1 }];
    const dup = { ...b[5], close: b[5].close * 1.5 };
    const p = prepareClosedDaily({ bars: [b[0], bad[0], bad[1], bad[2], bad[3], b[5], dup, ...b.slice(6)] });
    expect(p.excluded.filter((e) => e.reason === "badPrice").length).toBe(4);
    expect(p.excluded.filter((e) => e.reason === "duplicate").length).toBe(1);
    expect(p.bars.find((x) => x.date === b[5].date)!.close).toBe(b[5].close);
  });
  it("sắp xếp tăng theo ngày khi đầu vào lộn xộn", () => {
    const b = series(20), p = prepareClosedDaily({ bars: [...b].reverse() });
    expect(p.bars.map((x) => x.date)).toEqual(b.map((x) => x.date));
  });
  it(`đứt đoạn khi cách > ${GAP_BREAK_DAYS} ngày lịch; Tết 9 ngày thì không đứt`, () => {
    const tet = series(40, 3, { gapAt: 20, gapDays: 9 }), p1 = prepareClosedDaily({ bars: tet });
    expect(p1.segmentStart.filter(Boolean).length).toBe(1);
    const susp = series(40, 3, { gapAt: 20, gapDays: 20 }), p2 = prepareClosedDaily({ bars: susp });
    expect(p2.segmentStart.filter(Boolean).length).toBe(2); expect(p2.segmentStart[20]).toBe(true);
  });
  it("rỗng -> rỗng, asOf null", () => {
    const p = prepareClosedDaily({ bars: [] }); expect(p.bars).toEqual([]); expect(p.asOf).toBeNull();
    expect(dayStr(0)).toBe("2024-01-02");
  });
});
