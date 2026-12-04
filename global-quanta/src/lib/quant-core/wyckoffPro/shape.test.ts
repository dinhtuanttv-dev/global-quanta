// @vitest-environment node
import { describe, expect, it } from "vitest";
import { WYCKOFF_SCHEMATICS } from "./schematics";
import { dtwMean, rankShapes, resample, structureShape, templateCurve } from "./shape";

describe("G6 độ giống đường giá (mô tả; hiển thị kèm nhãn không dự báo phía — tệp 23)", () => {
  it("resample giữ hai đầu, DTW của hai chuỗi giống hệt = 0 và tăng khi lệch", () => {
    const r = resample([[0, 0], [0.5, 1], [1, 0]], 5);
    expect(r).toEqual([0, 0.5, 1, 0.5, 0]);
    expect(dtwMean(r, r)).toBe(0);
    expect(dtwMean([0, 0, 0, 0], [0.5, 0.5, 0.5, 0.5])).toBeCloseTo(0.5, 6);
    expect(dtwMean(r, r.map((x) => x + 0.5))).toBeGreaterThan(0);
  });

  it("đường giá vẽ đúng theo mẫu tích luỹ #1 → mẫu đó đứng đầu khi biết phía", () => {
    const t = WYCKOFF_SCHEMATICS.find((x) => x.id === "acc-1")!;
    const ys = resample(templateCurve(t, "E", true), 60);
    const closes = ys.map((y) => 100 + y * 20);
    const best = rankShapes({ closes, support: 100, resistance: 120, phase: "E", done: true, stopped: "down", side: "long", schematic: null })[0];
    expect(best.id).toBe("acc-1");
    expect(best.similarity).toBeGreaterThan(0.9);
  });

  it("structureShape: chưa rõ phía → mỗi phía một mẫu; đã rõ phía → chỉ phía đó", () => {
    const t = WYCKOFF_SCHEMATICS.find((x) => x.id === "acc-2")!;
    const ys = resample(templateCurve(t, "C", false), 40);
    const hist2 = ys.map((y, i) => ({ date: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), close: 100 + y * 20 }));
    const base = { start: hist2[0].date, end: null, support: 100, resistance: 120, phase: "C" as const, status: "active" as const, stopped: "down" as const, schematic: null };
    const open = structureShape({ ...base, side: null }, hist2)!;
    expect(open.long).not.toBeNull();
    expect(open.short).not.toBeNull();
    const long = structureShape({ ...base, side: "long" }, hist2)!;
    expect(long.short).toBeNull();
    expect(long.long!.similarity).toBeGreaterThan(0);
    expect(structureShape({ ...base, side: null }, hist2.slice(0, 3))).toBeNull();
  });
});
