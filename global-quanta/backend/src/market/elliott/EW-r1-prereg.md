# EW-r1 · Kiểm định đặt trước — Elliott Pro v4 (độ đúng cách đếm)

*Commit tệp này TRƯỚC khi chạy `scripts/elliott-ewr1.ts`. Script từ chối chạy nếu mã băm nhãn hoặc cấu hình khác các giá trị dưới đây.*

## 1. Đối tượng

- Engine: `ew-v4.2` (cây v4.1 + điểm hướng dẫn `gl-1`, λ = 0,5), mã nguồn tại commit chứa tệp này.
- Mã băm cấu hình hướng dẫn (sha256 của `{GUIDELINES_VERSION, GUIDE_WEIGHTS_V1, GUIDE_LAMBDA}`): `7344a9feb9dbc2a917e17c9456f308aca015f1ad136198cbba5ebe412f728c04`.
- Nhãn chuẩn `gold-1` (đã duyệt 03/12/2026), sha256 khối nhãn: `df3df696e01b6504344fcc832a146c49652815317d00efd96cc41f7cf4f92d76`.
- Dữ liệu: VNINDEX Ngày từ lịch sử dài Gateway (DNSE 2000 → 2017 + VNDirect 2017 → nay), Tuần gộp từ chuỗi Ngày.

## 2. Phần ngoài mẫu

- Tuần: sau 2018-12-31. Ngày: sau 2023-12-31. M6 (lồng khung): mọi phiên từ 2024-01-01.
- **Lưu ý trung thực:** phần ngoài mẫu này đã được dùng để báo cáo EW2–EW4 (mỗi lần chấm một lần, không chỉnh tham số theo nó). EW-r1 vì vậy **không** phải dữ liệu chưa từng thấy. Dữ liệu chưa thấy thật sự là sổ thời gian thực `ew-v4` (EW6) từ khi Gateway chạy bản EW6.

## 3. Cổng (số mốc = EW0, engine v3 của panel; lấy số mốc CAO hơn giữa cấu hình 750 phiên và lịch sử dài)

| Cổng | Thước đo | Điều kiện |
|---|---|---|
| G1 | M7 vi phạm luật cứng (% bước, Tuần và Ngày) | = 0 |
| G2 | M6 sóng Ngày lồng trong sóng Tuần | = 100% (độ phủ ≥ 90%) |
| G3 | M2 nhãn đúng ngoài mẫu, Tuần | ≥ 6,7% + 10 điểm % **và** ≥ 60% |
| G4 | M4 vị trí ngoài mẫu, Tuần và Ngày | Tuần ≥ 6,2% + 10; Ngày ≥ 6,6% + 10 (điểm %) |
| G5 | M5 lật nhãn không tự nhiên / 20 bước, Tuần và Ngày | ≤ 1 |

## 4. Quyết định

- **Đạt cả 5 cổng:** v4 thành mặc định trong Elliott Pro. Cột Elliott ở các bộ lọc chỉ đổi khi có cho phép riêng.
- **Không đạt:** v4 vẫn hiện (thẻ Tổng quan đã dùng v4 từ EW5) và gắn nhãn **"mô tả"**; báo cáo ghi rõ cổng nào trượt. Không chỉnh engine rồi chạy lại EW-r1 dưới cùng tên; một lần thử mới phải có tệp đặt trước mới (EW-r2).
- **Không công bố lợi thế giao dịch** từ EW-r1. Đây là kiểm định độ đúng của cách đếm, không phải kiểm định lợi nhuận.
