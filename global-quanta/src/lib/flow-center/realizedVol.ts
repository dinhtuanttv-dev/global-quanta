// T-102 — bề mặt BIẾN ĐỘNG THỰC HIỆN: X = ngày, Y = cửa sổ (phiên), Z = RV %/năm. Mô tả mức dao động giá ĐÃ xảy ra — KHÔNG phải độ biến động ngụ ý (VN không có quyền chọn niêm yết).
// Công thức (khớp volatilityDaily của Gateway ở w = 20): r_t = ln(C_t/C_{t-1}); RV(t,w) = 100·√(252·max(0, mean(r²) − mean(r)²)) trên w lợi suất liên tiếp kết thúc tại t (phương sai TỔNG THỂ).
import type { PreparedDaily, SurfaceGrid, SurfaceSummary } from "./types";

export const RV_WINDOWS = [5, 10, 20, 40, 60, 120] as const;
export const SURFACE_LIMIT_NOTE = "Bề mặt mô tả mức dao động giá đã xảy ra. Không cho biết giá sắp tăng hay giảm, mức biến động tương lai, danh tính bên giao dịch, ý định của tổ chức hoặc lợi nhuận có thể đạt được.";

/** Lợi suất log từng nến; null ở nến đầu và nến mở đầu đoạn mới (không nối qua chỗ đứt). */
export function logReturns(p: PreparedDaily): (number | null)[] {
  return p.bars.map((b, i) => (i === 0 || p.segmentStart[i] ? null : Math.log(b.close / p.bars[i - 1].close)));
}

/** RV tại nến t với cửa sổ w; null khi chưa đủ w lợi suất liên tiếp hợp lệ. */
export function rvAt(r: (number | null)[], t: number, w: number): number | null {
  if (!(w > 0) || t - w + 1 < 0 || t >= r.length) return null;
  let s = 0, q = 0;
  for (let i = t - w + 1; i <= t; i++) { const x = r[i]; if (x === null || !Number.isFinite(x)) return null; s += x; q += x * x; }
  const m = s / w, v = Math.max(0, q / w - m * m);
  return 100 * Math.sqrt(252 * v);
}

export function buildRvSurface(p: PreparedDaily, opts: { maxColumns?: number } = {}): SurfaceGrid {
  const n = p.bars.length;
  const cols = Math.max(0, Math.min(opts.maxColumns ?? 120, n));
  const r = logReturns(p);
  const first = n - cols;
  const xs = p.bars.slice(first).map((b) => b.date);
  const z = RV_WINDOWS.map((w) => xs.map((_, xi) => rvAt(r, first + xi, w)));
  let lo = Infinity, hi = -Infinity, missing = 0;
  for (const row of z) for (const v of row) { if (v === null) missing++; else { if (v < lo) lo = v; if (v > hi) hi = v; } }
  const has = Number.isFinite(lo);
  return {
    mode: "rv", xs, ys: [...RV_WINDOWS], yLabels: RV_WINDOWS.map((w) => `${w} phiên`), z, unit: "%/năm",
    zMin: has ? lo : 0, zMax: has ? hi : 1, missing,
    note: `Biến động thực hiện close-to-close, quy năm √252, phương sai tổng thể; chỉ dùng giá đóng cửa đã chốt. ${SURFACE_LIMIT_NOTE}`,
  };
}

const at = (g: SurfaceGrid, w: number, xi: number): number | null => { const yi = g.ys.indexOf(w); return yi < 0 || xi < 0 || xi >= g.xs.length ? null : g.z[yi][xi]; };

/** Ba số tóm tắt tại cột xi (thay thanh "ATM / Term / Skew" của biểu đồ quyền chọn — đây KHÔNG phải IV). */
export function rvSummary(grid: SurfaceGrid, xi: number): SurfaceSummary {
  const rv20 = at(grid, 20, xi), rv5 = at(grid, 5, xi), rv60 = at(grid, 60, xi), prev = at(grid, 20, xi - 5);
  const slope = rv5 !== null && rv60 !== null && rv5 > 0 ? 100 * (rv60 / rv5 - 1) : null;
  const chg5 = rv20 !== null && prev !== null ? rv20 - prev : null;
  return {
    date: grid.xs[xi] ?? "",
    items: [
      { id: "rv20", label: "Mức · RV20", value: rv20, unit: "%/năm", hint: "Biến động thực hiện 20 phiên, quy năm." },
      { id: "slope", label: "Dốc cửa sổ", value: slope, unit: "%", hint: "100·(RV60/RV5 − 1): dương = biến động dài hạn lớn hơn ngắn hạn. Chỉ số mới của dự án, không phải skew quyền chọn." },
      { id: "chg5", label: "Đổi 5 phiên", value: chg5, unit: "điểm %", hint: "RV20 hôm nay trừ RV20 cách 5 phiên." },
    ],
  };
}
