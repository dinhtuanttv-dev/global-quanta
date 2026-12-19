# T-060 — Kế hoạch backtest ngược Pring Insight v2 (viết TRƯỚC khi chạy, 19/12/2026)

Mục đích: (1) tìm lỗi của phần mới (hình mô hình, kịch bản giá) trên dữ liệu thật; (2) MÔ TẢ kịch bản "nếu đóng cửa vượt đường phá vỡ → mục tiêu 1×, vô hiệu ở biên đối diện" đã xảy ra thế nào trong quá khứ.
Đây KHÔNG phải kiểm định ghi trước: nhãn giữ "Mô tả, chưa kiểm định", không đổi tham số engine / kịch bản theo kết quả.

## Dữ liệu
- Snapshot 15/12/2026 (`C:/Users/HP/ihs-r1-data/snap-2026-12-15-v2`, 267 mã, như PCF-1). Nến ≤ 31/12/2024. KHÔNG dùng 2025+ (giai đoạn khoá).
- Hai giai đoạn báo riêng: phát triển 2014–2021, đã nhìn 2022–2024.
- Chỉ phiên đạt `validate.eligibility` (như bảng PCF-1).

## A. Kiểm đúng (lỗi)
Mẫu cố định: 30 mã đầu theo thứ tự universe, mỗi mã 8 phiên cách đều trong 2016–2024.
- A1 point-in-time: mọi ngày trong `geometry` ≤ `dataAsOf`; đường của mô hình đã xác nhận ≤ ngày xác nhận.
- A2 ổn định: tính lại tại t+20 (thêm nến tương lai), mô hình đã xác nhận còn trong danh sách phải có hình giống hệt (trừ `outcome`).
- A3 kịch bản đúng chiều: mua `vô hiệu < phá vỡ < mục tiêu`, bán ngược lại. Đếm mọi ca sai trên toàn bộ mẫu B.
- A4 đầu mút hợp lệ: có ≥ 1 đường, ngày đầu ≤ ngày cuối.

## B. Mô tả kịch bản của mô hình đang hình thành
- Lấy mẫu mỗi 5 phiên; ứng viên = `scanPatterns(S, t)` trạng thái FORMING, |khoảng cách| ≤ 8% (đúng `INSIGHT.formingNearPct`). Mỗi mô hình (khoá type|start|end|dir) chỉ tính lần ĐẦU xuất hiện.
- Mức như người dùng thấy trên chart tại t: phá vỡ = `levelNow`, mục tiêu = `targets[0]`, vô hiệu = `invalidation ?? opposite` — đường ngang.
- Đi tới 60 phiên (không vượt 31/12/2024):
  - trước khi kích hoạt: đóng cửa vượt vô hiệu -> "vô hiệu trước kích hoạt";
  - kích hoạt: đóng cửa vượt phá vỡ; vào ở giá đóng cửa phiên đó;
  - sau kích hoạt: đóng cửa vượt vô hiệu -> dừng (xét trước); high/low chạm mục tiêu -> đạt; hết 60 phiên -> định giá đóng cửa.
  - R = lãi/lỗ theo chiều ÷ |giá vào − vô hiệu|.
- Đối chứng: mỗi lệnh kích hoạt ghép một lệnh giả cùng mã, ngày ngẫu nhiên đạt eligibility (hạt giống cố định 20261219), cùng chiều, cùng % tới mục tiêu và % tới vô hiệu, cùng 60 phiên.
- Báo: số mô hình, % kích hoạt, % đạt / dừng / hết hạn, R trung bình [KTC 95% bootstrap theo mã], so đối chứng; tách theo tiếp diễn / đảo chiều và chiều tăng / giảm.
