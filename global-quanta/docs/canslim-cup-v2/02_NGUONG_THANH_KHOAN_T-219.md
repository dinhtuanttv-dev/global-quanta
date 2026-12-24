# T-219: hạ ngưỡng thanh khoản của bộ lọc kỹ thuật từ 5 tỷ xuống 1,5 tỷ

Ngày: 24/12/2026. Chủ dự án quyết định sau khi thấy CST có mẫu cốc tay cầm nhưng không hiện ở bộ lọc.

## Nguyên nhân

`liquidityGate` (`backend/src/market/strategies/technicalFilters.js`) chạy trước phần nhận dạng mẫu hình. Bản quét 23/12 trên Gateway bỏ CST
với lý do `ILLIQUID`: GTGD TB20 1.758.957.500 đ, dưới 5 tỷ. Bỏ qua cổng này, engine `cup-handle-2.1.0` cho CST trạng thái SETUP, bậc Chuẩn O'Neil,
cốc sâu 39,8%, 180 phiên, tay cầm 9 phiên, pivot 16.450.

## Đổi gì

| Chỗ dùng | Trước | Sau |
|---|---|---|
| Cổng quét chung của mọi bộ lọc (CAN SLIM, Base Breakout, Hợp lưu, SEPA, Mô hình giá, Vai đầu vai ngược) | 5 tỷ | **1,5 tỷ** |
| Bằng chứng lịch sử: Base Breakout, CH-r1, CH-r2, Hợp lưu v2 | 5 tỷ | 5 tỷ (hằng riêng `EVIDENCE_MIN_AVG_VALUE`) |
| Kiểm định SEPA SP3, Pring P3 (số tĩnh trong mã) | 5 tỷ | 5 tỷ |
| Danh mục Elite HL (`HL_PF.minAdvBn`), Radar, Nhóm cổ phiếu, MTF, Pring Insight, Cổng 0 | 5 tỷ, ngưỡng riêng | không đổi |

Theo bản quét 23/12: 70 mã bị bỏ vì thanh khoản, 54 mã có GTGD TB20 từ 1,5 tỷ trở lên nên được thêm. Số mã quét: 152 thành 206 trên 258.

## Đọc kết quả cũ thế nào

- Mọi kết quả đã khoá (CH-r1, CH-r2, SP3, P3, S2, Hợp lưu v2) chỉ nói về mã có GTGD TB20 ≥ 5 tỷ. **Chưa có kiểm định nào cho nhóm 1,5–5 tỷ.**
  Muốn đo nhóm này thì phải là bản đăng ký mới.
- Sổ tín hiệu `SCR_*` từ ngày triển khai có thêm nhóm 1,5–5 tỷ. Mỗi dòng mới ghi `features.avgValue20` để tách nhóm. Dòng cũ không có trường này
  và đều ≥ 5 tỷ. Bảng hiệu suất thực tế (`research:performance`) hiện gộp chung, nên số "thực tế" trên thẻ bộ lọc sẽ trộn hai nhóm.
- Elite HL vẫn chỉ mua mã ≥ 5 tỷ. Tuy vậy mã 1,5–5 tỷ nay có thể nhận điểm mô hình TA, nên có thể lọt vào danh sách "đạt Hợp lưu nhưng chưa giao dịch
  được" và các nhóm ghi sổ của Hợp lưu.
- Cổng 1 (H-JOIN) đọc sổ `SCR_*`: khi chạy chính thức cần lọc theo `avgValue20` hoặc theo ngày.

Biến `SCREENER_MIN_AVG_VALUE` trên Gateway, nếu đã đặt, vẫn thắng giá trị mặc định này.
