// @vitest-environment node
// Bước 3 — 4 mốc cảnh báo của mô hình: đường động cho phá vỡ, chiều theo mô hình tăng / giảm, mốc thiếu dữ liệu bị khoá có lý do.
import { describe, expect, it } from "vitest";
import { milestonesOf, noteIdFromKey, patternKeyOf } from "./milestones";
import { insightOf, noteIdOf } from "./patternInsights";
import { day, flatBars, pattern } from "./fixtures";

const bars = flatBars(40);
const lines = [
  { name: "Biên trên", i0: 0, p0: 110, i1: 39, p1: 106.1, d0: day(0), d1: day(39) },
  { name: "Biên dưới", i0: 0, p0: 90, i1: 39, p1: 93.9, d0: day(0), d1: day(39) },
];

describe("mốc cảnh báo mô hình", () => {
  it("tăng: phá vỡ = đường trên (động, giá tại nến cuối, ≥); pullback / thất bại ≤; mục tiêu ≥", () => {
    const ins = insightOf(pattern({ lines, levelAtBreakout: 106, failLevel: 98, targets: [120] }), { bars: { daily: bars, weekly: [] } });
    const m = milestonesOf(ins);
    expect(m.map((x) => [x.role, x.kind, x.price, x.disabled])).toEqual([
      ["breakout", "above", 106.1, null], ["pullback", "below", 106, null], ["fail", "below", 98, null], ["target1", "above", 120, null],
    ]);
    expect(m[0].trendline).toEqual({ d0: day(0), p0: 110, d1: day(39), p1: 106.1 });
  });
  it("giảm: phá vỡ = đường dưới, ≤; mốc thiếu dữ liệu bị khoá có lý do", () => {
    const ins = insightOf(pattern({ dir: "bear", lines, levelAtBreakout: null, failLevel: null, targets: [] }), { bars: { daily: bars, weekly: [] } });
    const m = milestonesOf(ins);
    expect(m[0]).toMatchObject({ role: "breakout", kind: "below", price: 93.9 });
    expect(m.slice(1).map((x) => x.disabled)).toEqual(["chưa phá vỡ — chưa có mức pullback", "chưa có mức thất bại", "chưa có mục tiêu"]);
  });
  it("khoá mô hình <-> id thẻ Smart Note", () => {
    const ins = insightOf(pattern(), { bars: { daily: bars, weekly: [] } });
    expect(patternKeyOf(ins)).toBe(`D|SYM_TRIANGLE|${day(0)}`);
    expect(noteIdFromKey(patternKeyOf(ins))).toBe(noteIdOf(ins.pattern));
  });
});
