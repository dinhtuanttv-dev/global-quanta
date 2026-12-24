# 02 · Ý tưởng: từ ảnh mẫu, tài liệu dự án đến thiết kế v5

## 1. Ảnh mẫu cho thấy những nguyên tắc gì

Ảnh mẫu (5 ảnh màn hình một nền tảng phân tích Elliott cho tiền mã hoá) gợi ra 8 nguyên tắc tương tác. Ta chỉ lấy nguyên tắc, không lấy hình thức.

| # | Nguyên tắc | Thấy ở ảnh |
|---|---|---|
| N1 | **Danh sách cách đếm có vòng đời**: mỗi cách đếm có tên, bậc, khung, số lần đếm, ngày "giữ" gần nhất, trạng thái (đang chạy / đã xong / *stretched*), một cái được đánh dấu chính | ảnh 4: "Up A-B-C · Minor · from 5 Dec · 4 counts · kept 18 Dec · stretched", "Triangle Variation · Primary" |
| N2 | **Cây cấu trúc lồng**: một cách đếm mở ra thành các cấu trúc con theo bậc (WXY · Intermediate → ABC · Minute trong sóng X) | ảnh 4 "In Triangle Variation · 5" |
| N3 | **Lọc theo bậc và trạng thái**: chip "Intermediate (1) · Minor 1 · Minute (1) · Minuette (1)", "All / Developing / Finished" | ảnh 4 |
| N4 | **Sơ đồ "cách hoạt động"**: hình mẫu chuẩn của dạng sóng đang chọn, đánh dấu sóng hiện tại | ảnh 2, 4 |
| N5 | **Bộ chiếu sóng từng bước**: chọn sóng làm việc và bậc, chọn dạng (thẳng / xung lực / chéo), chọn mức kết thúc (0,618 × A, 0,382 × A, 1 × A…), "Thêm vào cách đếm", "Bỏ bước cuối", lưu nhiều phương án (1/2) | ảnh 2 |
| N6 | **Đường đứt nét đi trước vào tương lai** cho các sóng chiếu | ảnh 3, 5, 6 |
| N7 | **Đường vô hiệu cứng có chữ**: "Đáy này là mức vô hiệu kỹ thuật cứng" | ảnh 3 |
| N8 | **Ghim bằng con mắt**: bật/tắt hiển thị từng phương án; phương án ghim là cái đang theo dõi | ảnh 2, 4 |

## 2. Ý tưởng cho Elliott Pro v5

Bảng dưới gộp ảnh mẫu với tài liệu dự án và những gì dự án đã có. Cột "Kiểm chứng" trỏ tới [03_KIEM_CHUNG.md](03_KIEM_CHUNG.md).

