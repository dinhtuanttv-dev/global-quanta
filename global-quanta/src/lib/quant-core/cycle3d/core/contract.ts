// @gq/quant-core · cycle3d v1.3 — hợp đồng dữ liệu chung của mọi trường phái (đặc tả v1.3 mục 3).
// Mỗi trường phái đọc engine có sẵn trong repo và trả một Cycle3DView cho mỗi khung; không sửa engine gốc.
// Nhân quả: tại phiên asOf chỉ dùng nến ngày ≤ asOf và nến tuần / tháng ĐÃ ĐÓNG trước phiên đó (closedIndex của mtf3).
import type { Bar } from "../../math";
import type { CanonicalState } from "../../phaseCore/canonical";
import type { EvidenceLevel } from "../../phaseCore/evidence";

export type Frame = "M" | "W" | "D";
export const FRAMES: readonly Frame[] = ["M", "W", "D"];
export type School = "weinstein" | "cong0" | "wyckoff" | "timeCycle" | "elliott";
export const SCHOOLS: readonly School[] = ["weinstein", "cong0", "wyckoff", "timeCycle", "elliott"];
export const VOTERS: readonly School[] = ["weinstein", "cong0", "wyckoff", "timeCycle"];
export type { CanonicalState, EvidenceLevel };

export interface Cycle3DView {
  school: School;
  ruleVersion: string;          // phiên bản quy tắc của engine nguồn
  frame: Frame;
  barIndex: number;             // chỉ số nến đã đóng cuối cùng của khung (−1 = chưa có)
  barDate: string | null;       // ngày của nến đó
  x: number | null;             // 0..1 tiến trình trong chu kỳ
  y: number | null;             // −1..1 vị trí giá
  z: number | null;             // −1..1 động lượng / nỗ lực (chu kỳ thời gian: 0..1 độ mạnh)
  state: CanonicalState;
  nativeLabel: string;          // nhãn gốc: "S2", "P3", "acc-C", "φ=112°", "W3"
  window: { from: string; to: string; prob: number | null } | null;
  invalidation: number | null;  // mức giá hủy trạng thái
  confidence: number;           // 0..1 do trường phái tự tính
  status: EvidenceLevel;        // do sổ giả thuyết gán (validation/registry), không do trường phái
  votes: boolean;               // false với Elliott, và khi trường phái không hỗ trợ khung
  warnings: string[];
}

export interface SchoolInput {
  symbol: string;
  daily: Bar[];                 // OHLCV đã điều chỉnh, tăng dần, đã cắt ở asOf
  weekly: Bar[];                // aggregate(daily, "W"); phần tử cuối có thể chưa đóng
  monthly: Bar[];
  wClosed: number;              // chỉ số tuần đã đóng gần nhất tại phiên cuối (−1 nếu chưa có)
  mClosed: number;
}

export type EnsembleLabel = "DONG_THUAN_4" | "DONG_THUAN_3" | "LECH_NGUOC" | "CHUA_RO" | "THIEU_TIN_HIEU";
export type EnsembleFlag = "LECH_NGUOC" | "CK_LECH_XU_HUONG" | "PHA_LECH_S4" | "MA_LECH_NHIEU";
export type BuyCap = "KHONG_DOI" | "CO_DIEU_KIEN";

export interface EnsembleRow {
  frame: Frame;
  majority: CanonicalState | null;
  k: number; n: number;         // k phiếu cùng majority trên n phiếu hợp lệ (sau gộp)
  label: EnsembleLabel;
  flags: EnsembleFlag[];
  buyCap: BuyCap;               // giới hạn trên cho tín hiệu mua của Cổng 0; không bao giờ nâng
  /**
   * Biến thể (b) của tài liệu tích hợp 11.2, chỉ theo hướng: TICH_LUY và PHAN_PHOI coi là trung tính. TANG khi ≥ 2 phiếu TANG, không phiếu GIAM,
   * n ≥ 3 phiếu hợp lệ (đối xứng cho GIAM). Kiểm định riêng bằng C3D/H-ENS-1B; trước đó chỉ MÔ TẢ. Không ảnh hưởng label hay buyCap.
   */
  huong?: "TANG" | "GIAM" | null;
}
