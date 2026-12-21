# AI Thần đèn: nhà phân tích theo lịch (phương án B)

Nguồn: Doc "3 phương án nâng cấp AI Thần đèn", phương án B. Người dùng chọn làm cả ba phương án ngày 21/12/2026.
Mọi phần sau công tắc, mặc định tắt. Merge, `railway up`, biến môi trường và bot Telegram do người dùng quyết.

## 1. Bản tin theo lịch (T-124, PR B1)

- Công tắc `FEATURE_BRAIN_BRIEFS` (cần `FEATURE_BRAIN_ASSIST`). Gateway kiểm mỗi phút.
- Khung giờ Việt Nam: 08:30 trước giờ mở cửa, 11:35 giữa phiên, 15:30 cuối phiên (ngày giao dịch); thứ Bảy 09:00 rà soát tuần.
- Mỗi khung chạy tối đa một lần mỗi ngày, chỉ trong 90 phút sau giờ hẹn (khởi động lại muộn thì bỏ, không gửi bản tin sáng vào buổi chiều). Trạng thái ở `_state/briefs.json`.
- Mỗi bản tin là một lượt bậc D thay mặt chủ dự án đầu tiên trong `BRAIN_DOCS_OWNERS`, luật dài (8 vòng, 3.000 ký tự), cùng bộ kiểm số và từ cấm. Không dùng dữ liệu riêng (không danh sách theo dõi, không Nhật ký).
- Dữ liệu: ngày mới nhất của các nguồn tab phải đạt phiên cần có (sáng và tuần: phiên đã đóng cửa gần nhất; giữa phiên và cuối phiên: hôm nay). Không đạt thì ghi chú có dòng "Dữ liệu cũ" và không gửi đi.
- Ghi chú ở `90-Ban-tin/YYYY/MM/DD-<khung>.md` (THĂM DÒ). Thư mục này không là nguồn của brain_search hay Thủ thư.
- Lỗi AI: thử lại sau ít nhất 15 phút, tối đa 3 lần mỗi khung mỗi ngày.
- `/api/brain/briefs` (chủ dự án): `GET /?limit=` danh sách kèm nội dung; `POST /run { slot, force? }` chạy tay một khung.
- Chi phí ước tính trong Doc: khoảng 70 bản mỗi tháng, $11 với Gemini 3.6 Flash. Chưa đo thật.
