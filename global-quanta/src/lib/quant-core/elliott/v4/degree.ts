// Elliott Pro v4 · EW3 — bậc sóng TUYỆT ĐỐI theo biên độ: thang ngưỡng zigzag cố định 1% · 2^k (chung cho mọi khung).
//   Một chặng ở thang k là MỘT sóng bậc k; sóng con của nó là các dao động ở thang thấp hơn nằm trong nó.
//   Vì thang dùng chung cho Tháng / Tuần / Ngày, sóng bậc k ở khung Ngày so sánh được với sóng bậc k ở khung Tuần (lồng khung).
//   Tên bậc (Frost & Prechter) chỉ để HIỂN THỊ; chấm M2 vẫn dùng phép gán đơn điệu như EW0 để so được với số mốc.
import type { Degree } from "../eval/gold";

/** Số bậc của thang (k = 0 … RUNG_MAX). */
export const RUNG_MAX = 7;
/** Ngưỡng zigzag của thang k: 1%, 2%, 4%, 8%, 16%, 32%, 64%, 128%. */
export const rungPct = (k: number) => 0.01 * 2 ** k;
/** Thang gần nhất (theo log) với một ngưỡng nền; kẹp trong [0, RUNG_MAX]. */
export const rungOf = (pct: number) => Math.max(0, Math.min(RUNG_MAX, Math.round(Math.log2(pct / 0.01))));

/** Tên bậc gợi ý theo thang (chỉ hiển thị; định trước, không hiệu chỉnh theo nhãn chuẩn). */
const RUNG_DEGREE: Degree[] = ["minuette", "minuette", "minute", "minor", "intermediate", "primary", "cycle", "supercycle"];
export const degreeOfRung = (k: number): Degree => RUNG_DEGREE[Math.max(0, Math.min(RUNG_MAX, k))];
