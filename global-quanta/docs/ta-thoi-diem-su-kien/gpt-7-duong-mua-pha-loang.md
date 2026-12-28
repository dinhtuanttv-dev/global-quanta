<!-- T-300 · GPT (Codex CLI) · 2026-12-28 06:52 UTC -->

# T-300 — Ba phương án tích hợp Timeline điểm mua và pha loãng

**Chọn phương án 1.** Đặt mỗi khoảng thời gian cạnh sự kiện tạo ra nó. Giữ làn thứ ba để trả lời câu hỏi về T+2. Giữ nguyên dải Ngành / Mùa vụ.

## 1. Quy ước chung

Ba phương án đều dùng một công tắc mới. Tắt thì giao diện trở về như cũ. Không phát sinh yêu cầu mạng mới khi tắt.

| Dữ liệu | Cách gọi trên chart |
|---|---|
| Timeline gần đạt | Khung tham khảo |
| Timeline đạt kiểm định, ngày neo ước tính | Mẫu đạt · Ngày ước tính |
| Timeline đạt kiểm định, ngày neo đã công bố | Mẫu đạt · Ngày đã công bố |
| TO-v1 | Thăm dò cổ tức |
| Pha loãng | Cổ phiếu bổ sung |
| Quyền mua | Quyền mua thêm |

Giữ tên **Timeline điểm mua** trong chú giải. Không dùng chữ “tối ưu” trên hình vẽ.

Không in tỷ lệ thắng của nhóm gần đạt. Không dùng mũi tên mua, dấu xác nhận xanh hoặc nền xanh phủ toàn vùng.

Ngày bán của Timeline ghi là **“Mốc ra theo mẫu”**. Ngày bán được theo T+2 vẫn ghi **“Bán được từ”**. Hai ngày có ý nghĩa khác nhau.

## 2. Phương án 1 — Đặt khoảng thời gian cạnh sự kiện gốc

### Đường dọc

- Tết giữ nhãn. Thay vạch đôi xuyên chart bằng hai vạch ngắn cao 6px ở chân pane giá.
- Hôm nay giữ nhãn. Giảm đường xanh xuống 20% độ đục.
- Rê chuột chỉ hiện con trỏ nét đứt, độ đục 30%.
- Ghim chỉ hiện dấu nhỏ tại phiên được chọn trên làn 3.
- Đổi nút hiện tại thành “Đã ghim 22/01 ×”. Chạm để bỏ ghim.
- Khi con trỏ trùng hôm nay, chỉ giữ một đường.

### Timeline điểm mua

**Làn 1 — Quyền và tiền.** Vẽ W1–W5 bằng một ngoặc ngang mảnh sát mép dưới. Hai đầu ngoặc đánh dấu khoảng mua. Một dấu vuông rỗng đánh dấu mốc ra.

**Làn 2 — Kết quả kinh doanh.** Vẽ E1–E4 bằng cùng quy ước. Giữ khung nét đứt KQKD ở giữa làn.

**TO-v1.** Đánh dấu riêng phiên đầu sau công bố trên thanh quyền hiện có. Dùng chữ “Thăm dò” khi đủ chỗ. Không tô cả khoảng từ công bố tới GDKHQ thành vùng mua.

Tự hiện khi khoảng mua giao với phần chart đang xem. Nếu khung còn xa, hiện một nhãn ở mép phải của làn tương ứng, chẳng hạn “W3 · 14/04 ›”. Chỉ lấy khung sắp tới gần nhất mỗi làn.

Khi người dùng kéo tới tháng 4, nhãn nhường chỗ cho ngoặc thật. Không tự thu nhỏ chart.

Khoảng đã qua chỉ hiện khi kéo xem quá khứ. Chế độ Đang giữ vẫn thấy lịch sự kiện. Ẩn ngoặc mua mặc định.

### Pha loãng

Trên làn 1, nối từ GDKHQ tới ngày niêm yết bổ sung.

- Đầu trái dùng luôn vạch GDKHQ hiện có.
- Thân là dải chấm thưa, cao 3–4px.
- Đầu phải là hình vuông đặc nếu ngày đã xác minh.
- Ngày ước tính dùng đầu mở và dấu `≈`.
- Quyền mua thêm có một nấc riêng tại hạn đăng ký.
- Trước GDKHQ chỉ ghi tỷ lệ cạnh thanh quyền. Không tô giai đoạn chờ cổ phiếu quá sớm.

Tự hiện với đợt từ 10% theo quy tắc PX hiện có. Giữ khi chuyển sang Đang giữ.

