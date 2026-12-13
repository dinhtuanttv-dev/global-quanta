// Hình học của bảng 3D (thuần, không cần DOM): biên trục, phép chiếu, số phần tử vẽ, kiểm tra khớp giá, cách tô mặc định.
import { describe, expect, it } from "vitest";
import type { TrajPoint } from "../../../lib/quant-core/cycle3d";
import { axisRange, cyclePoints, defaultColorBy, stageRuns, wyckoffEvents, zoneSpans, geometry2d, geometry3d, priceChecks, projector, toneCoverage, xTickIdx, VIEW_W, VIEW_H } from "./cycle3dGeometry";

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
  it("có lớp cấu trúc thì mặc định tô theo giai đoạn, kể cả khi đồng thuận nhiều; không tuần nào có giai đoạn thì như cũ", () => {
    expect(defaultColorBy(100, { pha: 80, cons: 90 }, true, true)).toBe("pha");
    expect(defaultColorBy(100, { pha: 0, cons: 90 }, true, true)).toBe("cons");
    expect(defaultColorBy(100, { cons: 90 }, true)).toBe("cons");
  });
});

describe("nhãn trục khung hẹp (chữ bị phóng)", () => {
  // 104 tuần thật ngày (2 năm) như hình 3D ở khổ 390 px: chữ 11 → ~18–21 đơn vị của viewBox 640.
  const wk = Array.from({ length: 104 }, (_, i) => {
    const d = new Date(Date.UTC(2024, 10, 22) + i * 7 * 86400000).toISOString().slice(0, 10);
    return { ...pt(i, 60 * Math.sin(i / 9) - 10, 3 * Math.cos(i / 7)), date: d };
  });
  const boxes = (g: ReturnType<typeof geometry3d>, fs: number) => [...g.ticks.map((x) => ({ ...x, w: 0.6 })), ...g.axes.map((x) => ({ ...x, w: 0.56 }))].map((l) => {
    const w = l.t.length * l.w * fs, x0 = l.anchor === "end" ? l.x - w : l.anchor === "middle" ? l.x - w / 2 : l.x;
    return { t: l.t, x0, x1: x0 + w, y0: l.y - 0.8 * fs, y1: l.y + 0.2 * fs };
  });
  const overlaps = (bs: ReturnType<typeof boxes>) => {
    const out: string[] = [];
    bs.forEach((a, i) => bs.slice(i + 1).forEach((b) => { if (a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1) out.push(`${a.t} × ${b.t}`); }));
    return out;
  };
  it("mặc định (textScale 1 hoặc bỏ trống) giữ y hệt bố cục khung rộng", () => {
    const a = geometry3d(wk, wk.map(() => "TANG"), { ...o3, sel: 103 });
    expect(geometry3d(wk, wk.map(() => "TANG"), { ...o3, sel: 103, textScale: 1 })).toEqual(a);
    expect(a.ticks.filter((x) => x.t.endsWith("%")).length).toBe(5);
  });
  it.each([1.6, 1.9])("khung hẹp (chữ ×%s): nhãn trục và tên trục không đè nhau ở góc nhìn mặc định", (s) => {
    const g = geometry3d(wk, wk.map(() => "TANG"), { ...o3, sel: 103, textScale: s });
    expect(overlaps(boxes(g, 11 * s))).toEqual([]);
    expect(g.ticks.filter((x) => x.t.endsWith("%")).length).toBe(3);
    expect(g.ticks.filter((x) => /^\d\d\/\d\d$/.test(x.t)).length).toBeGreaterThanOrEqual(2); // vẫn đọc được mốc thời gian
    expect(g.axes.map((x) => x.t)).toEqual(["X · tuần", "Y · % so MA30", "Z · dốc MA30"]);
  });
  it.each(["xy", "yz"] as const)("khung hẹp, mặt cắt %s: không đè nhau", (view) => {
    const g = geometry3d(wk, wk.map(() => "TANG"), { ...o3, view, sel: 103, textScale: 1.9 });
    expect(overlaps(boxes(g, 11 * 1.9))).toEqual([]);
  });
});

describe("trục Chu kỳ (lớp cấu trúc)", () => {
  const base = Array.from({ length: 10 }, (_, i) => ({ date: `2026-01-${String(1 + i).padStart(2, "0")}`, close: 100, ma30: 100, y: 40, z: 3, q: "TREN_LEN" as const }));
  const st = base.map((_, i) => (i < 2 ? { y: null, z: null } : { y: (i - 5) / 5, z: (5 - i) / 10 }));
  const cp = cyclePoints(base, st);
  it("thay Y, Z bằng cấu trúc, động lượng; tuần thiếu giữ NaN, giá và ngày giữ nguyên", () => {
    expect(cp.map((p) => p.date)).toEqual(base.map((p) => p.date));
    expect(cp[0].y).toBeNaN();
    expect(cp[5]).toMatchObject({ y: 0, z: 0, close: 100 });
  });
  it("biên cố định −1 đến 1 (không theo % giá), tuần thiếu không có đoạn nối hay điểm chọn, có vùng trung tính", () => {
    const g = geometry3d(cp, cp.map(() => "GD2"), { view: "3d", az: 35, el: 20, sel: 0, pivots: [], events: [], axis: "chuky" });
    expect(g.ticks.map((t) => t.t)).toEqual(expect.arrayContaining(["+1,0", "−1,0", "+0,5"]));
    expect(g.ticks.some((t) => t.t.includes("%"))).toBe(false);
    expect(g.axes.map((a) => a.t)).toEqual(expect.arrayContaining(["Y · cấu trúc (−1 đến 1)", "Z · động lượng (−1 đến 1)"]));
    expect(g.ok).toEqual(base.map((_, i) => i >= 2));
    expect(g.segs.length).toBe(7); // 8 tuần có dữ liệu, 7 đoạn; không nối qua tuần thiếu
    expect(g.sel).toBe(null); // tuần 0 thiếu dữ liệu: không có vòng chọn
    expect(g.shadow.startsWith("M")).toBe(true);
    expect(g.shadow.includes("NaN")).toBe(false);
    expect(g.neutral.length).toBe(6); // ô vuông 4 cạnh + 2 vạch trên vách sau
    const yz = geometry3d(cp, cp.map(() => "GD2"), { view: "yz", az: 35, el: 20, sel: 9, pivots: [], events: [], axis: "chuky" });
    expect(yz.neutral.length).toBe(4);
    expect(yz.sel).not.toBe(null);
  });
  it("trục Giá giữ nguyên như trước: không có vùng trung tính, vạch có %", () => {
    const g = geometry3d(base, base.map(() => "TANG"), { view: "3d", az: 35, el: 20, sel: 0, pivots: [], events: [] });
    expect(g.neutral).toEqual([]);
    expect(g.ticks.some((t) => t.t.endsWith("%"))).toBe(true);
    expect(g.segs.length).toBe(9);
  });
});

