// Smart Note v2 (N2, 28/11/2026) — THƯ VIỆN MÔ HÌNH MẪU: sơ đồ chuẩn sách giáo khoa cho mọi mô hình mà 5 bộ lọc tab Kỹ thuật
// có thể phát hiện (25 mô hình Pring của Pattern Scanner v2 + cốc tay cầm CAN SLIM + VCP / nền phẳng / 3-C / cờ cao / nền giá của SEPA
// + hộp nền Base Breakout + khung Wyckoff của Hợp lưu). Toạ độ đơn vị: x 0 → 1 (trái → phải), y 0 → 1 (dưới → trên).
// Chỉ để MINH HOẠ hình dạng chuẩn — số liệu thật nằm ở hình "Trên mã" (PatternActualSvg).

export type TPoint = [x: number, y: number, label?: string];
export interface PatternTemplate {
  name: string;
  /** Một dòng quy tắc nhận dạng / xác nhận (Pring, O'Neil, Minervini, Wyckoff). */
  rule: string;
  /** Đường giá mẫu (gấp khúc), nhãn điểm tuỳ chọn. */
  path: TPoint[];
  /** Đường biên / đường cổ / đường xu hướng (nét đứt). */
  guides?: [x0: number, y0: number, x1: number, y1: number][];
  /** Hộp nền / khung giao dịch. */
  box?: [x0: number, y0: number, x1: number, y1: number];
  /** Mức phá vỡ (pivot) — vạch ngang nét đứt. */
  pivot?: number;
  /** Hướng phá vỡ kỳ vọng. */
  breakout?: "up" | "down";
}

const mirror = (t: PatternTemplate, name: string, rule: string): PatternTemplate => ({
  name, rule, path: t.path.map(([x, y, l]) => [x, 1 - y, l] as TPoint), guides: t.guides?.map(([a, b, c, d]) => [a, 1 - b, c, 1 - d]),
  box: t.box ? [t.box[0], 1 - t.box[3], t.box[2], 1 - t.box[1]] : undefined, pivot: t.pivot != null ? 1 - t.pivot : undefined,
  breakout: t.breakout === "up" ? "down" : t.breakout === "down" ? "up" : undefined,
});

const DOUBLE_BOTTOM: PatternTemplate = { name: "Đáy đôi", rule: "Hai đáy gần bằng nhau, cách nhau đủ xa; xác nhận khi đóng cửa vượt đỉnh hồi giữa (đường cổ) kèm khối lượng.",
  path: [[0, 0.9], [0.22, 0.12, "Đáy 1"], [0.48, 0.62, "Đỉnh hồi"], [0.72, 0.14, "Đáy 2"], [0.94, 0.66], [1, 0.82]], guides: [[0.3, 0.62, 1, 0.62]], pivot: 0.62, breakout: "up" };
const TRIPLE_BOTTOM: PatternTemplate = { name: "Đáy ba", rule: "Ba đáy ngang nhau; xác nhận khi vượt đường cổ nối hai đỉnh hồi.",
  path: [[0, 0.9], [0.16, 0.12, "Đáy 1"], [0.32, 0.6], [0.5, 0.14, "Đáy 2"], [0.66, 0.6], [0.84, 0.12, "Đáy 3"], [1, 0.8]], guides: [[0.2, 0.6, 1, 0.6]], pivot: 0.6, breakout: "up" };
const HS_BOTTOM: PatternTemplate = { name: "Vai-đầu-vai ngược (đáy)", rule: "Đầu thấp hơn hai vai; xác nhận khi vượt đường cổ nối hai đỉnh hồi, mục tiêu ≈ khoảng cách đầu → cổ.",
  path: [[0, 0.88], [0.18, 0.34, "Vai trái"], [0.32, 0.6], [0.48, 0.08, "Đầu"], [0.64, 0.6], [0.8, 0.34, "Vai phải"], [0.92, 0.62], [1, 0.82]], guides: [[0.24, 0.6, 1, 0.6]], pivot: 0.6, breakout: "up" };
const SYM_TRIANGLE: PatternTemplate = { name: "Tam giác đối xứng", rule: "Đỉnh thấp dần + đáy cao dần (≥ 4 điểm chạm); phá vỡ thường ở 1/2–3/4 chiều dài trước đỉnh tam giác.",
  path: [[0, 0.92, "1"], [0.18, 0.12, "2"], [0.38, 0.8, "3"], [0.56, 0.3, "4"], [0.72, 0.66], [0.86, 0.45], [1, 0.85]], guides: [[0, 0.92, 0.95, 0.55], [0.18, 0.12, 0.95, 0.52]], breakout: "up" };