| # | Ý tưởng | Vì sao | Kiểm chứng |
|---|---|---|---|
| Y-1 | **Thư viện cách đếm có vòng đời** (N1, N8). Cách đếm của engine và của người dùng cùng một danh sách. Ghim một cái để theo dõi; engine xếp hạng lại không làm đổi cái đã ghim, trừ khi nó bị vô hiệu thật. | Giải quyết Y2 và G5: người dùng thấy câu chuyện ổn định, lật chỉ là đổi thứ hạng | **ĐẠT có bằng chứng**: 96% cách đếm kế tiếp nằm trong bộ 3 hiện có (P3) |
| Y-2 | **Trạng thái "kéo giãn" định lượng**: một cách đếm chuyển sang *kéo giãn* khi sóng đang chạy vượt quá phân vị 90% của tỷ lệ cùng loại trong dữ liệu VN (giá hoặc thời gian). Cách đếm vẫn còn hiệu lực nhưng đã bất thường. | Ảnh mẫu có "stretched" nhưng không định nghĩa; ta định nghĩa bằng số liệu, không bằng cảm giác | Phân bố đo được ở P1; cần mẫu lớn hơn (EV0) |
| Y-3 | **Cây cấu trúc lồng** (N2, N3) dựng từ cùng cây v4.2 (`rows` và `labels`), có lọc bậc và trạng thái | Giải quyết Y1 | Không cần kiểm định (trình bày dữ liệu có sẵn) |
| Y-4 | **Sơ đồ mẫu hình kèm vị trí hiện tại** (N4): 13 mẫu hình của sách (tr. 14–33) vẽ bằng SVG, tô sóng đang chạy | Người dùng mới hiểu ngay "Primary ④ của Cycle V" là gì | Không cần kiểm định |
| Y-5 | **Bộ chiếu sóng có ràng buộc luật** (N5, N6). Chọn dạng sóng kế tiếp và mức. Bộ chiếu **từ chối** phương án vi phạm luật cứng (sóng 4 chồng sóng 1, sóng 3 ngắn nhất, sóng 2 vượt gốc sóng 1…), dùng chính bộ luật của engine. | Biến luật trong sách thành công cụ tương tác, tránh vẽ cách đếm sai luật | Kiểm bằng test đơn vị (mọi luật ở tr. 10–33) |
| Y-6 | **Dải chiếu đã hiệu chỉnh** thay cho mục tiêu một mức. Ô "Kết thúc ở" hiện dải 25–75% của tỷ lệ cùng loại (dữ liệu VN trước 2025), ghi "độ phủ đã kiểm" và sai số điển hình. Mức sách là tâm tham chiếu có số trang. | Mục tiêu một mức lệch khoảng 25–70% (sai số |ln| 0,26–0,52, tức thấp hơn 23–41% hoặc cao hơn 30–68%); dải phủ đúng 45–51% | **ĐẠT có bằng chứng** (tệp 06, §3.2) |
| Y-7 | **Đường vô hiệu cứng duy nhất** (N7) cho cách đếm đang ghim: chọn mức xa nhất mà nếu bị phá thì *toàn bộ* cách đếm sai, khác với vô hiệu của từng bậc | Giải quyết Y6 | Logic từ luật cứng; test đơn vị |
| Y-8 | **Trích sách tại chỗ**: mỗi luật hoặc tỷ lệ hiện "sách tr. 42" trỏ về thẻ tài liệu `60-Tai-lieu` (dd422e). Dùng lại bộ trích nguyên văn đã có của Hội đồng phương pháp (T-200), hiển thị tĩnh, không gọi AI. | Người dùng kiểm được nguồn; trung thực với nhãn MÔ TẢ | Kiểm khớp chuỗi với văn bản tài liệu |
| Y-10 | **Kiểm tra cấu trúc**: bảng luật cứng + ràng buộc định lượng kiểu Neely + cờ "không có sóng mở rộng" và "không luân phiên", mỗi cờ kèm tỷ lệ VN (38,8% / 29,9%). Chỉ cảnh báo, không đổi điểm engine | Engine thiếu đúng hai tiêu chí này | Mô tả (tệp 06, §3.3) |
| Y-11 | **Nhãn chuẩn gold-2** để chứng minh tăng độ đúng của cách đếm; kiểm định EW-r2 cho hai tiêu chí trên | gold-1 chỉ có 1 xung lực hoàn chỉnh | Cần anh duyệt (D7, D8) |
| Y-12 | **Vùng hợp lưu**: ≥ 2 dải từ các sóng khác nhau chồng nhau thì tô đậm (sách Forex Ch. 5) | Ý tưởng trong sách, chưa kiểm | PJ-r1 |
| Y-13 | **Mẫu hình giá trong sóng**: cờ, đáy đôi, vai đầu vai… từ bộ lọc có sẵn, ghi vị trí sóng | Ảnh mẫu "Chart Patterns and Elliott Waves" | Chỉ hiển thị |
| Y-9 | **Sổ chiếu sóng ghi tiến**: mỗi phương án chiếu được lưu (cả của engine lẫn người dùng) và chấm khi giá chạm mục tiêu hoặc vô hiệu. Kết quả nuôi kiểm định đặt trước PJ-r1. | Engine chỉ sinh **1** dự báo riêng biệt trong 2 năm (P3), quá ít để kiểm định; cần thêm phương án thay thế và phương án người dùng | Kiểm định PJ-r1 ở [05_LO_TRINH.md](05_LO_TRINH.md) |

### Ý tưởng từ rà soát Elliott Pro v3 beta (vòng 3, tệp [07](07_TICH_HOP_V3.md))

| # | Ý tưởng | Vì sao | Kiểm chứng |
|---|---|---|---|
| Y-14 | **Lớp kịch bản có kích hoạt cho mỗi cách đếm** (I-1, I-2): mang vòng đời `ew-scn-1.0` của v3 (chờ kích hoạt theo giá đóng cửa → MT1 / vô hiệu / hết hạn) sang cây v4.2 và bộ chiếu sóng | v4 và bản nháp v5 chưa có điểm kích hoạt; bỏ bước này thì lợi thế mất | **Có bằng chứng một phần**: trên cây v4.2, z = 3,79 so với chuẩn ngẫu nhiên; không kích hoạt thì z = 0,58. So với chuẩn giả chưa đạt (z = 1,10) → kiểm định SC-r1 |
| Y-15 | **Hai chuẩn so sánh bắt buộc** (I-3): ngẫu nhiên + giả cùng hình học | Chuẩn ngẫu nhiên một mình làm lợi thế v3 trông lớn hơn (z 5,38 so với 1,79) | Tệp 07 §4.1 |
| Y-16 | **Hai engine bổ sung nhau** (I-4): v4.2 cho bản đồ (lật 16,9 / 100 bước, phủ 98,9%); v3 cho kịch bản nhanh và khung trong ngày (1,7 ms, nhiều kịch bản kích hoạt hơn) | Không bên nào thay được bên kia | Tệp 07 §4.4 |

## 3. Không làm (và lý do)

- **Không đưa "đồng thuận v3 × v4.2" thành tín hiệu**: phần hơn chuẩn ngẫu nhiên chỉ chênh 0,7 điểm % (z ≈ 0,5), và phép tách đặt ra sau khi đã xem dữ liệu (tệp 07 §4.3).
- **Không lọc mẫu kịch bản theo kết quả kiểm ngược** (ví dụ chỉ giữ "xu hướng mới sau điều chỉnh"): đó là khớp dữ liệu.

- **Không có nút "kế hoạch giao dịch"** với hộp vào lệnh / cắt lỗ / chốt lời như ảnh 5. Dự án không đưa khuyến nghị giao dịch; dùng "Theo dõi" (cảnh báo Smart Note) đã có.
- **Không gọi AI để tự đếm hay chiếu sóng.** Engine là nguồn duy nhất; AI (Hội đồng) để sau, cờ tắt (D6).
- **Không dùng dữ liệu từ 2025 trở đi để tính dải.** Đó là giai đoạn khoá theo CLAUDE.md.
