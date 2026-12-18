# T-047b: bẫy giảm, độ rộng thị trường và liên kết chuỗi mô hình

Ngày 18/12/2026. Dữ liệu 2022–2024 là **dữ liệu đã nhìn**, nên mọi con số ở đây chỉ để mô tả và xếp ưu tiên. Không con số nào là bằng chứng có lợi thế. Ngưỡng nào được chọn sau khi xem bảng đều phải ghi trước lại rồi chấm trên 2014–2021 (bán mù) và trên sổ ghi tiến từ 18/12/2026.

Phản biện chéo: [../T-047-gpt-phan-bien.md](../T-047-gpt-phan-bien.md). Đã áp dụng:
- bootstrap ghép theo tháng: lấy mẫu chung một tập tháng cho cả hai nhóm, thay cho lấy mẫu riêng;
- thêm giả dược khớp độ trễ (A8).

Mọi KTC chênh lệch dưới đây là bản ghép.

Tái lập:
- Script: [dev.mjs](dev.mjs). Cần thư mục sự kiện `ev/` do [../t046/extract.mjs](../t046/extract.mjs) trích ra.
- Bảng đầy đủ: [dev-out.md](dev-out.md).

Cách đọc số:
- **x** là lợi suất vượt trội T+20 sau phí 0,6%. Tính từ mở cửa T+1 tới đóng cửa T+20, trừ trung bình của tập mã đủ điều kiện cùng ngày.
- **KTC** là khoảng tin cậy 95%, bootstrap khối tháng.
- **PF** là kết quả mô phỏng theo luật VN (`vnBacktest`): dừng ở failLevel, mục tiêu T1, giữ tối đa 60 phiên. Lãi lỗ ở đây là tuyệt đối, không trừ thị trường. Vì thế PF và x có thể khác dấu.

## Kết luận ngắn

| Hướng | Kết quả mô tả | Đánh giá |
|---|---|---|
| Bẫy giảm, định nghĩa gốc (có tín hiệu bán CONFIRMED cùng mã trong [t−20, t]) | +0,17 so với −1,19 của nhóm không có bẫy; chênh [0,39; 2,52]; PF 0,99 | Phần lớn chênh lệch đến từ **nhóm không có bẫy đặc biệt xấu**. So với giả dược khớp độ trễ (A8) thì chênh [−0,17; 1,55], chưa tách khỏi 0 |
| Bẫy giảm, độ trễ 0–5 phiên (thực tế 1–5: không có bán và mua cùng phiên) | +1,16, dương cả 3 năm (+1,12 / +1,34 / +0,98); PF 1,08; n 193; hơn giả dược cùng độ trễ +1,59 [0,05; 3,11] | Ứng viên sạch nhất, nhưng là 1 trong 3 khoảng chọn sau khi xem bảng |
| Bẫy giảm sau khi mô hình giảm đã chạm T1 | +3,50, PF 1,56 | n 85, 2/3 năm, KTC rất rộng. Không đủ mẫu |
| Độ rộng thị trường (breadthChg10) | ≤ 0 cho −1,56; > 0 cho ≈ 0 | Dùng như **bộ lọc loại trừ** (bỏ tín hiệu khi độ rộng đang giảm) chứ không phải tín hiệu mua. Độ rộng không định thời được thị trường (B2) |
| Bẫy giảm × độ rộng tăng | +0,82, PF 1,07, n 677; chênh so với "không cái nào" [1,27; 4,87] | Riêng 2024 âm (−0,85) |
| Tiếp diễn (lệnh mua trước đã đạt T1) | +0,16 so với −0,98; PF 0,86 | Không có lợi thế sau mô phỏng |
| Dự báo "mô hình tiếp theo" (ma trận chuyển tiếp) | Tín hiệu kế tiếp cùng hướng 32–55%, ngược hướng 38–61% | Gần như tung đồng xu. **Không dự báo được hướng mô hình tiếp theo** |
| Hợp lưu với engine khác (IHS, Cốc tay cầm v2, Nền phá vỡ v2) | IHS +0,33 (n 211, dương 3/3 năm); Nền phá vỡ PF 1,04 nhưng x −0,53; Cốc chỉ 12 mẫu | Có tín hiệu yếu ở IHS. Nền phá vỡ chỉ ăn theo thị trường. Liên kết khả thi về kỹ thuật |

