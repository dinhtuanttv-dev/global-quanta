// Elliott Pro v4 · EW0: kiểm thử thước đo (nhãn chuẩn, bộ sinh sóng giả, hàm chấm).
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import gold from "../gold/vnindex.gold.json";
import { DEGREES, degreeNotation, goldRuleViolations, naturalStep, normalizeToken, type GoldFrame, type GoldSet } from "./gold";
import { generateSynthetic } from "./synthetic";
import { bestMonotoneMapping, goldInProgressAt, matchPivots, motiveViolations, scoreWalk, type WalkState } from "./score";
import { aggregateWeekly, runSynthetic } from "./baseline";
import type { Token } from "./gold";

const G = gold as unknown as GoldSet;

describe("nhãn chuẩn VNINDEX (bản nháp)", () => {
  it("là bản nháp chưa duyệt, chưa khoá mã băm", () => {
    // Đã duyệt 03/12/2026: khối nhãn khoá bằng mã băm — sửa nhãn mà không duyệt lại / cập nhật mã băm -> test đỏ.
    expect(G.status).toBe("approved");
    expect(G.approvedBy).toBe("dinhtuanttv-dev");
    expect(G.sha256).toBe(createHash("sha256").update(JSON.stringify(G.frames)).digest("hex"));
  });
  it.each(["W", "D"] as const)("khung %s: ngày tăng dần, giá dương, bậc + nhãn hợp lệ, không vi phạm luật cứng", (tf) => {
    const f = G.frames[tf];
    expect(f.tf).toBe(tf);
    for (let i = 1; i < f.pivots.length; i++) expect(f.pivots[i].date > f.pivots[i - 1].date).toBe(true);
    for (const p of f.pivots) {
      expect(p.price).toBeGreaterThan(0);
      expect(p.labels.length).toBeGreaterThan(0);
      for (const l of p.labels) {
        expect(DEGREES).toContain(l.degree);
        expect(normalizeToken(l.label)).toBe(l.label);
      }
    }
    expect(goldRuleViolations(f)).toEqual([]);
    expect(f.scoreDegrees?.length).toBe(2);
  });
});

describe("ký hiệu sóng", () => {
  it("chuẩn hoá mọi kiểu ký hiệu engine về token", () => {
    expect(["iii", "(3)", "[3]", "{3}", "3"].map(normalizeToken)).toEqual(["3", "3", "3", "3", "3"]);
    expect(["a", "(A)", "C", "w", "(Y)"].map(normalizeToken)).toEqual(["A", "A", "C", "W", "Y"]);
    expect(normalizeToken("?")).toBeNull();
    expect(normalizeToken("")).toBeNull();
  });
  it("ký hiệu hiển thị theo bậc", () => {
    expect(degreeNotation("cycle", "3")).toBe("III");
    expect(degreeNotation("primary", "3")).toBe("③");
    expect(degreeNotation("primary", "C")).toBe("Ⓒ");
    expect(degreeNotation("intermediate", "4")).toBe("(4)");
    expect(degreeNotation("minute", "2")).toBe("ii");
  });
  it("đổi nhãn tự nhiên và lật", () => {
    const ok: [Token | null, Token | null][] = [["1", "2"], ["4", "5"], ["A", "B"], ["5", "A"], ["C", "1"], ["3", "3"], [null, "1"]];
    const flip: [Token | null, Token | null][] = [["3", "C"], ["2", "1"], ["B", "4"], ["1", null]];
    for (const [a, b] of ok) expect(naturalStep(a, b)).toBe(true);
    for (const [a, b] of flip) expect(naturalStep(a, b)).toBe(false);
  });
});

describe("luật cứng", () => {
  it("nhãn chuẩn vi phạm bị bắt", () => {
    const bad: GoldFrame = { tf: "W", from: "2020-01-01", inSampleUntil: "2021-01-01", inProgress: [], alternates: [], pivots: [
      { date: "2020-01-03", price: 100, type: "L", labels: [{ degree: "primary", label: "0" }] },
      { date: "2020-02-07", price: 150, type: "H", labels: [{ degree: "primary", label: "1" }] },
      { date: "2020-03-06", price: 120, type: "L", labels: [{ degree: "primary", label: "2" }] },
      { date: "2020-04-03", price: 200, type: "H", labels: [{ degree: "primary", label: "3" }] },
      { date: "2020-05-01", price: 140, type: "L", labels: [{ degree: "primary", label: "4" }] },
      { date: "2020-06-05", price: 230, type: "H", labels: [{ degree: "primary", label: "5" }] },
    ] };
    expect(goldRuleViolations(bad).join(" ")).toMatch(/sóng 4 chồng/);
  });
  it("cấu trúc đẩy không tiến (nêm mở rộng lỗi L10) bị bắt", () => {
    expect(motiveViolations([161.32, 138.84, 160.81, 133.19, 244.74, 210.89], false)).toContain("no-net-progress");
    expect(motiveViolations([100, 150, 120, 220, 180, 240], true)).toEqual([]);
    expect(motiveViolations([100, 150, 120, 220, 140, 240], true)).toContain("w4-overlap");
  });
});

