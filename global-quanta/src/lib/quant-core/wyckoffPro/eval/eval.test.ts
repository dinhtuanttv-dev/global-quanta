import { describe, expect, it } from "vitest";
import { goldViolations, phaseAt, type GoldFrame, type GoldStructure } from "./gold";
import { knownBoundsFn, scoreFrame, poolScores, type Prediction } from "./score";
import { draftFrame, zigzag } from "./draft";
import type { Bar } from "../../math";

const day = (i: number) => new Date(Date.UTC(2021, 0, 4 + i)).toISOString().slice(0, 10);

/** Chuỗi có sơ đồ tích luỹ rõ: giảm 30% (SC KL lớn) → range 60 phiên (AR, ST, Spring) → phá lên (SOS) → tăng 40% → trả 60%. */
function accumulationSeries(): Bar[] {
  const px: number[] = [];
  for (let i = 0; i < 60; i++) px.push(100 - i * 0.5); // 100 -> 70,5
  px.push(68); // SC
  for (let i = 0; i < 8; i++) px.push(70 + i * 1.2); // AR -> ~78,4
  for (let i = 0; i < 8; i++) px.push(78 - i * 1.1); // ST ~70,3
  for (let i = 0; i < 30; i++) px.push(73 + 3 * Math.sin(i / 3)); // Phase B
  px.push(66.5, 69, 72); // Spring + quay lại
  for (let i = 0; i < 12; i++) px.push(73 + i * 0.6); // D
  for (let i = 0; i < 40; i++) px.push(81 + i * 0.9); // E
  for (let i = 0; i < 40; i++) px.push(116 - i * 0.9); // trả nhịp
  return px.map((c, i) => {
    const sc = i === 60, spring = i === 107;
    return { date: day(i), open: c * 1.002, high: c * 1.01, low: spring ? 66 : c * 0.99, close: c, volume: sc ? 5000 : i === 125 ? 2500 : 1000 };
  });
}

const S = (over: Partial<GoldStructure> = {}): GoldStructure => ({
  id: "x", kind: "accumulation", schematic: 1, slope: "flat", start: "2021-03-01", end: "2021-06-30", support: 70, resistance: 80, creek: null, ice: null,
  phases: [{ phase: "A", from: "2021-03-01" }, { phase: "B", from: "2021-03-15" }, { phase: "C", from: "2021-05-01" }, { phase: "D", from: "2021-05-10" }, { phase: "E", from: "2021-06-01" }],
  events: [{ type: "SC", date: "2021-03-01", price: 70 }, { type: "AR", date: "2021-03-08", price: 80 }, { type: "Spring", date: "2021-05-01", price: 69 }, { type: "SOS", date: "2021-06-01", price: 81 }],
  outcome: "up", confidence: "high", ...over,
});
const F = (structures: GoldStructure[]): GoldFrame => ({ tf: "D", from: "2021-01-01", inSampleUntil: "2021-12-31", structures });

