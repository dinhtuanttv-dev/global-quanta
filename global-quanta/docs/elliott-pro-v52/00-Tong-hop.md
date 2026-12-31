# EW-52 · Vì sao Elliott Pro v5.1 đếm sai, và bộ đếm v5.2

31/12/2026. Trạng thái: PR nháp, công tắc `FEATURE_ELLIOTT_V52` mặc định tắt. Nhãn giữ nguyên **MÔ TẢ · chưa kiểm định**.

## Kết luận

1. v5.1 sai vì **bộ đếm** bên dưới, không phải vì công cụ đo. Trên 84 lượt (31 mã, dữ liệu trước 2025), cách đếm hạng 1 có ít nhất một nút phạm luật ở **95%** lượt. v5.1 báo lỗi nhưng không đếm lại.
2. Bộ v5.2 đưa các luật "luôn / không bao giờ" của bài học vào chính bước tìm kiếm: **0%** lượt phạm luật, giữ nguyên cách đếm sau 20 phiên tăng từ 65% lên 80%.
3. **Chưa có lợi thế dự báo.** Đúng luật hơn và ổn định hơn không có nghĩa là dự báo đúng hơn. Bộ v5.2 vẫn tìm được cách đếm hợp luật trên mọi chuỗi giá xáo ngẫu nhiên.

## Nguyên nhân (đã mở mã kiểm; chi tiết ở tệp 01)

| Nguyên nhân | v5.0/v5.1 | v5.2 |
|---|---|---|
| Sóng con sai loại | trừ 0,4 điểm | loại cả sóng cha; quá ngắn để đếm thì ghi "chưa biết" và trừ điểm |
| Chốt một lời giải quá sớm | giữ một cách chia, cha chọn trước con | quy hoạch động theo (đoạn, dạng, vị trí): đúng nghiệm tốt nhất của ngữ pháp |
| Đường chéo | nhận ở mọi vị trí | LD chỉ ở 1 / A, ED chỉ ở 5 / C, không làm gốc |
| Điểm theo số chân | lợi cho mẫu 5 chân | điểm trung bình |
| Zigzag | tăng cần nhiều hơn giảm (ngưỡng theo giá đóng cửa) | đối xứng theo tỷ lệ |
| Tỷ lệ hướng dẫn | giá thường | log, như cả hai tác giả |
| Điểm cuối sóng | khoá ở cực trị | được khác cực trị nếu có cấu trúc giải thích (bài 20) |
| Lịch sử | neo trong 1.000 nến cuối | toàn bộ chuỗi |
| Xếp hạng | không kiểm cấu trúc | mọi nút phải qua bộ kiểm v5.1; không có thì nói "chưa có cách đếm hợp lệ" |
| Phương án | tối đa 2, trung bình 1,9 | tối đa 3, phải khác nhau về điều đang nói |
| Hội tụ (bài 21) | đòi giao cả thời gian, 0% lượt có vùng | hai phép đo độc lập cùng mức giá (lệch ≤ 1,5%) = kế hoạch; 38% lượt có |

## Tỷ trọng nguyên nhân trong bộ cũ (tác tử đo, 83 chuỗi, chỉ tính lỗi ở nút gốc: 36/83)

- **Cha chốt trước, họ con là điểm mềm, không kiểm lại:** ép cứng họ con giảm 36 → 11 lỗi. Trong 40 cặp cha con sai ở gốc, 31 cặp có sẵn lời giải đúng họ trong cùng đoạn. Đây là nguyên nhân chính.
- **Vị trí nêm:** 36 → 30.
- **Hai lỗ hổng ở cấu trúc dở dang** (sóng 3 chưa vượt sóng 1; tam giác không kiểm B): 36 → 32.
- **"Chữ ký" năm sóng dùng để đoán họ con:** 60% trường hợp thật ra là điều chỉnh, nên tăng trọng số còn tệ hơn (42 lỗi).
- **Vẽ lại sau 5 phiên:** 66% do quy hoạch động lật lời giải, 26% do điểm xoay cuối chưa xác nhận bị gán là đã xong. Đổi ngưỡng và trượt cửa sổ chỉ khoảng 5%. Giả thuyết ban đầu của Claude và hai cố vấn, coi cửa sổ trượt là nguyên nhân lớn, **không đúng**.
- **Bộ cũ văng lỗi với SHB** khi một tuần vừa là đỉnh vừa là đáy (`v4/jointParse.ts:51`): 35/37 mốc từ 09/2016 đến 05/2017 trả bản đồ trống. v5.2: 0/37. Sổ v5 trên Gateway vẫn có lỗi này.

Tác tử đề xuất sửa nhỏ trên bộ cũ và cảnh báo bản nhiều lời giải của họ chậm (tới 226 giây trên một chuỗi ngẫu nhiên), W-X-Y thành thùng chứa. Claude chọn viết bộ mới vì sửa nhỏ không chữa được zigzag lệch, mốc khoá ở cực trị và lịch sử bị cắt. Các cảnh báo đã kiểm: chậm nhất 308 ms, kể cả chuỗi ngẫu nhiên; W-X-Y ở hạng 1 là 9/84; sóng con đã xong đều đếm được ở 84/84 lượt, nên "sạch luật" không rỗng.

