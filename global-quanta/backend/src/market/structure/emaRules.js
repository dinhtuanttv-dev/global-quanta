// T-246: bộ quy tắc của sổ EMA-3, KHOÁ 2026-12-26 trước khi có tín hiệu tiến cứu nào. Đổi quy tắc = mã mới và đếm lại từ đầu.
// all: các điều kiện (emaRs.js) phải đạt; none: phải không đạt. Tiêu chí chấm: EMA3-forward-prereg.md.
import { createHash } from "node:crypto";

export const SCORE_CONDS = ["rs20", "ganDinh", "adxManh"];
export const RULES = [
  { id: "R1", name: "Đủ 3/3 điểm (quy tắc chính)", text: "Mạnh hơn VN-Index 20 phiên, giá ≥ 85% đỉnh 250 phiên, ADX ≥ 25 và +DI trên −DI.", all: SCORE_CONDS, none: [] },
  { id: "R2", name: "3/3, không mua đuổi (phụ)", text: "R1 và phiên tín hiệu không phải nến xanh nổ khối lượng.", all: SCORE_CONDS, none: ["xacNhan"] },
  { id: "R3", name: "Mạnh hơn chỉ số + ADX mạnh (phụ)", text: "R1 bỏ điều kiện gần đỉnh.", all: ["rs20", "adxManh"], none: [] },
  { id: "R4", name: "Xu hướng tiếp sức (phụ)", text: "Mạnh hơn VN-Index 20 phiên, sức mạnh tương đối gần đỉnh 120 phiên, ADX ≥ 25 và đang tăng.", all: ["rs20", "rsDinh", "adxManh", "adxLen"], none: [] },
  { id: "R5", name: "Khoẻ giữa thị trường yếu (thăm dò)", text: "Sức mạnh tương đối gần đỉnh, ADX đang tăng, dưới 50% mã nằm trên EMA50, không nổ khối lượng.", all: ["rsDinh", "adxLen"], none: ["doRong", "xacNhan"] },
];
/** Chỉ băm phần quyết định kết quả (id, all, none), không băm chữ hiển thị. */
export const RULES_HASH = createHash("sha256").update(JSON.stringify(RULES.map((r) => [r.id, r.all, r.none]))).digest("hex").slice(0, 16);

export const passes = (rule, cond) => rule.all.every((n) => cond[n]) && !rule.none.some((n) => cond[n]);
export const evaluateRules = (cond) => Object.fromEntries(RULES.map((r) => [r.id, passes(r, cond)]));
export const score3 = (cond) => SCORE_CONDS.reduce((a, n) => a + +Boolean(cond[n]), 0);