### Khi đè nhau

Ưu tiên tạm ngừng giao dịch, GDKHQ, hạn đăng ký và ngày tiền về. Sau đó tới pha loãng, TO-v1, rồi Timeline.

Nếu làn thấp dưới 18px, bỏ chữ và thân ngoặc Timeline tại đoạn giao nhau. Giữ hai đầu ngoặc nếu còn chỗ. Chi tiết nằm trong câu đọc hiện có.

### Câu chữ mẫu

| Mã | Trên làn | Trong câu đọc |
|---|---|---|
| FPT | `W3 · 14/04 ›` | Khung tham khảo 14–29/04/2027. Mốc ra 27/05. GDKHQ ước tính. Bộ Quyết định đang xếp Tránh. |
| IDC | `E2 · 22–27/01` và `W5 · 02/02 ›` | E2 có mốc ra 03/02. W5 kéo dài 02/02–02/03, mốc ra 23/03. Cả hai chỉ để tham khảo. |
| TCB | `CP bổ sung 50%` | Đợt phát hành tỷ lệ 50%. Xem ngày GDKHQ và tình trạng niêm yết bổ sung. |
| BMP | `Mẫu đạt · ≈` | Mẫu lịch sử đạt kiểm định. Ngày GDKHQ vẫn là ước tính. Chưa xác nhận thời điểm thực hiện. |

### Tự phản biện

Làn 1 có thể quá tải. Một mã vừa trả tiền, vừa thưởng cổ phiếu, vừa có W3 sẽ có nhiều ký hiệu.

Ngoặc W dễ bị hiểu thành một phần của thanh hưởng quyền. Vì vậy phải tách hình học rõ. Thanh quyền nằm giữa. Ngoặc Timeline nằm sát mép.

Ưu điểm lớn nhất là IDC có thể hiện đồng thời hai lịch mà người dùng vẫn biết mỗi lịch đến từ đâu.

## 3. Phương án 2 — Gom Timeline vào làn “Nếu mua phiên này”

### Đường dọc

Đặt nút “Đường dọc” trong nhóm điều khiển hiện có. Có ba trạng thái.

- **Gọn** giữ con trỏ mờ và nhãn hôm nay, Tết.
- **Đủ** giữ các đường hiện tại với độ đục giảm một nửa.
- **Ẩn** bỏ đường dọc, giữ nhãn thời gian và con trỏ ngang.

Mặc định Gọn. Khi ghim, viền ô được chọn thay cho vạch trắng.

### Timeline điểm mua

Tất cả W và E nằm ở làn 3.

Giữ nguyên màu nền từng ô T+2. Với phiên thuộc khung Timeline, vẽ một nét ngang ở cạnh trên ô. Nối các ô liên tiếp thành một đoạn.

Dùng chữ W3 hoặc E2 tại đầu đoạn. Mốc ra dùng vạch ngắn ở cạnh dưới. TO-v1 dùng một ô viền kép duy nhất.

Tự hiện khi Chưa có hàng và đang xem khung Ngày. Chỉ vẽ trong phạm vi 60 phiên hiện có. Khung xa hơn dùng nhãn ngày ở mép phải.

Khi Đang giữ, ẩn toàn bộ đoạn mua. Có thể giữ mốc ra của mẫu nếu lô thực sự mua trong khoảng tương ứng. Phải ghi rõ nguồn.

### Pha loãng

Làn 1 giữ thanh quyền. Sau GDKHQ, thanh đổi sang dạng rỗng và kéo tới mốc niêm yết bổ sung. Ghi tỷ lệ ở giữa nếu đủ chỗ.

### Khi đè nhau

Pha loãng và Timeline thuộc hai làn khác nhau.

Trong làn 3, cầu T+2 luôn nổi trên cùng. Nếu W và E cùng phủ một phiên, dùng một đoạn chung có nhãn `W+E`. Câu đọc tách từng khoảng.

Không biến hai mẫu trùng nhau thành mức tin cậy cao hơn.

### Câu chữ mẫu

| Mã | Trên làn | Trong câu đọc |
|---|---|---|
| FPT | `W3 · tháng 4 ›` | Khung tham khảo 14–29/04/2027. Ngày neo ước tính. Quyết định hiện tại là Tránh. |
| IDC | `E2` rồi `W5` | Ngày 02/02 bắt đầu W5. Mốc ra của E2 là 03/02. Đây là hai mẫu riêng. |
| TCB | `50% · CP bổ sung` | Lịch cổ phiếu bổ sung được hiển thị ở làn Quyền và tiền. |
| BMP | `≈ Mẫu đạt` | Khung dựa trên mẫu đạt kiểm định. Ngày thực tế còn có thể đổi. |

