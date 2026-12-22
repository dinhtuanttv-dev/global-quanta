# RISK-r1: kết quả giai đoạn DEV (chạy 22/12/2026, chỉ mô tả)

**DEV chỉ mô tả, không phải phán quyết.** Prereg RISK-r1 (băm `61b68f79fa5753a6`) không đổi sau lần chạy này. Giai đoạn OOS 2025–2026 **chưa chạy**: lệnh bị khoá cho tới khi chủ dự án nói "chạy OOS RISK-r1 một lần".

## Dữ liệu và cách chạy

| Mục | Giá trị |
|---|---|
| Lệnh | `node scripts/risk-r1-validate.mjs dev <dataDir> <outDir>` (dữ liệu để ngoài repo) |
| Nguồn giá | Gateway `/ta-series` 5 năm, chuỗi điều chỉnh cộng dồn; tải 259 mã, 0 lỗi |
| Bộ mã | Universe hiện tại: 258 mã dùng được, 0 mã bị loại. Có thiên lệch sống sót |
| Lịch dữ liệu | 21/12/2021 → 21/12/2026, 1.245 phiên |
| Số mẫu toàn bảng | 228.698 mẫu, 223.847 mẫu đủ nhãn, mẫu đầu tiên 20/06/2022 |
| Tỷ lệ sụt mạnh (D = 1) toàn bảng | 20,93 % |
| Cửa sổ DEV | 01/07/2022 → 03/12/2024 (kết cục kết thúc ≤ 31/12/2024), 116.218 mẫu |
| Mẫu chấm điểm | 103.000 mẫu, 528 ngày (V và D); bao phủ conformal chấm trên 95.744 mẫu |
| Số cấu hình đã thử | **11** (7 cấu hình V, 4 cấu hình D) |
| Thời gian chạy | 17,3 giây |

Tỷ lệ sụt mạnh trong cửa sổ chấm D là 16,88 %, thấp hơn 20,93 % của toàn bảng: 2025–2026 có nhiều sụt mạnh hơn 2022–2024.

## Biến động (V): QLIKE trung bình, thấp hơn là tốt hơn

| Cấu hình | QLIKE | Ghi chú |
|---|---|---|
| V-HAR | **0,3249** | mốc, thấp nhất trong bảng |
| V-EWMA | 0,3466 | mốc |
| V-HARX-100 | 0,3590 | **được chọn** (λ = 100) |
| V-HARX-10 | 0,3611 | |
| V-HARX-1 | 0,3613 | |
| V-HARX-0,1 | 0,3613 | |
| V-RV22 | 0,4697 | mốc |

Chọn λ theo QLIKE thấp nhất trong 4 cấu hình HAR-X (0,1; 1; 10; 100). Hệ số λ càng lớn càng tốt nhưng chênh rất nhỏ (0,3590 so với 0,3613).

**Diebold–Mariano** một phía (nhân chữ nhật độ trễ 19, hiệu chỉnh Harvey–Leybourne–Newbold), 528 ngày. Chênh lệch = QLIKE(V-HARX-100) − QLIKE(mốc); dương nghĩa là mô hình được chọn **kém hơn** mốc.

| So với | Chênh lệch QLIKE | Thống kê | p một phía |
|---|---|---|---|
| V-HAR | +0,0376 | 0,866 | 0,807 |
| V-EWMA | +0,0175 | 0,342 | 0,634 |
| V-RV22 | −0,1037 | −1,489 | 0,068 |

**Bao phủ khoảng conformal 80 %:** 84,4 % (khoảng chấp nhận 76–84 %), cao hơn cận trên 0,4 điểm phần trăm.

## Sụt mạnh (D): Brier, thấp hơn là tốt hơn

| Cấu hình | Brier | Brier skill so với D-BASE |
|---|---|---|
| D-BASE (tỷ lệ nền) | 0,1798 | 0 |
| D-LOGIT-1 | **0,17692** | **+0,016** [−0,238; +0,214] (**được chọn**) |
| D-LOGIT-10 | 0,17705 | +0,015 (suy từ Brier, không có KTC) |
| D-LOGIT-100 | 0,17792 | +0,011 (suy từ Brier, không có KTC) |

Cấu hình được chọn: ECE 10 bin = **0,140**; AUC = **0,605**. Báo cáo của script chỉ tính BSS có khoảng tin cậy, ECE và AUC cho cấu hình được chọn, không tính cho ba cấu hình D còn lại (cột BSS của hai dòng LOGIT-10 và LOGIT-100 tôi tự suy từ Brier).

## Cổng nếu áp lên DEV (chỉ để đọc, không có giá trị phán quyết)

| Cổng | Kết quả trên DEV | Lý do |
|---|---|---|
| V1 | không đạt | QLIKE của mô hình được chọn cao hơn V-HAR và V-EWMA; chỉ hơn V-RV22 nhưng p = 0,068 > 0,05 |
| V2 | không đạt | bao phủ 84,4 % > 84 % |
| D1 | không đạt | cận dưới KTC của Brier skill < 0 (−0,238); ECE 0,140 > 0,03; AUC 0,605 > 0,55 (đạt) |

## Đọc kết quả

1. **HAR-X không thắng HAR trên DEV.** Các biến thêm của HAR-X so với HAR (Parkinson 5 và 22 phiên, biến động VN-Index, tỷ lệ giá trị giao dịch, nhãn chế độ VN-Index) không giúp QLIKE trên DEV: HAR thuần thấp hơn 0,034. Prereg không cho đổi cấu hình theo kết quả này, nên V1 nhiều khả năng trượt cả ở OOS.
2. **Mô hình sụt mạnh gần như bằng tỷ lệ nền.** Brier skill +0,016 với khoảng tin cậy rộng (−0,24 tới +0,21). AUC 0,605 cho thấy có chút khả năng xếp hạng, nhưng hiệu chuẩn kém (ECE 0,14): xác suất dự báo lệch xa tần suất thật, một phần vì tỷ lệ sụt mạnh khác nhau giữa 2022–2024 và 2025–2026.
3. **Bao phủ conformal gần đạt.** 84,4 % chỉ vượt 0,4 điểm phần trăm so với cận trên của khoảng chấp nhận.
4. **Số cấu hình đã thử là 11.** Với chừng đó cấu hình, kết quả nhỏ như BSS +0,016 không nên được đọc như bằng chứng.
5. **Thiên lệch sống sót:** universe chỉ gồm mã đang niêm yết lúc tải (Gateway không có danh sách mã đã huỷ niêm yết), nên tỷ lệ sụt mạnh thật có thể cao hơn số đo được, và mô hình có thể trông tốt hơn thực tế.

## Việc đã làm sau DEV

- `backend/src/market/quant/riskStatus.js`: `selected.V = "V-HARX-100"`, `selected.D = "D-LOGIT-1"`. Không đổi gì khác, không đổi `riskDefs.js`.
- Báo cáo thô: `docs/quant-models/risk-r1-out/risk-r1-dev-report.json`. Không commit dữ liệu giá.

DEV có thể chạy lại, kết quả như nhau. **OOS chưa chạy.**
