// @gq/quant-core · Lõi pha chung — 5 trạng thái chuẩn và bảng ánh xạ từ nhãn gốc của từng hệ (tài liệu tích hợp, mục 10.1).
// Mỗi hệ giữ nhãn gốc để hiển thị; lớp chung chỉ đọc thêm trạng thái chuẩn + nhãn phụ. Không hệ nào phải sửa logic của mình.
// Quy tắc AC-29: lớp chung không ẩn, không hạ hàng của bộ lọc khác; chỉ thêm cột trạng thái chuẩn và cờ lệch pha.

export type CanonicalState = "TICH_LUY" | "TANG" | "PHAN_PHOI" | "GIAM" | "KHONG_RO";
export const CANONICAL_STATES: readonly CanonicalState[] = ["TICH_LUY", "TANG", "PHAN_PHOI", "GIAM", "KHONG_RO"];
export const CANONICAL_VI: Record<CanonicalState, string> = {
  TICH_LUY: "Tích lũy", TANG: "Tăng", PHAN_PHOI: "Phân phối", GIAM: "Giảm", KHONG_RO: "Không rõ",
};

/** Nhãn phụ giữ lại sắc thái mà 5 trạng thái làm mất (P3 = điều chỉnh trong tăng, P5 = mới bắt đầu giảm). */
export type CanonicalSub = "DIEU_CHINH" | "BAT_DAU" | null;
export interface CanonicalRead { state: CanonicalState; sub: CanonicalSub }

/** MTF v3 và Weinstein (cùng stageSeries của mtf3): S1–S4, NA. */
export type Stage4 = "S1" | "S2" | "S3" | "S4" | "NA";
const STAGE: Record<Stage4, CanonicalState> = { S1: "TICH_LUY", S2: "TANG", S3: "PHAN_PHOI", S4: "GIAM", NA: "KHONG_RO" };
export const fromStage4 = (s: Stage4): CanonicalState => STAGE[s] ?? "KHONG_RO";

/** Cổng 0 v0.4: pha W1 P0–P6. Khớp ánh xạ mà chính đặc tả Cổng 0 đã ghi (EXPECTED_STAGE): P1→S1, P2/P3→S2, P4→S3, P5/P6→S4. */
export type Cong0Phase = "P0" | "P1" | "P2" | "P3" | "P4" | "P5" | "P6";
const CONG0: Record<Cong0Phase, CanonicalRead> = {
  P0: { state: "KHONG_RO", sub: null }, P1: { state: "TICH_LUY", sub: null },
  P2: { state: "TANG", sub: null }, P3: { state: "TANG", sub: "DIEU_CHINH" },
  P4: { state: "PHAN_PHOI", sub: null }, P5: { state: "GIAM", sub: "BAT_DAU" }, P6: { state: "GIAM", sub: null },
};
export const fromCong0Phase = (p: Cong0Phase): CanonicalRead => CONG0[p] ?? { state: "KHONG_RO", sub: null };

/** Xu hướng khung Tháng / Ngày của Cổng 0 (khung.thang, khung.ngay). Đi ngang không phải một pha, nên là KHONG_RO. */
export type Trend3 = "TANG" | "GIAM" | "NGANG";
export const fromTrend3 = (t: Trend3 | null | undefined): CanonicalState => (t === "TANG" ? "TANG" : t === "GIAM" ? "GIAM" : "KHONG_RO");

/** Wyckoff (wyckoffPro): loại cấu trúc + giai đoạn A–E. A–D là trong vùng; E là pha bung ra khỏi vùng. */
export type WyKind = "accumulation" | "re-accumulation" | "distribution" | "re-distribution" | "undetermined";
export type WyPhase = "A" | "B" | "C" | "D" | "E";
export function fromWyckoff(kind: WyKind | null | undefined, phase: WyPhase | null | undefined): CanonicalState {
  if (!kind || !phase) return "KHONG_RO";
  const up = kind === "accumulation" || kind === "re-accumulation";
  const down = kind === "distribution" || kind === "re-distribution";
  if (!up && !down) return "KHONG_RO";
  if (phase === "E") return up ? "TANG" : "GIAM";
  return up ? "TICH_LUY" : "PHAN_PHOI";
}

/** Chu kỳ thời gian: góc pha φ (độ) của sóng chủ đạo; độ mạnh dưới ngưỡng = KHONG_RO. 315–45 đáy, 45–135 lên, 135–225 đỉnh, 225–315 xuống. */
export function fromCyclePhase(phiDeg: number | null | undefined, strength: number | null | undefined, minStrength: number): CanonicalState {
  if (phiDeg == null || strength == null || !Number.isFinite(phiDeg) || !Number.isFinite(strength) || strength < minStrength) return "KHONG_RO";
  const a = ((phiDeg % 360) + 360) % 360;
  if (a >= 315 || a < 45) return "TICH_LUY";
  if (a < 135) return "TANG";
  if (a < 225) return "PHAN_PHOI";
  return "GIAM";
}

/** Elliott chỉ hiển thị (votes = false); hướng sóng đang chạy: 1 lên, −1 xuống. */
export const fromElliottDir = (dir: 1 | -1 | 0 | null | undefined): CanonicalState => (dir === 1 ? "TANG" : dir === -1 ? "GIAM" : "KHONG_RO");

/** Hai trạng thái ngược chiều hẳn (một bên TANG, một bên GIAM). Dùng cho cờ LECH_NGUOC. */
export const opposite = (a: CanonicalState, b: CanonicalState): boolean => (a === "TANG" && b === "GIAM") || (a === "GIAM" && b === "TANG");