### Tự phản biện

Đây là phương án dễ tìm điểm mua nhất.

Nhược điểm cũng lớn nhất. Người dùng có thể hiểu ô T+2 thuận lợi cộng với nét Timeline là khuyến nghị mua.

Trên điện thoại, nét Timeline dễ dính với cầu T+2. Khung Tuần hiện không có làn 3. FPT có thể nằm ngoài cả 60 phiên.

Không chọn phương án này với chất lượng bằng chứng hiện tại.

## 4. Phương án 3 — Hiện mốc trước, mở khoảng theo phiên đang xem

### Đường dọc

Mặc định không có đường dọc cố định trên pane giá.

Hôm nay dùng nhãn sát trục thời gian. Tết dùng ký hiệu ngắt `//`. Con trỏ nét đứt chỉ xuất hiện khi đang tương tác.

Khi ghim, hiện nhãn “Ghim 22/01 ×” cạnh câu đọc. Không giữ đường xuyên chart.

### Timeline điểm mua

Làn 1 nhận W. Làn 2 nhận E.

Bình thường mỗi khoảng chỉ có hai dấu móc nhỏ tại ngày bắt đầu và kết thúc. Không nối thân.

Tự mở thành ngoặc đầy đủ khi:

- Phiên kế tiếp đang nằm trong khoảng.
- Người dùng rê hoặc ghim một phiên thuộc khoảng.
- Khoảng bắt đầu trong năm phiên tới.

Khi mở, hiện thêm mốc ra. Các khoảng khác thu về dấu móc.

TO-v1 chỉ mở ở phiên đầu sau công bố. Nếu phiên đó đã qua, ghi “Đã qua phiên thăm dò”.

### Pha loãng

Làn 1 dùng hai mốc GDKHQ và niêm yết bổ sung. Khi mã đang trong vòng đời PX, tự nối hai mốc thành một thanh có tỷ lệ.

Khi vòng đời kết thúc, thu lại thành hai mốc. Rê vào vùng giữa để xem lại.

### Khi đè nhau

Phiên người dùng ghim được ưu tiên giải thích. Mốc sự kiện thật vẫn giữ nguyên.

Chỉ mở một ngoặc Timeline mỗi làn. Nếu có nhiều khoảng cùng trúng, hiện số lượng và giải thích trong câu đọc.

Pha loãng đang diễn ra luôn giữ thân thanh.

### Câu chữ mẫu

| Mã | Trạng thái bình thường | Khi mở |
|---|---|---|
| FPT | `W3 · 14/04 ›` | 14–29/04/2027. Mốc ra 27/05. Ngày ước tính. Quyết định Tránh. |
| IDC | `E2` và `W5` | Đang xem E2, 22–27/01. Khung W5 kế tiếp bắt đầu 02/02. |
| TCB | `CP bổ sung 50%` | Đang trong vòng đời phát hành 50%. Ngày cuối thanh phụ thuộc tình trạng xác minh. |
| BMP | `≈ Mẫu đạt` | Mẫu đạt kiểm định. GDKHQ chưa được xác nhận. |

### Tự phản biện

Phương án này thoáng nhất trên màn hình nhỏ. GMD đang trong khung sẽ tự mở ngay.

Nhược điểm là người dùng khó biết dấu móc có thể mở. Điện thoại không có thao tác rê. Việc thu mở liên tục khi di chuột cũng dễ gây mất tập trung.

Có thể dùng cách thu gọn này cho phương án 1 khi làn quá thấp.

## 5. Các lỗi logic và bẫy dữ liệu

Các đường dẫn dưới đây tính từ `global-quanta/`.

| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| Bộ nối có thể nhận nhầm đợt ABB | Cao | `backend/src/market/elite/dilution.js:38–42` | Hiện chỉ xét ngày hiệu lực sau GDKHQ và ngày công bố không vượt ngày tính. Chưa đối chiếu ngày công bố của hai đợt. Hạ trạng thái xác minh nếu thông báo niêm yết có trước thông báo phát hành. |
| Một lần niêm yết có thể được nối cho nhiều đợt phát hành | Cao | `backend/src/market/elite/dilution.js:38–51` | Kiểm tra quan hệ giữa các đợt cùng mã. Không tự nhận một ứng viên lớn nhất cho mọi cửa sổ 120 ngày. |
| Số lượng có thể bị đọc thành năm hoặc số khác trong tiêu đề | Cao | `backend/src/market/elite/dilution.js:31` | `qtyOf` lấy chuỗi số đầu tiên từ bốn ký tự. Cần nhận diện số lượng gắn với đơn vị cổ phiếu. |
| Ngày niêm yết bổ sung chưa chắc là ngày giao dịch đầu tiên | Cao | `backend/src/market/events/corpEvents.js:22,42–57` | Nguồn đang lấy `effectiveDate`. Ghi “Niêm yết bổ sung” tới khi xác minh được ngày giao dịch. |
| Ngày ước tính đã qua có thể bị coi là đã niêm yết | Cao | `backend/src/market/elite/dilution.js:68–74` | `listed` được tính bằng so sánh ngày, kể cả ngày ước tính. Sau mốc dự kiến chưa xác nhận, ghi “Quá ngày dự kiến”. |
| Ngày kết thúc vòng đời khác ngày niêm yết | Cao | `backend/src/market/elite/dilution.js:70–74` | `until` cộng thêm năm phiên và bị chặn ở 60 phiên. Không dùng làm đầu phải của thanh niêm yết. |
| Thiếu ngày công bố vẫn được coi là đã biết | Cao | `backend/src/market/elite/dilution.js:32–36` | Không dùng sự kiện thiếu `disclosed` để chứng minh thông tin đã có tại một phiên lịch sử. |
| API chỉ trả một pha đang hoạt động | Trung bình | `backend/src/market/elite/dilution.js:62–76` | Hai đợt chồng nhau có thể mất đợt sau. Đối chiếu danh sách sự kiện gốc trước khi vẽ. |
| API có thể bỏ qua đợt sắp tới còn xa hơn 10 phiên | Trung bình | `backend/src/market/elite/dilution.js:9,65–67` | `NONE` chỉ nói về pha hiện tại. Vẫn giữ mốc phát hành đã công bố trong lịch quyền. |
| Trung vị 31 phiên chưa chắc trùng số API | Trung bình | `backend/src/market/elite/dilution.js:9,61,68,82` | API ưu tiên lịch sử mã, sau đó thị trường, rồi mặc định 25 phiên. Dùng đúng nguồn API. Không cố định 31 phiên. |
| Lấy nhầm nguồn làm mất W1–W5 | Cao | `src/hooks/elite10/useEliteTiming.ts:11–20` | `data.rows` đã thay W bằng TO. Dùng Timeline gốc từ `useGatewayBuyTimeline` hoặc `rawRows`. Đọc TO riêng. |
| Thanh quyền hiện có dễ bị nhận nhầm là TO-v1 | Cao | `src/lib/ta-command-center/timeEvents/lanes.ts:43–45,103–105` | Ô sau công bố đang được tạo cho mọi quyền. Chỉ gắn nhãn TO khi đối chiếu đúng sự kiện từ API TO. |
| TO-v1 có thể đủ điều kiện khi chưa biết phiên vào | Cao | `backend/src/market/events/divRunup.js:73–84` | `qualifies` có thể đúng khi `entryDate` và `limitUp` còn rỗng. Ghi “Chờ xác nhận”. Kiểm tra khả năng bán trước GDKHQ bằng T+2. |
| TO-v1 loại một số đợt tiền đi cùng cổ phiếu | Cao | `backend/src/market/events/divRunup.js:40–49` | Bộ hiện tại loại STOCK/BONUS cách GDKHQ tiền tối đa một ngày lịch. Không tự dựng TO từ tỷ lệ tiền và thanh khoản trên frontend. |
| Gộp quyền làm mất ngày công bố riêng | Cao | `src/lib/ta-command-center/timeEvents/model.ts:41–51` | Cùng GDKHQ dùng ngày công bố sớm nhất. Không lấy ngày này làm ngày bắt đầu TO hoặc pha loãng của mọi thành phần. |
| Rê và ghim dùng chung một vị trí vẽ | Trung bình | `src/components/MainTabs/TaVnIndex/timeEvents/TimeEventsPanel.tsx:58,83–84,135` | Tách trạng thái đang rê và đã ghim. Khi bỏ ghim, xóa cả phiên rê cũ nếu nút ghi “Về phiên kế”. Xóa ghim khi đổi chế độ hoặc khung. |
| Bấm ở pane khác cũng có thể ghim phiên | Trung bình | `src/lib/ta-command-center/TVChartManager.ts:785–789` | Hàm nhận mọi lần bấm có tọa độ. Giới hạn thao tác ghim theo pane và tránh xung đột với công cụ vẽ. |
| Hai lịch tương lai có thể lệch nhau dịp Tết | Cao | `src/lib/ta-command-center/chart/futureDates.ts:29–35`, `src/lib/ta-command-center/timeEvents/lanes.ts:11–20` | Chart chọn ngày bằng lịch quy tắc. Làn dùng lịch Gateway. Dùng cùng ánh xạ phiên cho vẽ và chọn ngày. |
| Trạng thái Timeline có thể còn “trong khung” sau giờ đóng cửa | Trung bình | `backend/src/market/elite/buyTiming.js:51–55`, `src/lib/ta-command-center/timeEvents/model.ts:71` | Đối chiếu `m.next` với ngày cuối khung. Sau giờ đóng cửa phiên cuối, ghi “Đã hết phiên trong khung”. |
| Khung tháng 4 của FPT không lọt màn hình mặc định | Cao | `src/lib/ta-command-center/timeEvents/lanes.ts:53,69–71`, `src/components/MainTabs/TaVnIndex/timeEvents/TimeEventsPanel.tsx:76` | Điện thoại chỉ chừa tối đa 16 phiên. Dùng nhãn mép phải và cho phép chạm để tới khoảng đó. |
| Ngày neo có nhiều loại ước tính | Trung bình | `src/lib/cotuc/buy-timeline.ts:18`, `src/lib/elite10/portfolioBuyCalendar.ts:19–25` | Chỉ coi `CONFIRMED` và `ANNOUNCED` là ngày đã biết. Các giá trị khác cần được giải thích theo nguồn. |

