// @gq/quant-core · Lõi pha chung — từ vựng chung cho bằng chứng (tài liệu tích hợp, mục 10.2). Một bảng tra duy nhất từ nhãn cũ sang mức chuẩn,
// để giao diện và API cùng đọc một nguồn. Nhãn chỉ lên bậc khi có lần chạy mới gắn mã commit của đặc tả; không ai đổi nhãn bằng tay.

export type EvidenceLevel = "MO_TA" | "THU_NGHIEM" | "DA_KIEM_DINH" | "KHONG_DAT" | "KHONG_KET_LUAN";
export const EVIDENCE_LEVELS: readonly EvidenceLevel[] = ["MO_TA", "THU_NGHIEM", "DA_KIEM_DINH", "KHONG_DAT", "KHONG_KET_LUAN"];
export const EVIDENCE_VI: Record<EvidenceLevel, string> = {
  MO_TA: "Mô tả", THU_NGHIEM: "Thử nghiệm", DA_KIEM_DINH: "Đã kiểm định", KHONG_DAT: "Không đạt", KHONG_KET_LUAN: "Không kết luận",
};

/** Nhãn cũ có trong mã (đếm 2026-12-12: FAIL 147, PASS 71, EXPERIMENTAL 67, FAILED 50, PASSED 30, PENDING 28, VALIDATED 24, DESCRIPTIVE 5) và nhãn Cổng 0.
 *  K1 (13/12/2026): thêm nhãn của sổ Elite (EVIDENCE = đạt tiêu chí đăng ký trước), EXPLORATORY và INSUFFICIENT (chưa đủ mẫu) — tab Nhật ký đọc chung bảng này. */
const LEGACY: Record<string, EvidenceLevel> = {
  PENDING: "MO_TA", DESCRIPTIVE: "MO_TA", MO_TA: "MO_TA",
  EXPERIMENTAL: "THU_NGHIEM", EXPLORATORY: "THU_NGHIEM", THU_NGHIEM: "THU_NGHIEM",
  VALIDATED: "DA_KIEM_DINH", EVIDENCE: "DA_KIEM_DINH", PASS: "DA_KIEM_DINH", PASSED: "DA_KIEM_DINH", DA_KIEM_DINH: "DA_KIEM_DINH",
  FAIL: "KHONG_DAT", FAILED: "KHONG_DAT", KHONG_DAT: "KHONG_DAT",
  INCONCLUSIVE: "KHONG_KET_LUAN", INSUFFICIENT: "KHONG_KET_LUAN", KHONG_KET_LUAN: "KHONG_KET_LUAN",
};

/** Nhãn lạ hoặc trống -> MO_TA (mức thận trọng nhất: không bao giờ tự nâng bậc). */
export function toEvidence(label: string | null | undefined): EvidenceLevel {
  if (!label) return "MO_TA";
  return LEGACY[label.trim().toUpperCase().replace(/[\s-]+/g, "_")] ?? "MO_TA";
}

/** Chỉ DA_KIEM_DINH mới được làm cổng (hạ bậc, chặn). Các mức còn lại chỉ hiển thị. */
export const mayGate = (e: EvidenceLevel): boolean => e === "DA_KIEM_DINH";
