import { describe, expect, it } from "vitest";
import { honestDecision } from "./honestDecision";
import type { DecisionState } from "./types";

const d = (o: Partial<DecisionState> = {}): DecisionState => ({ level: "FAVORABLE", headline: "Thuận lợi để vào", combinedProbability: 0.7, disclaimer: "NOT_INVESTMENT_ADVICE",
  checks: [{ key: "probability", label: "p", passed: true, detail: "70%" }, { key: "confluenceAgrees", label: "c", passed: false, detail: "Confluence Score đang đi ngược xác suất thống kê" }, { key: "liquidity", label: "l", passed: null, detail: "x" }], ...o });

describe("honestDecision (T-263)", () => {
  it("luật đạt kiểm định và có xác suất thống kê -> giữ nguyên", () => {
    expect(honestDecision(d(), { hasStat: true, validated: true })).toEqual(d());
  });
  it("chưa đạt kiểm định -> Thuận lợi hạ xuống Quan sát, mức khác không đổi", () => {
    const r = honestDecision(d(), { hasStat: true, validated: false });
    expect(r.level).toBe("WATCH"); expect(r.headline).toContain("chưa đạt kiểm định"); expect(r.combinedProbability).toBe(0.7);
    for (const level of ["WATCH", "AVOID"] as const) expect(honestDecision(d({ level, headline: "h" }), { hasStat: true, validated: false })).toMatchObject({ level, headline: "h" });
  });
  it("không có xác suất thống kê -> không có số, hai dòng kiểm tra dựa vào nó thành chưa biết", () => {
    const r = honestDecision(d({ level: "AVOID" }), { hasStat: false, validated: true });
    expect(r.combinedProbability).toBeNull();
    expect(r.checks.slice(0, 2).map((c) => c.passed)).toEqual([null, null]);
    expect(r.checks[1].detail).not.toContain("đi ngược"); expect(r.checks[2].detail).toBe("x");
  });
});
