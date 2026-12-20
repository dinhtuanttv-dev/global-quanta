// T-093 — thuật ngữ Việt chuẩn cho bảng Cấu trúc MTF (ký hiệu gốc trong ngoặc). Chỉ dùng ở lớp hiển thị mới; không đổi mã engine.
export const TERMS = {
  stage1: "Giai đoạn 1 · Tích lũy",
  stage2: "Giai đoạn 2 · Tăng giá",
  stage3: "Giai đoạn 3 · Phân phối",
  stage4: "Giai đoạn 4 · Giảm giá",
  stageNA: "Chưa đủ dữ liệu",
  chochUp: "Đổi cấu trúc tăng (CHoCH↑)",
  chochDown: "Đổi cấu trúc giảm (CHoCH↓)",
  bosUp: "Phá cấu trúc thuận chiều tăng (BOS↑)",
  bosDown: "Phá cấu trúc thuận chiều giảm (BOS↓)",
  protectedLow: "Đáy bảo vệ xu hướng",
  pullbackHigh: "Đỉnh hồi cản giảm",
  base: "Nền giá (vùng củng cố)",
  vcp: "Co thắt biến động (VCP)",
  pivot: "Điểm tựa (pivot)",
  dryUp: "Cạn khối lượng",
  undercut: "Rũ bỏ (undercut)",
  support: "Mức hỗ trợ",
  resistance: "Mức kháng cự",
  inSample: "Trong mẫu",
  outSample: "Ngoài mẫu",
  trendTemplate: "Mẫu xu hướng (Trend Template)",
  relativeStrength: "Sức mạnh tương đối",
  notSignal: "mô tả kỹ thuật, không phải lệnh mua",
} as const;

export const STAGE_VI: Record<string, string> = {
  S1: TERMS.stage1, S2: TERMS.stage2, S3: TERMS.stage3, S4: TERMS.stage4, NA: TERMS.stageNA,
};

const EVENT_VI: Record<string, string> = {
  CHOCH_UP: TERMS.chochUp, CHOCH_DOWN: TERMS.chochDown, BOS_UP: TERMS.bosUp, BOS_DOWN: TERMS.bosDown,
  BREAK_PROTECTED_LOW: `Thủng ${TERMS.protectedLow.toLowerCase()}`, BREAK_PULLBACK_HIGH: `Vượt ${TERMS.pullbackHigh.toLowerCase()}`,
};
export const eventVi = (type: string) => EVENT_VI[type] ?? type;

/** Tên giả thuyết kiểm định MTF-v3 (ngắn, tiếng Việt). */
export const HYPOTHESIS_VI: Record<string, string> = {
  H1: "Vào giai đoạn 2 (40 phiên)",
  H2: "Chân dưới đổi theo chân trên (20 phiên)",
  H3: "Phá vỡ nền trong giai đoạn 2, nền ≤ 3 (20 phiên)",
  H4: "Nén → mở rộng theo xếp lớp tăng (20 phiên)",
  H5: "Cổng cấm vào có giá trị? (bị chặn − được phép)",
  H6: "Hợp lưu Elliott × EMA (20 phiên)",
};
