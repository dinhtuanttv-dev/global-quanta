// Wyckoff Pro · G6 (docs/wyckoff-pro/23) — điểm GIỐNG SƠ ĐỒ theo ĐƯỜNG GIÁ (khác matchSchematic: so theo chuỗi sự kiện).
//   Đường giá trong cấu trúc chuẩn hoá: giá → (giá − hỗ trợ) / (kháng cự − hỗ trợ), thời gian → 0..1, lấy mẫu lại N điểm.
//   So với đường lý tưởng của mẫu (schematicPath, chỉ phần tới pha hiện tại) bằng DTW (co giãn thời gian); độ giống = 1 / (1 + d̄ / 0,25),
//   d̄ = khoảng cách DTW trung bình mỗi bước. CHỈ MÔ TẢ — không phải xác suất; xem độ đúng trên bộ nhãn ở tệp 23.
//   Hiển thị theo yêu cầu người dùng (04/12/2026) dù kết quả đo âm tính: chưa rõ phía → hiện mẫu giống nhất CỦA MỖI PHÍA
//   (không chọn phía hộ); đã rõ phía → chỉ so trong mẫu cùng phía. Nhãn luôn ghi "không dự báo phía".
import type { ProPhase, ProStructure } from "./engine";
import { WYCKOFF_SCHEMATICS, type SchematicId, type SchematicTemplate } from "./schematics";

export const SHAPE_N = 48;
const ORDER = "ABCDE";

/** Lấy mẫu lại đường gấp khúc [x, y] (x tăng dần 0..1) thành n điểm cách đều theo x. */
export function resample(pts: [number, number][], n = SHAPE_N): number[] {
  const out: number[] = [];
  let j = 0;
  for (let i = 0; i < n; i++) {
    const x = n === 1 ? 0 : i / (n - 1);
    while (j < pts.length - 2 && pts[j + 1][0] < x) j++;
    const [x0, y0] = pts[j], [x1, y1] = pts[Math.min(j + 1, pts.length - 1)];
    out.push(x1 === x0 ? y1 : y0 + ((y1 - y0) * (x - x0)) / (x1 - x0));
  }
  return out;
}

/** DTW trung bình mỗi bước (cửa sổ Sakoe-Chiba ¼). */
export function dtwMean(a: number[], b: number[]): number {
  const n = a.length, m = b.length, w = Math.max(Math.ceil(Math.max(n, m) / 4), Math.abs(n - m));
  const D = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(Infinity));
  const L = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  D[0][0] = 0;
  for (let i = 1; i <= n; i++) for (let j = Math.max(1, i - w); j <= Math.min(m, i + w); j++) {
    const c = Math.abs(a[i - 1] - b[j - 1]);
    const opts: [number, number][] = [[D[i - 1][j - 1], L[i - 1][j - 1]], [D[i - 1][j], L[i - 1][j]], [D[i][j - 1], L[i][j - 1]]];
    const [bd, bl] = opts.reduce((p, q) => (q[0] < p[0] ? q : p));
    D[i][j] = bd + c; L[i][j] = bl + 1;
  }
  return D[n][m] / Math.max(1, L[n][m]);
}

/** Đường lý tưởng của mẫu tới pha `upTo` (gồm cả pha đó); `withExit` = thêm đoạn rời range (cấu trúc đã xong). */
export function templateCurve(t: SchematicTemplate, upTo: ProPhase, withExit: boolean): [number, number][] {
  const steps = t.steps.filter((s) => ORDER.indexOf(s.phase) <= ORDER.indexOf(upTo));
  const ys = steps.map((s) => s.level);
  if (withExit) ys.push(t.side === "long" ? Math.max(1.6, ys[ys.length - 1] + 0.4) : Math.min(-0.6, ys[ys.length - 1] - 0.4));
  return ys.map((y, i) => [ys.length === 1 ? 0 : i / (ys.length - 1), y]);
}

export interface ShapeInput { closes: number[]; support: number; resistance: number; phase: ProPhase; done: boolean; stopped: "down" | "up"; side: "long" | "short" | null; schematic: 1 | 2 | null }
export interface ShapeMatch { id: SchematicId; short: string; similarity: number }

/** Xếp hạng mẫu theo độ giống đường giá (lọc cứng như rankSchematics: cùng chiều điểm dừng; cùng phía / số sơ đồ khi đã rõ). */
export function rankShapes(inp: ShapeInput): ShapeMatch[] {
  if (inp.closes.length < 8 || !(inp.resistance > inp.support)) return [];
  const h = inp.resistance - inp.support;
  const ys = inp.closes.map((c) => (c - inp.support) / h);
  const real = resample(ys.map((y, i) => [i / (ys.length - 1), y] as [number, number]));
  return WYCKOFF_SCHEMATICS
    .filter((t) => t.stopped === inp.stopped && (!inp.side || t.side === inp.side) && (!inp.schematic || t.schematic === inp.schematic))
    .map((t) => {
      const curve = templateCurve(t, inp.phase, inp.done);
      if (curve.length < 2) return null;
      const d = dtwMean(real, resample(curve));
      return { id: t.id, short: t.short, similarity: Math.round(100 / (1 + d / 0.25)) / 100 };
    })
    .filter((x): x is ShapeMatch => x != null)
    .sort((a, b) => b.similarity - a.similarity);
}

export interface StructureShape { side: "long" | "short" | null; long: ShapeMatch | null; short: ShapeMatch | null }

/**
 * Độ giống hình của một cấu trúc engine (đường đóng cửa từ ngày bắt đầu tới ngày kết thúc / nến cuối của `hist`).
 * Chưa rõ phía → mẫu giống nhất của MỖI phía; đã rõ phía → chỉ phía đó (phía kia null).
 */
export function structureShape(s: Pick<ProStructure, "start" | "end" | "support" | "resistance" | "phase" | "status" | "stopped" | "side" | "schematic">,
  hist: { date: string; close: number }[]): StructureShape | null {
  const closes = hist.filter((h) => h.date >= s.start && (!s.end || h.date <= s.end)).map((h) => h.close);
  const all = rankShapes({ closes, support: s.support, resistance: s.resistance, phase: s.phase, done: s.status !== "active", stopped: s.stopped,
    side: s.side, schematic: s.side ? s.schematic : null });
  if (!all.length) return null;
  const sideOf = (id: SchematicId) => WYCKOFF_SCHEMATICS.find((t) => t.id === id)!.side;
  return { side: s.side, long: all.find((m) => sideOf(m.id) === "long") ?? null, short: all.find((m) => sideOf(m.id) === "short") ?? null };
}
