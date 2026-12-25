// T-231 S3 (FEATURE_PSV2_EW) — Smart Note: đếm sóng Elliott cho thẻ mô hình Pattern Scanner v2 + sơ đồ mẫu chuẩn Elliott hai chiều.
// MÔ TẢ, CHƯA KIỂM ĐỊNH: chỉ giải thích hình dạng; tín hiệu / dừng lỗ / mục tiêu vẫn theo luật Pring.
// Sơ đồ mẫu vẽ theo ảnh mẫu của người dùng (Rising market / Falling market) và tài liệu "Lý thuyết sóng Elliott" (trang 30–31, 41–43).
import type { NoteModel } from "../../../hooks/usePatternNotes";
import { patternWaves, wavesMismatch, type PatternWaves, type WaveInput, type WaveRule } from "../patternWaves";
import type { PatternTemplate, TPoint } from "./templates";

export interface NoteWaves {
  waves: PatternWaves | null;
  mismatch: { family: string; failed: WaveRule[] } | null;
  /** Nhãn sóng theo NGÀY của điểm ("" = điểm không thuộc cách đếm). Rỗng khi không đếm được. */
  byDate: Map<string, string>;
}

const DAY = 864e5;

/** Đầu vào đếm sóng từ thẻ Smart Note (điểm có nhãn + ngày + giá; chỉ số nến = số ngày lịch — chỉ dùng cho độ dốc tương đối). */
export function noteWaveInput(m: NoteModel & { role?: string | null }): WaveInput {
  const points = [...m.points].sort((a, b) => a.date.localeCompare(b.date))
    .map((p) => ({ name: p.label, i: Math.round(Date.parse(`${p.date.slice(0, 10)}T00:00:00Z`) / DAY), date: p.date, price: p.price }));
  return { type: m.template, family: m.family ?? "", dir: m.dir, role: m.role ?? "", timeframe: m.timeframe, points };
}

export function noteWaves(m: NoteModel & { role?: string | null }): NoteWaves {
  if (m.source !== "patterns") return { waves: null, mismatch: null, byDate: new Map() };
  const inp = noteWaveInput(m);
  const waves = patternWaves(inp);
  const byDate = new Map<string, string>();
  if (waves) inp.points.forEach((p, k) => byDate.set(p.date, waves.labels[k] ?? ""));
  return { waves, mismatch: waves ? null : wavesMismatch(inp), byDate };
}

const flip = (path: TPoint[]): TPoint[] => path.map(([x, y, l]) => [x, 1 - y, l] as TPoint);
const flipG = (g: [number, number, number, number][]) => g.map(([a, b, c, d]) => [a, 1 - b, c, 1 - d] as [number, number, number, number]);

