# EW-53 — cấu hình khoá trước khi chấm (31/12/2026)

Ghi trước khi chạy bất kỳ biến thể nào trên `dev.json` hoặc `test.json`. Cấu hình chỉ chọn từ nguồn của tác giả và nến VN trước 2020.

- **Ứng viên:** v5.2 + trần sóng Y ≤ 161,8% W (`capY`, thang log). Không đổi gì khác.
- **Đối thủ:** v5.2 nguyên bản và bộ cũ v4.2.
- **Bộ kín:** `test.json`, 40 ca, sha256 `a6088ad96cd3cc538efc5e5d2acc7f2ef0c6ec5d8b946ba922894b9f66b43d2c`. Chấm một lần, 2.500 phiên.
- Ca dưới 120 nến không đếm được: không tính vào tỷ lệ, báo riêng.
- **Quy tắc:** giữ ứng viên nếu ở hạng 1 không tiêu chí nào trong bốn tiêu chí (hướng gốc, họ gốc, trùng pivot, nhãn) kém v5.2 quá 5 điểm %. Kém hơn thì bỏ trần Y.
- Không chỉnh rồi chấm lại trên cùng bộ kín.
- Kênh, Fibonacci thêm vào điểm và W-X-Y lồng nhau đã bị loại từ số đo trước 2020, nên không chấm trên bộ kín.
