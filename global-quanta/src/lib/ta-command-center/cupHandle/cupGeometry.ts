// CAN SLIM — Cốc tay cầm v2 (CH2/CH3, 05/12/2026): kiểu dữ liệu hình học do Gateway trả (backend/src/market/strategies/cupHandleV2.js)
// + nhãn / màu trạng thái dùng chung cho Bộ lọc, Smart Note và lớp vẽ chart. Mô tả, EXPERIMENTAL (CH-r1 chưa chạy).

export type CupStatus = "FORMING" | "SETUP" | "WEAK_BREAKOUT" | "BREAKOUT" | "POST_BREAKOUT" | "EXTENDED" | "TARGET" | "FAILED";

export interface CupPoint { date: string; price: number }
export interface CupCheck { key: string; label: string; norm: string; ok: boolean | null; value: number | null }
export interface CupStage { n: 1 | 2 | 3 | 4; key: "prior" | "left" | "right" | "handle"; label: string; from: string; to: string }
export interface CupVolumeSegment { key: "prior" | "left" | "bottom" | "right" | "handle"; label: string; from: string; to: string; avgVolume: number | null }

export type CupTier = "oneil" | "extended";

export interface CupGeometry {
  engine: string;
  status: CupStatus;
  statusLabel: string;
  /** CH-r2: "oneil" = đúng sơ đồ O'Neil (đáy chữ U chuẩn); "extended" = nới độ tròn đáy, bù độ chuẩn mẫu ≥ 50% (chỉ hiển thị). */
  tier?: CupTier;
  tierLabel?: string;
  /** % phiên đóng cửa dưới giữa nền (thước đo độ tròn của bậc Mở rộng; chữ V thẳng = 50%, chữ U = 67%). */
  midFracPct?: number;
  priorLow: CupPoint; leftLip: CupPoint; cupLow: CupPoint; rightLip: CupPoint; handleLow: CupPoint | null;
  pivot: number; tick: number;
  baseMid: number; handleMid: number | null;
  setupGainPct: number; depthPct: number; handleDepthPct: number | null; offLeftPct: number;
  cupBars: number; cupWeeks: number; handleBars: number | null; bottomFracPct: number;
  stages: CupStage[];
  curve: CupPoint[];
  handleLines: { top: { a: CupPoint; b: CupPoint }; bottom: { a: CupPoint; b: CupPoint } } | null;
  volume: { v50: number | null; segments: CupVolumeSegment[] };
  checklist: CupCheck[];
  /** Độ chuẩn mẫu: % tiêu chí mềm đạt / đo được (chỉ hiển thị). */
  std: number | null;
  breakout: { date: string; close: number; volRatio: number; idx?: number } | null;
  daysSinceBreakout?: number;
  recoveryPct?: number;
  pivotPlanned?: boolean;
}

export const CUP_STATUS_SHORT: Record<CupStatus, string> = {
  FORMING: "Đang hình thành", SETUP: "Chờ phá vỡ", WEAK_BREAKOUT: "Vượt pivot thiếu KL", BREAKOUT: "Phá vỡ",
  POST_BREAKOUT: "Sau phá vỡ", EXTENDED: "Quá vùng mua", TARGET: "Chạm mục tiêu", FAILED: "Thất bại",
};
export const CUP_STATUS_TONE: Record<CupStatus, "up" | "info" | "warn" | "down" | "muted"> = {
  FORMING: "muted", SETUP: "info", WEAK_BREAKOUT: "warn", BREAKOUT: "up", POST_BREAKOUT: "up", EXTENDED: "warn", TARGET: "up", FAILED: "down",
};
export const CUP_TIER_SHORT: Record<CupTier, string> = { oneil: "Chuẩn O'Neil", extended: "Mở rộng" };
export const CUP_TIER_TITLE: Record<CupTier, string> = {
  oneil: "Bậc Chuẩn O'Neil (CH-r1): đáy chữ U — ≥ 30% phiên đóng cửa ở 1/4 dưới của cốc, đáy ở 20–80% thời gian cốc.",
  extended: "Bậc Mở rộng (CH-r2): đáy tròn nới — ≥ 55% phiên dưới giữa nền, 1/3 dưới ≥ max(4 phiên, 15%), đáy ở 15–85% thời gian; bù lại phải đạt độ chuẩn mẫu ≥ 50%. Mọi điều kiện khác như bậc chuẩn. Chỉ hiển thị — không vào sổ tín hiệu, không vào Elite.",
};
export const STAGE_NAMES = ["", "Đà tăng trước", "Cạnh trái + đáy", "Cạnh phải", "Tay cầm", "Phá vỡ pivot"] as const;

