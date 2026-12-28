# Đưa Mùa vụ vào "Thời điểm và sự kiện" (T-295, T-296 · 28/12/2026)

**Kết luận:** nên đưa vào, dưới dạng **dải dưới chart chọn được Ngành hoặc Mùa vụ** (ý của người dùng, mục 7), **thẻ "Các năm trước" với khoảng thời gian cố định** và **vạch nghỉ Tết trên trục**. Không vẽ vùng mùa vụ của khối E lên chart, vì số đo cho thấy vùng đó gần như không báo trước được gì. Trước khi thêm, phải sửa bốn câu sai về mua và bán được của chỉ báo đang chạy.

Mẫu bấm được, số thật: `mau-mua-vu/index.html` (kèm 3 ảnh).

## 1. Lỗi của chỉ báo đang chạy

| # | Lỗi | Vị trí | Kiểm |
|---|---|---|---|
| 1 | Đang giữ mà mã tạm ngừng vẫn báo "Bán được ngay" (IDC, xem ngày 24/12) | `model.ts:133` | Claude chạy lại ra |
| 2 | Hàng chưa về đã báo "Bán được ngay" (mua 28/12, xem tối 29/12 hoặc 9 giờ 30/12) | `model.ts:133` | Claude chạy lại; GPT và tác tử tìm ra độc lập |
| 3 | Mã rời sàn: không nhắc người giữ về phiên cuối; sau phiên cuối vẫn trả lời như mua được | `model.ts:108,130` | Chạy bằng mã giả; hiện chưa có mã thật nào |
| 4 | Tối trước ngày GDKHQ, chữ vẫn đưa vùng giá theo gốc cũ; khung thì đã ẩn | `extras.ts:46` | Claude chạy lại ra |
| 5 | Rê sang phiên khác thì câu "luật này không đạt" mất, khung giá vẫn còn | `TimeEventsPanel.tsx:54,73` | GPT tìm, Claude đọc mã xác nhận |
| 6 | Mốc quyền lệch nguồn vẫn hiện vùng giá | `extras.ts:43` | GPT tìm, Claude đọc mã xác nhận |
| 7 | Giá thủng đáy nền mà chip vẫn "Vùng xem xét" | `extras.ts:50` | Claude chạy lại ra |
| 8 | Họp hay tiền về rơi vào cuối tuần bị ghi "hôm nay" từ thứ Sáu | `model.ts:151` | Claude chạy lại ra |
| 9 | Khung Tuần: dải ngành bị cụt một tuần, đợt ngắn biến mất | `lanes.ts:57` | Claude chạy lại ra |

Chưa tự kiểm, mức thấp hơn: màu dải ngành không có tên trên điện thoại; chart không tự về khoảng gần khi KQKD lỗi tải; vùng giá không tải lại sau chốt; tiền nhiều đợt cùng ngày GDKHQ gộp một ngày trả; hai nguồn lịch tương lai.

## 2. Số đo quyết định thiết kế
86 mã (lấy cách ba trong lịch KQKD) và VN-Index, giá điều chỉnh từ 2014. Chỉ gồm mã còn niêm yết. Script: `do-mua-vu/`.

| Câu hỏi | Kết quả | Nên |
|---|---|---|
| Vùng mùa vụ khoá đầu năm có đúng trong năm đó? (2018–2024) | 402 vùng: 54,0%; đoạn bất kỳ: 50,3%. Từng năm 40–70% | Không vẽ |
| Khoá năm 2027 ngay thì sao? | 81 vùng: 72 "chưa khác mức thường", 8 chưa có năm kiểm lại, 1 "hơn" | Không vẽ |
| Vùng có ổn định? | Sang năm sau còn 53% | Không vẽ |
| "Từ hôm nay tới mốc sắp tới" có ổn định? | 48/67 mã lúc hiện lúc ẩn trong 10 phiên | Dùng khoảng cố định |
| Các năm trước có báo trước năm sau? | Tháng 4–11: không. Quanh Tết: nhóm hay tăng 60%, hay giảm 46% (2020–2024) | Ghi "chưa kiểm định" |

Dấu vết quanh Tết chưa vững: gom theo năm thì t = 1,76 với 5 năm, chưa đạt; riêng đoạn 28/12 tới 20/01 thì ba nhóm là 52/54/44%.

**Đính chính:** bản nháp ghi VN-Index "10 phiên trước Tết tăng 11/13 năm". Script chỉ đo 9 phiên; đúng 10 phiên là 9/13. Đã bỏ con số này.

