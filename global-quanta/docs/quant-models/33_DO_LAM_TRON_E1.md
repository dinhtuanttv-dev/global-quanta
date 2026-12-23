# Ảnh hưởng của làm tròn xác suất E1 tới 0,1 điểm phần trăm (T-182, 22/12/2026)

**Chỉ mô tả. Không đổi luật, không chọn quy tắc.** Câu hỏi: trên Gateway, đối chứng E1 của RISK-r2 xếp theo xác suất sụt mạnh của r1 lấy từ `publicRow` (làm tròn 0,1 điểm phần trăm: `p → round(p·1000)/1000`), còn trên PC dùng `p` chính xác. Việc làm tròn làm tập E1 và kết luận Q3 / Q4 thay đổi bao nhiêu?

Cách đo: `node scripts/quant-e1-rounding.mjs <dataDir> <out.json>`, chỉ DEV (dữ liệu cắt tại 31/12/2024), cùng nhãn r2, cùng bảng mẫu; chỉ khác E1 chọn bằng `p` chính xác hay `p` đã làm tròn. Báo cáo thô: `r2-out/e1-rounding-dev.json`. DEV đã bị nhìn nhiều lần; số dưới đây là mô tả, không phải bằng chứng.

## Kết quả

| Chỉ tiêu | `p` chính xác | `p` làm tròn 0,1 điểm % |
|---|---|---|
| Ngày có E1 | 548 | 548 |
| Số mã E1 trung bình mỗi ngày (k) | 9,77 | 9,77 |
| Số ngày tập E1 khác nhau | | **38 / 548 (6,9 %)** |
| Độ giao Jaccard trung bình của tập E1 | | **0,971** |
| Tổng số mã bị hoán đổi | | 109 (khoảng 2,0 % trong ~5.350 lượt chọn) |
| Ngày có hoà cắt ngang biên top-k | 470 | 472 |
| Tỷ lệ sụt mạnh của nhóm E1 | 29,01 % | 29,13 % (+0,12 điểm) |
| Tỷ lệ của nhóm cảnh báo r2 trên cùng tập ngày | 35,16 % | 35,16 % |
| Hiệu r2 − E1, KTC 95 % (điểm tỷ lệ) | [0,21 ; 5,12] | [0,10 ; 5,06] |
| Q3 (không kém r1 quá 1,5 điểm) | đạt | đạt |
| Q4: sai số phát biểu r1 / r2 / tỷ số | 1,476 / 0,346 / 4,27 | 1,468 / 0,346 / 4,24 |

## Đọc kết quả

1. **Làm tròn gần như không thay đổi gì.** Tập E1 khác nhau ở 6,9 % số ngày, thường chỉ vài mã; tỷ lệ trúng của E1 lệch 0,12 điểm; không cổng nào đổi trạng thái; tỷ số Q4 từ 4,27 xuống 4,24.
2. **Hoà ở biên top-k đã có sẵn trước khi làm tròn** (470 / 548 ngày với `p` chính xác), vì hiệu chuẩn isotonic của r1 tạo ra các bậc xác suất bằng nhau. Làm tròn chỉ thêm 2 ngày hoà. Phần lớn "nhiễu" của việc chọn E1 là do hoà sẵn có và luật phá hoà theo mã tăng dần.
3. **Chiều của sai lệch:** làm tròn làm E1 *tốt hơn* một chút (29,13 % so với 29,01 %), tức làm Q3 hơi *khó* đạt hơn so với dùng `p` chính xác (cận dưới KTC 0,10 so với 0,21 điểm). Không có hướng nào có lợi cho r2.
4. Giới hạn: chỉ DEV, chỉ một cấu hình r1 (`D-LOGIT-1`), một lần đo. Chưa kiểm xem sai lệch có đổi theo giai đoạn hay không.

## Kết luận về luật

Không đổi gì. Ghi nhận: E1 trên Gateway dùng `p` đã làm tròn (đã nêu trong báo cáo T-179, điểm 27). Mức ảnh hưởng đo được nhỏ so với độ rộng của khoảng tin cậy. Nếu muốn loại bỏ hẳn, cách duy nhất là cho r1 xuất `p` chính xác vào sổ (thay đổi riêng của r1, ngoài phạm vi việc này).