// Bản "thị trường tăng" (cú đẩy / hướng sau mẫu đi lên). Bản thị trường giảm = lật dọc của bản tương ứng (ảnh 55: tam giác giảm khi
// thị trường giảm là lật của tam giác tăng khi thị trường tăng, và ngược lại).
const UP: Record<string, { name: string; rule: string; path: TPoint[]; guides: [number, number, number, number][]; after: "up" | "down" }> = {
  SYM: { name: "Tam giác thu hẹp (đối xứng)", rule: "5 sóng A-B-C-D-E, mỗi sóng 3 nhịp; A và D chồng nhau; D không vượt điểm đầu C; C không ngắn nhất; A dài nhất, E ngắn nhất. Ở sóng 4 / B / X — sau E là cú đẩy theo xu hướng trước (tài liệu trang 31).",
    path: [[0, 0.08], [0.12, 0.92, "0"], [0.28, 0.2, "A"], [0.44, 0.8, "B"], [0.58, 0.34, "C"], [0.7, 0.66, "D"], [0.8, 0.46, "E"], [1, 0.98]],
    guides: [[0.12, 0.92, 0.9, 0.58], [0.28, 0.2, 0.9, 0.52]], after: "up" },
  FLAT_BOTTOM: { name: "Tam giác thu hẹp (đáy ngang)", rule: "A, C, E dừng ở cạnh ngang dưới, B và D thấp dần; thị trường tăng: cú đẩy sau E đi LÊN dù đáy ngang (tài liệu trang 30–31).",
    path: [[0, 0.08], [0.12, 0.92, "0"], [0.28, 0.24, "A"], [0.44, 0.78, "B"], [0.58, 0.24, "C"], [0.7, 0.62, "D"], [0.8, 0.24, "E"], [1, 0.95]],
    guides: [[0.12, 0.92, 0.9, 0.5], [0.2, 0.24, 0.9, 0.24]], after: "up" },
  FLAT_TOP: { name: "Tam giác thu hẹp (đỉnh ngang)", rule: "B và D chạm cạnh ngang trên, A, C, E cao dần; thị trường tăng: cú đẩy sau E vượt cạnh ngang (tài liệu trang 30–31).",
    path: [[0, 0.08], [0.12, 0.8, "0"], [0.28, 0.14, "A"], [0.44, 0.8, "B"], [0.58, 0.36, "C"], [0.7, 0.8, "D"], [0.8, 0.56, "E"], [1, 0.98]],
    guides: [[0.12, 0.8, 0.9, 0.8], [0.28, 0.14, 0.9, 0.66]], after: "up" },
  ETR: { name: "Tam giác mở rộng", rule: "5 sóng A-B-C-D-E, mỗi sóng dài hơn sóng trước, hai đường phân kỳ; A ngắn nhất, E dài nhất (tài liệu trang 31).",
    path: [[0, 0.3], [0.1, 0.56, "0"], [0.2, 0.46, "A"], [0.32, 0.62, "B"], [0.46, 0.34, "C"], [0.62, 0.76, "D"], [0.8, 0.12, "E"], [1, 0.98]],
    guides: [[0.1, 0.56, 0.9, 0.86], [0.2, 0.46, 0.9, 0.06]], after: "up" },
  ED: { name: "Nêm chéo kết thúc", rule: "5 sóng 1-2-3-4-5 trong hai đường hội tụ; sóng 4 chồng vùng sóng 1; sóng 3 không ngắn nhất. Ở sóng 5 / C — sau đó giá thường đảo chiều mạnh về vùng sóng 2 (tài liệu trang 41–42).",
    path: [[0, 0.05, "0"], [0.18, 0.55, "1"], [0.3, 0.35, "2"], [0.48, 0.75, "3"], [0.62, 0.6, "4"], [0.76, 0.88, "5"], [1, 0.28]],
    guides: [[0.18, 0.55, 0.8, 0.9], [0.3, 0.35, 0.8, 0.68]], after: "down" },
  LD: { name: "Nêm chéo mở đầu", rule: "5 sóng 1-2-3-4-5 trong hai đường hội tụ, sóng 4 chồng vùng sóng 1; ở sóng 1 / A của xu hướng mới — sau đó là sóng 2 / B hồi lại (tài liệu trang 43).",
    path: [[0, 0.05, "0"], [0.18, 0.55, "1"], [0.3, 0.35, "2"], [0.48, 0.75, "3"], [0.62, 0.6, "4"], [0.76, 0.88, "5"], [1, 0.5]],
    guides: [[0.18, 0.55, 0.8, 0.9], [0.3, 0.35, 0.8, 0.68]], after: "down" },
  FLAT: { name: "Sóng phẳng A-B-C (thử)", rule: "Chữ nhật đếm thử như sóng phẳng: B hồi gần hết A, C kết thúc gần cuối A; sau đó tiếp diễn xu hướng trước. Tài liệu không có mẫu chữ nhật — độ tin thấp.",
    path: [[0, 0.1], [0.12, 0.8, "0"], [0.32, 0.3, "A"], [0.52, 0.78, "B"], [0.72, 0.28, "C"], [1, 0.96]],
    guides: [[0.12, 0.8, 0.8, 0.8], [0.32, 0.29, 0.8, 0.29]], after: "up" },
};

/**
 * Sơ đồ mẫu chuẩn Elliott cho thẻ đã đếm được sóng. `expectDir` = hướng Elliott kỳ vọng sau mẫu (+1 lên). Với tam giác tăng / giảm:
 * bản thị trường giảm của "đáy ngang" là lật của "đỉnh ngang" thị trường tăng (ảnh 55), nên chọn khoá theo hình dạng thật của mẫu.
 */
export function ewTemplate(type: string, w: PatternWaves): PatternTemplate | null {
  const up = w.expectDir !== -1;
  let key: keyof typeof UP | null = null;
  if (w.tag === "TR" || w.tag === "RTR") {
    // Hình dạng cần vẽ: DESC = đáy ngang, ASC = đỉnh ngang. Thị trường giảm: lật bản thị trường tăng của hình dạng đối xứng gương.
    if (type === "DESC_TRIANGLE") key = up ? "FLAT_BOTTOM" : "FLAT_TOP";
    else if (type === "ASC_TRIANGLE") key = up ? "FLAT_TOP" : "FLAT_BOTTOM";
    else key = "SYM";
  } else if (w.tag === "ETR") key = "ETR";
  else if (w.tag === "ED") key = "ED";
  else if (w.tag === "LD") key = "LD";
  else if (w.tag === "FL" || w.tag === "EX-FL" || w.tag === "RFL" || w.tag === "ZZ") key = "FLAT";
  if (!key) return null;
  const base = UP[key];
  // Nêm: bản gốc vẽ nêm ĐI LÊN. T-237 F5 (N9a): lật theo chiều chuyển động thật của nêm — nêm kết thúc (ED) chuyển động ngược
  // hướng kỳ vọng (đảo chiều), nêm mở đầu (LD) chuyển động CÙNG hướng kỳ vọng (expectDir = chiều sóng 1–5). Trước đây LD dùng chung
  // phép lật của ED nên nêm giảm tiếp diễn vẽ thành nêm tăng phá xuống. Tam giác / phẳng: lật khi kỳ vọng ngược hướng bản gốc.
  const flipIt = w.tag === "ED" ? up : w.tag === "LD" ? !up : base.after === "up" ? !up : up;
  const path = flipIt ? flip(base.path) : base.path, guides = flipIt ? flipG(base.guides) : base.guides;
  return { name: `${base.name} · ${up ? "hướng lên" : "hướng xuống"}`, rule: base.rule, path, guides,
    breakout: (base.after === "up") !== flipIt ? "up" : "down" };
}