const ASC_TRIANGLE: PatternTemplate = { name: "Tam giác tăng (góc vuông)", rule: "Đỉnh ngang (kháng cự phẳng) + đáy cao dần; xác nhận khi vượt cạnh ngang.",
  path: [[0, 0.78, "1"], [0.18, 0.12, "2"], [0.38, 0.78, "3"], [0.56, 0.36, "4"], [0.74, 0.78], [0.86, 0.56], [1, 0.95]], guides: [[0, 0.78, 0.95, 0.78], [0.18, 0.12, 0.95, 0.66]], pivot: 0.78, breakout: "up" };
const RECTANGLE: PatternTemplate = { name: "Hình chữ nhật", rule: "Giá đi ngang giữa hai đường song song (≥ 2 chạm mỗi biên); hướng phá vỡ quyết định ý nghĩa.",
  path: [[0, 0.2], [0.16, 0.74], [0.32, 0.24], [0.5, 0.74], [0.66, 0.24], [0.82, 0.74], [1, 0.95]], box: [0.08, 0.24, 0.86, 0.74], pivot: 0.74, breakout: "up" };
const FALLING_WEDGE: PatternTemplate = { name: "Nêm giảm", rule: "Hai đường cùng dốc xuống và hội tụ (đường dưới thoải hơn); thường phá lên.",
  path: [[0, 0.95, "1"], [0.16, 0.5], [0.34, 0.74], [0.52, 0.32], [0.68, 0.5], [0.82, 0.24], [1, 0.62]], guides: [[0, 0.95, 0.9, 0.42], [0.16, 0.5, 0.9, 0.2]], breakout: "up" };
const BROADENING: PatternTemplate = { name: "Mở rộng chính thống", rule: "Đỉnh cao dần + đáy thấp dần (biên độ nới rộng) — thị trường mất kiểm soát, thường ở đỉnh.",
  path: [[0, 0.5], [0.14, 0.62, "1"], [0.28, 0.38, "2"], [0.46, 0.76, "3"], [0.62, 0.22, "4"], [0.8, 0.9, "5"], [1, 0.1]], guides: [[0.14, 0.62, 0.95, 0.95], [0.28, 0.38, 0.95, 0.05]], breakout: "down" };
const BROAD_FLAT_BOTTOM: PatternTemplate = { name: "Mở rộng góc vuông (đáy phẳng)", rule: "Đáy ngang + đỉnh cao dần; phá xuống đáy phẳng là tín hiệu yếu.",
  path: [[0, 0.4], [0.16, 0.6, "1"], [0.3, 0.22], [0.48, 0.74, "2"], [0.62, 0.22], [0.8, 0.9, "3"], [1, 0.05]], guides: [[0.1, 0.22, 0.95, 0.22], [0.16, 0.6, 0.9, 0.95]], pivot: 0.22, breakout: "down" };
const BROAD_WEDGE_DOWN: PatternTemplate = { name: "Nêm mở rộng (xuống)", rule: "Hai biên cùng dốc xuống và loe rộng ra; phá lên biên trên là tín hiệu tăng.",
  path: [[0, 0.82, "Đỉnh 1"], [0.14, 0.62, "Đáy 1"], [0.3, 0.78, "Đỉnh 2"], [0.46, 0.44, "Đáy 2"], [0.62, 0.72, "Đỉnh 3"], [0.78, 0.22, "Đáy 3"], [1, 0.86]], guides: [[0, 0.82, 0.9, 0.66], [0.14, 0.62, 0.9, 0.1]], breakout: "up" };
const FLAG: PatternTemplate = { name: "Cờ", rule: "Cột cờ tăng mạnh rồi kênh nhỏ dốc ngược chiều 1–3 tuần, khối lượng giảm; phá lên tiếp diễn ≈ chiều dài cột cờ.",
  path: [[0, 0.08], [0.36, 0.78, "Cột cờ"], [0.46, 0.66], [0.54, 0.74], [0.64, 0.6], [0.72, 0.68], [0.8, 0.55], [1, 0.98]], guides: [[0.36, 0.78, 0.84, 0.64], [0.46, 0.66, 0.84, 0.5]], breakout: "up" };