## 6. Ba bẫy diễn giải cần tránh

**Tỷ lệ phát hành khác mức thiệt hại của cổ đông.** Cổ tức cổ phiếu 50% không đồng nghĩa cổ đông mất 50% giá trị. Quyền mua còn phụ thuộc giá phát hành và việc thực hiện quyền. Không ghi “TCB pha loãng mất 50%”.

**Khoảng 26–39 phiên là khoảng giữa của mẫu lịch sử.** Nó không bảo đảm cổ phiếu của đợt hiện tại sẽ về trong khoảng này. Các đợt chưa nối được ngày cũng có thể làm sai lệch phân bố độ trễ.

**Ba dòng đạt kiểm định đều neo ngày ước tính.** Kiểm định mẫu và độ chắc chắn của ngày là hai thuộc tính riêng. BMP phải hiện đồng thời cả hai. Không nâng mức tin cậy khi Timeline trùng PZ, Ngành hoặc Mùa vụ.

## 7. Lựa chọn cuối

Chọn **phương án 1**, dùng cách thu gọn của phương án 3 khi thiếu chỗ.

| Thành phần | Quyết định |
|---|---|
| Pane giá | Giữ PZ. Làm dịu hôm nay. Tết dùng dấu ngắn. Bỏ vạch trắng của phiên chọn. |
| Làn 1 | Quyền hiện có, W1–W5, TO-v1 và vòng đời cổ phiếu bổ sung. |
| Làn 2 | KQKD hiện có và E1–E4. |
| Làn 3 | Giữ nguyên T+2, lô đang giữ và dấu ghim. |
| Dải | Giữ nguyên Ngành / Mùa vụ / Ẩn. |
| Câu đọc | Giải thích khung đang xem, nguồn ngày và trạng thái xác minh. |

### Điều kiện nghiệm thu

- FPT thấy được lịch tháng 4 ngay từ tháng 12 qua nhãn mép phải.
- IDC thấy cả E2 và W5. Hai mốc ra không bị gộp.
- GMD tự hiện khoảng đang diễn ra.
- BMP thấy chữ “ước tính” cùng trạng thái đạt kiểm định.
- TCB thấy vùng cổ phiếu bổ sung ở cả hai chế độ.
- ABB không hiện ngày niêm yết chắc chắn khi quan hệ giữa hai đợt chưa được xác minh.
- MSB phân biệt được GDKHQ, hạn đăng ký và ngày niêm yết.
- Khung 390px không có hai nhãn đè nhau. Làn 11px vẫn giữ được mốc sự kiện chính.
- Chạm phiên trước và sau Tết trả về đúng ngày đang vẽ.
- Tắt công tắc khôi phục giao diện cũ và không gọi thêm API.

Phạm vi kiểm chứng là đọc mã nguồn và đối chiếu số liệu được giao. Chưa tái hiện ABB trên dữ liệu thực hoặc kiểm tra giao diện chạy trên điện thoại. Không sửa hay tạo tệp.