## A. Bẫy giảm: phát triển và kiểm cơ chế

Cơ chế giả định: mô hình giảm phá vỡ xong lại thất bại. Người bán khống hoặc người cắt lỗ bị kẹt, nguồn cung đã cạn, giá bật ngược. Pring và Bulkowski đều mô tả đây là một tín hiệu mạnh.

Phát hiện:
1. **Hiệu ứng tập trung ở độ trễ ngắn** (A2).
   - Tín hiệu mua xuất hiện 0–5 phiên sau tín hiệu bán: +1,16, ổn định cả 3 năm.
   - Trễ 6–10 phiên: +0,84, nhưng chủ yếu nhờ 2022.
   - Trễ 11–20 phiên: −0,61.

   Điều này khớp với cơ chế, vì bẫy phải bật nhanh. Nhưng cũng có thể đây là may rủi do chia khoảng.
2. **Không phải chỉ là hồi về trung bình** (A6).
   - Khớp theo bậc ba lợi suất 20 phiên, nhóm có bẫy vẫn hơn nhóm không ở cả ba bậc (+1,59 / +0,75 / +1,41).
   - KTC từng bậc đều chứa 0, vì n nhỏ.
3. **Giả dược là phép kiểm quan trọng nhất** (A7).
   - Giả dược: mua ngày bất kỳ trong 1–20 phiên sau tín hiệu bán, khi không có tín hiệu mua Pring nào. Kết quả −0,53, giống trung bình mọi tín hiệu Pring.
   - Bẫy giảm thật hơn giả dược +0,70, KTC [−0,10; 1,52].
   - **A8, bản sửa theo phản biện GPT:** giả dược khớp đúng độ trễ 1–20, trọng số theo phân bố độ trễ của nhóm thật. Kết quả: chênh [−0,17; 1,55]. Riêng độ trễ 1–5 thì nhóm thật +1,16 so với giả dược −0,43, KTC [0,05; 3,11]. Nhóm thật không có trường hợp bán và mua cùng phiên (n = 0).

   Nghĩa là: một phần lợi thế của bẫy giảm nằm ở việc Pring *xác nhận lại chiều tăng*, nhưng chưa chắc. Phép này phải là p chính khi chấm trên 2014–2021.
4. Trạng thái của tín hiệu bán **gần như không quan trọng** (A3).
   - Tín hiệu bán đã thất bại chính thức (đóng cửa vượt failLevel): +0,16.
   - Chưa thất bại: +0,17.

   Vậy "thất bại chính thức" không phải điều kiện cần.
5. Bẫy giảm **khác họ mô hình** (+0,38) tốt hơn cùng họ (−0,68), ví dụ nêm giảm thất bại rồi chữ nhật tăng. Nhưng cùng họ lại có PF 1,15. Hai thước đo ngược nhau, nên bỏ chiều này.

## B. Độ rộng thị trường

- Độ rộng không định thời được thị trường (B2). Lợi suất tuyệt đối của cả tập mã không tăng khi breadthChg10 > 0.
- Tác dụng là **chọn mã trong ngày**. Tín hiệu Pring xuất hiện lúc độ rộng đang giảm thì kém hơn hẳn chuẩn (−1,56, PF 0,75, xấu cả 3 năm).
- Quan hệ không đơn điệu: 0–0,05 cho +0,28, > 0,05 cho −0,04. Vì vậy chỉ nên ghi trước một ngưỡng duy nhất, tự nhiên nhất: **breadthChg10 > 0**. Không dò ngưỡng.
- Độ rộng là đặc trưng cấp ngày. Mẫu hiệu dụng chỉ khoảng 36 tháng, không phải 2.211 tín hiệu.

## C. Liên kết chuỗi mô hình và tính "mô hình tiếp theo"

### C1. Tiếp diễn trong Pring

