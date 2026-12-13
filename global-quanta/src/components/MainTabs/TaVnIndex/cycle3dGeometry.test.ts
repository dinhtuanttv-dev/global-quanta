// Hình học của bảng 3D (thuần, không cần DOM): biên trục, phép chiếu, số phần tử vẽ, kiểm tra khớp giá, cách tô mặc định.
import { describe, expect, it } from "vitest";
import type { TrajPoint } from "../../../lib/quant-core/cycle3d";
import { axisRange, defaultColorBy, geometry2d, geometry3d, priceChecks, projector, toneCoverage, xTickIdx, VIEW_W, VIEW_H } from "./cycle3dGeometry";

const pt = (i: number, y: number, z: number, ohlc = true): TrajPoint => {
  const ma30 = 10000, close = ma30 * (1 + y / 100);
  return { date: `2026-${String(1 + (i % 12)).padStart(2, "0")}-0${1 + (i % 7)}`, close, ma30, y, z, q: y >= 0 ? (z >= 0 ? "TREN_LEN" : "TREN_XUONG") : z >= 0 ? "DUOI_LEN" : "DUOI_XUONG",
    ...(ohlc ? { open: close * 0.99, high: close * 1.02, low: close * 0.97 } : {}) } as TrajPoint;
};
const pts = Array.from({ length: 20 }, (_, i) => pt(i, -14 + i * 2.2, -0.6 + i * 0.07));
const o3 = { view: "3d" as const, az: 35, el: 20, sel: 19, pivots: [], events: [] };

describe("biên trục và phép chiếu", () => {
  it("giữ biên độ thật: Y bội 10%, Z bội 0,5; tối thiểu ±10% và ±0,5", () => {
    expect(axisRange(pts)).toEqual({ R: 30, RZ: 1 });
    expect(axisRange([pt(0, 2, 0.1)])).toEqual({ R: 10, RZ: 0.5 });
    expect(axisRange([pt(0, 47, -1.6)])).toEqual({ R: 50, RZ: 2 });
  });
  it("tâm hộp chiếu vào giữa khung; hai mặt cắt không xoay", () => {
    const P = projector(35, 20, 270);
    const [x, y] = P(0, 0, 0);
    expect(x).toBeGreaterThan(0); expect(x).toBeLessThan(VIEW_W);
    expect(y).toBeGreaterThan(0); expect(y).toBeLessThan(VIEW_H);
    const g = geometry3d(pts, pts.map(() => "KHONG_RO"), { ...o3, view: "xy" });
    expect(g.plane).toBe("");
    expect(g.shadow).toBe("");
    expect(g.drops).toEqual([]);
  });
  it("vạch tháng: không có điểm thì không vạch, một điểm thì một vạch", () => {
    expect(xTickIdx(0)).toEqual([]);
    expect(xTickIdx(1)).toEqual([0]);
    expect(xTickIdx(104)).toEqual([0, 26, 52, 77, 103]);
  });
});

describe("geometry3d", () => {
  const g = geometry3d(pts, pts.map(() => "TANG"), o3);
  it("12 cạnh hộp, n−1 đoạn quỹ đạo, n điểm, mặt giá = MA30, bóng và hai đường chiếu của tuần chọn", () => {
    expect(g.edges.length).toBe(12);
    expect(g.segs.length).toBe(19);
    expect(g.pts.length).toBe(20);
    expect(g.plane).not.toBe("");
    expect(g.shadow.startsWith("M")).toBe(true);
    expect(g.drops.length).toBe(2);
    expect(g.sel).toEqual(g.pts[19]);
    expect(g.planeLabel![0]).toBeLessThanOrEqual(VIEW_W - 70);
  });
  it("mọi tọa độ đều hữu hạn kể cả một điểm hoặc không điểm", () => {
    for (const list of [[pt(0, 1, 0.1)], [] as TrajPoint[]]) {
      const h = geometry3d(list, list.map(() => "KHONG_RO"), { ...o3, sel: 0 });
      for (const [x, y] of h.pts) expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
      expect(h.segs).toEqual([]);
    }
  });
});

describe("geometry2d và kiểm tra khớp giá", () => {
  it("có OHLC thì vẽ nến, không thì vẽ đường giá đóng cửa", () => {
    const a = geometry2d(pts, pts.map(() => "TANG"), { sel: 3, pivots: [], events: [] });
    expect(a.hasOhlc).toBe(true);
    expect(a.candles.length).toBe(20);
    expect(a.close).toBe("");
    const b = geometry2d(pts.map((p, i) => pt(i, p.y, p.z, false)), pts.map(() => "TANG"), { sel: 3, pivots: [], events: [] });
    expect(b.hasOhlc).toBe(false);
    expect(b.candles).toEqual([]);
    expect(b.close.startsWith("M")).toBe(true);
    expect(a.band.length).toBe(20);
    expect(a.selX).toBe(a.candles[3].x);
  });
  it("khớp giá: dữ liệu đúng định nghĩa thì đạt; Y sai lệch thì báo lệch", () => {
    expect(priceChecks(pts).every((c) => c.ok)).toBe(true);
    const bad = pts.map((p, i) => (i === 4 ? { ...p, y: p.y + 1 } : p));
    expect(priceChecks(bad)[1].ok).toBe(false);
  });
});

describe("cách tô mặc định", () => {
  const ws = pts.map(() => undefined);
  it("đếm tuần có trạng thái rõ theo từng cách tô", () => {
    const c = toneCoverage(pts, ws, ["cons", "q"]);
    expect(c.cons).toBe(0);
    expect(c.q).toBe(20);
  });
  it("đồng thuận từ 15% số tuần thì tô theo đồng thuận; ít hơn thì trường phái rõ nhất; không có lịch sử thì vị trí giá", () => {
    expect(defaultColorBy(100, { cons: 15 }, true)).toBe("cons");
    expect(defaultColorBy(100, { cons: 3, weinstein: 60, wyckoff: 70 }, true)).toBe("wyckoff");
    expect(defaultColorBy(100, { cons: 0, weinstein: 0 }, true)).toBe("q");
    expect(defaultColorBy(100, { cons: 90 }, false)).toBe("q");
  });
});
