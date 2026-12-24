// Elliott Pro v5 · T-227 (24/12/2026, docs/elliott-pro-v5/02 Y-4, 04 §2) — 13 SƠ ĐỒ MẪU của sách (tr. 14–33), mỗi mẫu một hình chuẩn.
//   Hình là MINH HOẠ hình học (toạ độ chuẩn hoá 0..1, chặng đầu đi lên); khi cấu trúc thật có chặng đầu đi xuống thì lật dọc.
//   Không phải tỷ lệ đo được: tỷ lệ VN nằm ở dải bands-v1. Chỉ hiển thị, không ảnh hưởng engine hay sổ ghi.
import type { PatternTag } from "../patterns";
import type { StructNode } from "./types";

export interface BookTemplate {
  tag: PatternTag;
  /** Ghi chú ngắn theo sách: luật / dấu hiệu nhận dạng của mẫu. */
  note: string;
  /** Các điểm chính 0..n (x tăng dần, y 0 = thấp nhất, 1 = cao nhất) — mỗi chặng giữa hai điểm liền nhau là một sóng con. */
  pts: [number, number][];
  /** Nhãn của điểm 0..n ("0" là điểm gốc). */
  labels: string[];
  /** Sóng con bên trong (chỉ để vẽ cho dễ hiểu, VD zigzag kép); không dùng để xác định vị trí. */
  detail?: [number, number][];
}

const M = ["0", "1", "2", "3", "4", "5"], C3 = ["0", "A", "B", "C"], C5 = ["0", "A", "B", "C", "D", "E"];

export const BOOK_TEMPLATES: Record<PatternTag, BookTemplate> = {
  IM: { tag: "IM", labels: M, pts: [[0, 0], [0.16, 0.4], [0.28, 0.18], [0.52, 0.82], [0.66, 0.6], [0.86, 1]],
    note: "5 sóng: sóng 2 không vượt gốc sóng 1; sóng 3 không ngắn nhất; sóng 4 không lấn vùng sóng 1" },
  LD: { tag: "LD", labels: M, pts: [[0, 0], [0.15, 0.46], [0.27, 0.2], [0.46, 0.76], [0.6, 0.4], [0.82, 0.98]],
    note: "Nêm ở sóng 1 hoặc A: sóng 4 lấn vùng sóng 1, hai đường biên hội tụ" },
  ED: { tag: "ED", labels: M, pts: [[0, 0], [0.18, 0.58], [0.32, 0.3], [0.5, 0.82], [0.65, 0.57], [0.82, 0.94]],
    note: "Nêm ở sóng 5 hoặc C: sóng con 3-3-3-3-3, sóng 4 lấn sóng 1, báo hiệu kết thúc xu hướng" },
  ZZ: { tag: "ZZ", labels: C3, pts: [[0, 0], [0.32, 0.6], [0.52, 0.34], [0.88, 1]],
    note: "5-3-5: B không vượt gốc A; C thường vượt điểm cuối A" },
  DZ: { tag: "DZ", labels: ["0", "W", "X", "Y"], pts: [[0, 0], [0.36, 0.52], [0.5, 0.34], [0.92, 1]],
    detail: [[0, 0], [0.14, 0.32], [0.22, 0.18], [0.36, 0.52], [0.5, 0.34], [0.66, 0.72], [0.76, 0.6], [0.92, 1]],
    note: "Hai zigzag nối bằng sóng X; dùng khi zigzag đầu chưa đi đủ xa" },
  FL: { tag: "FL", labels: C3, pts: [[0, 0.05], [0.3, 0.82], [0.56, 0.08], [0.86, 0.85]],
    note: "3-3-5: B hồi ≥ 90% sóng A; C kết thúc gần điểm cuối A" },
  "EX-FL": { tag: "EX-FL", labels: C3, pts: [[0, 0.14], [0.3, 0.78], [0.56, 0], [0.88, 1]],
    note: "Flat mở rộng: B vượt gốc A; C vượt điểm cuối A" },
  RFL: { tag: "RFL", labels: C3, pts: [[0, 0.3], [0.3, 0.84], [0.54, 0], [0.86, 0.56]],
    note: "Flat chạy: B vượt gốc A; C không về tới điểm cuối A (xu hướng rất mạnh)" },
  TR: { tag: "TR", labels: C5, pts: [[0, 0], [0.18, 1], [0.36, 0.22], [0.54, 0.84], [0.7, 0.36], [0.86, 0.7]],
    note: "Tam giác thu hẹp 3-3-3-3-3: hai đường biên A–C và B–D hội tụ; thường ở sóng 4 hoặc B" },
  RTR: { tag: "RTR", labels: C5, pts: [[0, 0.22], [0.18, 0.88], [0.36, 0], [0.54, 0.72], [0.7, 0.16], [0.86, 0.52]],
    note: "Tam giác chạy: B vượt gốc A, các sóng sau thu hẹp dần" },
  ETR: { tag: "ETR", labels: C5, pts: [[0, 0.42], [0.18, 0.6], [0.36, 0.3], [0.54, 0.76], [0.7, 0.14], [0.86, 0.96]],
    note: "Tam giác mở rộng: hai đường biên loe ra, mỗi sóng dài hơn sóng trước" },
  D3: { tag: "D3", labels: ["0", "W", "X", "Y"], pts: [[0, 0.1], [0.34, 0.64], [0.52, 0.28], [0.9, 0.72]],
    detail: [[0, 0.1], [0.12, 0.48], [0.22, 0.2], [0.34, 0.64], [0.52, 0.28], [0.64, 0.6], [0.76, 0.32], [0.9, 0.72]],
    note: "Điều chỉnh kép W-X-Y: hai mẫu điều chỉnh (zigzag / flat / tam giác) nối bằng X, đi ngang là chính" },
  T3: { tag: "T3", labels: ["0", "W", "X", "Y", "X", "Z"], pts: [[0, 0.1], [0.22, 0.62], [0.34, 0.3], [0.56, 0.72], [0.7, 0.38], [0.92, 0.8]],
    note: "Điều chỉnh ba W-X-Y-X-Z: ba mẫu điều chỉnh nối bằng hai sóng X; hiếm" },
};

