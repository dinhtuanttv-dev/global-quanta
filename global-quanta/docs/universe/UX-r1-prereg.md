# UX-r1 — Kiểm định đặt trước: bậc Mở rộng của Siêu Quét

Chốt ngày 18/12/2026, trước khi chạy. Không đổi sau khi xem kết quả.

**Câu hỏi:** điểm Smart Score của bậc Mở rộng (0,3–1 tỷ) có cùng ý nghĩa với danh sách chính (≥ 1 tỷ) không? Đây là điều kiện để xếp chung hai bậc trong một bảng.

## Dữ liệu và thời gian

- **Nguồn:** VNDirect `stock_prices`, cả 3 sàn.
  - Giá điều chỉnh: `adOpen`, `adHigh`, `adLow`, `adClose`.
  - Thanh khoản: `nmVolume`, `nmValue`. Sàn: `floor`.
- **Bộ phát triển:** 01/06/2020 – 31/12/2024. Dữ liệu từ 2019-06 chỉ dùng để khởi động chỉ báo. Không dùng dữ liệu từ 2025 trở đi (giai đoạn khoá).

## Tập mã tại từng ngày t (point-in-time)

- Ngày t: cứ 5 phiên một lần.
- Thanh khoản: GTGD bình quân 20 phiên tới t, phiên không giao dịch tính 0, như `rankByLiquidity`.
- **Danh sách chính:** ≥ 1 tỷ, tối đa 300 mã. Không có mã ghim, vì danh sách ghim hiện tại không có tính point-in-time.
- **Bậc Mở rộng:** 0,3–1 tỷ, có giao dịch ≥ 18/20 phiên, tối đa 200 mã.

## Chấm điểm

- Dùng đúng engine production.
  - Danh sách chính: `runScan`, cho ra bối cảnh chấm điểm.
  - Bậc Mở rộng: `scoreCustom`, dùng cùng bối cảnh của danh sách chính.
- Mỗi mã đưa vào engine 260 phiên tới t.
- Không có BCTC point-in-time cho toàn thị trường, nên FA để trống ở **cả hai bậc**. Điều kiện đầu vào vì thế giống nhau giữa hai bậc.

## Lợi suất

- Vào lệnh ở giá mở cửa t+1, thoát ở giá đóng cửa t+h, với h = 5, 10 và 20 phiên.
- h = 20 là kỳ hạn chính.

## Thước đo

| | Thước đo | Cách tính |
|---|---|---|
| M1 | IC Spearman theo ngày | Giữa Smart Score và lợi suất, tính riêng cho từng bậc |
| M2 | Chênh lệch IC | Bậc Mở rộng trừ danh sách chính, ghép theo cùng ngày |
| M3 | Lợi suất vượt trội của nhóm điểm cao | Ngũ phân vị điểm cao nhất của bậc Mở rộng, trừ trung bình cả bậc cùng ngày, trừ phí khứ hồi 0,6 %, 1,0 % hoặc 1,5 % |

Khoảng tin cậy 95 % lấy bằng bootstrap khối theo ngày (khối = h/5), 2.000 lần, seed 11. Hàm dùng: `blockBootstrapMean`.

## Quy tắc quyết định

- **ĐẠT xếp chung:** khoảng tin cậy của M2 chứa 0, tức không có bằng chứng bậc Mở rộng kém hơn. Đồng thời IC trung bình của bậc Mở rộng cùng dấu với danh sách chính.
- **KHÔNG ĐẠT:** cận trên khoảng tin cậy của M2 < 0, tức điểm của bậc Mở rộng kém tin cậy hơn. Khi đó bậc Mở rộng vẫn hiển thị và có điểm, nhưng mặc định xếp sau danh sách chính.
- M3 chỉ để thông tin, không dùng để quyết định. SQ-v2-r1 đã KHÔNG ĐẠT trên danh sách chính, nên Smart Score không được trình bày như tín hiệu có lợi thế.