Tín hiệu mua đến sau một lệnh mua trước đã đạt T1 (tiếp diễn thật) cho +0,16, so với −0,98 khi không có tín hiệu trước. KTC chứa 0, PF 0,86. Theo năm thì 2022 +2,39, nhưng 2023 và 2024 âm. **Chưa có lợi thế.**

### C2. Dự báo mô hình tiếp theo

- Sau một tín hiệu CONFIRMED, khoảng 92–93% có một CONFIRMED khác trong 60 phiên.
- Tín hiệu kế tiếp cùng hướng hay ngược hướng gần như ngẫu nhiên. Ví dụ, sau một mô hình tăng nhóm G4 (cờ, cốc) thì 61% tín hiệu kế tiếp là giảm.
- Nghĩa là zigzag hai bậc tạo ra mô hình liên tục, xen kẽ hai chiều. **Dự báo "mô hình tiếp theo sẽ là gì" không có giá trị hơn tỷ lệ nền.**
- Có ích hơn là đảo ngược câu hỏi: dùng **mô hình vừa xảy ra làm bối cảnh** cho mô hình hiện tại. Bẫy giảm chính là trường hợp này: tín hiệu bán ngay trước tín hiệu mua.

### C3. Hợp lưu với engine khác của dự án

Đã chạy point-in-time bằng các hàm có sẵn, không sửa mã. Tổng 46.382 lần gọi, 29 giây.
- `detectCupHandleV2(S, t, {breakoutOnly})` ([cupHandleV2.js:248](../../../backend/src/market/strategies/cupHandleV2.js))
- `detectIhs(S, t)` ([ihsV1.js:356](../../../backend/src/market/strategies/ihsV1.js))
- `evaluateV2(S, t)` ([baseBreakoutV2.js:70](../../../backend/src/market/strategies/baseBreakoutV2.js))

Kết quả:
- Có phá vỡ IHS trong [t−20, t]: +0,33, dương 3/3 năm, n 211.
  - Lưu ý: IHS-r1 đã KHÔNG ĐẠT, và họ `hs` đã dùng trên 2014–2021. Hợp lưu IHS chỉ được chấm trên sổ ghi tiến.
- Có Nền phá vỡ v2: PF 1,04 nhưng x −0,53. Tức là lời theo thị trường chứ không hơn thị trường.
- Cốc tay cầm v2: 12 mẫu, không dùng được.

### Ưu và nhược điểm của hướng liên kết mô hình

| | Ưu điểm | Nhược điểm |
|---|---|---|
| Liên kết theo thời gian (mô hình trước làm bối cảnh: bẫy giảm, tiếp diễn) | Có cơ chế kinh tế rõ (người bị kẹt, nguồn cung cạn). Chỉ cần sự kiện Pring đã có, không thêm nguồn dữ liệu. Point-in-time dễ bảo đảm: chỉ dùng sự kiện có `t ≤ t` hiện tại | Mỗi điều kiện chia nhỏ mẫu (n 193 ở trễ 0–5). Số cách định nghĩa rất nhiều (khoảng trễ, họ, trạng thái), dễ dò quá khớp. Hiệu ứng giảm dần qua các năm |
| Dự báo mô hình tiếp theo (ma trận chuyển tiếp) | Dễ hiển thị cho người dùng ("thường gặp tiếp: …") | Không có sức dự báo, gần tung đồng xu. Dễ gây hiểu lầm là có lợi thế. **Không khuyến nghị làm tín hiệu**, chỉ hiển thị mô tả nếu cần |
| Hợp lưu chéo engine (Pring + IHS / Cốc / Nền phá vỡ) | Hàm đều thuần và point-in-time, gọi lại được, chi phí thấp (29 giây cho 3 năm). Tận dụng engine sẵn có, không đổi công thức | Các engine đã KHÔNG ĐẠT riêng lẻ (IHS-r1, P3). Ghép hai engine yếu không tự thành mạnh. Mẫu hợp lưu nhỏ. Họ `hs` đã dùng trên 2014–2021 nên chỉ chấm được trên sổ ghi tiến. Chạy cả quét hằng ngày sẽ tăng tải Gateway |
| Độ rộng làm bộ lọc chung | Một biến cấp ngày, áp được cho mọi bộ lọc trong dự án | Mẫu hiệu dụng nhỏ (~36 tháng). Dễ chỉ là "chế độ thị trường 2022" |