export const BOOK_TEMPLATE_ORDER: PatternTag[] = ["IM", "LD", "ED", "ZZ", "DZ", "FL", "EX-FL", "RFL", "TR", "RTR", "ETR", "D3", "T3"];

export interface TemplateProgress {
  template: BookTemplate;
  /** true = engine chưa gán mẫu, lấy mẫu mặc định theo loại sóng (xung lực -> IM, điều chỉnh -> ZZ). */
  inferred: boolean;
  /** Chặng đầu đi xuống -> lật dọc khi vẽ. */
  flip: boolean;
  /** Số sóng con đã xong. */
  done: number;
  /** Chỉ số (1..n) của sóng đang chạy, hoặc sóng kế tiếp nếu mọi sóng con đã xong; null = mẫu đã đủ sóng. */
  current: number | null;
  /** true = sóng `current` đang chạy; false = sóng kế tiếp (chưa bắt đầu). */
  running: boolean;
}

/** Mẫu của sách cho một cấu trúc + vị trí hiện tại trong mẫu. null nếu cấu trúc không phải sóng đẩy / điều chỉnh. */
export function templateProgress(s: StructNode): TemplateProgress | null {
  if (s.kind !== "motive" && s.kind !== "corrective") return null;
  const tag: PatternTag = s.pattern ?? (s.kind === "motive" ? "IM" : "ZZ");
  const template = BOOK_TEMPLATES[tag];
  const n = template.pts.length - 1, k = s.children.length;
  const lastRunning = k > 0 && !s.children[k - 1].complete;
  const done = lastRunning ? k - 1 : k;
  const current = lastRunning ? Math.min(k, n) : k < n ? k + 1 : null;
  return { template, inferred: s.pattern == null, flip: (s.children[0]?.dir ?? s.dir) < 0, done: Math.min(done, n), current, running: lastRunning };
}
