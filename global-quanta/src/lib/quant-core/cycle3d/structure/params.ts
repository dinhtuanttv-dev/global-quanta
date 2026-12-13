// @gq/quant-core · Chu kỳ 3D v1.2 — bảng tham số có phiên bản. MỌI NGƯỠNG LÀ GIÁ TRỊ KHỞI ĐIỂM, CHƯA HIỆU CHỈNH trên dữ liệu thật.
// Đổi một số ở đây = một rule_version mới (xem README, mục Quy trình đổi tham số).
export interface Cycle3dParams {
  /** vùng trung tính: |Y| và |Z| cùng dưới ngưỡng thì giữ góc cũ */
  neutral: number;
  /** số tuần liên tiếp để xác nhận đổi góc phần tư / đổi giai đoạn */
  confirmWeeks: number;
  /** ngưỡng độ dốc chuẩn hoá: > slopeUp là đi lên, < −slopeUp là đi xuống */
  slopeUp: number;
  /** khởi động: số phiên ngày và số tuần tối thiểu trước khi gán nhãn */
  warmupDays: number; warmupWeeks: number;
  /** cửa sổ xếp hạng P (phiên) và tối thiểu phiên */
  rankWindow: number; rankMin: number;
  /** Z: hệ số ATR và RS, cửa sổ ngắn/dài */
  zAtrK: number; zRsK: number; zShort: number; zLong: number;
  /** RS: số tuần trung bình của tỉ lệ giá/chỉ số */
  rsWeeks: number;
  /** vùng tích luỹ */
  zoneMaxDepth: number; zoneMaxDepthFirst: number; zoneMinWeeks: number; zoneMaxWeeks: number;
  /** độ trôi tối đa của giá trong hộp: |C_t − C_đầu hộp| / (đỉnh − đáy). Lọc "hộp" chỉ là một đoạn xu hướng */
  zoneMaxDrift: number;
  /** biên vượt hộp để tính phá lên / thủng (3% = tránh tín hiệu giả trong biên độ trần sàn) */
  zoneMargin: number;
  /** kỳ hạn kết cục (tuần) */
  horizon: number;
  /** nới biên 3D của vùng */
  box3dPad: number;
  /** HG-v1: phiên và biên độ của nền chặt */
  tightDays: number; tightRange: number;
  /** tỉ lệ co hẹp tối đa giữa hai nhịp liên tiếp (K16–K19) */
  contractionRatio: number;
  /** số phiên không có dữ liệu ở cuối chuỗi để coi là ngừng giao dịch (D) */
  suspendDays: number;
}

export const DEFAULT_PARAMS: Readonly<Cycle3dParams> = Object.freeze({
  neutral: 0.15,
  confirmWeeks: 2,
  slopeUp: 0.5,
  warmupDays: 200, warmupWeeks: 30,
  rankWindow: 756, rankMin: 200,
  zAtrK: 1.5, zRsK: 8, zShort: 6, zLong: 13,
  rsWeeks: 52,
  zoneMaxDepth: 0.35, zoneMaxDepthFirst: 0.5, zoneMinWeeks: 8, zoneMaxWeeks: 65,
  zoneMaxDrift: 0.5,
  zoneMargin: 0.03,
  horizon: 13,
  box3dPad: 0.05,
  tightDays: 15, tightRange: 0.12,
  contractionRatio: 0.75,
  suspendDays: 20,
});

/** Biên độ giá ngày theo sàn (dùng khi lọc phiên trần/sàn). */
export const LIMIT_PCT: Record<"HOSE" | "HNX" | "UPCOM", number> = { HOSE: 0.07, HNX: 0.1, UPCOM: 0.15 };

export const withParams = (p?: Partial<Cycle3dParams>): Cycle3dParams => ({ ...DEFAULT_PARAMS, ...(p ?? {}) });