const PENNANT: PatternTemplate = { name: "Cờ đuôi nheo", rule: "Cột cờ rồi tam giác nhỏ hội tụ, khối lượng giảm; phá theo hướng cột cờ.",
  path: [[0, 0.08], [0.38, 0.8, "Cột cờ"], [0.48, 0.58], [0.58, 0.74], [0.66, 0.62], [0.74, 0.7], [1, 0.98]], guides: [[0.38, 0.8, 0.82, 0.68], [0.48, 0.58, 0.82, 0.66]], breakout: "up" };
const ROUNDING_BOTTOM: PatternTemplate = { name: "Đáy tròn", rule: "Giá cong dần thành chữ U dài (khối lượng cũng hình chữ U); xác nhận khi vượt mép trái.",
  path: [[0, 0.82], [0.12, 0.5], [0.26, 0.28], [0.42, 0.16], [0.58, 0.16], [0.74, 0.28], [0.88, 0.52], [1, 0.86]], guides: [[0, 0.82, 1, 0.82]], pivot: 0.82, breakout: "up" };
// CH0 (05/12/2026): khớp engine cốc tay cầm v2 (O'Neil) — 1 đà tăng trước ≥ 30% · 2 cạnh trái + đáy U sâu 15–35% (tối đa 40%) · 3 cạnh phải về sát môi trái
// · 4 tay cầm ≤ 12% (tối đa 15%) ở nửa trên, trôi xuống, KL cạn · 5 phá vỡ pivot (đỉnh tay cầm + 1 bước giá) với KL ≥ 1,5× TB50.
const CUP_HANDLE: PatternTemplate = { name: "Cốc tay cầm", rule: "1 Đà tăng trước ≥ 30% · 2 cốc chữ U sâu 15–35% (tối đa 40%), 7–65 tuần · 3 cạnh phải về sát môi trái · 4 tay cầm ≤ 12% ở nửa trên, KL cạn · 5 mua khi vượt pivot (đỉnh tay cầm + 1 bước giá) với KL ≥ 1,5× TB50.",
  path: [[0, 0.1, "1"], [0.12, 0.5], [0.2, 0.86, "Môi trái"], [0.27, 0.62], [0.34, 0.4], [0.42, 0.3, "2"], [0.5, 0.3], [0.57, 0.4], [0.64, 0.62, "3"], [0.71, 0.84, "Môi phải"], [0.76, 0.74], [0.8, 0.7, "4"], [0.85, 0.76], [0.92, 0.9, "5"], [1, 0.98]], pivot: 0.85, breakout: "up" };
const ISLAND_BOTTOM: PatternTemplate = { name: "Đảo chiều dạng đảo (đáy)", rule: "Khoảng trống giảm rồi khoảng trống tăng ở cùng vùng giá — cụm nến bị cô lập như hòn đảo.",
  path: [[0, 0.92], [0.3, 0.52], [0.36, 0.26, "Gap ↓"], [0.48, 0.18], [0.6, 0.26], [0.66, 0.5, "Gap ↑"], [1, 0.86]], guides: [[0.3, 0.42, 0.7, 0.42]], breakout: "up" };
const VCP: PatternTemplate = { name: "VCP — nền co hẹp biến động", rule: "2–6 nhịp điều chỉnh nhỏ dần (VD 25% → 12% → 6%), khối lượng cạn dần; mua khi vượt pivot của nhịp cuối.",
  path: [[0, 0.3], [0.1, 0.92, "Đỉnh T1"], [0.3, 0.2, "Đáy T1"], [0.48, 0.86, "Đỉnh T2"], [0.6, 0.52, "Đáy T2"], [0.72, 0.84, "Đỉnh T3"], [0.8, 0.7, "Đáy T3"], [1, 0.98]], pivot: 0.86, breakout: "up" };
const FLAT_BASE: PatternTemplate = { name: "Nền phẳng", rule: "Đi ngang ≥ 5 tuần, biên độ ≤ 15% sau một nhịp tăng; mua khi vượt đỉnh nền.",
  path: [[0, 0.1], [0.2, 0.74], [0.32, 0.6], [0.46, 0.74], [0.58, 0.62], [0.72, 0.74], [0.84, 0.64], [1, 0.96]], box: [0.2, 0.58, 0.88, 0.76], pivot: 0.76, breakout: "up" };
