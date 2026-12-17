# A-r1: kết quả giai đoạn DEV (chạy 17/12/2026, chỉ mô tả)

**Trạng thái:** DEV chỉ là mô tả, không phải bằng chứng. Prereg A-r1 không đổi sau lần chạy này. Giai đoạn OOS 2025–2026 **chưa chạy**: lệnh bị khoá cho tới khi chủ dự án duyệt.

## Dữ liệu và cách chạy

| Mục | Giá trị |
|---|---|
| Lệnh | `node scripts/radar-a-validate.mjs dev <dataDir> <outDir>` |
| Nguồn giá | Gateway `/ta-series` 5 năm, chuỗi điều chỉnh cộng dồn |
| Bộ mã | Universe hiện tại: 267 mã, 254 mã dùng được. Có thiên lệch sống sót |
| Lịch dữ liệu | 16/12/2021 → 16/12/2026 |
| Lưới cân bằng | Từ 20/12/2022, mỗi 20 phiên, 49 kỳ |
| Kỳ DEV | Quyết định từ 20/12/2022 tới 22/11/2024, kết quả kỳ cuối nằm trong 2024. Tổng 25 kỳ |
| Số mã mỗi kỳ | 141–183 |
| Phí | 0,30 % × turnover |
| Băm prereg | `302d03341bc6719e` |

## Kết quả (lợi suất log 20 phiên, sau phí)

**Trung bình mỗi kỳ**

| Danh mục | Trung bình mỗi kỳ |
|---|---|
| A1 (0,75 mã + 0,25 ngành) | +2,07 % |
| A0 (chỉ điểm mã) | +1,68 % |
| Momentum 6-1 | +1,62 % |
| Universe (bình quân đều) | +1,47 % |
| Placebo (200 đường) | +1,34 % |

**Chênh lệch, khoảng tin cậy 95 % bằng bootstrap khối**

| Chênh lệch | Trung bình | KTC 95 % |
|---|---|---|
| A1 − universe | +0,60 % | [−0,69 %; +2,01 %] |
| A1 − placebo | +0,73 % | [−0,50 %; +2,09 %] |
| A1 − A0 (tầng ngành) | +0,39 % | [−0,07 %; +0,84 %] |

**Chỉ số khác**
- DSR: xác suất 0,77.
- Turnover trung bình: **62 %** mỗi kỳ.
- IC 20 phiên: A1 0,018; A0 0,010.
- A1 thắng universe 15/25 kỳ.

**Theo bối cảnh** (A1 − universe):

| Bối cảnh | Số kỳ | A1 − universe |
|---|---|---|
| TĂNG | 9 | +1,61 % |
| TÍCH LUỸ | 6 | −0,41 % |
| YẾU | 10 | +0,29 % |

**Cổng nếu áp lên DEV** (chỉ để đọc):

| Cổng | Kết quả |
|---|---|
| G1 | đạt |
| G2 | không đạt |
| G3 | không đạt |
| G4 | đạt (chỉ so momentum) |
| G5 | không đạt |
| G6 | **không đạt** (62 % > 30 %) |
| G7 | không đạt (cận dưới −0,07 %) |

## Đọc kết quả

1. **Chiều đúng nhưng chưa đủ chắc.** A1 cao hơn universe, placebo, momentum và A0, nhưng mọi khoảng tin cậy đều còn chứa 0. Với 25 kỳ, đây là mức mong đợi.
2. **Tầng ngành có đóng góp dương ổn định nhất.** A1 − A0 có cận dưới gần 0 nhất (−0,07 %). Kết quả này khớp với lỗi đã thấy ở M1: M1 bỏ qua sức mạnh ngành.
3. **Turnover 62 % là điểm yếu rõ nhất.** Cổng G6 (≤ 30 %) gần như chắc chắn trượt cả ở OOS lẫn ghi tiến. Nguyên nhân: luật "giữ mã nếu còn trong top 30" quá hẹp so với độ nhiễu của hạng.
4. Theo prereg, **A-r1 không đổi**. Nếu muốn sửa luật giữ mã (ví dụ top 60, hoặc cân bằng 40 phiên), phải viết A-r2 và chấm lại trên DEV, **trước** khi mở khoá OOS. Việc này cần chủ dự án quyết.
