# EW-54 — mốc vô hiệu theo từng bậc (31/12/2026)

Công tắc `FEATURE_ELLIOTT_LEVELS` (cần `FEATURE_ELLIOTT_V52`), mặc định tắt. Nhãn: MÔ TẢ · chưa kiểm định.

## Vì sao

v5.2 chỉ nêu mức làm sai cả cách đếm lớn. Mức đó cách giá trung vị 39%, nên ít giúp theo dõi. Các bậc nhỏ hơn trên đường đang chạy cũng có mức riêng; mức của bậc nhỏ nhất cách giá trung vị 6,3%.

## Đã đo

**Khớp mức tác giả nêu** (lệch ≤ 5%, quy tắc cố định, 36 ca đã dùng trước đây: 13 dev và 23 bộ cũ):

| Quy tắc | Số ca |
|---|---|
| Mức của gốc | 3/36 |
| Mức của bậc thứ hai | 8/36 |
| Mức của bậc nhỏ nhất | 11/36 |
| Mức gần giá nhất | 12/36 |
| Cực trị 60 phiên (biết trước chiều tác giả đang nói) | 25/36 |

**Giá VN trước 2020** (1.042 lần đếm có bậc nhỏ, mốc mỗi 20 phiên từ 2013):

- Trong 20 phiên, mức bậc nhỏ bị phá ở 33% số lần; mức đối xứng cùng khoảng cách ở phía kia bị chạm 41%.
- Khi mức bậc nhỏ bị phá trong 20 phiên, cách đếm lớn còn đứng đầu ở cuối kỳ 71%; khi không bị phá 81%. Chênh −10 điểm % (−16 đến −4). Với mức đối xứng: −3 (−8 đến +1).
- Hai chênh lệch này chưa được so trực tiếp với nhau. Phá mức và đổi cách đếm xảy ra trong cùng 20 phiên, nên đây là **dấu hiệu đi kèm, không phải dự báo**.

## Hiện thế nào

- **Bản đồ:** bảng ngắn dưới dòng "Vô hiệu cứng của cả cách đếm": bậc và sóng đang chạy, câu luật, mức, cách giá, còn nguyên hay đã phá. Flat mở rộng và tam giác chạy được phép xuyên mức ngay trong cấu trúc; trường hợp đó ghi "đã xuyên, mẫu cho phép". Hai bậc chung một mức thì gộp dòng.
- **Nghiên cứu:** thêm một dòng "Mốc bậc nhỏ" cạnh "Mốc làm sai cách đếm".
- Phá mức bậc nào thì đếm lại bậc đó. Không đổi cách đếm, thứ hạng hay cảnh báo.
- Không phải mức dừng lỗ.
