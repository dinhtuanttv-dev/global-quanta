# Bỏ bảng "Thời điểm và sự kiện", đưa hết vào chỉ báo trên chart (T-304)

Trạng thái: người dùng duyệt 28/12; đợt 1 và 2 ở PR nháp (T-306, T-307). Mục 8 là ghi chép lúc dựng mẫu; điểm 1 và 2 của "còn phải giải" đã sửa trong mã. Mẫu giao diện chụp trên trang thật: `mau-giao-dien/index.html`. Bản phác đầu: `mau-bo-bang/index.html`.

## 1. Phương án

Ba tầng. Không thêm hàng, không tăng chiều cao pane.

| Tầng | Là gì | Khi nào thấy |
|---|---|---|
| Hình | Ba làn và dải hiện có, sửa màu | Luôn |
| Câu | Một câu ngắn ở nửa trái hàng ngày, đổi theo phiên đang rê hoặc ghim | Luôn |
| Thẻ | Bốn mục Phiên, Mốc, Lô, Bối cảnh và menu ⋯ | Bấm vào câu. Esc, ✕ hoặc bấm ngoài thì đóng |

- Vì sao hàng ngày: nhãn ngày chỉ bắt đầu sau "hôm nay" nên nửa trái trống ở mọi chế độ. Khi kéo chart, nhãn ngày nhường chỗ cho câu.
- Thẻ trên máy tính rộng 460px, neo đáy chart, mở xuống dưới, không che nến. Điện thoại: tấm trượt từ đáy, tối đa 50% màn hình, bám bàn phím ảo.
- Mặc định đóng, không nhớ trạng thái mở, để thẻ không thành cái bảng cũ.
- Không có làn (VN-Index, khung 4H và tháng) hoặc pane bị gập: câu chuyển lên chú giải của pane giá.

## 2. Màu và hình

| Nghĩa | Màu | Hình |
|---|---|---|
| Mua phiên này thì hàng về kịp bán trước ngày quyền | Xanh dương, chỉ dùng cho nghĩa này | Ô đặc, gạch liền ở đáy, chữ "còn kịp tới 30/12" |
| Không kịp | Vàng | Gạch chéo |
| Không có mốc quyền | Xám | Ô trống |
| Lệch nguồn / tạm ngừng | Xám / hồng | Dấu ? / dấu × |
| Lô đang giữ | Trắng | Gạch chéo = chưa bán được, khung viền = bán được |
| Mức sai của người dùng | Hồng | Đường đứt trên chart giá |
| Dưới mức sai | Hồng | Câu đổi nền, có dấu ! |
| Cổ phiếu mới | Nâu | Thanh, ô vuông đặc = đã công bố, rỗng = ước tính |
| Vùng giá thăm dò | Trắng xám | Viền đứt, luôn kèm chữ "đã kiểm, không đạt" |
| Hôm nay | Trắng mờ | Đoạn ngắn |
| Ngành yếu / tốt | Xám / ngọc | Gạch chéo / liền |

Hiện nay xanh dương mang bốn nghĩa: hôm nay, kịp bán, vùng giá, lô bán được. Đứng cạnh nhau dễ đọc thành "xanh trong vùng là mua". Vùng giá không được tô đậm hay đổi xanh lá, vì luật này đã kiểm và không đạt (1,1% mỗi năm so với 5,1%).

## 3. Mọi tính năng của bảng về đâu

| Tính năng | Chỗ mới |
|---|---|
| Chip trạng thái, câu chính | Câu trên chart; đủ câu ở Phiên |
| Câu phụ: KQKD, nghỉ lễ | Phiên |
| Cổ phiếu mới, mất ~X% nếu không đăng ký quyền | Phiên. Đang giữ từ trước GDKHQ và còn hạn: lên câu trên chart |
| Chip và câu vùng giá, lời "không đạt" | Cạnh khung; đủ câu ở Phiên |
| Timeline điểm mua, Xem / Ẩn khung xa | Ray ở làn 3; đủ câu và nút ở Phiên |
| Chưa có hàng / Đang giữ | Đầu mục Phiên và Lô |
| Ngày mua, mức sai, xoá lô, "chỉ lưu trên trình duyệt này" | Lô. Chọn Đang giữ mà chưa có lô thì tự mở |
| Danh sách mốc, các đợt cổ tức trước | Mốc |
| Ngành / Mùa vụ / Ẩn, câu ngành, câu mùa vụ, từng năm | Bối cảnh. Điện thoại có thêm bộ chọn năm 36px |
| Xem gần, Ẩn vạch, hướng dẫn, đóng chỉ báo | Menu ⋯, thêm "Màu này nghĩa là gì" |
| Bỏ ghim | Phiên, phím Esc, hoặc bấm lại ô |
| "Không phải tín hiệu" | Chân mọi mục |
| Đang tải, lỗi, Thử lại | Câu trên chart; nút Thử lại trong thẻ |
| Trình đọc màn hình | Câu và thẻ là HTML, đọc khi ghim, im khi rê |

## 4. Thao tác

