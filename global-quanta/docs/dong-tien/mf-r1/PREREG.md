# MF-r1 — prereg ĐÃ KHOÁ (19/12/2026, trước khi đọc dữ liệu)

Người dùng cho phép khoá và chạy ngày 19/12/2026. Tệp này được băm SHA-256 (ghi trong `KET_QUA.md`) **trước** khi tải sổ research.
Không chỉnh tham số Stealth; không thử thêm biến thể ngoài danh sách dưới. Mọi phân tích ngoài danh sách là "thăm dò", không đổi kết luận.

## Câu hỏi
Tín hiệu `STEALTH_20` hướng mua trong sổ research (bậc A của E2, đo bằng vào lệnh tại **đóng cửa ngày tín hiệu**) có còn lợi thế khi vào lệnh **thực thi được** (mở cửa phiên kế tiếp), sau phí, so với tập mã đủ điều kiện cùng ngày không?

## Dữ liệu (đóng băng)
- Tín hiệu: bảng `market_signal_ledger` trên volume Gateway, `signal = STEALTH_20`, `direction = +1`, `signal_date ≤ 2026-12-18`. Sinh bởi `feedback.js` `stockSignals` (|z| ≥ 1,5), không chỉnh.
- Giá: dữ liệu ngày `md/<ngày>` trên cùng volume (open, close, closeAdj, ceiling, value). Giá điều chỉnh: `closeAdj` nếu có, nếu không dùng `close`; giá mở điều chỉnh = `open × closeAdj / close`.
- Ảnh chụp dữ liệu được băm SHA-256 và ghi vào `KET_QUA.md`.
- Toàn bộ dữ liệu nằm trong giai đoạn khoá (từ 2025): chỉ chấm, không chỉnh.

## Điều kiện mã (áp dụng cho tín hiệu và cho tập so sánh, tại ngày tín hiệu i)
- Có ≥ 60 phiên trước i trong ảnh chụp (bản nháp ghi 260; hạ xuống 60 vì ảnh chụp chỉ bắt đầu ≈ 10/2025 — đổi TRƯỚC khi đọc dữ liệu).
- GTGD trung bình 20 phiên tới i ≥ 5 tỷ đồng; giá đóng cửa i ≥ 5.000 đồng.
- Phiên i+1 có giá mở > 0; **bỏ** nếu mở cửa i+1 ≥ giá trần (không mua được) — đếm và báo số bị bỏ.

## Đo lường
- Lợi suất vào lệnh T+1: `r_h = closeAdj(i+h) / openAdj(i+1) − 1`, h ∈ {3, 10, 20} (đếm phiên từ ngày tín hiệu). Thiếu phiên i+h -> bỏ khỏi kỳ hạn đó.
- Chuẩn so sánh: trung bình đều `r_h` cùng cửa sổ (mở i+1 → đóng i+h) của mọi mã đủ điều kiện ngày i (kể cả mã có tín hiệu).
- Vượt trội ròng: `x_h = r_h − 0,006 − bench_h` (0,6% phí + thuế khứ hồi, chỉ trừ ở phía tín hiệu).

## H1 (kỳ hạn chính T+10) — ĐẠT khi TẤT CẢ:
1. n (T+10) ≥ 200;
2. trung bình x_10 > 0;
3. cận dưới KTC 95% bootstrap theo cụm **tuần ISO của ngày tín hiệu** > 0 (10.000 lần, hạt giống 20261219);
4. hai nửa thời gian (chia theo ngày tín hiệu trung vị) đều có trung bình x_10 > 0;
5. p một phía (bootstrap cụm, tỷ lệ trung bình mẫu lại ≤ 0 sau khi dời tâm về 0) hiệu chỉnh Holm trên 3 kỳ hạn < 0,05.

T+3 và T+20 báo cáo kèm, cùng cách tính; chỉ T+10 quyết định.

## H2 (mô tả, không có cổng)
Chênh lệch `closeAdj(i+10)/closeAdj(i) − closeAdj(i+10)/openAdj(i+1)` trên cùng tín hiệu: phần lợi thế mất đi vì giả định vào lệnh tại đóng cửa ngày tín hiệu. Báo trung bình + KTC 95% bootstrap cụm tuần.

## Kiểm tra độ vững (báo cáo, không đổi kết luận)
- Bỏ tín hiệu lặp: mỗi mã giữ tín hiệu đầu, bỏ tín hiệu trong 10 phiên sau tín hiệu đã giữ.
- So với VN-Index thay cho trung bình đều.

## Quyết định
- **ĐẠT:** giữ nhãn "Sổ E2 bậc A" cho Stealth 20, thêm "đã kiểm vào lệnh T+1 (MF-r1)".
- **KHÔNG ĐẠT:** hạ nhãn Stealth 20 trong Trung tâm Dòng tiền về "Mô tả"; ghi đề xuất sửa bậc E2 vào tài liệu (không tự sửa `signalRegistry.js`).
- Giới hạn ghi trước: ≈ 14 tháng dữ liệu, một chế độ thị trường chủ đạo -> kể cả ĐẠT chỉ là bằng chứng yếu.