## D. Đề xuất ghi trước (chưa chạy, chờ người dùng duyệt)

Chỉ ba giả thuyết, Holm m = 3. Định nghĩa khoá như bảng trên, không dò ngưỡng.

| Mã | Giả thuyết (một phía) | p chính |
|---|---|---|
| BT-1 | Tín hiệu mua CONFIRMED có tín hiệu bán CONFIRMED cùng mã trong [t−20, t] hơn **giả dược sau tín hiệu bán** (A7) | Chênh x so với giả dược, bootstrap khối tháng |
| BT-2 | Như BT-1 nhưng chỉ độ trễ 1–5 phiên. Ghi rõ là chọn sau khi xem 2022–2024, nên chỉ được xác nhận trên dữ liệu chưa dùng | Chênh x so với giả dược cùng độ trễ 1–5. PF luật VN > 1 là cổng phụ, không phải p |
| BR-1 | Loại tín hiệu khi breadthChg10 ≤ 0 làm danh mục tốt hơn | Chênh lợi suất tháng giữa danh mục có lọc và không lọc, cùng lịch, cùng vốn, cùng phí |

- Chặng chấm:
  - Chặng lọc 2014–2017, chặng xác nhận 2018–2021, đều trừ họ `hs`. Bỏ các nhãn T+20 vượt biên chặng.
  - Quy tắc dừng: BT-1 **và** BT-2 cùng sai dấu ở chặng lọc thì dừng cả họ bẫy giảm. Giữ m = 3 kể cả khi dừng sớm.
  - Sau đó sổ ghi tiến từ 18/12/2026.
- Cổng ĐẠT, cần đủ cả bốn:
  - đúng dấu ở cả hai chặng;
  - qua Holm;
  - PF luật VN > 1;
  - danh mục lịch (≤ 10 vị thế) có t Newey–West ≥ 2.
- Cỡ mẫu (ước tính): khoảng 300 bẫy giảm mỗi năm, nhưng trễ 0–5 chỉ khoảng 65 mỗi năm. BT-2 trên sổ ghi tiến cần khoảng 3 năm mới đủ MDE ~1,5%. Vì vậy 2014–2021 là nguồn chính.
- Các ứng viên này đi vào cơ chế tự nâng cấp (tài liệu `tu-nang-cap-pring.md`) làm **kẻ thách thức**: ghi tiến từng tín hiệu kèm đặc trưng, tích luỹ e-value, và chỉ thăng hạng khi người dùng duyệt.

## Giới hạn

- Tất cả trên 2022–2024 đã nhìn. Khoảng 20 phép chia nhóm mới ở tài liệu này cộng với 84 phép của tác nhân A, nên dự kiến có vài kết quả "đẹp" do may rủi.
- Hợp lưu engine chỉ xét phá vỡ trong [t−20, t], không xét chất lượng hay bậc của engine kia.
- Chưa kiểm chi phí trượt giá hay giới hạn thanh khoản cho nhóm nhỏ.
- Chưa có ngành (không có bảng mã → ngành point-in-time).
- **Thiên lệch sống sót:** snapshot chỉ có 267 mã còn niêm yết cuối 2026. Chuẩn, độ rộng và giả dược đều bỏ mã đã huỷ niêm yết. Sổ tiến không có lỗi này.
- **Bị cắt ở hai đầu:**
  - Sự kiện chỉ trích trong 2022–2024. Lịch sử 20 và 120 phiên ở đầu kỳ thiếu.
  - Ma trận C2 tính cả sự kiện cuối kỳ, khi chưa đủ 60 phiên theo dõi, vào nhóm "không có tín hiệu tiếp".
- **PF và x khác kỳ:** PF giữ tối đa 60 phiên, còn x tính ở T+20.