- Máy tính: rê ô ở làn 3 thì câu đổi. Bấm ô thì ghim. Bấm câu thì mở thẻ.
- Điện thoại: chạm chart giá thì ghim, không bung thẻ. Chạm trong các làn thì mở thẻ đúng phiên vừa chạm; nút ‹ › dịch từng phiên.
- Đang dùng công cụ vẽ, đang kéo hoặc phóng thì không ghim.
- Esc xử lý lần lượt: thẻ, rồi ghim.

Câu theo thứ tự ưu tiên: lỗi dữ liệu, cảnh báo bán, cần nhập lại mức sai, tạm ngừng hoặc rời sàn, mốc cần quyết, quyền mua còn hạn (chỉ khi đang giữ), không kịp, lệch nguồn, còn lại. Lỗi lịch sự kiện không che cảnh báo giá: hai ý ghép lại, ví dụ "Dưới mức sai · chưa kiểm được quyền".

## 5. Lỗi có sẵn sẽ sửa cùng

1. Thiếu lịch sự kiện thì "Cảnh báo bán" theo mức sai cũng mất: `model.ts`, `readLot` trả "Thiếu dữ liệu" trước khi xét giá.
2. Đặt nét vẽ có thể ghim nhầm phiên: `onSession` không kiểm công cụ vẽ. Đọc mã thấy, chưa thử trên máy.
3. Ô "không có mốc" và "lệch nguồn" cùng một màu xám.

## 6. Ý trái nhau và quyết định

| Câu hỏi | Ý kiến | Chọn |
|---|---|---|
| Câu đặt ở đâu | Tác tử thiết kế: thêm dòng 18–36px trong pane. Bản nháp của Claude: trong làn 3 | Hàng ngày (tác tử phản biện). Làn 3 bị lô và ghim chiếm; thêm dòng thì trái yêu cầu của người dùng |
| Mở thẻ bằng gì | Bấm tên từng làn; một nút duy nhất | Một nút là chính câu đó. Tên làn biến mất trên điện thoại |
| Nhớ chế độ riêng từng mã | Claude: nên. GPT: hoãn | Hoãn, giữ như hiện nay |
| "✓ kịp", "bán từ 30/12" | Claude dùng ở bản nháp | Bỏ, dễ nghe như lệnh. Dùng "Nếu mua…", "hàng về…" |
| "Vùng mua" có màu nổi | Người dùng gợi ý đổi màu | Tô màu phần thời gian còn kịp. Vùng giá chỉ có viền, vì không đạt kiểm định |

## 7. Lộ trình, sau cờ `FEATURE_TA_TIME_ONCHART`

| Đợt | Nội dung | Nghiệm thu |
|---|---|---|
| 1 | Màu, câu trên chart, đường mức sai, ba lỗi ở mục 5. Bảng vẫn còn | Câu không tràn ở 390px và 1440px; cảnh báo bán thấy ngay không cần chạm |
| 2 | Thẻ, bỏ bảng khi bật cờ | Mọi ngày, số tiền, phần trăm của bảng cũ có trong thẻ; mỗi tính năng tối đa 2 lần bấm; đặt lô được ở 390px |
| 3 | Dọn mã bảng cũ | Chỉ sau khi người dùng đã thử trên điện thoại thật |

Tắt cờ thì giao diện như hiện nay.

## 8. Mẫu giao diện đã chụp trên trang thật (28/12)

Dựng thử trong thư mục tạm, chạy với giá và sự kiện thật của IDC, ABB, MWG ở 1440px và 390px. Mã dựng mẫu không nằm trong PR này.

Đo được:
- Bảng cũ của IDC cao 278px trên máy tính, 593px trên điện thoại. Trong mẫu phần này bằng 0 khi thẻ đóng.
- Không tràn ngang ở cả hai cỡ màn hình, không có lỗi console.
- Thẻ không bị khung cha cắt. Trên điện thoại thẻ nằm trên nút Thần đèn, và trang tự cuộn để ba thanh ngang vẫn thấy phía trên thẻ.

Điều chỉnh so với mục 1: hàng ngày cao thêm 12px, lấy từ ba làn, để câu không đè nhãn ngành. Chiều cao pane không đổi.

Còn phải giải khi viết mã:
1. Điện thoại: pane quá thấp nên dải ô tháng của Mùa vụ không vẽ được; thẻ vẫn có câu và chấm từng năm. Cách sửa dự kiến: khi chọn Mùa vụ thì dải thay chỗ làn Kết quả kinh doanh nếu làn đó chỉ có nhãn mép phải, hoặc thu mỏng ba làn.
2. Điện thoại: ray Timeline của MWG có vạch nhưng mất chữ. Nghĩa của ray đọc trong mục Phiên.
3. Máy tính: mở thẻ dài thì trang tự cuộn xuống khoảng 200px để thấy hết thẻ.

Chưa kiểm: điện thoại thật, bàn phím ảo, toàn màn hình, khung Tuần, mở nhiều pane phụ, thiếu lịch sự kiện.

Ý kiến gốc: `gpt-9-bo-bang.md`, `gpt-10-phan-bien.md`.
