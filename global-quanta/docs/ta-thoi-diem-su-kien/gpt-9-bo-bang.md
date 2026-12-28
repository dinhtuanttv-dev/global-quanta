<!-- T-305 · GPT (Codex CLI) · 2026-12-28 07:42 UTC -->

# T-305 — Đề xuất đưa toàn bộ Thời điểm và sự kiện lên chart

## 1. Ba phương án

| Phương án | Cách hoạt động | Điểm yếu |
|---|---|---|
| A. Làn tự giải thích | Mỗi làn tự đổi nhãn theo phiên đang hỏi. Bấm tên làn để mở chi tiết tương ứng. | Điện thoại khó bấm chính xác từng làn cao 11–20px. |
| B. Kính soi phiên | Các thanh ngang tự thể hiện trạng thái. Rê hoặc ghim để đọc kết quả ngay trên thanh. Một nút mở thẻ chi tiết theo ngữ cảnh. | Cần ưu tiên nội dung khi nhiều cảnh báo cùng xuất hiện. |
| C. Chuyển cảnh | Pane có các mặt Lịch, Lô, Timeline, Lịch sử. Vuốt hoặc chọn mặt để thay toàn bộ nội dung pane tại chỗ. | Mất khả năng đối chiếu các làn khi chuyển mặt. |

**Chọn B.** Nhà đầu tư nhìn được ngay phiên nào còn kịp, hàng về khi nào, vùng giá đang ở trạng thái gì. Chỉ mở chi tiết khi cần đọc lý do hoặc nhập liệu.

## 2. Cách vận hành

- Giữ nguyên ba làn, dải và hàng ngày, cao 120/95px. Không thêm hàng thường trực.
- Mặc định tính cho phiên kế tiếp. Rê để xem tạm, ghim để giữ. Câu ngắn tự thay nhãn trên làn 3. Chạm lại hoặc Esc để bỏ ghim.
- Nút `⋯` cạnh cụm điều khiển pane hiện có mở thẻ HTML với các mục Phiên, Mốc, Lô, Bối cảnh, Cài đặt. Mở đúng mục liên quan trước.
- Thẻ mở tạm từ mép dưới pane, hướng xuống ngoài chart, cuộn nội dung nếu cần. Điện thoại cuộn trang để đưa thẻ vào tầm nhìn. Đóng thẻ trả nguyên chart, giữ ghim.
- Không vẽ thêm vạch dọc xuyên nến. Mặc định chỉ viền ô đang hỏi và đánh dấu ngắn ở đáy.

## 3. Đối chiếu B1–B19

| Mục | Vị trí, thời điểm và thao tác |
|---|---|
| B1 | Làn 3 tự hiện trạng thái quan trọng nhất. Thẻ Phiên hiện đủ chip gốc, kể cả thiếu dữ liệu, đứng ngoài, cảnh báo bán và nhập lại mức sai. |
| B2 | Nhãn khung giá hiện THĂM DÒ. Khi chưa có khung, nhãn làn 3 hiện Chờ và lý do ngắn nếu đủ chỗ. Phiên giữ nguyên chip đầy đủ. |
| B3 | Nút chế độ cạnh `⋯` chuyển Chưa có hàng / Đang giữ. |
| B4 | Nút × trong menu đóng chỉ báo. Tách biệt nút đóng thẻ. |
| B5 | Đường nối ghi ngày mua và chiều bán được. Phiên đọc đủ hạn vào cuối, quyền nhận và ngày liên quan. |
| B6 | Phiên hiện KQKD, nghỉ dự kiến và lưu ý theo lịch. |
| B7 | Thanh nâu có dấu ! khi có rủi ro. Phiên hiện câu cổ phiếu mới, kể cả mức mất khoảng X% nếu không đăng ký. |
| B8 | Phiên hiện khoảng giá, đáy nền, ngày chốt, lý do chờ, ngoài Elite. Chỉ gắn đánh giá vùng hiện tại với phiên kế tiếp. |
| B9 | Ray chấm làn 3. Phiên mở Timeline gồm mẫu, ngày xét mua/ra, mức chứng minh, Tránh, lệch nguồn, số khung còn lại, Xem/Ẩn khung xa. Ghi rõ nhóm gần đạt không giữ được khi kiểm ngược. |
| B10 | Chọn Đang giữ khi chưa có lô tự mở Lô. Chọn 60 phiên, nhập mức sai, báo lỗi, xoá lô và ghi “Chỉ lưu trên trình duyệt này”. |
| B11 | Mốc liệt kê số phiên còn lại tới phiên cuối còn quyền, GDKHQ, tiền về kèm số tiền, KQKD, cổ phiếu mới, ngừng giao dịch, đổi/rời sàn và họp cổ đông. |
| B12 | Bối cảnh chọn Ngành / Mùa vụ / Ẩn, kể cả khi dải đang ẩn. |
| B13 | Dải hiện tên và đà ngành. Bối cảnh đọc đủ câu ngành. |
| B14 | Ô tháng hiện X/N năm tăng và mức thường. Xem từng năm mở ba hàng chấm, chọn năm xem ngày đầu/cuối và biến động. |
| B15 | Mốc → Cổ tức trước mở hai cột thanh trước/sau GDKHQ, cuộn đủ 8+ đợt, đối chiếu VN-Index và giữ lưu ý mẫu ít, phí, thuế. |
| B16 | Gắn trực tiếp nhãn “Luật vùng giá đã kiểm và không đạt” vào khung. Thiếu chỗ thì thay nhãn hàng ngày. Luôn hiện khi có khung, kể cả lúc ghim. |
| B17 | Cài đặt có hướng dẫn, Xem gần, Ẩn/Hiện vạch, Bỏ ghim. Phiên luôn ghi “Mô tả theo lịch, chưa kiểm định, không phải tín hiệu”. |
| B18 | Không có pane thì dùng menu chỉ báo hiện hữu. VN-Index giải thích giới hạn, 4H/tháng vẫn đọc được câu, Tuần chỉ vẽ hai làn. Tải/lỗi theo nguồn, có Thử lại. |
| B19 | HTML đồng bộ câu đầy đủ với canvas. `aria-live="polite"` khi ghim hoặc đổi lô, tránh đọc liên tục khi rê. Hỗ trợ bàn phím chọn phiên và đóng thẻ. |

