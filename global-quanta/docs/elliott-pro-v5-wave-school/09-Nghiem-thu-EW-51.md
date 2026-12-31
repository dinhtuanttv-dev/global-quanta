# EW-51 · Nghiệm thu T01–T76, lỗi đã sửa và kết quả ngoài mẫu

Ngày 31/12/2026. Nhãn của toàn bộ công cụ: **MÔ TẢ · chưa kiểm định**.

## 1. Kết luận ngắn

- 76/76 ca có phép kiểm tự động và đạt. "Đạt" nghĩa là phần mềm chạy đúng đặc tả, không nghĩa là dự báo đúng.
- **Ngoài mẫu: không thấy lợi thế.** Mức chiếu Fibonacci trúng gần bằng mức ngẫu nhiên cùng khoảng cách (mục 4). Giao diện ghi rõ điều này.

## 2. Bảng ca

A = `tests/elliott-v51/acceptance.test.ts` · R = `tests/elliott-v51/race.test.tsx` · G = `backend/test/elliottStudy.test.js`.

| Ca | Nơi kiểm | Kết quả |
|---|---|---|
| T01–T08, T10–T28, T30–T40 | A | Đạt |
| T09, T29, T60 | R (cỡ màn hình của T09: `browser.cjs`) | Đạt |
| T41–T58 | A | Đạt |
| T59 | G (không có giá thì không khoá được giả thuyết) | Đạt |
| T61–T64, T68, T70–T72, T74–T76 | A | Đạt |
| T65, T66, T67, T69, T73 | G | Đạt |

Bổ sung: `backend/test/elliottStudyHttp.test.js` đi hết đường HTTP → sổ → kho trên đĩa → khởi động lại. `tests/elliott-v51/browser.cjs` thao tác thật ở 1440 và 390 điểm ảnh, có chạm.

## 3. Lỗi của bản bàn giao và cách sửa

| Mức | Lỗi | Sửa |
|---|---|---|
| Cao | Neo là nến cuối chưa xác nhận vẫn được dùng để chiếu và khoá giả thuyết | `provisional` đi theo cây; phép đo và kênh từ chối neo tạm |
| Cao | "Hội tụ" chỉ là hai giá gần nhau, cùng hệ số, không có thời gian | Mô-đun `confluence.ts`: mỗi bậc một phép đo, đoạn tham chiếu rời nhau, giao cả giá lẫn thời gian |
| Cao | Khung tuần/tháng: giá trước lúc khoá trong kỳ đang chạy bị tính là vô hiệu | Chỉ dùng phiên đóng sau thời điểm khoá |
| Cao | Chia tách sau khi khoá gây báo vô hiệu giả hoặc dừng chấm | Quy đổi ngưỡng theo hệ số đều; không đều thì dừng và nêu lý do |
| Cao | Nguồn lịch sử lỗi một lần thì cờ "cũ" giữ mãi | Thử lại sau 60 giây, tải lại sau 15:30 |
| Trung bình | Sóng 2, 4 đang chạy đã phá mốc mà không báo | Quét tới nến mới nhất |
| Trung bình | Nêm kết thúc bị loại do áp luật xung lực; đường chéo sai vị trí lại được nhận | Luật con theo họ và vị trí |
| Trung bình | Sóng E của tam giác không chiếu được (có từ v5) | Xét luật tại thời điểm của D |
| Trung bình | v4 nêu mốc vô hiệu sai cho tam giác mở rộng và tam giác chạy | Không nêu mốc ở các chân mà mốc đó không áp dụng |
| Trung bình | Tuần nghỉ Tết bị tính là tuần thiếu | Đối chiếu lịch VNINDEX |
| Trung bình | Điện thoại không chọn được neo trên biểu đồ | Tính từ điểm chạm |
| Nhẹ | Mục tiêu đã chạm vẫn hiện như phía trước; sai số dấu phẩy động làm mất giao điểm đúng biên; trục giá âm; ô ngày mất năm; lời báo lỗi đọc ngược | Đã sửa |

## 4. Ngoài mẫu

Đăng ký, mã và số liệu thô: thư mục [evidence](evidence/PREREG.md). 31 mã (VN30 và VNINDEX), học 2016–2019, kiểm 2020–2024 chấm **một lần**. Không dùng dữ liệu từ 01/01/2025.

| Phép đo | n | Trúng | Ngẫu nhiên cùng khoảng cách | Chênh (KTC 95%) |
|---|---|---|---|---|
| Chiếu 1× tuyến tính, 120 phiên (chỉ tiêu chính) | 1.625 | 49,7% | 48,6% | +1,1 [−1,7; 4,1] |
| Chiếu 1× log | 1.666 | 49,6% | 48,1% | +1,5 [−1,2; 4,6] |
| Chiếu 1,618× tuyến tính | 2.105 | 38,7% | 37,5% | +1,2 [−1,9; 4,8] |
| Sóng 3, 1,618× | 718 | 24,2% | 24,2% | 0,0 [−3,6; 4,2] |
| Biên xa của kênh cuối, sóng 5 | 461 | 32,5% | 33,2% | −0,7 [−6,1; 4,4] |

- Log và tuyến tính không khác nhau. Đảo chiều tại mức Fibonacci không hơn tại mức lệch.
- Hội tụ: chỉ 3–7 ca chấm được mỗi cấu hình, **không kết luận**.
- Trong kênh so với ngoài kênh: +6,1 [1,0; 10,5]. Đây là một trong nhiều phép đo phụ, chưa hiệu chỉnh, nên không coi là bằng chứng.
- Chỉ khoảng 16% cơ hội giữ nguyên neo sau 20 phiên: cách đếm vẽ lại nhiều.

Giới hạn: danh sách mã hôm nay (thiên lệch sống sót), giá điều chỉnh hồi cứu. Phép kiểm chạy trên mã trước khi sửa neo tạm và luật con, và không chạy lại vì tập kiểm chỉ được chấm một lần. Sổ tiến cứu trên máy chủ là nơi tích luỹ bằng chứng cho bản hiện tại.

## 5. Chạy trên dữ liệu thật (trước 2025)

31 mã, ba mốc cuối 2018, 2021, 2024: 83 lượt, không lỗi chương trình. Dựng cây khoảng 21 ms, hội tụ dưới 15 ms.

- 36/83 cách đếm hạng 1 của v5 vi phạm ít nhất một luật khi xét chặt, thường là sóng 2 hoặc B mang dạng xung lực. Thẻ Nghiên cứu nêu lý do và không cho khoá. v5 không bị đổi.
- 0/83 lượt có vùng hội tụ với dung sai 0,5%. Ô này thường trống, đó là kết quả đúng.
