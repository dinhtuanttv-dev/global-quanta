// IH5: hình học vẽ Vai đầu vai ngược ghim theo NGÀY trên nến thật.
import { describe, expect, it } from "vitest";
import { ihsSketchModel } from "./ihsSketchGeometry";
import { ihsBars, ihsGeometry } from "./ihsFixture.test-helper";

describe("ihsSketchModel", () => {
  it("ghim các điểm theo ngày; đường cổ qua đúng giá; mức phá vỡ / vùng mua / mục tiêu / LAST FULL DAY / phủ nhận mẫu", () => {
    const bars = ihsBars();
    const m = ihsSketchModel(bars, ihsGeometry())!;
    expect(m).not.toBeNull();
    expect(m.view[m.idx.hd!].date).toBe(bars[70].date);
    expect(m.view[m.idx.ls!].date).toBe(bars[40].date);
    expect(m.view[m.idx.rs!].date).toBe(bars[100].date);
    expect(m.view[m.idx.bo!].date).toBe(bars[120].date);
    expect(m.view[m.idx.lfd!].date).toBe(bars[118].date);
    expect(m.touches.map((i) => m.view[i].date)).toEqual([bars[55].date, bars[85].date]);
    expect(m.neck!.p0).toBe(100);
    expect(m.neck!.p1).toBe(100);
    expect(m.levels.map((l) => l.key)).toEqual(["trigger", "buyZone", "target", "type3", "type4"]);
    expect(m.levels.find((l) => l.key === "buyZone")!.band).toEqual([103, 108.15]);
    expect(m.lo).toBeLessThan(80);
    expect(m.hi).toBeGreaterThan(120);
    expect(m.stages.map((s) => s.label)).toEqual(["Vai trái", "Đầu", "Vai phải"]);
  });
  it("ghim theo ngày, không theo chỉ số Gateway: thêm 20 nến ở đầu chuỗi -> điểm vẫn rơi đúng ngày", () => {
    const bars = ihsBars();
    const pre = Array.from({ length: 20 }, (_, i) => ({ ...bars[0], date: `2025-12-${String(i + 1).padStart(2, "0")}` }));
    const m = ihsSketchModel([...pre, ...bars], ihsGeometry())!;
    expect(m.view[m.idx.hd!].date).toBe(bars[70].date);
  });
  it("trước phá vỡ (SETUP): nhãn 'Mức phá vỡ dự kiến', không vẽ vùng mua; không có mức dừng -> phủ nhận mẫu = đáy vai phải", () => {
    const m = ihsSketchModel(ihsBars(), ihsGeometry({ status: "SETUP", breakout: null, stops: null }))!;
    expect(m.levels.find((l) => l.key === "trigger")!.label).toContain("dự kiến");
    expect(m.levels.some((l) => l.key === "buyZone")).toBe(false);
    expect(m.levels.find((l) => l.key === "type4")!.price).toBe(90);
  });
  it("nến quá ít hoặc không chứa vai trái -> null", () => {
    expect(ihsSketchModel(ihsBars().slice(0, 20), ihsGeometry())).toBeNull();
    expect(ihsSketchModel(ihsBars().slice(0, 35).map((b) => ({ ...b, date: "2020-01-01" })), ihsGeometry())).toBeNull();
  });
});
