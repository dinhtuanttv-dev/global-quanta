# AI Thần đèn: các quyết định đã chốt

**Ngày:** 10/12/2026.

**Căn cứ:** lời người dùng "hãy bắt đầu với các phương án tối ưu nhất để tính năng hoạt động hiệu quả và đồng bộ với hệ thống". Các câu Q1–Q8 trong tệp 00 được chốt theo đề xuất của Claude. Người dùng có thể đổi bất kỳ câu nào; khi đổi, ghi lại tại đây.

| # | Quyết định | Ghi chú |
|---|---|---|
| Q1 | Xưng **"tôi"**, gọi **"bạn"**. Tên trợ lý là **AI Thần đèn** (người dùng đặt 21/12/2026; trước đó là ĐĂNG) | Giọng hiền nhân, câu ngắn dưới 25 từ, luôn nêu rủi ro |
| Q2 | Hình mẫu: **đèn dầu hoả thuỷ tinh Việt Nam** (bầu dầu, bấc, thông phong) | Không dùng dáng đèn thần Ả Rập |
| Q3 | Nhân vật: **khói thành hình**, tức hạt khói tụ thành dáng bán thân trừu tượng | Không thuê họa sĩ ở giai đoạn này; kiến trúc driver vẫn chừa chỗ cho nhân vật vẽ (G8) |
| Q4 | Đèn nổi có mặt trên **mọi tab** | Gắn một lần ở App, ngoài khung tab |
| Q5 | Điều ước **chỉ lấy từ Elite HL**; cho phép **0 điều ước** | Quy tắc chi tiết ở tệp 02 |
| Q6 | Giọng nói: `speechSynthesis` vi-VN của trình duyệt, **mặc định tắt tiếng** | Azure TTS để G8, phải xin phép vì có phí |
| Q7 | **Không chép mã** của hai gói mẫu. Claude tự viết lại theo đặc tả | Không cần chờ xác nhận giấy phép |
| Q8 | Khẩu hiệu: **"Đèn sáng khi thị trường có điều đáng nói."** | Tránh câu gần với quảng cáo Trade Ideas |

## Quyết định kỹ thuật thêm

**T1. Không cài thêm thư viện.**
- Đặc tả và gói B dùng three.js, R3F, postprocessing và detect-gpu (khoảng 185–316 KB gzip).
- Sân khấu dựng bằng **Canvas 2D**, dùng sprite phát sáng vẽ sẵn và chế độ hoà màu `lighter`.
- Cách này đạt hiệu ứng bloom, khói và hạt mà không tăng dung lượng phụ thuộc.
- Theo luật "không tự cài phần mềm khi chưa hỏi", ta không cài.
- Nếu về sau thật sự cần 3D xoay quanh đèn, sẽ hỏi trước khi thêm three.

**T2. Gateway chỉ gom dữ liệu, không mở job nặng.**
- `/api/genie/*` đọc tài liệu Elite HL, topbar và chuỗi VN-Index đã có, rồi cache lại.
- Sổ điều ước ghi bằng `store.setKv`, theo đúng khuôn của sổ ARL-v1.

**T3. Không mở luồng SSE mới ở bản đầu.**
- Ngọc báo "có điều ước mới" bằng cách so ngày phiên của điều ước với ngày người dùng đã xem (lưu ở máy).

**T4. Hỏi đáp không cần LLM.**
- Bộ định tuyến ý định trả lời bằng dữ liệu thật và mẫu câu.
- LLM chỉ được thêm về sau để chuốt câu, và phải có chế độ chữ khi hết hạn mức (ý 10).

## Bộ não AI Thần đèn (11/12/2026, chi tiết ở tệp 04)

| # | Quyết định của người dùng |
|---|---|
| **D1** | Đồng bộ kho tri thức sang Obsidian trên máy bằng repo GitHub riêng tư + plugin Obsidian Git |
| **D2** | Bậc AI dùng Gemini miễn phí (sau nâng gói trả phí), tổ chức thành nhiều tác nhân, mỗi tác nhân một việc |
| **D3** | Gỡ tab con Hỏi đáp xúc tác và khung Hỏi đáp Elite 10 ngay khi AI Thần đèn đủ khả năng. Chỉ tích hợp vào hỏi đáp, không đổi giao diện AI Thần đèn đang chạy |
| **D4** | Hỏi đáp của người dùng vào kho chung (ẩn danh, không dùng làm nguồn cho AI) |
