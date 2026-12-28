# Đường dọc, Timeline điểm mua và cổ phiếu mới (T-299, T-300 · 28/12/2026)

Trạng thái: **chờ duyệt**, chưa viết mã. Hình mẫu: `mau-duong-mua-pha-loang/index.html`. Bản gốc của GPT: `gpt-7-duong-mua-pha-loang.md`, `gpt-8-phan-bien.md`.

Nguyên tắc: không thêm hàng, không thêm bảng. Mỗi thứ tự hiện trên làn có cùng chức năng, và chỉ khi có điều đáng nhìn.

## 1. Đường dọc

| Đường | Hiện nay | Sau |
|---|---|---|
| Nghỉ Tết | Vạch đôi trắng 50%, cao hết chart | Hai vạch 10px sát đáy pane giá, một vạch mờ 18% trong làn, chữ xám |
| Phiên đã ghim | Vạch trắng 65%, cao hết chart, không nói là đang ghim | Viền ô ở làn 3, vạch 30% trong làn, nhãn "ghim 03/03" và chữ "Bỏ ghim" |
| Phiên đang rê | Vạch trắng 65%, trùng con trỏ | Bỏ vạch, chỉ viền ô ở làn 3 |
| Hôm nay | Nét đứt cao hết chart | Đoạn 24px sát đáy và nét đứt 40% trong làn |
| Con trỏ của chart | Nét đứt 38% | Giữ nguyên, vì mọi chart dùng chung |

- Nút "Ẩn vạch / Hiện vạch" đặt cạnh "Xem gần", máy nhớ lựa chọn.
- Ghim chỉ nhận khi bấm trong pane làn. Hiện nay bấm ở pane nào cũng ghim (`TVChartManager.ts:785`).
- Bỏ ghim bằng Esc, bấm lại, hoặc khi đổi mã, đổi khung, đổi chế độ.

## 2. Timeline điểm mua: làn 3 "Nếu mua phiên này"

Lấy đúng ngày của tab Timeline, không tính lại. Ray mảnh sát đáy làn, không tô ô, không dùng màu mua bán.

| Dòng Timeline | Trên hình | Câu đọc |
|---|---|---|
| Trước KQKD (E1, E2), còn ≤ 10 phiên hoặc đang trong khung | Ray chấm xám "Timeline ≈07/01–14/01 · tham khảo" | Khoảng xét, ngày ra, "chưa chứng minh được hiệu quả" |
| Còn xa hơn 10 phiên | Không vẽ | Một câu có chữ "Xem", bấm mới vẽ |
| Sau công bố (E3, E4) | Không vẽ tới khi có công bố thật | "Mẫu này xét 1–3 phiên sau khi công bố" |
| Đang xếp Tránh | Không vẽ | Một câu, ghi rõ "Tránh" |
| Đạt kiểm định, ngày ước tính (BMP) | Nét đứt trắng, không nét liền | "Mẫu đạt kiểm định, ngày còn ước tính" |
| Săn cổ tức (TO-v1) | Chỉ đánh dấu đúng phiên đầu sau công bố | "Thăm dò: trung bình +1,48% so với VN-Index, năm 2026 −0,5%". Qua phiên đó: "đã qua phiên vào của luật" |
| Ngày KQKD thiếu hoặc lệch làn 2 từ 3 phiên | Không vẽ | "Hai nguồn ngày KQKD chưa khớp" |

- Mỗi mã nhiều nhất một ray: đang trong khung trước, rồi gần nhất. Còn khung khác thì câu đọc ghi "Còn 1 khung".
- "Đang giữ" và khung Tuần: không có ray.
- Không gọi là "tối ưu", không in tỷ lệ thắng của nhóm "gần đạt": nhóm này hiển thị thắng 79%, kiểm ngược ra 45%.

Đếm trên 174 dòng ngày 28/12: 12 dòng vẽ ngay (MWG, STB, PNJ, FRT, PC1, DXG…), 38 dòng còn 11–20 phiên, 80 dòng chờ công bố, 21 dòng Tránh, 16 dòng thiếu hoặc lệch ngày, 7 dòng đã qua.

## 3. Cổ phiếu mới (pha loãng): làn 1 "Quyền và tiền"

