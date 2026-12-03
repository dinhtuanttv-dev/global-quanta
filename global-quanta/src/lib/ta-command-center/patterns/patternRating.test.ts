// @vitest-environment node
// Bước 1 — chấm sao chất lượng hình học (1★–5★): 4 trụ cột, quy đổi sao, guardrail tách khỏi kiểm định thống kê.
import { describe, expect, it } from "vitest";
import { ratePattern, starsOf, starText, STAR_DISCLAIMER } from "./patternRating";
import { pattern } from "./fixtures";

const ok = (key: string, v: boolean | null) => ({ key, label: key, ok: v });

describe("chấm sao mô hình (Pring)", () => {
  it("mô hình chuẩn mực: đủ tiêu chí, KL phá vỡ mạnh + co hẹp, thuận xu hướng, R:R ≥ 3, nến xác nhận -> 100 · 5★", () => {
    const r = ratePattern(pattern({
      state: "CONFIRMED", type: "SYM_TRIANGLE",
      checks: [ok("touches", true), ok("width", true), ok("volContract", true), ok("apex", null)],
      breakout: { date: "2026-02-10", price: 105, volRatio: 2.1, confirmDate: null },
      context: { majorTrend: 1, withTrend: true, counterTrend: false, divergence: false, trianglePosition: 0.6, priorMove: null, priorOk: true },
      plan: { entry: 105, stop: 100, target: 121, rr: 3.2, basis: "x" },
      barSignals: { warn: [], confirm: [{ kind: "x", label: "x", date: "2026-02-10", dir: "bull" }] },
    }));
    expect(r.score).toBe(100);
    expect(r.stars).toBe(5);
    expect(r.parts.map((p) => [p.key, p.score, p.max])).toEqual([["pring", 30, 30], ["volume", 25, 25], ["context", 25, 25], ["trigger", 20, 20]]);
  });

  it("mô hình yếu: nửa tiêu chí, KL phá vỡ yếu, ngược xu hướng, phân kỳ, nến cảnh báo -> 1–2★; tiêu chí ok=null không tính", () => {
    const r = ratePattern(pattern({
      state: "BREAKOUT", checks: [ok("a", true), ok("b", false), ok("c", null)],
      breakout: { date: "2026-02-10", price: 105, volRatio: 0.9, confirmDate: null },
      context: { majorTrend: -1, withTrend: false, counterTrend: true, divergence: true, trianglePosition: 0.9, priorMove: null, priorOk: false },
      plan: { entry: 105, stop: 100, target: 108, rr: 1.6, basis: "x" },
      barSignals: { warn: [{ kind: "x", label: "x", date: "2026-02-10", dir: "bear" }], confirm: [] },
    }));
    expect(r.parts[0].score).toBe(15); // 1/2 tiêu chí đánh giá được
    expect(r.parts.slice(1).map((p) => p.score)).toEqual([0, 0, 0]);
    expect(r.stars).toBe(1);
  });

  it("đang hình thành: chưa chấm KL phá vỡ (tối đa 85 điểm -> tối đa 4★); KL 1,1–1,5× = 8 điểm; R:R 2–3 = 5 điểm", () => {
    const forming = ratePattern(pattern({ checks: [ok("vol", true)], plan: { entry: 1, stop: 0.9, target: 1.4, rr: 4, basis: "x" }, barSignals: { warn: [], confirm: [{ kind: "x", label: "x", date: "d", dir: "bull" }] } }));
    expect(forming.score).toBe(85); expect(forming.stars).toBe(4);
    const mid = ratePattern(pattern({ breakout: { date: "d", price: 1, volRatio: 1.2, confirmDate: null }, plan: { entry: 1, stop: 0.9, target: 1.25, rr: 2.5, basis: "x" } }));
    expect(mid.parts[1].score).toBe(8); expect(mid.parts[3].score).toBe(5);
  });

  it("quy đổi sao + guardrail: sao không phải xác suất", () => {
    expect([95, 90, 89.9, 75, 74, 55, 54, 35, 34].map(starsOf)).toEqual([5, 5, 4, 4, 3, 3, 2, 2, 1]);
    expect(starText(3)).toBe("★★★☆☆");
    expect(STAR_DISCLAIMER).toMatch(/KHÔNG phải xác suất thắng/);
    expect(ratePattern(pattern()).disclaimer).toBe(STAR_DISCLAIMER);
  });
});
