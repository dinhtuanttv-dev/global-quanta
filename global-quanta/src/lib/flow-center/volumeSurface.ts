// T-102 — bề mặt KHỐI LƯỢNG THEO GIÁ: X = ngày, Y = mức giá tương đối theo ATR14 quanh giá đóng cửa ngày đó, Z = % khối lượng 20 phiên nằm ở mức đó.
// KL mỗi nến được PHÂN BỔ XẤP XỈ theo phân phối tam giác quanh giá đại diện P=(H+L+C)/3 (không biết phân bố giao dịch thực trong nến). Mỗi cột chỉ dùng dữ liệu tới ngày đó.
// Bảo toàn khối lượng: tích phân tam giác chính xác (hàm phân phối tích luỹ) nên tổng mỗi cột đúng 100% kể cả hai nhóm ngoài biên.
import type { DailyBar, PreparedDaily, SurfaceGrid, SurfaceSummary } from "./types";
import { SURFACE_LIMIT_NOTE } from "./realizedVol";

export const VP_WINDOW = 20;
export const VP_BIN_ATR = 0.5;
export const VP_HALF_RANGE_ATR = 6;
const NB = (2 * VP_HALF_RANGE_ATR) / VP_BIN_ATR; // 24 bin

/** ATR14 kiểu Wilder, khởi động bằng trung bình tăng dần (cùng cách với Gateway). Đoạn mới dùng H−L cho nến mở đầu. */
export function atrSeries(p: PreparedDaily, n = 14): number[] {
  const out: number[] = []; let a = 0;
  p.bars.forEach((b, i) => {
    const prev = i > 0 && !p.segmentStart[i] ? p.bars[i - 1].close : null;
    const tr = prev === null ? b.high - b.low : Math.max(b.high - b.low, Math.abs(b.high - prev), Math.abs(b.low - prev));
    a = i < n ? (a * i + tr) / (i + 1) : (a * (n - 1) + tr) / n;
    out.push(a);
  });
  return out;
}

/** Hàm phân phối tích luỹ của mật độ tam giác tâm P, nửa rộng h (tổng = 1). */
export function triCdf(x: number, P: number, h: number): number {
  if (x <= P - h) return 0;
  if (x >= P + h) return 1;
  const u = (x - P) / h;
  return x < P ? 0.5 * (1 + u) * (1 + u) : 1 - 0.5 * (1 - u) * (1 - u);
}

const bar2 = (b: DailyBar) => ({ P: (b.high + b.low + b.close) / 3, lo: b.low, hi: b.high });

export function buildVolumeSurface(p: PreparedDaily, opts: { maxColumns?: number } = {}): SurfaceGrid {
  const n = p.bars.length;
  const cols = Math.max(0, Math.min(opts.maxColumns ?? 120, n));
  const first = n - cols;
  const atr = atrSeries(p);
  const xs = p.bars.slice(first).map((b) => b.date);
  const rows = NB + 2; // nhóm dưới biên + 24 bin + nhóm trên biên
  const ys = [-(VP_HALF_RANGE_ATR + VP_BIN_ATR / 2), ...Array.from({ length: NB }, (_, j) => -VP_HALF_RANGE_ATR + VP_BIN_ATR * (j + 0.5)), VP_HALF_RANGE_ATR + VP_BIN_ATR / 2];
  const yLabels = ys.map((y, k) => (k === 0 ? `dưới −${VP_HALF_RANGE_ATR} ATR` : k === rows - 1 ? `trên +${VP_HALF_RANGE_ATR} ATR` : `${y > 0 ? "+" : "−"}${Math.abs(y).toFixed(2).replace(".", ",")} ATR`));
  const z: (number | null)[][] = ys.map(() => xs.map(() => null));
  for (let xi = 0; xi < xs.length; xi++) {
    const t = first + xi, A = atr[t];
    if (t < VP_WINDOW - 1 || !(A > 0)) continue;
    let broken = false;
    for (let i = t - VP_WINDOW + 2; i <= t; i++) if (p.segmentStart[i]) { broken = true; break; }
    if (broken) continue;
    const C = p.bars[t].close, delta = VP_BIN_ATR * A;
    const edges = Array.from({ length: NB + 1 }, (_, j) => C + (-VP_HALF_RANGE_ATR + VP_BIN_ATR * j) * A);
    const col = new Array<number>(rows).fill(0);
    let total = 0;
    for (let i = t - VP_WINDOW + 1; i <= t; i++) {
      const b = p.bars[i], v = b.volume;
      if (!(v > 0)) continue;
      const { P, lo, hi } = bar2(b);
      const h = Math.max(P - lo, hi - P, delta / 2);
      total += v;
      col[0] += v * triCdf(edges[0], P, h);
      for (let j = 0; j < NB; j++) col[1 + j] += v * (triCdf(edges[j + 1], P, h) - triCdf(edges[j], P, h));
      col[rows - 1] += v * (1 - triCdf(edges[NB], P, h));
    }
    if (!(total > 0)) continue;
    for (let k = 0; k < rows; k++) z[k][xi] = (100 * col[k]) / total;
  }
  let lo = Infinity, hi = -Infinity, missing = 0;
  for (const row of z) for (const v of row) { if (v === null) missing++; else { if (v < lo) lo = v; if (v > hi) hi = v; } }
  const has = Number.isFinite(lo);
  return {
    mode: "volume", xs, ys, yLabels, z, unit: "% KL", zMin: has ? lo : 0, zMax: has ? hi : 1, missing,
    note: `Khối lượng 20 phiên phân bổ XẤP XỈ theo phân phối tam giác quanh (H+L+C)/3 của từng nến, mức giá tính theo ATR14 quanh giá đóng cửa ngày đó; chưa biết phân bố giao dịch thực tại từng mức giá. ${SURFACE_LIMIT_NOTE}`,
  };
}

export function volumeSummary(grid: SurfaceGrid, xi: number): SurfaceSummary {
  const col = grid.z.map((row) => (xi >= 0 && xi < row.length ? row[xi] : null));
  const ok = col.every((v) => v !== null) && col.length === grid.ys.length;
  let poc: number | null = null, above: number | null = null, mass: number | null = null;
  if (ok) {
    let best = -1, bestY = 0;
    col.forEach((v, k) => { const val = v as number; if (val > best + 1e-12 || (Math.abs(val - best) <= 1e-12 && Math.abs(grid.ys[k]) < Math.abs(bestY))) { best = val; bestY = grid.ys[k]; } });
    poc = bestY;
    above = col.reduce<number>((s, v, k) => s + (grid.ys[k] > 0 ? (v as number) : 0), 0);
    mass = col.reduce<number>((s, v, k) => s + (Math.abs(grid.ys[k]) < 1 ? (v as number) : 0), 0);
  }
  return {
    date: grid.xs[xi] ?? "",
    items: [
      { id: "poc", label: "POC so với giá", value: poc, unit: "ATR", hint: "Mức giá có tỷ trọng KL cao nhất (tính theo ATR14 quanh giá đóng cửa); dương = POC nằm trên giá." },
      { id: "above", label: "KL trên giá", value: above, unit: "%", hint: "Phần trăm KL 20 phiên nằm ở mức cao hơn giá đóng cửa." },
      { id: "mass", label: "KL trong ±1 ATR", value: mass, unit: "%", hint: "Mức độ tập trung KL quanh giá hiện tại." },
    ],
  };
}
