import { describe, expect, it } from "vitest";
import { candlesFor, cumPolyline, cycleColumns, cycleSentences, laneBars, LANE_MAX, methodTag, pctPoints, reconMark, slotRatioText, strongestSlots } from "./pressureModel";
import { fixtureDetail, fixtureSessions } from "./pressureFixture";

describe("pressureModel", () => {
  it("điểm phần trăm và nhãn nguồn", () => {
    expect(pctPoints(0.123)).toBe("+12");
    expect(pctPoints(-0.3)).toBe("−30");
    expect(pctPoints(0)).toBe("0");
    expect(pctPoints(null)).toBe("—");
    expect(methodTag("LEE_READY")).toBe("ĐO");
    expect(methodTag("BVC")).toBe("ƯỚC LƯỢNG");
    expect(methodTag(null)).toBe("—");
    expect([reconMark("OK"), reconMark("MISMATCH"), reconMark("MISSING")]).toEqual(["✓", "!", "∅"]);
  });

  it("làn: thanh hai chiều, đặc khi Lee–Ready, gạch khi BVC; lệch số sàn không vẽ", () => {
    const s = fixtureSessions(20, { mismatchAt: 5 });
    const bars = laneBars(s, { width: 400, height: 64 });
    expect(bars).toHaveLength(20);
    expect(bars[5].drawn).toBe(false);
    expect(bars[19].solid).toBe(true);
    expect(bars[0].solid).toBe(false);
    for (const b of bars.filter((x) => x.drawn)) {
      expect(b.h).toBeLessThanOrEqual(30);
      if (b.up) expect(b.y + b.h).toBeCloseTo(32);
      else expect(b.y).toBe(32);
    }
    const clipped = laneBars([{ ...s[0], ratio: 0.9 }], { width: 10, height: 64 })[0];
    expect(clipped.h).toBeCloseTo(30);
    expect(LANE_MAX).toBe(0.33);
  });

  it("ô khớp định kỳ hiện —, ô khoá trần hiện ?", () => {
    const d = fixtureDetail("2026-12-18", { locked: true });
    expect(slotRatioText(d.slots[0])).toBe("—");
    expect(slotRatioText(d.slots[16])).toBe("—");
    expect(slotRatioText(d.slots[12])).toBe("?");
    expect(slotRatioText(d.slots[4])).toBe("−30");
    expect(slotRatioText(null)).toBe("");
  });

  it("khung mạnh nhất bỏ qua ô khớp định kỳ và ô khoá", () => {
    const { buy, sell } = strongestSlots(fixtureDetail("2026-12-18"));
    expect(buy?.label).toBe("09:30");
    expect(sell?.label).toBe("13:30");
    const locked = strongestSlots(fixtureDetail("2026-12-18", { locked: true }));
    expect(locked.sell?.label).toBe("10:00");
  });

  it("nến chỉ khớp khi khung chart là ngày", () => {
    const s = fixtureSessions(3);
    const bars = s.map((x) => ({ date: x.date, open: 1, high: 2, low: 0.5, close: 1.5 }));
    expect(candlesFor(s, bars, "1D")?.filter(Boolean)).toHaveLength(3);
    expect(candlesFor(s, bars, "1W")).toBeNull();
    expect(candlesFor(s, [], "1D")).toBeNull();
  });

  it("hình chu kỳ: cột trên dải p10–p90, đường luỹ kế, câu mô tả", () => {
    const d = fixtureDetail("2026-12-18");
    const { cols, yMax } = cycleColumns(d);
    expect(cols).toHaveLength(17);
    expect(cols[16].above).toBe(true);
    expect(yMax).toBe(832_000);
    expect(cumPolyline(d.cumToday, d.layout, 160, 70).split(" ")).toHaveLength(18);
    const lines = cycleSentences(d);
    expect(lines[0]).toMatch(/^Tới 14:30 đã khớp 84% KL phiên, bình thường là \d+%: tiền dồn về cuối phiên\.$/);
    expect(lines[1]).toBe("ATC chiếm 16% KL; 20 phiên trước thường 9%, mức p90 là 11%.");
    expect(cycleColumns({ ...d, recon: "MISMATCH" }).cols.every((c) => c.today === null)).toBe(true);
    expect(cycleColumns(null)).toEqual({ cols: [], yMax: 0 });
  });
});
