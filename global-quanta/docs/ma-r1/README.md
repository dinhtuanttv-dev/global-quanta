# MA-r1: đường trung bình nào đáng dùng cho cổ phiếu Việt Nam (T-240)

Trạng thái 2026-12-26: tiêu chí đã duyệt (`backend/src/market/structure/MA-r1-prereg.md`). **MA-r1 dừng ở kiểm ghép cặp: cả 4 vùng
CHƯA KẾT LUẬN** (xem mục "Kết quả" trong prereg). Chưa tính lợi suất nào; chưa có đường nào được chứng minh. Cách làm: 5 tác tử ý tưởng độc lập, 2 tác tử phản biện (thống kê, giao dịch), tất cả chỉ đọc.

## Đánh giá thẳng
Đường MA đơn lẻ **khó tạo lợi thế**: các kiểu "về MA rồi mua" đã kiểm trong dự án đều không đạt. Giá trị khả dĩ nằm ở cách thoát
lệnh, ở việc lọc lần chạm xấu, và ở việc nói đúng rằng đường MA chỉ mô tả xu hướng. Chưa ý nào dưới đây đã được chứng minh làm tăng
lợi suất hay xác suất.

## Ý giữ lại (xếp hạng)

| # | Ý | Cơ chế | Làm ở đâu | Cách bác bỏ | Mẫu DEV | Khớp quá mức | Công |
|---|---|---|---|---|---|---|---|
| 1 | "MA giả": chạm đường có hơn cùng nhịp giá mà không có đường không | Đường chỉ có tác dụng nếu nhiều người đặt lệnh theo nó | MA-r1, phép chính | Δ ≤ 0 hoặc không qua Holm | đã đếm: 11.657 trên 4 vùng | Thấp | Vừa |
| 2 | Dùng MA để thoát, so dừng 2 ATR và dừng theo thời gian trên cùng điểm vào | MA nới theo xu hướng, giữ được đuôi lãi | Đăng ký riêng, sau MA-r1 | Lợi suất ròng và đuôi lỗ không hơn | ước tính: hàng chục nghìn lệnh | Vừa | Cao |
| 3 | Chạm khi khối lượng cạn so với lớn | Cạn = thiếu người bán | Phép phụ của MA-r1 | Cạn − lớn ≤ 0 | ước tính: khoảng 1/3 mỗi vùng cho mỗi nhóm | Vừa | Thấp |
| 4 | Mua ngay theo đà hay đặt chờ về MA (lệnh không khớp tính là tiền mặt) | Đà tiếp diễn; chờ hồi dễ chọn đúng mã yếu | Đăng ký riêng | Mua ngay không hơn chờ, và không hơn mua giữ | ước tính: vài nghìn | Vừa | Cao |
| 5 | Báo cáo dạng ba kết cục: bật / thủng / hết hạn, kèm đối chứng | Trung thực hơn một "tỷ lệ thắng" | Định dạng số phụ của MA-r1 | (không phải tín hiệu) | như ý 1 | Thấp | Thấp |

Dữ liệu cho cả 5 ý là OHLCV ngày đang có.

## Ý loại (hoặc hoãn) và lý do
- **MA riêng theo mã hoặc nhóm, co về trung bình chung:** chưa cần khi không hiện đường riêng từng mã; dễ ra "đường đẹp" do ngẫu nhiên.
- **Lát theo ngành/biến động để tìm đường:** cắt lát sau khi nhìn, quá nhiều phép thử; chỉ báo cáo mô tả.
- **Theo độ rộng thị trường:** ít đợt độc lập, chủ yếu là chọn thời điểm thị trường; chỉ báo cáo tách pha.
- **Lệnh giới hạn tại MA:** không biết thứ tự giá trong nến, chọn lọc ngược; gộp vào ý 4.
- **Thủng giả rồi lấy lại:** nhiều tham số, gần mẫu spring đã có; chỉ mô tả.
- **Hợp lưu MA ngày + tuần/pivot/AVWAP:** tổ hợp bùng nổ, mẫu co lại, hướng tương tự (MTF v3 H2) đã âm.
- **Mô hình rủi ro cạnh tranh:** chưa có hiệu ứng thì chưa dựng mô hình; meta-labeling trước đó AUC 0,51.
- **Đường của mã khác co giãn làm đối chứng:** phụ thuộc mốc co giãn.

## Hai chỗ các tác tử bất đồng và cách chọn
- **Định nghĩa phản ứng:** rào tính từ đường (khớp lệnh giới hạn trong nến) hay mua mở cửa t+1. Chọn **mở cửa t+1**: không phải đoán
  thứ tự giá trong nến và đúng việc người dùng làm được. Đổi lại, phần bật lên ngay trong phiên chạm không được tính.
- **Đối chứng:** mức giá không phải MA trên cùng mã, đường lạ/đường dịch, hay mã khác cùng ngày. Chọn **mã khác cùng ngày**, ghép cả
  độ sâu trong phiên: khử được ảnh hưởng ngày thị trường và không nhìn tương lai. Đường dịch chỉ làm độ nhạy.

## Chưa kiểm
- Giá điều chỉnh của bộ `px` theo hệ số nhân hay cộng trừ.
- Lỗi trần/sàn HOSE 2013–2015 và số 457 mã huỷ niêm yết là do tác tử đo, phiên chính chưa tự kiểm.
- Tỷ lệ ghép được đối chứng; sức phát hiện mới là ước tính theo giả định.
