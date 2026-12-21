# 10. Bộ óc tri thức (phương án C)

Phương án C của Doc "3 phương án nâng cấp AI Thần đèn": AI Thần đèn nạp cả thư viện sách, nối khái niệm trong sách với ví dụ thật trên sàn
Việt Nam, và rút sổ tay quy tắc từ chính lệnh của bạn. Mỗi phần có công tắc riêng, tắt mặc định; tắt thì hành vi y như `main`.
Sách, nhật ký và sổ tay là nguồn riêng, chỉ chủ dự án thấy. Kiến thức từ sách mang nhãn MÔ TẢ, không phải khuyến nghị.

## 1. Nạp hàng loạt thư viện (T-130, PR C1)

- Công tắc `FEATURE_BRAIN_LIBRARY` (cần `FEATURE_BRAIN_DOCS`). Tải lên thường giới hạn 20 MB và 200 trang một tệp; đường nạp thư viện đi bằng CHỮ từng trang nên không vướng giới hạn đó (tối đa 1.500 trang một cuốn).
- Trên máy bạn (thư mục `backend`):
  - `node scripts/brain-library.mjs --dir "<thư mục sách>"`: đọc mọi PDF (cả thư mục con) và CHỈ báo cáo cuốn nào nạp được, cuốn nào là bản scan, trùng hay ngoài chủ đề. Báo cáo ghi vào `brain-library-report.json`.
  - Thêm `--send --gateway <địa chỉ Gateway>` để gửi các cuốn đạt. Cần biến môi trường `BRAIN_ACCESS_TOKEN` là phiên đăng nhập của bạn; script không in khoá.
  - `--ocr`: bản scan được đọc chữ bằng `ocrmypdf` nếu máy bạn đã cài (script không tự cài gì). `--force`: nạp cả cuốn trùng chữ hoặc ngoài chủ đề. `--only <chữ>`: chỉ tệp có chữ này trong tên.
- Luật (cả script và Gateway dùng chung `brain/library.js`):
  - Bản scan: từ 50% số trang trở lên gần như không có chữ.
  - Trùng: cùng SHA-256 tệp, hoặc chữ giống từ 70% (MinHash 64 trên các cụm 8 từ của 40 trang đầu), ví dụ bản scan khác của cùng cuốn.
  - Ngoài chủ đề: ít hơn 4 thuật ngữ đầu tư / chứng khoán (tiếng Việt và tiếng Anh) trên 1.000 từ.
  - Sách dài chia thành tập 400 trang ("… tập 1", "… tập 2").
- Sách nạp thành thẻ `60-Tai-lieu` như tài liệu tải lên (bản gốc lưu dạng chữ), rồi Người học (T-105) rút thẻ kiến thức chờ bạn duyệt nếu `FEATURE_BRAIN_SCHOLAR` bật.
- Đọc chữ từ ảnh trên Gateway: tài liệu tải lên là bản scan (≤ 20 MB) có nút "Đọc chữ từ ảnh" trong Tài liệu dự án. Gemini đọc từng lô 15 trang rồi ghi lại thẻ. Chỉ chạy khi `BRAIN_GEMINI_PAID=1` và có khoá Gemini; tối đa `BRAIN_LIBRARY_OCR_DAILY` cuốn mỗi ngày (mặc định 2). Chữ đọc từ ảnh có thể sai chữ, số và bảng; thẻ kiến thức vẫn chờ bạn duyệt.
- `/api/brain/library`: `GET /`, `POST /ingest`, `POST /ocr/:id`, `GET /ocr/:id`. Chỉ chủ dự án.
