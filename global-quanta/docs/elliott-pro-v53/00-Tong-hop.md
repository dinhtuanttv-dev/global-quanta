# Elliott Pro v5.3 (EW-53): Fibonacci và kênh có làm cách đếm đáng tin hơn không?

31/12/2026. Nhãn giữ nguyên: **MÔ TẢ · chưa kiểm định**. Công tắc `FEATURE_ELLIOTT_V53` (cần `FEATURE_ELLIOTT_V52`), mặc định tắt.

## Kết luận

Chưa có bằng chứng. Trên giá VN trước 2020, giá xáo trộn khớp Fibonacci và kênh gần như giá thật. Cách đếm khớp nhiều cũng không bền hơn. Vì vậy hai công cụ này chỉ để đọc, không cộng vào thứ hạng.

## Nguồn dạy gì

| Nguồn | Thang Fibonacci | Dùng để |
|---|---|---|
| TheMacroWhale | Log (4/4 mức tính lại khớp; một ví dụ giảng dùng giá thường) | Xếp hạng, đặt mục tiêu |
| Elliottwave Forecast | Giá thường (4/4 bài tính lại khớp) | Vùng quan sát, mục tiêu |
| Channel Investor | Không nhất quán | Vị trí, dừng lỗ, phân xử hai nhánh |

- Trong các bài đã xem, không ai loại một cách đếm chỉ vì trượt Fibonacci hoặc kênh. Loại bằng mức giá cấu trúc.
- Không ai công bố dung sai.
- Elliottwave Forecast cho W và Y là W-X-Y nhỏ hơn một bậc, và giới hạn Y ở 161,8% W.

## Đo trên giá VN trước 2020

30 mã, 39.056 nến, 420 bản xáo khối 20 phiên. Định nghĩa chốt trước khi chạy.

| Phép đo | Giá thật | Giá xáo |
|---|---|---|
| Tỷ lệ sóng rơi sát mức Fibonacci (độ nhô cục bộ) | 25,9% | 25,8% |
| Sóng 5 kết thúc sát kênh 2-4 | 7,2% | 6,9% |
| C kết thúc sát kênh 0-B | 14,2% | 15,0% |

Đảo chiều tại nơi có cả Fibonacci lẫn kênh, so với nơi không có gì: +0,5 điểm % (−2,7 đến +4,0). Có một đường Fibonacci: +2,2, nhưng mức giả dược cũng +1,4, chênh lệch chưa rõ.

**Trong bộ đếm** (68 lần đếm mỗi biến thể, "giữ ý" = cùng cách đếm sau 20 phiên, "thật > xáo" = 50% là không phân biệt được):

| Biến thể | Giữ ý | Thật > xáo | W-X-Y trong top 3, thật / xáo |
|---|---|---|---|
| v5.2 | 72% | 50% | 40 / 44% |
| Trần Y | 75% | 52% | 38 / 38% |
| Trần Y + W-X-Y lồng một tầng | 69% | 52% | 49 / 49% |
| Bỏ điểm Fibonacci | 71% | 52% | 44 / 46% |
| Thêm kênh | 72% | 50% | 37 / 42% |
| Thêm kênh giả (đảo thời lượng) | 71% | 50% | 40 / 43% |

**Độ bền** (352 lần đếm, so nhóm khớp nhiều với nhóm khớp ít, giữ cách đếm sau 60 phiên): Fibonacci −12 (−21 đến −4), kênh −10 (−20 đến −1). Điểm hơn cách đếm kế tiếp cũng không phải dấu hiệu bền: −19 (−28 đến −10). Chưa rõ nguyên nhân. Vì vậy không làm nhãn "dẫn trước / ngang nhau" từ khoảng cách điểm.

## Bộ chuẩn kín

40 biểu đồ của TheMacroWhale, chấm một lần sau khi khoá ([01](01-Khoa-truoc-khi-cham.md)). Lần gọi đầu dừng vì bộ cũ v4.2 vỡ khi tính mốc phụ. Đã chặn lỗi phụ đó, không đổi tiêu chí, và lần đó không in ra điểm nào. 37 ca đếm được, 3 ca thiếu nến. Bộ cũ vỡ thêm ở 2 ca và không ra cách đếm ở 1 ca, còn 34 ca.

| Hạng 1 khớp tác giả | Bộ cũ (34) | v5.2 (37) | v5.3 (37) |
|---|---|---|---|
| Hướng của gốc | 50% | 57% | 57% |
| Họ sóng của gốc | 59% | 62% | 59% |
| Trùng điểm xoay | 55% | 70% | 74% |
| Nhãn đúng tại điểm trùng | 40% | 50% | 47% |

- Trần Y chỉ đổi cách đếm hạng 1 ở 4/37 ca. Theo quy tắc đã khoá thì giữ, nhưng **không gọi là cải thiện**.
- Mốc đơn giản "luôn tăng" đạt 57% hướng. Zigzag cùng số điểm trùng 82–84% điểm xoay, cao hơn bộ đếm.
- Mức vô hiệu của gốc nằm trong 5% so với tác giả ở 12% (v5.2) và 16% (v5.3) số ca; cực trị 60 phiên đạt 72%. Mức khớp nhất trong mọi bậc đạt 56–60%, nhưng đó là chọn sau khi đã biết đáp án. Với quy tắc cố định "bậc nhỏ nhất", trên 36 ca khác (13 ca dev, 23 ca bộ cũ) chỉ 11 ca đạt, so với 3 ca của gốc.
- Khớp tác giả không có nghĩa là đúng thị trường.

## Có gì trong v5.3

1. Sóng Y không quá 161,8% W (thang log của dự án; tác giả đo giá thường).
2. Một dòng gấp trong khối "Kế hoạch hay giả thuyết": số điểm chốt đạt, không đạt, trái nhau. Mỗi điểm một dòng, vì khi đã biết tỷ lệ các sóng thì kênh chỉ thêm thông tin thời gian.
3. Kênh trong thẻ Nghiên cứu dựng trên log, cùng thang với bộ đếm. Với sóng dài, vị trí kênh đổi nhiều: VNINDEX khung tháng, 31/12/2026, từ 99,4% (giá thường) thành −3,8% (log), tức từ trong kênh thành ngoài kênh.

Không làm: cộng điểm hợp lưu, W-X-Y lồng nhau, kênh cho nêm và tam giác.

## Việc nên làm tiếp

1. Hiện mức vô hiệu của bậc nhỏ đang chạy cạnh mức của gốc. Đây là chỗ lệch tác giả lớn nhất.
2. Đăng ký trước hai giả thuyết còn gợi ý: vùng hồi trùng từ hai bậc sóng, và giá đóng cửa vượt kênh 0-2.

## Giới hạn

- 30 mã lớn còn niêm yết: có thiên lệch sống sót.
- Bộ chuẩn chỉ có một tác giả, khoảng 6 tháng, nhãn do mô hình đọc từ ảnh.
- Kiểm tra độ bền dùng chung mã giữa các mốc; khoảng tin cậy lấy lại mẫu theo tháng.
