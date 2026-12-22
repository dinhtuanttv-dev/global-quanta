# ANOM-r1: kết quả giai đoạn DEV (chạy 22/12/2026, chỉ mô tả)

**DEV chỉ mô tả, không phải phán quyết.** Prereg ANOM-r1 (`11_PREREG_ANOM-r1.md`, băm trong `anomDefs.js`) không đổi sau lần chạy này. ANOM-r1 không có tham số học từ dữ liệu (nTrials = 1), nên DEV không chọn gì, chỉ cho biết cờ hoạt động ra sao. Giai đoạn OOS 02/01/2025 – 30/11/2026 **chưa chạy**: lệnh bị khoá cho tới khi chủ dự án nói "chạy OOS ANOM-r1 một lần".

## Dữ liệu và cách chạy

| Mục | Giá trị |
|---|---|
| Lệnh | `node scripts/anom-r1-validate.mjs dev <dataDir> <outDir>` (dùng chung dữ liệu RISK-r1, để ngoài repo) |
| Nguồn giá | Gateway `/ta-series` 5 năm, chuỗi điều chỉnh cộng dồn |
| Bộ mã | 258 mã (universe hiện tại), có thiên lệch sống sót |
| Lịch dữ liệu | 21/12/2021 → 21/12/2026 |
| Giá mở cửa | **Có** (`data.gapMeasure = "có"`): thước đo khoảng trống mở cửa tính được, không thiếu dữ liệu |
| Cửa sổ DEV | 01/07/2022 → 24/12/2024 (kết cục kết thúc ≤ 31/12/2024) |
| Số mẫu | 119.375 mẫu mã–ngày, 623 ngày |
| Cờ (điểm ≥ 4) | 10.818 cờ, rơi vào 32 cụm 20 phiên khác nhau |
| Thời gian chạy | 19,2 giây |

## Kết quả

Kết cục = trong 5 phiên sau có phiên với |lợi suất vượt chỉ số| > 2σ (σ của 60 phiên trước).

| | Số mẫu | Số kết cục | Tỷ lệ | Wilson 95 % |
|---|---|---|---|---|
| Phiên có cờ (điểm bất thường) | 10.818 | 4.100 | **37,9 %** | [36,99 %; 38,82 %] |
| Phiên không cờ | 108.557 | 23.640 | **21,78 %** | [21,53 %; 22,02 %] |
| Mốc "chỉ khối lượng" (z khối lượng ≥ 4): có cờ | 462 | 259 | 56,06 % | không tính trong báo cáo |
| Mốc "chỉ khối lượng": không cờ | 118.913 | 27.481 | 23,11 % | không tính trong báo cáo |

| Tỷ số | Giá trị | KTC 95 % (bootstrap khối 20 ngày, 2.000 vòng) |
|---|---|---|
| Điểm bất thường (cờ / không cờ) | **1,740** | [1,582; 1,927] |
| Mốc chỉ khối lượng | **2,426** | không tính trong báo cáo |

## Cổng A1 nếu áp lên DEV (chỉ để đọc, không có giá trị phán quyết)

| # | Điều kiện | DEV |
|---|---|---|
| 1 | Tỷ số ≥ 1,3 | đạt (1,740) |
| 2 | Wilson hai nhóm không chạm nhau | đạt (cận dưới 36,99 % > cận trên 22,02 %) |
| 3 | Cận dưới KTC bootstrap của tỷ số > 1 | đạt (1,582) |
| 4 | ≥ 300 cờ | đạt (10.818) |
| 5 | Cờ rơi vào ≥ 8 cụm | đạt (32) |
| 6 | Tỷ số của điểm > tỷ số của mốc chỉ khối lượng | **không đạt** (1,740 < 2,426) |

Cổng A1 tổng hợp: **không đạt** (báo cáo ghi `A1 = false`), vì điều kiện 6.

## Đọc kết quả

1. **Cờ có thông tin, nhưng mốc đơn giản hơn lại mạnh hơn.** Cờ bất thường báo trước biến động lớn nhiều hơn ngày thường (37,9 % so với 21,8 %, tỷ số 1,74, khoảng tin cậy xa 1). Nhưng mốc "chỉ khối lượng" có tỷ số 2,43. Nếu OOS cho kết quả tương tự thì A1 trượt ở điều kiện 6, theo đúng luật đã khoá.
2. **Hai bên không cùng độ nhạy.** Điểm bất thường gắn cờ 10.818 mẫu, mốc khối lượng chỉ 462 mẫu (khoảng 23 lần ít hơn). Tỷ số của mốc cao hơn vì nó chọn rất ít phiên rất cực đoan; điều kiện 6 của prereg so tỷ số, không so số cờ hay số kết cục bắt được. Không đổi điều kiện này theo kết quả DEV.
3. **Tỷ lệ nền cao (21,8 %).** Ngưỡng 2σ trong 5 phiên đạt khá thường xuyên (21,8 % số mẫu không cờ vẫn có kết cục; chưa kiểm nguyên nhân, có thể do đuôi dày của lợi suất). Đừng đọc "37,9 %" như xác suất tuyệt đối, chỉ đọc so với nền.
4. **Cờ không độc lập.** Nhiều mã cùng gắn cờ trong một ngày thị trường biến động. Khoảng Wilson hẹp ([36,99 %; 38,82 %]) chỉ phản ánh số mẫu; khoảng bootstrap theo khối 20 ngày ([1,582; 1,927]) mới là khoảng nên dùng. Với 32 cụm, độ rộng này vẫn đáng tin hơn Wilson.
5. **Thiên lệch sống sót:** universe chỉ gồm mã đang niêm yết lúc tải; mã bất thường rồi bị huỷ niêm yết không có trong mẫu.

## Việc đã làm sau DEV

- Chỉ thêm tài liệu và báo cáo thô `docs/quant-models/anom-r1-out/anom-r1-dev-report.json`. Không sửa mã, không đổi `anomDefs.js`.
- Không commit dữ liệu giá. **OOS chưa chạy.**