## 3. Các ý đã cân nhắc

| Ý | Ai | Quyết định |
|---|---|---|
| Dải vùng mùa vụ trên làn | GPT, tác tử | Bỏ: xem mục 2, và lớp Mùa vụ dưới chart đã vẽ |
| Tra theo tháng dương | GPT vòng 1 | **Nhận một phần:** khoảng "cả tháng tới" cố định. Không đổi theo phiên đang rê |
| Giữ tới mốc sắp tới, mỗi năm một chấm | Tác tử ý tưởng, GPT vòng 2 | **Nhận dải chấm**, bỏ mốc động vì số nhảy và ngày KQKD chỉ là ước tính |
| Quạt đường các năm trên giá | Tác tử ý tưởng | Bỏ: dễ đọc thành giá mục tiêu |
| Cửa sổ cố định 20 phiên trước và sau Tết | Tác tử phản biện | **Nhận** |
| Chỉ hiện quanh Tết, ngoài ra chỉ có liên kết | Tác tử phản biện | **Không nhận:** Mùa vụ cần dùng được cả năm. Khoảng "cả tháng tới" cũng cố định nên không mắc lỗi tác tử nêu |
| Phản ứng quanh KQKD theo quý | GPT | Để sau: câu hỏi khác, ít mẫu |

## 4. Đặc tả

1. **Vạch "Nghỉ Tết (dự kiến)"** trên trục, chung cho mọi mã. Ngoài khung nhìn thì ghi ở mép phải kèm dấu "›". Có lịch chính thức thì bỏ chữ "dự kiến".
2. **Dải Mùa vụ** thay cho nút riêng, xem mục 7. Thẻ mở từ nút "Xem từng năm". Chọn Mùa vụ mới tải lịch sử (34 KB nén, đo với IDC).
3. **Thẻ có các khoảng cố định, mọi mã như nhau:**
   - *Cả tháng tới* theo ngày dương, hiện quanh năm. Trùng số với thẻ tháng ở khối E.
   - *20 phiên trước Tết* và *20 phiên sau Tết*, chỉ hiện từ 40 ngày trước tới 30 ngày sau Tết.
4. **Mỗi năm một chấm.** Chạm vào thì hiện năm và ngày thật. Một màu trung tính, không xanh đỏ; năm gần nhất màu trắng.
5. **Số đếm** chỉ khi có từ 8 năm, luôn đi cạnh mức thường, mức giữa và năm xấu nhất. 5–7 năm chỉ vẽ chấm. Dưới 5 năm ghi "chưa đủ". Mẫu đo: 67 / 10 / 9 mã.
6. **Mức thường:** với Tết là tỷ lệ tăng của mọi đoạn 20 phiên của chính mã; với tháng là tỷ lệ mọi tháng của chính mã. Ghi theo số năm, không ghi %, để không bị đọc thành xác suất.
7. **Không đổi** trạng thái, câu đọc chính, vùng giá, hạn T+2. Không theo phiên đang rê.
8. **Liên kết** sang lớp Mùa vụ cả năm và Sổ kiểm mùa.
9. Cờ mới `FEATURE_TA_TIME_SEASON`, tắt sẵn.

Các ngưỡng 8 năm, 5 năm, 20 phiên là quy ước trình bày, không chọn theo kết quả.

## 5. Lộ trình

| Đợt | Nội dung | Nghiệm thu |
|---|---|---|
| A | Sửa lỗi 1–9 | Mỗi lỗi một bài kiểm hỏng trên mã cũ |
| B | Dải chọn Ngành / Mùa vụ / Ẩn, thẻ từng năm, vạch Tết, sau cờ | 50 mã trùng 100% với phép tính riêng; tháng trùng khối E; chưa chọn Mùa vụ thì 0 yêu cầu mạng mới; bật hay tắt không đổi trạng thái; 390px không tràn |
| C (tuỳ chọn) | Đăng ký trước phép kiểm "nhóm hay giảm quanh Tết" trên toàn bộ mã, gom theo năm | Viết luật trước khi chạy. Kỳ vọng nên thấp |

## 6. Chưa kiểm
Toàn bộ mã; mã đã huỷ niêm yết; mẫu trên điện thoại thật; hai lịch tương lai của chart. Antigravity không dùng vì ghi nhận gần nhất là hết hạn mức tới khoảng 03/01/2027.

