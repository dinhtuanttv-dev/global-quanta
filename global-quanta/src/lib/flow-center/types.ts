// T-102 — Trung tâm Dòng tiền v3: hợp đồng kiểu dùng chung (Claude viết; GPT viết các tệp khác theo hợp đồng này).
// Mọi thứ là MÔ TẢ lịch sử, không phải tín hiệu. Không có implied volatility: VN không có quyền chọn niêm yết.
import type { QualityAxes, QualityLevel } from "../mtf3-vn/types";
export type { QualityAxes, QualityLevel };

export interface DailyBar { date: string; open: number; high: number; low: number; close: number; volume: number }

/** Chuỗi Ngày đã làm sạch. `segmentStart[i] = true` nghĩa là nến i bắt đầu một đoạn liên tục mới (không nối lợi suất qua chỗ đứt). */
export interface PreparedDaily {
  bars: DailyBar[];
  segmentStart: boolean[];
  /** Nến bị loại và lý do (không im lặng bỏ). */
  excluded: { date: string; reason: "partial" | "badPrice" | "duplicate" | "future" }[];
  /** Ngày nến cuối được giữ; null nếu rỗng. */
  asOf: string | null;
}

export type SurfaceMode = "rv" | "volume";

/** Lưới bề mặt 3D: z[yi][xi]; null = thiếu (không tô, không nội suy). */
export interface SurfaceGrid {
  mode: SurfaceMode;
  /** Ngày (trục X), tăng dần. */
  xs: string[];
  /** Giá trị trục Y (cửa sổ phiên với mode "rv"; vị trí bin theo ATR với mode "volume"). */
  ys: number[];
  yLabels: string[];
  z: (number | null)[][];
  unit: "%/năm" | "% KL";
  zMin: number;
  zMax: number;
  /** Số ô thiếu. */
  missing: number;
  /** Ghi chú phương pháp ngắn (hiển thị dưới biểu đồ). */
  note: string;
}

export interface SurfaceSummary {
  date: string;
  /** Hai số tóm tắt + một số thay đổi, thay cho thanh "ATM / Term / Skew" (không phải IV). */
  items: { id: string; label: string; value: number | null; unit: string; hint: string }[];
}

export interface FlowAnswer {
  readonly id: "pv" | "liquidity" | "state" | "volprice" | "aggressor" | "vol";
  readonly title: string;
  readonly text: string;
  readonly n: number;
  readonly basis: string;
  readonly quality: QualityAxes;
  readonly details: readonly string[];
}
