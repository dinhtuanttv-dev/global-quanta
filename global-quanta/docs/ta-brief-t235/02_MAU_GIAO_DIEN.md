# T-235 · 3 mẫu giao diện Bản tin và đánh giá của 3 tác tử (25/12)

Bản vẽ ở [ui/](ui/): MauA, MauB, MauC và MauA2 (bản hợp nhất). Các bản này dùng số liệu minh hoạ, vẽ cho bảng phụ rộng 320 px.

| Mẫu | Ý tưởng |
|---|---|
| A | 4 khối xếp dọc, luôn mở. Dòng đếm hướng dính ở đầu. Cao khoảng 640 px |
| B | Lưới nhóm × khung D/W, chi tiết chia thành 4 tab. Cao khoảng 460 px |
| C | 2–3 câu tổng thể dựng từ khuôn cố định, bên dưới là accordion. Cao khoảng 520 px |

## Ba góc nhìn: cả 3 tác tử cùng chọn Mẫu A

| Góc nhìn | Điểm chính | Chọn |
|---|---|---|
| Trải nghiệm | Điểm cộng ngang nhau (A 21, B 22, C 23). Chỉ tiêu "ít nguy cơ đọc thành tín hiệu" được cho trọng số cao nhất. B trộn hàng Mô hình chưa đo vào lưới; C kể chuyện như một luận điểm mua, có thanh 3 vạch như điểm số. "GĐ 2" đứng cạnh "Giai đoạn chưa rõ" gây rối; màu cảnh báo cùng họ cam với "xuống" | A + accordion của C + chip của B |
| Kỹ thuật | B: giai đoạn W luôn NA trên 750 nến (`mtf3/structure.ts:185`, cần MA200 tuần + 20 tuần dốc); Giá–KL W chưa có luật; ô "lệch khung" là nhãn mới chưa đo. C: khoảng 30 tổ hợp khuôn câu, phải test bảng. Trạng thái tab/accordion để ở `useState`, không đưa vào `Workspace` (vì ghi đám mây mỗi 1,5 giây). Dùng `ta-label`, không viết hoa cứng (lint `uppercase`), màu ▲ để trong class CSS (lint `accent-text`) | A |
| Tuân thủ | B thiếu dòng "chưa có lợi thế T+20"; cột W chưa đo lại trình bày ngang hàng. C rút nhãn còn "Mô tả", có thanh điểm, câu ghép nhóm đã đo với nhóm chưa đo. Câu miễn trừ "không phải xác suất / khuyến nghị" **khớp `BANNED_RE`** (`patternExplain.js:18`); Claude đã kiểm, đúng. "Mục tiêu" và ★ ngầm ý kế hoạch lệnh | A |

## Kết luận: Mẫu A2

Khung của A. Lấy thêm từ B dải chip có tên, đứng cố định: Cấu trúc · Pha Wyckoff · Giá–KL. Lấy thêm từ C: khối Mô hình và khối Mức giá thu gọn, mở bằng `useState`; nội dung thu gọn vẫn render với `hidden` để testid luôn có trong DOM.

Câu chữ:

| Cũ | Mới |
|---|---|
| ▲ 2 lên · ▼ 0 xuống · 3/3 nhóm | 2 nhóm hướng lên · 0 hướng xuống · 1 trung tính (độ phủ 3/3 nguồn) |
| Giai đoạn (Wyckoff) | Pha Wyckoff Pro |
| GĐ 2 (tăng) | giai đoạn 2 (Weinstein) |
| KL 20p ≥ 60p | KL 20 phiên ≥ TB 60 phiên |
| chuẩn hình 72/100 (không phải xác suất) | độ khớp hình 72/100 |
| ★ … đã ghim | Đã ghim: … (biểu tượng ghim, không dùng sao) |
| Mục tiêu | bỏ khỏi dòng thu gọn; trong khối mở ghi "Mức đo theo mô hình (chưa đo)" |
| MỨC GIÁ & SETUP | Mức giá theo mô hình & OB |
| OBP-r1 không đạt | OB chưa có lợi thế đã đo (OBP-r1) |
| Elliott: sóng 3 đang chạy | Elliott v3 (chưa đo): đếm sóng 3 |
| Elite HL: Hàng chờ | Có trong Elite HL · Hàng chờ (danh sách theo dõi) |
| không phải tín hiệu hay khuyến nghị | Chỉ mô tả trạng thái, không phải tín hiệu giao dịch. |
| ĐẾN 24/12 | nến D đã đóng 24/12 |

Quy tắc trình bày:

- Chữ nhỏ nhất 11 px; dòng tầng 1 và dòng "chưa có lợi thế T+20" dùng 12 px, cùng màu với dòng đếm.
- Cảnh báo tô tím, không cùng họ cam với "xuống". Mọi nút có `:focus-visible`.
- Khung W và Elliott chỉ là dòng phụ ghi "chưa đo", không tô màu hướng, không tính vào `n/3`.

Không nhận:

- Gợi ý "xác suất OB: chưa qua kiểm định" của tác tử trải nghiệm, vì chứa từ cấm.
- Ý giữ cột W của B, vì trên 750 nến chưa có luật đã đo.

Thêm test cho PR 1:

- `D.stage` trên 750 nến khớp với chuỗi đầy đủ trên bộ mẫu.
- Mọi chuỗi qua regex cấm mở rộng, có test không chặn nhầm các cụm "quá bán", "quá mua", "lực bán".
- Nhóm Mô hình không bao giờ được cộng vào `n/3`.
