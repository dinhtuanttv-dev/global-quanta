// @vitest-environment node
// T-233 R3 — Độ chuẩn hình (mô tả, không phải xác suất thắng).
import { describe, expect, it } from "vitest";
import type { NoteModel } from "../../../hooks/usePatternNotes";
import { lifeTier, rankByShape, shapeScore } from "./shapeScore";

const m = (o: Partial<NoteModel> = {}): NoteModel => ({
  id: "x", source: "patterns", sourceLabel: "Pattern Scanner v2", template: "SYM_TRIANGLE", title: "Tam giác đối xứng", family: null, timeframe: "D",
  dir: "bear", status: "PULLBACK", statusLabel: "Pullback", score: null, window: { from: "2026-10-01", to: "2026-12-01" },
  points: [], lines: [], zones: [],
  levels: [{ label: "Phá vỡ", kind: "pivot", price: 100 }, { label: "Mục tiêu 1", kind: "target", price: 80 }, { label: "Dừng lỗ", kind: "stop", price: 110 }],
  ratios: [{ label: "Chiều cao", value: 1, unit: "%", norm: null, ok: null }, { label: "KL phá vỡ", value: 1, unit: "×", norm: null, ok: false }],
  checks: [{ label: "a", ok: true }, { label: "b", ok: true }, { label: "c", ok: true }, { label: "d", ok: null }],
  plan: { entry: 99, stop: 110, target: 80, rr: 2 }, evidence: null, ...o,
} as NoteModel);

describe("shapeScore", () => {
  it("tiêu chí sách chỉ tính ok đúng / sai (null không tính là đạt); mức đúng chiều; dữ liệu mới → điểm theo trọng số", () => {
    const s = shapeScore(m());
    expect(s.book).toEqual({ passed: 3, total: 4 });
    expect(s.levelsOk).toBe(true);
    expect(s.fresh).toBe(true);
    // (0,6 × 3/4 + 0,25 + 0,15) / 1 = 0,85
    expect(s.score).toBe(85);
  });

  it("mức sai chiều (mô hình giảm mà dừng lỗ dưới phá vỡ) → thành phần mức = 0", () => {
    const s = shapeScore(m({ levels: [{ label: "Phá vỡ", kind: "pivot", price: 100 }, { label: "Mục tiêu 1", kind: "target", price: 80 }, { label: "Dừng lỗ", kind: "stop", price: 95 }], plan: null }));
    expect(s.levelsOk).toBe(false);
    expect(s.score).toBe(60); // (0,45 + 0 + 0,15) / 1
  });

  it("thiếu mức → chia lại trọng số trên phần đánh giá được; cũ hơn chart → mất phần dữ liệu mới", () => {
    const s = shapeScore(m({ levels: [], plan: null, stale: true }));
    expect(s.levelsOk).toBeNull();
    expect(s.score).toBe(Math.round((0.6 * 0.75 / 0.75) * 100)); // (0,45 + 0) / (0,6 + 0,15) = 60
  });

  it("không tiêu chí nào đánh giá được và không có mức → null (không chấm chỉ bằng độ mới)", () => {
    expect(shapeScore(m({ ratios: [], checks: [{ label: "a", ok: null }], levels: [], plan: null })).score).toBeNull();
  });
});

describe("lifeTier", () => {
  it("còn hiệu lực / đạt mục tiêu / thất bại theo từ khoá trạng thái", () => {
    expect(["FORMING", "BREAKOUT", "PULLBACK", "WATCH", null].map(lifeTier)).toEqual([0, 0, 0, 0, 0]);
    expect(lifeTier("TARGET1")).toBe(1);
    expect(["FAILED", "INVALIDATED", "expired"].map(lifeTier)).toEqual([2, 2, 2]);
  });
});

describe("rankByShape", () => {
  it("còn hiệu lực trước (dù điểm thấp hơn mô hình đã xong); trong bậc điểm cao trước; bằng nhau giữ thứ tự", () => {
    const done = m({ id: "done", status: "TARGET1" });                                     // 85, bậc 1
    const failed = m({ id: "failed", status: "FAILED" });                                  // 85, bậc 2
    const liveLow = m({ id: "low", checks: [{ label: "a", ok: false }, { label: "b", ok: true }] }); // thấp hơn, bậc 0
    const liveHi = m({ id: "hi" });                                                       // 85, bậc 0
    const liveHi2 = m({ id: "hi2" });                                                     // 85, bậc 0 (sau hi)
    expect(rankByShape([failed, done, liveLow, liveHi, liveHi2]).map((x) => x.m.id)).toEqual(["hi", "hi2", "low", "done", "failed"]);
  });
});
