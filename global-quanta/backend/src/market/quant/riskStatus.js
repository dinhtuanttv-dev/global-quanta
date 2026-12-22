// RISK-r1 — trạng thái kiểm định (KHÔNG thuộc băm prereg). Chỉ sửa bằng PR sau khi chạy trên PC của chủ dự án:
//   selected: λ đã chọn trên DEV (docs/quant-models/02_DEV_KET_QUA.md). null -> Gateway dùng FALLBACK và thẻ mô hình ghi "chưa chọn".
//   oos:      kết quả OOS một lần (docs/quant-models/03_OOS_KET_QUA.md). null = chưa chạy.
// Nhãn "Có bằng chứng" chỉ dùng khi oos đạt VÀ sổ tiến trên Gateway đạt ≥ 60 phiên (riskService.forwardGates), và chủ dự án đã duyệt.
export const RISK_STATUS = Object.freeze({
  selected: Object.freeze({ V: "V-HARX-100", D: "D-LOGIT-1" }), // DEV 22/12/2026 (docs/quant-models/02_DEV_KET_QUA.md)
  oos: Object.freeze({ ranAt: null, vol: null, down: null, report: null }), // vol / down: "ĐẠT" | "KHÔNG ĐẠT"
  approvedLabel: false, // chủ dự án duyệt đổi nhãn (câu cho phép riêng)
});

export const FALLBACK = Object.freeze({ V: "V-HARX-10", D: "D-LOGIT-10" });
