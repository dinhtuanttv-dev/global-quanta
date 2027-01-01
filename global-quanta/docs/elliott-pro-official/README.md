# Elliott Pro — bản chính thức v5.3 (EW-55)

Trạng thái: sau cờ `FEATURE_ELLIOTT_OFFICIAL` (mặc định tắt; cần PanelV2, Bản đồ, V52, V53 đang bật). Nhãn giữ nguyên: **MÔ TẢ · chưa kiểm định**.

Quy chuẩn ký hiệu, màu, kênh và ghim: [EW-56.md](EW-56.md).
Cách đếm của tôi (W-X-Y, tam giác, bậc, kéo điểm): [EW-57.md](EW-57.md).
Cách đếm của tôi, nhiều bậc và ẩn/hiện sóng: [EW-58.md](EW-58.md).

## Kết luận

- Bản chính thức hơn hẳn bộ cũ (v4.2) so với cách đếm của tác giả.
- So với v5.2 và v5.3 trước đó: chưa khác biệt rõ ở cách đếm hạng 1; **kém hơn v5.2** ở tiêu chí "một trong ba cách đếm đúng số sóng".
- Cái được chắc chắn là tính nhất quán: một kết quả cho mọi nơi, không tự mâu thuẫn, không đổi theo đơn vị giá, bền hơn giữa các phiên.
- Không có bằng chứng dự báo được giá.

## Bộ chuẩn kín (45 biểu đồ, elliottwave-forecast.com, chấm một lần 01/01/2027)

Cấu hình khoá trước: [KHOA-CAU-HINH.txt](KHOA-CAU-HINH.txt). Hiệu số kèm khoảng tin cậy 95% (bootstrap ghép cặp theo biểu đồ, 5.000 lần).

| Cách đếm hạng 1 | Bộ cũ | v5.2 | v5.3 | Chính thức | so bộ cũ | so v5.2 | so v5.3 |
|---|---|---|---|---|---|---|---|
| Đúng hướng sóng đang chạy | 44% | 49% | 56% | 60% | +16 [−7; 36] | +11 [0; 24] | +4 [−9; 18] |
| Đúng số sóng đang chạy | 16% | 33% | 38% | 40% | **+24 [7; 42]** | +7 [−4; 18] | +2 [−7; 13] |
| Trùng điểm xoay | 57% | 70% | 72% | 69% | **+12 [1; 23]** | −1 [−8; 6] | −3 [−9; 3] |
| Đúng nhãn tại điểm trùng | 55% | 54% | 55% | 59% | +3 [−5; 11] | +5 [0; 10] | +4 [−1; 9] |
| Một trong ba cách đúng số sóng | 22% | 67% | 62% | 53% | **+31 [11; 51]** | **−13 [−24; −2]** | −9 [−20; 2] |

Mốc đơn giản: hướng của 60 phiên gần nhất đúng 73%; zigzag cùng số điểm trùng 85% điểm xoay. Bộ đếm chưa hơn hai mốc này.

Giới hạn: một nguồn, thiên về cổ phiếu Mỹ đang tăng; sai số người đọc nhãn chưa đo được (chưa có người đọc lại độc lập). Bộ này đã mở, không được dùng để chọn cấu hình nữa.

## Đo trên 31 mã Việt Nam trước 2020 (320 mốc)

| | v5.3 | Chính thức |
|---|---|---|
| Giữ cách đếm chính sau 20 / 60 phiên | 73,1% / 66,6% | 79,4% / 69,7% |
| Mức sai của cả cách đếm bị phá trong 60 phiên | 11,9% | 8,4% |
| Danh sách đổi khi nhân giá với 1.000 | 12/79 | 0/79 |
| Cách đếm nằm sai phía mốc của chính nó | 33 | 0 |
| Phạm luật cứng | 0 | 0 |
| Thời gian trung vị / p99 (chạy 4 tiến trình) | 82 / 173 ms | 110 / 209 ms |

