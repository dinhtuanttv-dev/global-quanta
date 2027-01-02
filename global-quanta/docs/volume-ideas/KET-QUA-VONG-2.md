# Siêu chỉ báo khối lượng: ba ý thêm (T-327, vòng 2)

Ngày 02/01/2027. Bước ý tưởng: chưa viết mã chỉ báo, chưa chạy kiểm định, không mở dữ liệu giá. Mọi ngưỡng là **giả định**.

Nguồn: các trang có nhắc khối lượng của 30 cuốn trong Phòng họp AI (bốn tác tử đọc), rồi hai tác tử, GPT và Antigravity đề xuất độc lập; GPT và Antigravity phản biện chéo (tác tử Claude không chấm chéo). Gần như không sách nào có thống kê.

## Ba ý được chọn

### K · Hộp chưa ngã ngũ (lệch công sức và kết quả)
- **Thấy:** khối lượng lớn mà giá đứng thì vẽ một hộp trên giá, mở tới khi giá đóng cửa ra ngoài hộp. Giá đi xa mà khối lượng cạn thì vẽ hộp viền đứt.
- **Đo:** cửa sổ 1–3 phiên; khối lượng trung bình z ≥ 1 và |ΔC| / (ATR × √số phiên) ≤ 0,5. Chiều ngược: z ≤ −0,5 và tỷ số ≥ 1,2. Chỉ mở khi biên cao–thấp cả cửa sổ cũng hẹp; hai mép cố định từ lúc mở; bỏ phiên khoá trần/sàn (cần ý A).
- **Gốc sách:** nguyên lý công sức và kết quả của Wyckoff; Tom Williams; Uneeb; Dickson & Knudsen.
- **Kiểm:** so với hộp cùng mã, cùng độ rộng và ATR nhưng khối lượng thường, trong 5–10 phiên sau.
- **Dễ đánh lừa:** tưởng là tích luỹ sắp nổ. MF-r1 đã đo "khối lượng tăng, giá đứng 20 phiên" và không thấy lợi thế mua sau phí. Hộp chỉ nói đang tranh chấp.

### L · Bóng khối lượng (thử lại mốc cũ)
- **Thấy:** giá quay lại đỉnh hoặc đáy cũ thì cột hôm nay có khung mờ bằng mức của lần đầu, kèm tỷ lệ phần trăm.
- **Đo:** mốc là đỉnh/đáy đã xác nhận; chỉ lần chạm đầu; so hai RVOL, mỗi lần dùng nền 60 phiên trước chính nó. Không gắn nhãn "đủ lực / thiếu lực".
- **Gốc sách:** Tim Ord (so khối lượng giữa hai lần), Tom Williams, Elder.
- **Kiểm:** tỷ lệ giữ mốc sau 5–10 phiên theo nhóm tỷ lệ; đối chứng là mốc giả (phiên khối lượng thường, cùng biên độ).
- **Dễ đánh lừa:** tin các ngưỡng 92% và 97% của sách; sách tự lệch nhau (3%, 8%, 10%).
- **Ghi chú:** ý này từng bị loại ở vòng 1 vì rối; nay chỉ một mốc và chỉ hiện khi chạm.

### M · Thủy triều (riêng mã hay cả sàn)
- **Thấy:** trên mỗi cột có vạch "mực triều", là mức khối lượng đáng có khi cả sàn sôi như hôm đó.
- **Đo:** tỷ lệ khối lượng mã / khối lượng sàn so trung vị 60 phiên trước.
- **Gốc sách:** bề rộng kiểu Lowry (ngày 90%) và chỉ số Arms. Bản chọn đã bỏ phần ngày 90%.
- **Giới hạn lớn:** kho giá ngày toàn thị trường chỉ khoảng 300 phiên từ 10/2025 (ghi trong `docs/dong-tien/mf-r1/KET_QUA.md`), gần hết thuộc giai đoạn khoá, nên **chưa kiểm được**. Chỉ làm dạng mô tả.
- **Bất đồng:** GPT muốn loại và thay bằng "qua cửa" (đo bằng nến phút phần khối lượng thật sự khớp bên ngoài mốc); Antigravity giữ M rút gọn. Chọn M vì nó thêm một trục thông tin khác; "qua cửa" chỉ có 30 phiên nến phút, có thể làm chi tiết của L sau này.

## Một chỉ báo, không phải sáu lớp rời
- **Cột khối lượng:** B tô phần vượt; A tách thoả thuận và đánh dấu khoá trần/sàn; E nhịp trong phiên; M một vạch mỏng.
- **Trên giá:** tối đa một hộp K đang mở và một mốc L gần giá nhất.
- **Một câu trạng thái,** ưu tiên: khoá trần/sàn (không đọc khối lượng), đang thử mốc, hộp chưa ngã ngũ, không có gì đáng chú ý.
- 390 px: chạm mới thấy số. Không cộng điểm, không phiếu mua bán.

Bản phác: [phac-vong-2-1440.png](phac-vong-2-1440.png), [phac-vong-2-390.png](phac-vong-2-390.png) (dữ liệu giả).

## Thứ tự đề xuất
B → K → L → E → A → M. Khác thứ tự vòng 1 (B, E, A) vì K và L chỉ cần dữ liệu biểu đồ và kiểm được trên giai đoạn trước 2025. K đầy đủ cần A để loại phiên khoá; trước đó phải ghi rõ trong chú giải.

## Điều chữ "siêu" không hứa được
Gộp nhiều lớp khối lượng không tự tạo lợi thế mua bán. Trong sáu ý, chỉ B có một số đo, và mới ở giai đoạn phát triển. PA-VOL-r1, MF-r1, WY-r1 không đạt.

## Chưa làm
- Chưa đọc toàn văn sách, chỉ các trang nhắc khối lượng; số trang chưa kiểm tay.
- Không dùng 467 thẻ đã duyệt, chỉ dùng trang gốc.
- Chưa thử bản phác với người dùng.
