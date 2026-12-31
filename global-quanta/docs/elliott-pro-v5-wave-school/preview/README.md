# Elliott Pro v5.1 · Bản mẫu tương tác ngoại tuyến

[Mở index.html](index.html) trong trình duyệt, giữ cùng thư mục với style.css, model.js và app.js. Có thể xem trước [ảnh máy tính](1440.png) hoặc [ảnh điện thoại](390.png). Không cần máy chủ hoặc tài khoản. Bản mẫu tách biệt với ứng dụng, không truy cập API và không phát lệnh.

## Thử trong hai phút

1. Xem XYZ ở tháng 07/2025. Ba neo giả định là 100 → 160 → 128. Với hệ số 1,618, đích tuyến tính là 225,08. Thử **Trục log** để đổi cách vẽ mà không đổi đích. Sau đó chọn **Log** trong Đo lường để đổi công thức.
2. Chọn **Tất cả** rồi chọn hai neo bằng danh sách A/B hoặc nút **Chọn trên biểu đồ**. Có thể dùng phím mũi tên và Enter. Từ 01/2005 đến 03/2025 có 242 khoảng tháng.
3. Kéo thanh phát lại về 02/2024. Mở **Kênh & vùng giá**, tiến đến 03/2024, 06/2024 và 07/2024 để xem phá vùng, đang kiểm tra và giữ vùng. Tháng trong bản mẫu kết thúc theo lịch dân sự.
4. Trở lại 07/2025. Bấm chú giải **Kênh 0–2** chỉ ẩn hình. Trong **Phản chứng**, loại RSI rồi loại kênh. Kết luận chỉ mất căn cứ bắt buộc khi bỏ kênh. Bản gốc vẫn giữ nguyên.
5. Trong **Nhật ký**, lưu ngưỡng 190 vào 07/2025 rồi bấm **Mới nhất**. Lưu thêm ngưỡng 150. Bản mới chỉ ghi nhận trạng thái đã ở trên ngưỡng, không tính ngược lần cắt cũ. Nhật ký gồm tối đa 50 bản tại trình duyệt nếu được phép lưu. Đặt lại chỉ khôi phục giao diện.

## Giới hạn

XYZ gồm 252 nến tháng tổng hợp và một giả thuyết H1 định sẵn. Thanh phát lại bắt đầu từ tháng của neo 1. Điểm xoay giả lập được công bố sau hai tháng. Đường dự phóng nét đứt minh họa đích giá, không xác định thời gian chạm. Mức vượt khung mang mũi tên. Thước thời gian sử dụng ngày cuối tháng, không dùng lịch sàn. Bản mẫu chưa có cây tự động đa bậc, liên kết tuần/ngày, điều chỉnh quyền, dữ liệu thực, sổ máy chủ hay kiểm định ngoài mẫu. Không dùng kết quả làm tín hiệu giao dịch.

## Kiểm thử

Từ global-quanta, chạy với Node và Playwright Chromium đã cài trong môi trường dự án.

```sh
node tests/elliott-v51/preview.check.cjs
```

Kiểm tra ở 1440, 1024, 768, 390 và 320 px. Mỗi lượt chạy có vùng lưu riêng, chặn yêu cầu HTTP. Phạm vi gồm dữ liệu mẫu, phép chiếu, nhãn giá, thước, phát lại, thời điểm biết, phản chứng, đăng ký ngưỡng, tải lại trang, tràn ngang và lỗi JavaScript. Đây là kiểm thử bản mẫu, không phải nghiệm thu 76 ca trên sản phẩm.
