import { describe, expect, it } from "vitest";
import { prepareClosedDaily } from "../../src/lib/flow-center/prepareDaily";
import { atrSeries, buildVolumeSurface, triCdf, volumeSummary } from "../../src/lib/flow-center/volumeSurface";
import { series } from "./_fixture";

describe("bề mặt khối lượng theo giá", () => {
  it("triCdf: 0 / 1 ở hai đầu, 0,5 ở tâm, đơn điệu", () => {
    expect(triCdf(-5, 0, 1)).toBe(0); expect(triCdf(5, 0, 1)).toBe(1); expect(triCdf(0, 0, 1)).toBeCloseTo(0.5, 12);
    let prev = -1; for (let x = -1.2; x <= 1.2; x += 0.1) { const c = triCdf(x, 0, 1); expect(c).toBeGreaterThanOrEqual(prev); prev = c; }
  });
  it("tổng mỗi cột = 100% (kể cả hai nhóm ngoài biên); 26 hàng; cột đầu < 20 nến là null", () => {
    const p = prepareClosedDaily({ bars: series(200, 4) }), g = buildVolumeSurface(p, { maxColumns: 200 });
    expect(g.z.length).toBe(26); expect(g.ys[0]).toBeLessThan(-6); expect(g.ys[25]).toBeGreaterThan(6);
    let full = 0;
    g.xs.forEach((_, xi) => { const col = g.z.map((r) => r[xi]); if (col[0] === null) { expect(col.every((v) => v === null)).toBe(true); return; } full++; expect(Math.abs((col as number[]).reduce((s, v) => s + v, 0) - 100)).toBeLessThan(1e-9); });
    expect(full).toBeGreaterThan(150);
    for (let xi = 0; xi < 19; xi++) expect(g.z[0][xi]).toBeNull();
  });
  it("không nhìn trước: thêm nến không đổi cột cũ", () => {
    const b = series(120, 8), g1 = buildVolumeSurface(prepareClosedDaily({ bars: b.slice(0, 100) }), { maxColumns: 100 }), g2 = buildVolumeSurface(prepareClosedDaily({ bars: b.slice(0, 101) }), { maxColumns: 101 });
    g1.z.forEach((row, yi) => row.forEach((v, xi) => expect(g2.z[yi][xi]).toBe(v)));
  });
  it("nến phẳng (H=L) không NaN; ATR=0 → cột null", () => {
    const flat = series(40).map((b) => ({ ...b, open: 50, high: 50, low: 50, close: 50 })), g = buildVolumeSurface(prepareClosedDaily({ bars: flat }));
    expect(g.z.flat().every((v) => v === null)).toBe(true);
    const mixed = series(60, 2).map((b, i) => (i % 7 === 0 ? { ...b, high: b.close, low: b.close, open: b.close } : b)), g2 = buildVolumeSurface(prepareClosedDaily({ bars: mixed }));
    expect(g2.z.flat().some((v) => v !== null && Number.isNaN(v))).toBe(false);
    expect(atrSeries(prepareClosedDaily({ bars: flat })).every((a) => a === 0)).toBe(true);
  });
  it("KL dồn một mức: POC gần 0 ATR và tập trung ±1 ATR cao; summary đúng", () => {
    const b = series(60, 6).map((x) => ({ ...x, open: 100, high: 101, low: 99, close: 100, volume: 1000 }));
    const g = buildVolumeSurface(prepareClosedDaily({ bars: b }), { maxColumns: 60 }), s = volumeSummary(g, g.xs.length - 1), v = (id: string) => s.items.find((i) => i.id === id)!.value as number;
    expect(Math.abs(v("poc"))).toBeLessThan(1.1); expect(v("mass")).toBeGreaterThan(60); expect(v("above") + 0).toBeGreaterThan(0); expect(v("above")).toBeLessThan(100);
    expect(volumeSummary(g, 3).items.every((i) => i.value === null)).toBe(true);
  });
  it("note nêu xấp xỉ và có câu giới hạn; không có từ IV", () => {
    const g = buildVolumeSurface(prepareClosedDaily({ bars: series(80) }));
    expect(g.note).toMatch(/XẤP XỈ/); expect(g.note).toMatch(/Không cho biết giá sắp tăng hay giảm/); expect(g.note).not.toMatch(/\bIV\b|implied|ngụ ý/i);
  });
});
