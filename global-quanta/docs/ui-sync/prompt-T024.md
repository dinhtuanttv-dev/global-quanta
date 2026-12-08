Bạn là cố vấn thiết kế hệ thống giao diện (design system) + kỹ sư frontend React/TypeScript/Tailwind cho ứng dụng phân tích chứng khoán Việt Nam (tiếng Việt). CHỈ ĐỌC mã, không sửa tệp.

Bối cảnh: tab Tổng quan và tab Kỹ thuật đã nâng cấp theo "chuẩn kính" dùng chung (global-quanta/src/styles/q-glass.css, lớp .q-glass trên gốc tab). 5 tab còn lại chưa theo: Thế giới (src/components/MainTabs/KetNoiTheGioi), Ngành (MainTabs/LocNganh), Vĩ mô (MainTabs/ChatXucTac), Cơ bản (MainTabs/CoTuc), Quyết định (src/components/elite10). Người dùng muốn sau nâng cấp toàn dự án có giao diện chuẩn, đồng bộ, logic, chuyên nghiệp.

Đọc trước:
- global-quanta/docs/ui-sync/00_RA_SOAT.md (chuẩn đích §1, số đo §2, phát hiện §3, trùng lặp X1–X6 §4, hàng rào §5) + ảnh <tab>-1920.png trong cùng thư mục
- global-quanta/src/styles/q-glass.css, quanta-ui.css, ta-glass.css, insight-glass.css
- Mẫu đã đạt chuẩn: src/components/MainTabs/SieuQuetAI/OverviewTab.tsx, src/components/MainTabs/TaVnIndex/TaVnIndexTab.tsx
- Gốc 5 tab: KetNoiTheGioi/KetNoiTheGioiTab.tsx, LocNganh/LocNganhTab.tsx, ChatXucTac/ChatXucTacTab.tsx, CoTuc/CotucTab.tsx, elite10/Elite10Hub.tsx
- src/styles/ui-exempt.json (CoTuc/timeline là thư mục KHOÁ), scripts/ui-lint.mjs

Ràng buộc cứng: chỉ giao diện (không đổi dữ liệu/công thức/API/data-testid/nội dung nhãn trung thực MÔ TẢ, THĂM DÒ, KHÔNG ĐẠT); biểu đồ SVG/canvas giữ thiết kế; không sửa tệp trong CoTuc/timeline; menu chính giữ nguyên; chữ ≥ 11px; nhấn trắng đơn sắc, xanh ngọc = tốt/trực tiếp, xanh lá/đỏ = tăng/giảm, vàng CHỈ cảnh báo.

Yêu cầu đầu ra (Markdown tiếng Việt):
A. Kiểm lại phát hiện §2–§4: đồng ý / bác bỏ kèm tệp:dòng; bổ sung lỗi thiếu (đặc biệt: CSS toàn cục làm vỡ khi thêm .q-glass, độ đặc hiệu CSS, lớp Tailwind màu cứng sẽ "lọt" chuẩn, khoảng cách/lưới, điện thoại 390px, khả năng truy cập).
B. Bộ thành phần dùng chung đề xuất (tên, props, lớp CSS dùng lại từ q-glass.css): ví dụ vỏ tab, thanh tab con, thẻ, dải KPI, nhãn trung thực thống nhất (X4), thanh cảnh báo — chỉ những gì thật cần.
C. Thiết kế từng tab (5 tab): bố cục mục tiêu, cách xử lý trùng lặp X1/X2 (giữ ở đâu, tab kia hiển thị gì), các thay đổi cụ thể.
D. Lộ trình PR (thứ tự, phạm vi mỗi PR, cách kiểm chấp nhận E2E 1920/390), ước lượng.
E. Rủi ro + cách giảm.