const THREE_C: PatternTemplate = { name: "3-C / Low cheat", rule: "Trong nền cốc, giá dừng lại tạo bậc nghỉ ở 1/3 dưới hoặc giữa cốc; mua sớm khi vượt bậc nghỉ.",
  path: [[0, 0.9], [0.2, 0.32], [0.34, 0.14], [0.5, 0.36], [0.58, 0.32], [0.66, 0.38], [0.72, 0.33], [0.84, 0.52], [1, 0.62]], box: [0.5, 0.3, 0.76, 0.4], pivot: 0.4, breakout: "up" };
const HIGH_TIGHT_FLAG: PatternTemplate = { name: "Cờ cao (Power play)", rule: "Tăng ≥ 100% trong ≤ 8 tuần rồi điều chỉnh ≤ 25% trong 3–6 tuần; mua khi vượt đỉnh cờ.",
  path: [[0, 0.02], [0.18, 0.12], [0.5, 0.86, "Đỉnh"], [0.6, 0.74], [0.7, 0.82], [0.8, 0.72], [1, 0.98]], box: [0.5, 0.7, 0.84, 0.88], pivot: 0.86, breakout: "up" };
const BASE_BOX: PatternTemplate = { name: "Nền giá chặt + phá vỡ", rule: "10–20 phiên đi ngang biên độ hẹp sau xu hướng tăng; phá đỉnh nền kèm khối lượng bùng nổ, đóng cửa gần đỉnh phiên.",
  path: [[0, 0.1], [0.24, 0.6], [0.34, 0.5], [0.44, 0.62], [0.54, 0.52], [0.64, 0.61], [0.74, 0.53], [1, 0.95]], box: [0.26, 0.48, 0.78, 0.64], pivot: 0.64, breakout: "up" };
const WYCKOFF_ACC: PatternTemplate = { name: "Tích luỹ Wyckoff", rule: "SC → AR → ST trong khung giao dịch, Spring dưới đáy khung rồi SOS vượt Creek (đỉnh khung) — LPS là điểm mua.",
  path: [[0, 0.95], [0.12, 0.22, "SC"], [0.22, 0.66, "AR"], [0.34, 0.26, "ST"], [0.5, 0.62], [0.62, 0.12, "Spring"], [0.76, 0.74, "SOS"], [0.86, 0.6, "LPS"], [1, 0.95]], box: [0.1, 0.22, 0.8, 0.66], pivot: 0.66, breakout: "up" };