Phần tăng độ bền là cơ học: giá xáo trộn cũng tăng tương đương, nên không gọi là "đọc thị trường tốt hơn".

## Đã nhận

| Phát hiện | Nguồn | Xử lý |
|---|---|---|
| Lịch sử dài tính bằng nghìn đồng, biểu đồ bằng đồng: khoảng cách "−99,9%", cảnh báo đặt sai mức | Claude, tác tử QA | Sửa không cờ (PR #887) |
| Trần sóng B mỗi nơi một số; cách đếm hợp luật nhưng nằm ngoài mốc của chính nó | GPT, QA | `v52/official.ts` dùng chung cho bộ đếm, mốc sai, bảng mốc, phép chiếu |
| Hình đúng vạch luật (B hồi đúng 90,0%) đạt hay không tùy sai số số thực | Claude (test đơn vị) | Quy giá về một thang; chỉ nhận hình vẫn đạt khi xê dịch một phần tỉ |
| Danh sách dừng sớm vì xung lực được xếp trước; nêm và tam giác không thể hoàn tất vẫn được giữ; luân phiên chọn từng con riêng | GPT | Sửa trong `v52/parser.ts`, `v52/map.ts` |
| Số phương án bùng nổ ở chuỗi răng cưa (816.457) | GPT, Antigravity | Còn 11.175 |
| Giữ 12 điểm xoay ở cấu trúc đang chạy (T6b) | Tác tử độ chính xác | Nhận theo tiêu chí chốt trước trên nến trước 2020 |
| Lớp biểu đồ ghi nhãn cho cả sóng đang chạy, trông như đã xong | Claude (kiểm trình duyệt) | Chỉ ghi nhãn sóng đã xong |
| Thẻ, lớp biểu đồ, Bản tin, cảnh báo đọc bộ đếm khác nhau | Tác tử hợp nhất | `officialCount` → một `V4Model` cho mọi nơi |

## Đã bác hoặc để lại

| Ý | Lý do |
|---|---|
| Zigzag theo ATR, thêm gốc gần, đồng thuận nhiều ngưỡng | Kém bền hơn trên nến trước 2020; giả dược còn tốt hơn |
| Giữ cách đếm hôm trước khi điểm sát nhau | Bền hơn nhưng 19% số bước hiện cách đếm không còn đứng đầu; cần Gateway giữ trạng thái |
| Khử trùng theo cả điểm bắt đầu (T4+T5) | Không đổi hạng 1. Có thể là hướng sửa cho phần kém v5.2 ở ba cách đếm, nhưng cần bộ chuẩn mới để chấm |
| Đổi điểm số vì 60% hạng 1 là "sóng 3 đang chạy" | Nghi có thiên vị (giá xáo 54%), chưa có thước đo hợp lệ |
| Rút gọn điểm xoay có thể bỏ lời giải tốt nhất (L10) | Đúng: đây là tìm kiếm gần đúng |
| Thay bộ đếm trong MTF3, hội đồng AI và bốn sổ của Gateway | Thay tại chỗ làm hỏng chuỗi thống kê đang chạy; cần sổ và phiên bản mới |

Báo cáo gốc: [T-317 GPT](../elliott-pro-v53/T-317-gpt.md), [T-318 Antigravity](T-318-antigravity.md).

## Phạm vi khi bật cờ

Đổi: các thẻ của Elliott Pro, lớp "Elliott theo bậc", dòng Elliott của Bản tin, cảnh báo mốc sai mới, preset Elliott (không bật thêm lớp v3). Bản v3 vẫn mở được bằng nút chọn, ghi rõ "Bản cũ".

Không đổi: MTF, hội đồng AI, bộ lọc, các sổ Gateway, cảnh báo đã lưu. Cảnh báo Elliott v4 của cổ phiếu lưu trước PR #887 có thể nằm ở mức nhỏ hơn 1.000 lần: người dùng nên xoá và đặt lại.