describe("bộ sinh sóng giả", () => {
  it("tái lập theo hạt giống; khác hạt giống -> khác chuỗi", () => {
    const a = generateSynthetic({ seed: 7, noise: 0.01 }), b = generateSynthetic({ seed: 7, noise: 0.01 }), c = generateSynthetic({ seed: 8, noise: 0.01 });
    expect(a.candles).toEqual(b.candles);
    expect(a.gold).toEqual(b.gold);
    expect(a.candles).not.toEqual(c.candles);
  });
  it.each([1, 2, 3, 4, 5])("hạt giống %i: đáp án hợp luật, pivot là cực trị cục bộ, nến hợp lệ", (seed) => {
    const s = generateSynthetic({ seed, noise: 0.02 });
    expect(goldRuleViolations(s.gold)).toEqual([]);
    const idx = new Map(s.candles.map((c, i) => [c.time, i]));
    const P = s.gold.pivots;
    for (let k = 0; k < P.length; k++) {
      const p = P[k], i = idx.get(p.date)!;
      // Cực trị trong khoảng giữa hai pivot đáp án kề bên (đúng tính chất zigzag).
      // (không tính chính nến của hai pivot kề — nến đó có thể có râu dài hợp lệ).
      const near = s.candles.slice(k > 0 ? idx.get(P[k - 1].date)! + 1 : 0, k < P.length - 1 ? idx.get(P[k + 1].date)! : s.candles.length);
      if (p.type === "H") expect(Math.max(...near.map((c) => c.high))).toBeCloseTo(p.price, 9);
      else expect(Math.min(...near.map((c) => c.low))).toBeCloseTo(p.price, 9);
    }
    for (const c of s.candles) {
      expect(c.high).toBeGreaterThanOrEqual(Math.max(c.open, c.close) - 1e-9);
      expect(c.low).toBeLessThanOrEqual(Math.min(c.open, c.close) + 1e-9);
    }
    expect(s.gold.pivots.filter((p) => p.labels.some((l) => l.degree === "primary")).length).toBe(9);
  });
});

describe("hàm chấm", () => {
  it("ghép pivot: cùng loại, trong dung sai, mỗi pivot engine dùng một lần", () => {
    const idx = new Map(["d0", "d1", "d2", "d3", "d4", "d5"].map((d, i) => [d, i]));
    const m = matchPivots([{ date: "d1", type: "H" }, { date: "d2", type: "H" }, { date: "d4", type: "L" }], [{ time: "d2", type: "H" }, { time: "d5", type: "H" }], idx, 1);
    expect([...m.entries()]).toEqual([["d2", "d2"]]);
  });
  it("ánh xạ bậc -> level đơn điệu (bậc lớn hơn không nằm ở level thấp hơn)", () => {
    const hits = (g: string, L: number) => ({ "primary:1": 9, "primary:3": 5, "intermediate:2": 4, "intermediate:1": 3 } as Record<string, number>)[`${g}:${L}`] ?? 0;
    const r = bestMonotoneMapping(["primary", "intermediate"], [1, 2, 3], hits as never);
    expect(r.total).toBe(12);
    expect(Object.fromEntries(r.map)).toEqual({ primary: 1, intermediate: 1 });
    const r2 = bestMonotoneMapping(["primary", "intermediate"], [1, 2, 3], ((g: string, L: number) => (g === "primary" && L === 3 ? 5 : g === "intermediate" && L === 2 ? 4 : 0)) as never);
    expect(Object.fromEntries(r2.map)).toEqual({ primary: 3, intermediate: 2 });
  });
  it("cuốn chiếu: M4 đúng khi nhãn đang chạy khớp; M5 đếm lần lật", () => {
    const f: GoldFrame = { tf: "W", from: "t0", inSampleUntil: "t0", alternates: [], inProgress: [{ degree: "primary", label: "4" }], pivots: [
      { date: "t2", price: 10, type: "H", labels: [{ degree: "primary", label: "3" }] },
    ] };
    expect(goldInProgressAt(f, "primary", "t1")).toBe("3");
    expect(goldInProgressAt(f, "primary", "t3")).toBe("4");
    const st = (time: string, tok: Token): WalkState => ({ time, tokens: new Map([[2, tok]]), violations: 0, tree: null });
    const good = scoreWalk([st("t1", "3"), st("t3", "4")], f, ["primary"]);
    expect(good.m4Position).toBe(1);
    expect(good.m5FlipsPer20).toBe(0);
    const bad = scoreWalk([st("t1", "3"), st("t1b", "A"), st("t3", "4")], f, ["primary"]);
    expect(bad.m5FlipsPer20).toBeGreaterThan(0);
  });
  it("gộp tuần: ngày đại diện là phiên cuối tuần", () => {
    const b = (date: string, c: number) => ({ date, open: c, high: c + 1, low: c - 1, close: c, volume: 1 });
    const w = aggregateWeekly([b("2026-11-30", 10), b("2026-12-02", 12), b("2026-12-04", 11), b("2026-12-07", 9)]);
    expect(w.map((x) => x.date)).toEqual(["2026-12-04", "2026-12-07"]);
    expect([w[0].open, w[0].high, w[0].low, w[0].close, w[0].volume]).toEqual([10, 13, 9, 11, 3]);
  });
  it("chạy được thước đo trên dữ liệu giả (engine v3)", () => {
    const r = runSynthetic(3, 0.005);
    expect(r.series).toBe(3);
    expect(r.m1F1).toBeGreaterThan(0.8);
    expect(r.m2).not.toBeNull();
  });
});
