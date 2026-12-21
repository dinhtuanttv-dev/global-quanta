# Bản chụp của bộ đánh giá bậc D (T-104)

Dữ liệu ở đây là **dữ liệu mẫu tự viết**, không phải trích sách thật hay báo cáo thật: "Sách mẫu Wyckoff" và "Báo cáo mẫu Công ty Thép ABC" do Claude soạn để kiểm đường ống (tìm đoạn, trích trang, từ chối, chống chỉ dẫn lạ). Mọi con số là số giả.

- `vault/Global Quanta/…`: bản chụp kho (định dạng thẻ 60-Tai-lieu và 85-Kien-thuc như trên Gateway).
- `tools.json`: bản chụp dữ liệu công cụ tab (chưa dùng ở hai nhóm đầu; nhóm "Nhiều phần" thêm ở PR5).
- Thẻ trong `85-Kien-thuc/_cho-duyet/` cố ý chứa một con số chỉ có ở đó: câu `sach-chua-duyet` kiểm rằng thẻ chưa duyệt không bao giờ là nguồn.

Khi có sách thật và bản chụp kho production, chép vào một thư mục bản chụp mới (cùng ngày với `tools.json`) và chạy `npm run eval:assistant -- --snapshot=<thư mục>`.