## 4. Phác bố cục

Ngày và số liệu dưới đây chỉ để minh hoạ. Mỗi dòng ngang tương ứng một làn hoặc dải đang có.

### 1440px

**Chưa hỏi** `[Chưa có hàng ▾] [⋯]`

    Quyền và tiền       ●──────▲ 18/6 ┃19/6────────◎ 30/6
    KQKD                          ┄┄◇ 20–25/6 ┄┄
    Nếu mua phiên này   ○ 15/6──● chiều 17/6 · Kịp bán  ▧▧
    Ngành               ━━━━━ Đà tốt ━━━━━━━━━━━━━━━━━━━

**Ghim một phiên** `[Bỏ ghim] [⋯]`

    Quyền và tiền       ●──────▲ 18/6 ┃19/6────────◎
    KQKD                          ┄┄◇ 20–25/6 ┄┄
    Ghim 17/6              [○]──────● 19/6 · Không kịp
    Mùa vụ              [Tháng 6 · 6/10 năm tăng]

**Đang giữ** `[Đang giữ ▾] [⋯]`

    Quyền và tiền       ●──────▲ 18/6 ┃19/6────────◎
    KQKD                          ┄┄◇ 20–25/6 ┄┄
    Lô 15/6             ▧▧▧▧│ Bán được từ chiều 17/6
    Ngành               ━━━━━ Đà yếu ━━━━━━━━━━━━━━━━━━━

### 390px, vùng vẽ khoảng 255px

| Làn | Chưa hỏi | Ghim | Đang giữ |
|---|---|---|---|
| 1 | ●──▲18 ┃19 ◎ | ●──▲18 ┃19 ◎ | ●──▲18 ┃19 ◎ |
| 2 | ┄◇20–25/6┄ | ┄◇20–25/6┄ | ┄◇20–25/6┄ |
| 3 | 15→17 · Kịp | [17]→19 · Trễ | ▧│17/6 bán được |
| Dải | Ngành · tốt | T6 · 6/10 tăng | Ngành · yếu |

Chữ ≥11px. Nút ≥36×36px. Chạm toàn chart để ghim, dùng `‹ ›` trong thẻ để dịch từng phiên. Không buộc chạm đúng ô nhỏ.

## 5. Màu và hình

| Nghĩa | Màu và hình |
|---|---|
| Kịp / trễ | Lam nhạt `#7DD3FC` nền liền / hổ phách `#FBBF24` gạch xiên |
| Không mốc / thiếu dữ liệu | Xám `#94A3B8` nền trơn / dấu ? |
| Tạm ngừng / cảnh báo | Hồng đỏ `#FB7185` vân chéo kép / ! |
| Công bố / cuối quyền / GDKHQ | Xám ● / vàng ▲ / đỏ ┃ ngắn |
| Tiền về / cổ phiếu mới | Ngọc `#5EEAD4` ◎ / nâu `#D6A77A` thanh có đầu chặn |
| KQKD dự kiến / đã công bố | Tím `#C4B5FD` khung đứt ◇ / chấm đặc ● |
| Lô chưa bán / bán được | Vân xiên / lam nhạt có mốc mở khóa |
| Vùng giá / Timeline | Lam xám viền đứt / ray xám chấm, nhãn mức chứng minh |
| Ngành / mùa vụ | Lam xám nét liền hoặc đứt kèm chữ / ô tháng có số |

Tránh xanh lá đặc, mũi tên xanh hướng lên và dấu ✓ trên vùng giá hoặc Timeline vì dễ bị hiểu là lệnh mua. Không hiện tỷ lệ thắng Timeline.

## 6. Năm rủi ro lớn nhất

1. **Hiểu sai màu.** Luôn ghi rõ “Kịp bán” và cảnh báo B16.
2. **Chật trên điện thoại.** Ưu tiên cảnh báo, ngày bán, rồi nhãn phụ. Không thu nhỏ chữ.
3. **Chạm nhầm khi kéo hoặc vẽ.** Phân biệt chạm với kéo, nhường quyền cho công cụ vẽ.
4. **Bỏ sót thông tin trong thẻ.** Tự hiện dấu ! và số mốc cần chú ý ngay trên làn.
5. **Lệch dữ liệu giữa canvas và HTML.** Dùng chung kết quả tính, xoá ghim khi đổi mã/khung/chế độ, kiểm đủ B1–B19 trước khi bật mặc định.

Triển khai sau cờ riêng, giữ nguyên các cờ tính năng hiện hành. Tắt cờ mới phục hồi trọn giao diện cũ.