## 7. Dải Ngành / Mùa vụ (người dùng đề xuất 28/12)

**Nhận.** Hai nội dung cùng là bối cảnh và dùng chung một chỗ, nên không phải thêm làn. Trên điện thoại, thêm làn thứ tư làm mỗi làn còn khoảng 13px, chữ tràn.

**Dải Mùa vụ vẽ gì** (86 mã, khung nhìn mặc định ngày 28/12):

| Cách | Có gì để xem | Phần tương lai |
|---|---|---|
| Vùng của Sổ kiểm mùa | 21/86 mã trên máy tính, 8/86 trên điện thoại | Trống tới khi khoá năm 2027 |
| **Ô theo tháng** (chọn) | 67/86 mã đủ 8 năm, thêm 10 mã có 5–7 năm | Có ngay tháng 1/2027 |

**Luật**
- Mỗi tháng một ô, ghi "T1: 5/13 năm tăng"; hẹp thì "T1 5/13", hẹp nữa thì "T1". Dưới 8 năm: ô không ghi số đếm. Dưới 5 năm: không vẽ, ghi lý do.
- Tháng đã qua chỉ đếm các năm **trước** nó, không tính chính tháng đang thấy trên chart. Nếu không thì đã biết kết quả rồi mới đếm. Vì vậy ô tháng đã qua có thể ít hơn khối E một năm; ô tháng tới trùng khối E.
- Một màu xám cho mọi ô. Không tô theo "hơn" hay "kém" mức thường: chỉ 26/804 ô khác mức thường (3%), không nhiều hơn mức ngẫu nhiên.
- Câu dưới chart luôn kèm mức thường.
- Khung Tháng: không vẽ. Khung Ngày và Tuần: vẽ.

**Chọn và ghi nhớ**
- Nút đặt ở bảng dưới chart: Ngành · Mùa vụ · Ẩn. Không đặt trên dải: bấm vào chart đang có nghĩa "hỏi mua phiên này", và điện thoại không hiện tên dải.
- Lựa chọn cuối là mặc định cho mọi mã, nhớ trên máy. Lần đầu là Ngành, như hiện nay. Ai đã ẩn dải ngành thì vẫn ẩn.
- Không tự chuyển sang chế độ kia khi thiếu dữ liệu; chỉ ghi lý do. Tự đổi sẽ làm người dùng đọc nhầm dải.
- Hai chế độ khác hình: Ngành là vạch mảnh có màu, Mùa vụ là ô xám có chữ.
- Không đổi trạng thái, không gộp Ngành với Mùa vụ thành điểm.

**Nhược điểm chấp nhận:** không xem được hai dải cùng lúc. Bù lại, khó đọc hai bối cảnh thành hai phiếu xác nhận.

## 8. Nút "Xem từng năm" có làm rối không

Bản mẫu đầu thì có. Đã thu gọn, đo trên mẫu với NT2 (px, phần dưới chart):

| | Đóng | Mở, bản đầu | Mở, bản gọn |
|---|---|---|---|
| Máy tính | 163 | 721 | **343** (thêm 180) |
| 390px | 234 | 1.046 | **531** (thêm 297) |

**Luật**
- Mặc định đóng và là chữ bấm được trong dòng Mùa vụ, không phải nút to. Chỉ có khi chọn Mùa vụ.
- Mỗi khoảng một hàng: tên, dải chấm, số năm tăng cạnh mức thường. Năm xấu nhất chỉ hiện sẵn trên máy tính; điện thoại chạm chấm để xem.
- Ngoài mùa Tết chỉ còn một hàng tháng.
- Mỗi lúc chỉ mở một thẻ: mở "Xem từng năm" thì thẻ cổ tức cũ đóng, và ngược lại.
- Đổi mã thì tự đóng. Không nhớ trạng thái mở.
- Chart giá không đổi kích thước khi mở; phần bên dưới bị đẩy xuống. Đưa vào nghiệm thu đợt B.

## 9. Đã làm (28/12)

PR nháp #872 gồm đợt A và đợt B.

- Đối chiếu trên 86 mã: tháng 1 trùng khối E cả 86; 2.408 đoạn quanh Tết trùng phép tính riêng.
- Bỏ các liên kết sang lớp Mùa vụ và Sổ kiểm mùa nêu ở mục 4, vì mẫu gọn đã duyệt không có.
- VCK không hiện mùa vụ: hai nguồn giá lệch 6,9% quanh 10/03/2026. Chưa xác định nguồn nào đúng.
