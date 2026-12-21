import { describe, expect, it } from "vitest";
import { colorIndex, meshOf, paintSurface, pickCell, SURFACE_STEPS } from "../../src/lib/flow-center/surfaceRenderer";
import { buildRvSurface } from "../../src/lib/flow-center/realizedVol";
import { prepareClosedDaily } from "../../src/lib/flow-center/prepareDaily";
import { DEFAULT_ROT } from "../../src/lib/kqkd/canvas3d";
import { series } from "./_fixture";

const grid = () => buildRvSurface(prepareClosedDaily({ bars: series(200, 3) }), { maxColumns: 60 });
const SIZE = { W: 640, H: 360 };
const COLORS = { steps: ["#1", "#2", "#3", "#4", "#5", "#6"], line: "#l", text: "#t", axis: "#a", highlight: "#h" };

describe("surfaceRenderer", () => {
  it("colorIndex: biên 0 / steps−1; zMin = zMax hoặc NaN -> 0", () => {
    expect(colorIndex(0, 0, 10)).toBe(0); expect(colorIndex(10, 0, 10)).toBe(SURFACE_STEPS - 1); expect(colorIndex(5, 0, 10)).toBe(3);
    expect(colorIndex(7, 5, 5)).toBe(0); expect(colorIndex(NaN, 0, 1)).toBe(0); expect(colorIndex(3, NaN, 1)).toBe(0); expect(colorIndex(-5, 0, 10)).toBe(0); expect(colorIndex(99, 0, 10)).toBe(SURFACE_STEPS - 1);
  });
  it("meshOf: bỏ ô có đỉnh thiếu, không NaN, xa vẽ trước", () => {
    const g = grid(); const full = meshOf(g, DEFAULT_ROT, SIZE);
    expect(full.quads.length).toBeGreaterThan(100);
    for (const q of full.quads) { expect(q.pts.length).toBe(4); expect(q.pts.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))).toBe(true); }
    for (let k = 1; k < full.quads.length; k++) expect(full.quads[k - 1].depth).toBeGreaterThanOrEqual(full.quads[k].depth);
    const holed = { ...g, z: g.z.map((row, yi) => row.map((v, xi) => (yi === 2 && xi === 30 ? null : v))) };
    const m2 = meshOf(holed, DEFAULT_ROT, SIZE);
    expect(m2.quads.length).toBeLessThan(full.quads.length);
    expect(m2.quads.some((q) => (q.xi === 30 || q.xi === 29) && (q.yi === 2 || q.yi === 1))).toBe(false);
  });
  it("pickCell: chọn đúng ô ở tâm đa giác, null ngoài bề mặt, chọn ô gần camera khi chồng", () => {
    const g = grid(), m = meshOf(g, DEFAULT_ROT, SIZE), q = m.quads[Math.floor(m.quads.length / 2)];
    const cx = q.pts.reduce((s, p) => s + p.x, 0) / 4, cy = q.pts.reduce((s, p) => s + p.y, 0) / 4;
    const hit = pickCell(m.quads, cx, cy);
    expect(hit).not.toBeNull();
    const cands = m.quads.filter((z) => pickCell([z], cx, cy) !== null);
    const nearest = cands.reduce((a, b) => (b.depth < a.depth ? b : a));
    expect(hit).toEqual({ xi: nearest.xi, yi: nearest.yi });
    expect(pickCell(m.quads, -9999, -9999)).toBeNull();
  });
  it("paintSurface: chạy với ctx giả, không ném lỗi, chữ ≥ 11px, dùng đúng màu bậc, có nhãn trục", () => {
    const g = grid(), m = meshOf(g, DEFAULT_ROT, SIZE), calls: string[] = [], fonts: string[] = [], fills = new Set<string>();
    const ctx = new Proxy({} as Record<string, unknown>, {
      get: (t, k: string) => (k in t ? t[k] : (...a: unknown[]) => { calls.push(`${k}:${a[0] ?? ""}`); }),
      set: (t, k: string, v) => { t[k] = v; if (k === "font") fonts.push(String(v)); if (k === "fillStyle") fills.add(String(v)); return true; },
    }) as unknown as CanvasRenderingContext2D;
    const q0 = m.quads[0]; paintSurface(ctx, m, COLORS, { xi: q0.xi, yi: q0.yi }, g);
    expect(calls.filter((c) => c.startsWith("fill:")).length + calls.filter((c) => c.startsWith("fillText:")).length).toBeGreaterThan(m.quads.length);
    expect(calls.some((c) => c.startsWith("fillText:5 phiên") || c.startsWith("fillText:120 phiên"))).toBe(true);
    expect(fonts.every((f) => parseFloat(f) >= 11)).toBe(true);
    for (const s of fills) expect(["#1", "#2", "#3", "#4", "#5", "#6", "#t"]).toContain(s);
  });
});