- Thanh nâu nhạt nối từ vạch đỏ GDKHQ tới ngày cổ phiếu mới giao dịch. Ngày đã công bố: ô vuông đặc. Ước tính: ô rỗng và "≈".
- Nhãn ngắn: "+50% cổ phiếu · giao dịch 25/12". Hiện từ 5%, đậm từ 10%.
- Hai loại cùng GDKHQ (ABB: thưởng 12% và quyền mua 50%): một thanh, hai điểm kết thúc. Quyền mua có thêm nấc hạn nộp tiền.
- Mốc nằm ngoài khung nhìn: nhãn ở mép phải có "›". Phần chừa bên phải tính cả mốc này.
- Giao dịch được 5 phiên thì mờ đi.
- Câu đọc: thưởng và cổ tức cổ phiếu "số cổ phiếu tăng, tỷ lệ sở hữu không đổi". Quyền mua "không đăng ký thì mất khoảng X% giá trị", tính theo giá trước GDKHQ. Không gọi là tín hiệu bán: 520 đợt đã kiểm không có khác biệt có ý nghĩa.
- "Đang giữ", mua trước GDKHQ: "phần nhận thêm chưa bán được tới ≈…"; quyền mua thêm "nếu bạn đã đăng ký".

### Phải sửa bộ nối ngày trước
`backend/src/market/elite/dilution.js`, tab Quyết định cũng dùng.

| Lỗi | Bằng chứng |
|---|---|
| Nối vào đợt niêm yết công bố trước GDKHQ | ABB và BID: đợt niêm yết công bố 01/06 và 06/05/2026, GDKHQ 03/12 và 08/12 |
| Chỉ trả đợt đầu tiên | Giấu quyền mua 50% của ABB, 67% của SJS |
| Gộp độ trễ hai loại | Thưởng, cổ tức: 32 phiên. Quyền mua: 65 phiên |
| Cắt ở 60 phiên | Mất 26/40 đợt quyền mua |

Luật mới: chỉ nhận đợt niêm yết công bố sau GDKHQ (quyền mua: sau hạn nộp tiền) và không quá 60 ngày trước ngày giao dịch. Số lượng dùng để chọn ứng viên tốt nhất, không dùng để loại, vì cổ đông thường không đăng ký hết. Không chắc thì ghi "ước tính".

## 4. Các ý trái nhau và quyết định

| Câu hỏi | Ý kiến | Chọn |
|---|---|---|
| Timeline ở làn nào | GPT vòng 1: làn 1 và 2. Tác tử hiển thị, tác tử phản biện, GPT vòng 2: làn 3 | Làn 3, vì là nơi trả lời "mua phiên nào". Câu đọc ghi mẫu theo KQKD hay cổ tức |
| 147 mã "tham khảo" | Hiện hết; thu gọn hết; chỉ khi gần tới | Chỉ vẽ khi còn ≤ 10 phiên, xa hơn có câu chữ |
| Ngày KQKD lệch làn 2 | Tác tử: tính lại theo làn 2 | Không tính lại, vì sẽ khác tab Timeline. Lệch từ 3 phiên thì không vẽ |
| TO-v1 "còn vào kịp" | Bản nháp cho vào muộn | Bỏ. Luật chỉ đo phiên đầu sau công bố |
| Tên gọi | Tác tử: "Mẫu lịch cũ" | Giữ "Timeline" kèm chữ "tham khảo", để nhận ra tab gốc |
| Tô nền pha loãng lên pane giá | Phương án B | Bỏ: thêm rối và dễ đọc thành vùng xấu |

## 5. Lộ trình

| Đợt | Nội dung | Nghiệm thu |
|---|---|---|
| 1 | Đường dọc, ghim, nút ẩn | Rê chuột không còn vạch trắng; ghim luôn có chữ báo |
| 2 | Sửa bộ nối, thanh cổ phiếu mới, sau cờ | ABB, BID hết nối nhầm; ABB, SJS đủ hai loại; tab Quyết định đối chiếu trước và sau |
| 3 | Timeline trên làn 3, sau cờ | Trùng ngày với tab Timeline; không mã nào vẽ E3/E4 trước công bố; tắt cờ thì không thêm yêu cầu mạng |

## 6. Việc riêng phát hiện thêm

**Chart Kỹ thuật chưa điều chỉnh giá cho quyền mua.** Thay đổi giá ngày GDKHQ, chart so với chuỗi lịch sử dài: MSB −3,8% và +3,9%; BAF −4,3% và +0,9%; SCL −4,8% và +3,3%; ABB −6,9% và +3,9%. Cổ tức cổ phiếu và thưởng thì khớp. Hệ quả: có cú giảm giả trên chart, có thể ảnh hưởng chỉ báo và nền giá. Chưa tìm nguyên nhân, chưa đo phạm vi ảnh hưởng.

## 7. Chưa kiểm

- Hình mẫu là bản vẽ riêng, chưa chạy trong chart thật hay trên điện thoại thật.
- Chưa đối chiếu ngày niêm yết với công bố gốc của Sở.
- Luật nối mới được chấm trên chính dữ liệu dùng để nghĩ ra nó.
- Nhiều lượng cổ phiếu lớn sắp giao dịch chưa rõ nguồn gốc (SHB, NVL, ORS, DPG). Chưa đưa vào hình.
