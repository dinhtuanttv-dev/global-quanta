Bạn là cố vấn thiết kế sản phẩm + kỹ sư frontend React/TypeScript cho một ứng dụng phân tích chứng khoán Việt Nam (tiếng Việt).
Nhiệm vụ: nâng cấp **Elite Command Radar** ở cột phải (InsightPanel). CHỈ ĐỌC mã, không sửa tệp.

Đọc trước:
- global-quanta/docs/radar-upgrade/00_RA_SOAT.md (kiểm kê F1–F12, trùng lặp D1–D7, lỗ hổng G1–G11, hàng rào)
- global-quanta/src/components/InsightPanel/EliteCommandRadar.tsx, ActionCenter.tsx, NewsFeed.tsx, Card.tsx, InsightPanel.tsx
- global-quanta/src/lib/radarLayout.ts, radarTimeline.ts, radarHistory.ts
- global-quanta/src/styles/q-glass.css (chuẩn kính dùng chung của tab Tổng quan và tab Kỹ thuật), src/styles/App.css (bề rộng cột .insight 380px, kéo được)

Ràng buộc cứng:
1. Vòng tròn radar và Tin tức thông minh GIỮ NGUYÊN TÍNH NĂNG (mọi lớp mã hoá, tua lịch sử, bấm chọn mã); chỉ được đổi trình bày.
2. Chữ hiển thị ≥ 11px (kể cả chữ trong SVG sau khi co giãn). Xanh nhấn #4f8ef7; vàng chỉ cho cảnh báo; tăng/giảm xanh lá/đỏ.
3. Không thêm tín hiệu/điểm mới chưa kiểm định; nhãn MÔ TẢ / "chưa đạt kiểm định" giữ nguyên nội dung.
4. Không thêm API Gateway mới nếu không thật cần; không tăng tải mạng; animation chỉ chạy khi trên màn hình.
5. Cột rộng 380px trên máy tính, 390px điện thoại.

Yêu cầu đầu ra (Markdown tiếng Việt):
A. Kiểm lại D1–D7 và G1–G11: đồng ý / bác bỏ từng mục kèm dòng mã; bổ sung lỗi còn thiếu (đặc biệt: đúng đắn dữ liệu, nhìn trước, trạng thái tải, khả năng truy cập, hiệu năng).
B. **2 phương án sáng tạo, đột phá**, mỗi phương án gồm: ý tưởng chính (1 câu), sơ đồ bố cục ASCII ở 380px, cách gộp từng trùng lặp D1–D7, cách vá từng G1–G11, thứ bậc thông tin, tương tác chuột + cảm ứng, phần chữ trong SVG đạt ≥ 11px bằng cách nào, các tệp phải sửa, rủi ro, ước lượng khối lượng (số PR).
C. Tiêu chí kiểm thử chấp nhận (E2E 1920 + 390, vitest).
D. Khuyến nghị chọn phương án nào và vì sao.

Lưu ý thêm: hãy đề xuất 2 phương án KHÁC HƯỚNG nhau (ví dụ một hướng tối giản/tập trung, một hướng tương tác/không gian). Tham khảo ảnh đính kèm hien-trang-1920.png và hien-trang-390.png.