describe("WP0 — bộ nhãn Wyckoff", () => {
  it("phaseAt + bảng tiêu chí: cấu trúc hợp lệ không vi phạm; sai phía / sai pha / chồng nhau bị bắt", () => {
    const s = S();
    expect(phaseAt(s, "2021-05-05")).toBe("C");
    expect(phaseAt(s, "2021-07-01")).toBeNull();
    expect(goldViolations(F([s]))).toEqual([]);
    expect(goldViolations(F([S({ events: [{ type: "UTAD", date: "2021-05-01", price: 81 }] })])).join()).toMatch(/UTAD không thuộc/);
    expect(goldViolations(F([S({ events: [{ type: "SOS", date: "2021-03-02", price: 81 }] })])).join()).toMatch(/SOS .* ở pha A/);
    expect(goldViolations(F([s, S({ id: "y", start: "2021-06-15", phases: [{ phase: "A", from: "2021-06-15" }] })])).join()).toMatch(/chồng lên/);
    expect(goldViolations(F([S({ phases: [{ phase: "B", from: "2021-03-01" }] })])).join()).toMatch(/pha đầu phải là A/);
    // gold-ai-2 (T-005): pha sau ngày kết thúc; Spring không thủng hỗ trợ; UTAD không vượt kháng cự.
    expect(goldViolations(F([S({ end: "2021-05-20" , events: S().events.slice(0, 3) })])).join()).toMatch(/pha E bắt đầu 2021-06-01 sau ngày kết thúc/);
    expect(goldViolations(F([S({ events: [...S().events.slice(0, 2), { type: "Spring", date: "2021-05-01", price: 71 }, S().events[3]] })])).join()).toMatch(/Spring 2021-05-01 \(71\) không thủng hỗ trợ/);
    expect(goldViolations(F([S({ kind: "distribution", events: [{ type: "BC", date: "2021-03-01", price: 80 }, { type: "AR", date: "2021-03-08", price: 70 }, { type: "UTAD", date: "2021-05-01", price: 79.5 }, { type: "SOW", date: "2021-06-01", price: 69 }] })])).join()).toMatch(/UTAD 2021-05-01 \(79.5\) không vượt kháng cự/);
  });

  it("chấm: dự báo trùng gold -> điểm tối đa; range CŨ (kết thúc trước cấu trúc gold) bị đếm; ngoài cấu trúc mà báo hoạt động = dương tính giả", () => {
    const g = F([S()]);
    const dates = Array.from({ length: 220 }, (_, i) => day(i));
    const steps = dates.map((d) => {
      const ph = phaseAt(g.structures[0], d);
      return { date: d, active: ph != null, phase: ph, side: ph ? ("long" as const) : null, range: ph ? { start: "2021-03-01", end: "2021-05-31", support: 70, resistance: 80 } : null };
    });
    const good: Prediction = { steps, events: [{ group: "climax", date: "2021-03-02" }, { group: "AR", date: "2021-03-08" }, { group: "C", date: "2021-05-01" }, { group: "breakout", date: "2021-06-01" }] };
    const r = scoreFrame(g, good, dates);
    expect(r.phaseAcc).toBe(1);
    expect(r.falseActive).toBe(0);
    expect(r.staleRange).toBe(0);
    expect(r.eventF1).toBe(1);
    expect(r.rangeIoU).toBeGreaterThan(0.6);
    // Engine giữ range cũ (kết thúc 2021-02-01) suốt cấu trúc mới, và báo hoạt động cả lúc gold không có cấu trúc.
    const bad: Prediction = { steps: dates.map((d) => ({ date: d, active: true, phase: "E" as const, side: "short" as const, range: { start: "2021-01-04", end: "2021-02-01", support: 90, resistance: 100 } })), events: [] };
    const b = scoreFrame(g, bad, dates);
    expect(b.staleRange).toBe(1);
    expect(b.falseActive).toBe(1);
    expect(b.sideAcc).toBe(0);
    expect(b.rangeIoU).toBe(0);
    expect(b.eventF1).toBe(0);
    expect(poolScores([r, b]).phaseAcc).toBeGreaterThan(0);
  });

  it("exact (WY-r2, T-030): không làm tròn từng khung; mặc định vẫn làm tròn 3 chữ số như WY-r1", () => {
    const g = F([S()]);
    const dates = Array.from({ length: 220 }, (_, i) => day(i));
    const pred: Prediction = { steps: dates.map((d) => ({ date: d, active: false, phase: null, side: null, range: null })), events: [], repaint: { checked: 3, changed: 1 } };
    expect(scoreFrame(g, pred, dates).repaint).toBe(0.333);
    expect(scoreFrame(g, pred, dates, { exact: true }).repaint).toBe(1 / 3);
    expect(poolScores([scoreFrame(g, pred, dates, { exact: true })], false).repaint).toBe(1 / 3);
  });

  it("bản nháp: chuỗi tích luỹ giả lập -> 1 cấu trúc tích luỹ có SC, AR, ST, Spring, SOS; pha A→E; không vi phạm tiêu chí", () => {
    const bars = accumulationSeries();
    expect(zigzag(bars, 3).length).toBeGreaterThan(3);
    const f = draftFrame(bars, "D");
    expect(goldViolations({ ...f, from: "2021-01-01" })).toEqual([]);
    const s = f.structures.find((x) => x.kind === "accumulation");
    expect(s).toBeDefined();
    const types = s!.events.map((e) => e.type);
    for (const t of ["SC", "AR", "Spring", "SOS"]) expect(types).toContain(t);
    expect(s!.phases.map((p) => p.phase).join("")).toMatch(/^AB.*E$/);
    expect(s!.confidence).toBe("low");
  });
});

describe("biên đã biết (known-at, 04/12/2026)", () => {
  // Range 10–20; nến 0 là SC râu 8 (dưới biên), AR đỉnh 15 ở nến 2, UA 20 mới xác lập ở nến 6.
  const hl = [[12, 8], [14, 11], [15, 12], [14, 12], [13, 11], [16, 12], [20, 13], [17, 12]].map(([high, low], i) => ({ date: day(i), high, low }));
  const f = knownBoundsFn({ start: day(0), support: 10, resistance: 20 }, hl);
  it("trước UA: kháng cự đã biết = đỉnh chạy (15), không phải biên cuối 20", () => {
    expect(f(3)).toEqual({ support: 10, resistance: 15 });
  });
  it("râu climax dưới biên bị kẹp về biên cuối; từ nến UA biên đã biết = biên cuối", () => {
    expect(f(0)!.support).toBe(10);
    expect(f(6)).toEqual({ support: 10, resistance: 20 });
  });
  it("trước nến đầu cấu trúc: không có biên", () => {
    expect(knownBoundsFn({ start: day(2), support: 10, resistance: 20 }, hl)(1)).toBeNull();
  });
});