export const TEMPLATES: Record<string, PatternTemplate> = {
  DOUBLE_BOTTOM, DOUBLE_TOP: mirror(DOUBLE_BOTTOM, "Đỉnh đôi", "Hai đỉnh gần bằng nhau; xác nhận khi đóng cửa thủng đáy hồi giữa (đường cổ)."),
  TRIPLE_BOTTOM, TRIPLE_TOP: mirror(TRIPLE_BOTTOM, "Đỉnh ba", "Ba đỉnh ngang nhau; xác nhận khi thủng đường cổ nối hai đáy hồi."),
  HS_BOTTOM, HS_TOP: mirror(HS_BOTTOM, "Vai-đầu-vai (đỉnh)", "Đầu cao hơn hai vai; xác nhận khi thủng đường cổ, mục tiêu ≈ khoảng cách đầu → cổ."),
  HS_CONT_UP: { ...HS_BOTTOM, name: "Vai-đầu-vai ngược tiếp diễn", rule: "Vai-đầu-vai ngược hình thành GIỮA xu hướng tăng — vượt đường cổ là tiếp diễn tăng." },
  HS_CONT_DOWN: mirror(HS_BOTTOM, "Vai-đầu-vai tiếp diễn giảm", "Vai-đầu-vai hình thành giữa xu hướng giảm — thủng đường cổ là tiếp diễn giảm."),
  RECTANGLE, SYM_TRIANGLE, ASC_TRIANGLE,
  DESC_TRIANGLE: mirror(ASC_TRIANGLE, "Tam giác giảm (góc vuông)", "Đáy ngang (hỗ trợ phẳng) + đỉnh thấp dần; xác nhận khi thủng cạnh ngang."),
  FALLING_WEDGE, RISING_WEDGE: mirror(FALLING_WEDGE, "Nêm tăng", "Hai đường cùng dốc lên và hội tụ (đường trên thoải hơn); thường phá xuống."),
  BROADENING, BROAD_FLAT_BOTTOM,
  BROAD_FLAT_TOP: mirror(BROAD_FLAT_BOTTOM, "Mở rộng góc vuông (đỉnh phẳng)", "Đỉnh ngang + đáy thấp dần; vượt đỉnh phẳng là tín hiệu mạnh."),
  BROAD_WEDGE_DOWN, BROAD_WEDGE_UP: mirror(BROAD_WEDGE_DOWN, "Nêm mở rộng (lên)", "Hai biên cùng dốc lên và loe rộng ra; thủng biên dưới là tín hiệu giảm."),
  FLAG, PENNANT, ROUNDING_BOTTOM, ROUNDING_TOP: mirror(ROUNDING_BOTTOM, "Đỉnh tròn", "Giá cong dần thành chữ U ngược; xác nhận khi thủng mép trái."),
  CUP_HANDLE, ISLAND_BOTTOM, ISLAND_TOP: mirror(ISLAND_BOTTOM, "Đảo chiều dạng đảo (đỉnh)", "Khoảng trống tăng rồi khoảng trống giảm ở cùng vùng giá — đảo chiều xuống."),
  // IHS (16/12/2026): khớp engine ihs-1.0.0 (Tech Charts / Kibar) — bộ lọc "Vai đầu vai ngược" trong CAN SLIM.
  IHS_BOTTOM: { ...HS_BOTTOM, name: "Vai đầu vai ngược — đáy (Kibar)", rule: "Đầu thấp nhất, sâu ≥ 8% dưới đường cổ; hai vai nông hơn đầu, tỉ lệ thời gian 0,33–3; đường cổ ≥ 2 lần chạm. Mua khi đóng cửa ≥ cổ × 1,03 (vùng mua tới +5%); dừng lỗ LAST FULL DAY; phủ nhận khi thủng đáy vai phải; mục tiêu = chiều cao đầu → cổ." },
  IHS_CONT: { ...HS_BOTTOM, name: "Vai đầu vai ngược — tiếp diễn (Kibar)", rule: "Hình thành GIỮA xu hướng tăng (trên MA200 đi lên). Quy tắc như mẫu đáy: cổ ≥ 2 lần chạm, mua khi đóng cửa ≥ cổ × 1,03, dừng lỗ LAST FULL DAY, mục tiêu = chiều cao." },
  VCP, FLAT_BASE, THREE_C, HIGH_TIGHT_FLAG, BASE_BOX, WYCKOFF_ACC,
  WYCKOFF_DIST: mirror(WYCKOFF_ACC, "Phân phối Wyckoff", "BC → AR → ST trong khung, UTAD vượt đỉnh khung rồi SOW thủng Ice (đáy khung) — LPSY là điểm yếu."),
};
// Nhãn của mẫu lật (đỉnh / phân phối): đổi tên điểm cho đúng.
const RELABEL: Record<string, Record<string, string>> = {
  DOUBLE_TOP: { "Đáy 1": "Đỉnh 1", "Đáy 2": "Đỉnh 2", "Đỉnh hồi": "Đáy hồi" }, TRIPLE_TOP: { "Đáy 1": "Đỉnh 1", "Đáy 2": "Đỉnh 2", "Đáy 3": "Đỉnh 3" },
  ISLAND_TOP: { "Gap ↓": "Gap ↑", "Gap ↑": "Gap ↓" }, WYCKOFF_DIST: { SC: "BC", ST: "ST", Spring: "UTAD", SOS: "SOW", LPS: "LPSY" },
};
for (const [id, map] of Object.entries(RELABEL)) TEMPLATES[id] = { ...TEMPLATES[id], path: TEMPLATES[id].path.map(([x, y, l]) => [x, y, l ? map[l] ?? l : l] as TPoint) };

/**
 * T-231 S3 (FEATURE_PSV2_EW): lật mẫu theo hướng của mô hình. Trước đây mẫu hai chiều (tam giác đối xứng, chữ nhật, cờ…) luôn vẽ
 * phá LÊN kể cả khi mô hình phá xuống (chỉ đổi màu). Mẫu không có hướng phá vỡ thì giữ nguyên.
 */
export function orientTemplate(t: PatternTemplate, dir: "bull" | "bear"): PatternTemplate {
  if (!t.breakout) return t;
  const want = dir === "bear" ? "down" : "up";
  return t.breakout === want ? t : mirror(t, t.name, t.rule);
}

/** Mẫu cho một mô hình; không có trong thư viện -> null (giao diện chỉ hiện hình "Trên mã"). */
export const templateFor = (id: string): PatternTemplate | null => TEMPLATES[id] ?? null;