describe("lớp cấu trúc trên biểu đồ giá: vùng, sự kiện Wyckoff, dải giai đoạn", () => {
  const P = Array.from({ length: 12 }, (_, i) => ({ date: `2026-02-${String(1 + i).padStart(2, "0")}`, open: 100, high: 110 + i, low: 90 - i, close: 100, ma30: 100, y: 0, z: 0, q: "TREN_LEN" as const }));
  const sw = (stage: 0 | 1 | 2 | 3 | 4, sub: string | null) => ({ date: "", stage, sub, conf: 1, age: 1, quad: 1, quadRaw: 1, y: 0, z: 0, rs: 0, vr: 1, s30: 0, flags: [] }) as never;
  const st = P.map((p, j) => ({ ...(sw(j < 3 ? 4 : j < 8 ? 1 : 2, j < 3 ? "4C" : j === 3 ? "1A" : j < 8 ? "1B" : "2A") as object), date: p.date })) as never[];
  const zone = (o: object) => ({ id: "z1", type: "A", openedDate: P[4].date, startDate: P[3].date, endDate: P[7].date, top: 112, bottom: 85, pivot: 112, springLow: null, upthrustHigh: null, status: "broke_up", exitDate: P[8].date, ...o }) as never;
  it("vùng: chỉ số tuần đầu, cuối; vùng mở kéo tới tuần cuối; vùng ngoài cửa sổ bị bỏ", () => {
    expect(zoneSpans(P, [zone({})]).map((s) => [s.i0, s.i1])).toEqual([[3, 8]]);
    expect(zoneSpans(P, [zone({ status: "open", exitDate: null })]).map((s) => [s.i0, s.i1])).toEqual([[3, 11]]);
    expect(zoneSpans(P, [zone({ startDate: "2025-01-01", endDate: "2025-02-01", exitDate: "2025-02-01" })])).toEqual([]);
    expect(zoneSpans(P, [zone({ startDate: "2026-03-01", endDate: "2026-03-08", exitDate: null, status: "open" })])).toEqual([]);
  });
  it("SC ở tuần đầu 1A sau giai đoạn 4; Spring đúng tuần có đáy bằng đáy spring; SOS ở tuần phá lên; UTAD ở vùng phân phối", () => {
    const ev = wyckoffEvents(P, st, [zone({ springLow: P[5].low }), zone({ id: "z2", type: "T", startDate: P[8].date, endDate: P[11].date, exitDate: null, status: "open", upthrustHigh: P[10].high })]);
    expect(ev.map((e) => [e.kind, e.i])).toEqual([["SC", 3], ["Spring", 5], ["SOS", 8], ["UTAD", 10]]);
    // Đáy spring không trùng tuần nào trong vùng: không gắn nhãn (không đoán).
    expect(wyckoffEvents(P, st, [zone({ springLow: 12.3, status: "open", exitDate: null })]).map((e) => e.kind)).toEqual(["SC"]);
  });
  it("dải giai đoạn: các đoạn liên tiếp; geometry2d có dải, hộp, nhãn khi có lớp cấu trúc và không có gì khi không có", () => {
    expect(stageRuns(st).map((r) => [r.tone, r.i0, r.i1])).toEqual([["GD4", 0, 2], ["GD1", 3, 7], ["GD2", 8, 11]]);
    const tones = P.map(() => "GD1" as const);
    const g = geometry2d(P, tones, { sel: 0, pivots: [], events: [], st, zones: [zone({})], wyckoff: [{ i: 8, kind: "SOS" }] });
    expect(g.stageBand.length).toBe(12);
    expect(g.stageLabels.map((l) => l.t)).toEqual(["GĐ1", "GĐ2"]);
    expect(g.zones.length).toBe(1);
    expect(g.zones[0].w).toBeCloseTo(((590 - 40) / 12) * 6, 6);
    expect(g.wyckoff[0]).toMatchObject({ t: "SOS", above: true });
    const g0 = geometry2d(P, tones, { sel: 0, pivots: [], events: [] });
    expect([g0.stageBand, g0.stageLabels, g0.zones, g0.wyckoff]).toEqual([[], [], [], []]);
  });
});
