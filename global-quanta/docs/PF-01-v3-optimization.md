# PF-01 · Tinh chỉnh v3 và kiểm định cục bộ · 31/12/2026

Ba tác tử rà soát độc lập về độ chính xác, chất lượng dữ liệu và giao diện. Đã kiểm tra các ca lỗi trên nhánh feat/ai-pattern-finder-pro. Không triển khai.

## Thay đổi

- engine.js, analogPro.js và search.js giảm cấp phát khi nội suy, dùng lại mẫu tham chiếu dài, tính log khối lượng một lần theo mã. Đếm riêng số nến liên tục cho từng chỉ báo.
- coilingRadar.js và outcomes.js lấy đủ 21 hay 24 nến liên tục, giữ đỉnh của đúng cửa sổ mẫu. Loại các giá VN-Index xung đột khỏi so sánh.
- search.js và transfer.js giữ mã chậm một phiên ở danh sách chờ của Pro khi đủ lịch sử, trừ ngày đã xác nhận không khớp lệnh. Khi có mẫu khối lượng hợp lệ, ứng viên thiếu dữ liệu hoặc có chuỗi KL phẳng không được tự nâng điểm bằng cách chỉ tính giá. Mẫu vốn không có đường KL vẫn có thể quét theo giá.
- Panel.tsx tách trạng thái thư viện, hiển thị trọng số thực, cho chỉnh tỷ trọng KL và nhắc khi đã có phiên mới. TVChartPanel.tsx và fan.ts chặn dải khi giá chưa điều chỉnh, tạm thời hoặc nguồn báo cũ.

## Kết quả

| Kiểm tra | Kết quả |
|---|---|
| Node backend, gồm patternFinderPrecision.test.js và patternFinderConsistency.test.js | 99/99 |
| Vitest qua API Node, cấu hình dự án, sáu tệp | 45/45 |
| tsc --noEmit, git diff --check, preflight | Đạt |
| Quét vét cạn so với lựa chọn đa tỷ lệ | Khớp điểm, ngày, độ dài và trạng thái gần đúng trên ba mẫu × bốn trọng số |
| Worker 500 mã, 378.000 cửa sổ Pro, dữ liệu tổng hợp | 8.237 ms trước, 2.458 và 2.459 ms sau |
| Phát lại dữ liệu 252 mã ngày 30/12 | 71 đối chiếu lợi suất, 10 đường, 178.886 cửa sổ Pro |
| Chrome toàn ứng dụng 1680 và 390 px | 19/19 kết quả khớp RRG ở cả hai màn hình, vẽ và gỡ dải STB đạt |

Tốc độ là số đo cục bộ trên bộ thử cố định. Đối chiếu vét cạn kiểm tra thuật toán chọn kết quả, không đo tỷ lệ dự báo đúng ngoài mẫu. Các ảnh và cách chạy toàn ứng dụng ở [biên bản Blueprint](PF-01-blueprint-v3.md).
