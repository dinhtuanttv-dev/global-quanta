// T-102 — hình học và nét vẽ 3D cho bề mặt Dòng tiền (canvas 2D). Hàm thuần, không đọc Date.now, không màu cứng (màu truyền vào).
// Dùng lại project/Rot/clamp/niceTicks của kqkd/canvas3d (KHÔNG sửa canvas3d). Trục: x = ngày, y = độ cao (giá trị), z = cửa sổ / mức giá.
import { clamp, project, type P3, type Rot } from "../kqkd/canvas3d";
import type { SurfaceGrid } from "./types";

export const SURFACE_STEPS = 6;
export interface Quad { pts: { x: number; y: number }[]; depth: number; xi: number; yi: number; value: number }
export interface Mesh { quads: Quad[]; axes: { origin: { x: number; y: number }; xEnd: { x: number; y: number }; yEnd: { x: number; y: number }; zEnd: { x: number; y: number }; corners: { x: number; y: number }[] } }
export interface SurfaceColors { steps: string[]; line: string; text: string; axis: string; highlight: string }

/** Chỉ số bậc màu rời [0, steps−1]; zMin = zMax hoặc NaN → 0. */
export function colorIndex(value: number, zMin: number, zMax: number, steps = SURFACE_STEPS): number {
  if (!Number.isFinite(value) || !Number.isFinite(zMin) || !Number.isFinite(zMax) || !(zMax > zMin)) return 0;
  return clamp(Math.floor(((value - zMin) / (zMax - zMin)) * steps), 0, steps - 1);
}

const toWorld = (grid: SurfaceGrid, xi: number, yi: number, v: number): P3 => {
  const nx = Math.max(1, grid.xs.length - 1), ny = Math.max(1, grid.ys.length - 1);
  const span = grid.zMax > grid.zMin ? grid.zMax - grid.zMin : 1;
  return { x: (xi / nx) * 2 - 1, y: ((v - grid.zMin) / span) * 0.8 - 0.4, z: (yi / ny) * 2 - 1 };
};

/** Lưới ô đã chiếu, xa vẽ trước. Ô có bất kỳ đỉnh null bị bỏ (không nội suy qua ô thiếu). */
export function meshOf(grid: SurfaceGrid, view: Rot, size: { W: number; H: number }): Mesh {
  const { W, H } = size;
  const P = (xi: number, yi: number, v: number) => { const s = project(toWorld(grid, xi, yi, v), view, W, H); return { x: s.x, y: s.y, d: s.depth }; };
  const quads: Quad[] = [];
  for (let yi = 0; yi + 1 < grid.ys.length; yi++) for (let xi = 0; xi + 1 < grid.xs.length; xi++) {
    const v = [grid.z[yi][xi], grid.z[yi][xi + 1], grid.z[yi + 1][xi + 1], grid.z[yi + 1][xi]];
    if (v.some((x) => x === null || !Number.isFinite(x as number))) continue;
    const c = [P(xi, yi, v[0] as number), P(xi + 1, yi, v[1] as number), P(xi + 1, yi + 1, v[2] as number), P(xi, yi + 1, v[3] as number)];
    quads.push({ pts: c.map(({ x, y }) => ({ x, y })), depth: c.reduce((s, p) => s + p.d, 0) / 4, xi, yi, value: (v as number[]).reduce((s, x) => s + x, 0) / 4 });
  }
  quads.sort((a, b) => b.depth - a.depth);
  const o = project({ x: -1, y: -0.4, z: -1 }, view, W, H), x1 = project({ x: 1, y: -0.4, z: -1 }, view, W, H), y1 = project({ x: -1, y: 0.4, z: -1 }, view, W, H), z1 = project({ x: -1, y: -0.4, z: 1 }, view, W, H);
  const corners = [project({ x: -1, y: -0.4, z: -1 }, view, W, H), project({ x: 1, y: -0.4, z: -1 }, view, W, H), project({ x: 1, y: -0.4, z: 1 }, view, W, H), project({ x: -1, y: -0.4, z: 1 }, view, W, H)];
  return { quads, axes: { origin: { x: o.x, y: o.y }, xEnd: { x: x1.x, y: x1.y }, yEnd: { x: y1.x, y: y1.y }, zEnd: { x: z1.x, y: z1.y }, corners: corners.map((c) => ({ x: c.x, y: c.y })) } };
}