## Số đo

**Dữ liệu VN trước 2025, 31 mã × 3 mốc, 84 lượt** (mốc 2021 và 2024 thuộc giai đoạn đã chấm một lần, nên chỉ để chẩn đoán)

| | Bộ cũ | v5.2 |
|---|---|---|
| Hạng 1 có nút phạm luật | 95% | 0% |
| Sau 20 phiên: giữ gốc và sóng đang chạy | 65% | 80% |
| Sau 20 phiên: giữ điểm gốc | 92% | 85% |
| Cách đếm cũ còn trong ba phương án | 66% | 90% |
| Có "kế hoạch" (hai phép đo) | 1% | 38% |
| Giá đã qua mọi mức chiếu ở ít nhất một bậc, nên đếm lại | 6% | 35% |
| Chuỗi xáo ngẫu nhiên vẫn ra cách đếm | 100% | 100% |

Thời gian dựng mỗi mã: trung vị 147 ms, lớn nhất 308 ms (máy phát triển; bộ cũ khoảng 16 ms theo ghi chú trong mã).

**Bộ chuẩn: 34 biểu đồ của @TheMacroWhale** (chỉ số chốt trước khi chạy bộ cũ; 2.500 phiên cuối; mỗi ca là 3 điểm %)

| | Bộ cũ | v5.2 | Mốc |
|---|---|---|---|
| Hướng, hạng 1 | 62% | 62% | luôn tăng 59% |
| Hướng, một trong các phương án | 65% | 82% | |
| Họ sóng, hạng 1 | 62% | **50%** | luôn vận động 65% |
| Họ sóng, một trong các phương án | 76% | 85% | |
| Số sóng đang chạy, hạng 1 | 15% | 15% | |
| Trùng điểm xoay, hạng 1 | 56% | 64% | zigzag cùng số điểm 70% / 77% |
| Nhãn đúng tại điểm trùng | 44% | 51% | xáo nhãn 21% / 25% |

"Một trong các phương án" không so công bằng: v5.2 đưa 3 phương án, bộ cũ 1,9. Họ sóng ở hạng 1 **kém hơn** bộ cũ và kém mốc tầm thường.

**Dự báo, 2014–2019, 31 mã, 348 lượt** (hướng sóng đang chạy của gốc, khoảng tin cậy 95% theo cụm tháng)

| | Bộ cũ | v5.2 |
|---|---|---|
| Đúng hướng sau 20 phiên | 52,8% [46,0; 58,7] | 57,5% [51,6; 62,6] |
| So với "luôn đoán tăng" | −10,0 điểm [−20,4; 0,0] | −8,0 điểm [−15,4; 1,4] |
| Đúng hướng sau 60 phiên | 53,9% | 57,2% |
| So với "luôn đoán tăng", 60 phiên | −4,1 điểm | −2,9 điểm |

115 kế hoạch có mức trong ±30%: 46% chạm trong 60 phiên, mức đối xứng ngược chiều 36%. Chênh lệch này lẫn với xu hướng tăng của giai đoạn và của các mã còn niêm yết, nên không tính là lợi thế.

**Chính tác giả:** 58 bài có đủ mức sai và đích (đã bỏ trùng 30 ngày), 2 trúng, 33 sai, 23 chưa xong. Tự nhận sai 42 lần trên 28 mã. Khớp tác giả hơn vì vậy không phải mục tiêu cuối.

## Những gì đã thử khi chốt cấu hình

- Số điểm bên trong 12 → 8 (vì tốc độ). Độ sâu 4 → 5: đã xem bộ chuẩn trước khi chọn, nên con số trùng điểm xoay nghiêng tốt.
- Ưu tiên "tìm năm sóng trước" 0,03 (bài 2): cũng thêm sau khi xem bộ chuẩn.
- Không chỉnh tham số nào theo lợi nhuận. Muốn kết luận về bộ chuẩn cần chấm lại trên các bài chưa dùng.

## Giới hạn

- Sổ v5 trên Gateway và kho theo dõi vẫn dùng bộ cũ. Công tắc chỉ đổi Bản đồ và Nghiên cứu trên giao diện.
- Dải tỷ lệ VN (`bandsV1`) học từ bộ cũ, chưa học lại.
- Mức vô hiệu của gốc thường rất xa giá (trung vị lệch 70% so với mức tác giả dùng). Mức gần nằm ở các bậc nhỏ hơn, xem trong thẻ Nghiên cứu.
- Cách đếm đã ghim ở bộ cũ vẫn hiện, để không mất dữ liệu người dùng.
- Chưa có khung tháng thật, chưa có W-X-Y-X-Z, chưa có trạng thái "sóng 2/4 đã xong, chờ xác nhận".
- Bài 24 chưa phát hành lúc làm. Video chỉ có nhạc nền, theo phân tích phổ và nhận dạng tiếng nói.
