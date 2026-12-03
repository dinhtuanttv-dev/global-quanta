# 04 · Cấu trúc Tuần và đa khung (WP4)

1. **Nguồn:** lịch sử dài khung Tuần của Gateway (`tf=W`, từ 2013; VNINDEX từ 2000). Chart chính vẫn giữ 750 nến; khung Tuần lấy từ API lịch sử dài, giống Elliott v4.
2. **Engine:** cùng engine Wyckoff Pro, ngưỡng theo ATR của khung Tuần. Hiệu chỉnh riêng trên phần trong mẫu của nhãn Tuần.
3. **Lồng khung:** cấu trúc Ngày được đặt **trong** pha Tuần đang chạy:

| Tuần | Ngày | Đọc |
|---|---|---|
| Phía mua (B/C/D/E) | Phía mua (C/D) | **Đồng thuận mua** |
| Phía mua (B) | Phía bán (C/D) | Xung đột: nhịp phân phối ngắn trong nền tuần. Ghi "điều chỉnh trong nền" |
| Phía bán (C/D/E) | Phía mua (C/D) | Xung đột: hồi trong xu hướng giảm tuần. Ghi "rủi ro cao" |
| Phía bán | Phía bán | **Đồng thuận bán** |
| Chưa rõ (A/B) | bất kỳ | "Tuần chưa xác định" |

4. **Ma trận chỉ để mô tả:** không cộng điểm, không làm tín hiệu cho tới khi WY-r1 có kết quả.
5. **Hiển thị:** thẻ Wyckoff có 2 dòng tiêu đề (Tuần, Ngày), mỗi dòng gồm pha, kiểu, ngày bắt đầu và mức vô hiệu. Ô đồng thuận hoặc xung đột nằm ở giữa.
6. **Khung Tháng:** ngoài phạm vi (người dùng chọn chỉ Ngày + Tuần).