const inside = (pts: { x: number; y: number }[], px: number, py: number) => {
  let sign = 0;
  for (let k = 0; k < pts.length; k++) {
    const a = pts[k], b = pts[(k + 1) % pts.length];
    const cr = (b.x - a.x) * (py - a.y) - (b.y - a.y) * (px - a.x);
    if (cr !== 0) { const s = cr > 0 ? 1 : -1; if (sign === 0) sign = s; else if (s !== sign) return false; }
  }
  return true;
};
/** Ô nằm dưới con trỏ, gần camera nhất; null ngoài bề mặt. */
export function pickCell(quads: Quad[], px: number, py: number): { xi: number; yi: number } | null {
  let best: Quad | null = null;
  for (const q of quads) if (inside(q.pts, px, py) && (best === null || q.depth < best.depth)) best = q;
  return best ? { xi: best.xi, yi: best.yi } : null;
}

const FONT = "11px system-ui, sans-serif";
/** Vẽ bề mặt: mỗi ô một màu bậc, viền mảnh, trục có nhãn (≥ 11px), ô đang ghim viền nổi. */
export function paintSurface(ctx: CanvasRenderingContext2D, mesh: Mesh, colors: SurfaceColors, selected: { xi: number; yi: number } | null, grid: SurfaceGrid): void {
  ctx.save();
  ctx.font = FONT; ctx.lineJoin = "round";
  const a = mesh.axes;
  ctx.strokeStyle = colors.axis; ctx.lineWidth = 1;
  ctx.beginPath(); a.corners.forEach((c, k) => (k ? ctx.lineTo(c.x, c.y) : ctx.moveTo(c.x, c.y))); ctx.closePath(); ctx.stroke();
  for (const q of mesh.quads) {
    ctx.fillStyle = colors.steps[colorIndex(q.value, grid.zMin, grid.zMax, colors.steps.length)] ?? colors.steps[0];
    ctx.strokeStyle = colors.line; ctx.lineWidth = 0.5;
    ctx.beginPath(); q.pts.forEach((p, k) => (k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  if (selected) {
    const q = mesh.quads.find((x) => x.xi === selected.xi && x.yi === selected.yi);
    if (q) { ctx.strokeStyle = colors.highlight; ctx.lineWidth = 2; ctx.beginPath(); q.pts.forEach((p, k) => (k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath(); ctx.stroke(); }
  }
  ctx.fillStyle = colors.text;
  const nx = grid.xs.length;
  if (nx) for (const k of [0, Math.floor((nx - 1) / 2), nx - 1]) {
    const t = (k / Math.max(1, nx - 1)), x = a.origin.x + (a.xEnd.x - a.origin.x) * t, y = a.origin.y + (a.xEnd.y - a.origin.y) * t;
    ctx.textAlign = "center"; ctx.fillText(`${grid.xs[k].slice(8, 10)}/${grid.xs[k].slice(5, 7)}`, x, y + 14);
  }
  const ny = grid.ys.length;
  const step = ny > 8 ? Math.ceil(ny / 6) : 1;
  for (let k = 0; k < ny; k += step) {
    const t = k / Math.max(1, ny - 1), x = a.origin.x + (a.zEnd.x - a.origin.x) * t, y = a.origin.y + (a.zEnd.y - a.origin.y) * t;
    ctx.textAlign = "right"; ctx.fillText(grid.yLabels[k], x - 6, y + 4);
  }
  ctx.textAlign = "right";
  ctx.fillText(`${Number.isFinite(grid.zMax) ? grid.zMax.toLocaleString("vi-VN", { maximumFractionDigits: 1 }) : "—"} ${grid.unit}`, a.yEnd.x - 6, a.yEnd.y + 4);
  ctx.fillText(`${Number.isFinite(grid.zMin) ? grid.zMin.toLocaleString("vi-VN", { maximumFractionDigits: 1 }) : "—"}`, a.origin.x - 6, a.origin.y - 4);
  ctx.restore();
}
