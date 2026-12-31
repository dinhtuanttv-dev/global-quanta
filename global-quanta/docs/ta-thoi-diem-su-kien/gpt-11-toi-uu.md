<!-- T-309 · GPT (Codex CLI) · 2026-12-28 09:48 UTC -->

# T-309 — Rà 8 điểm tối ưu chỉ báo Thời điểm và sự kiện

Ngày 28/12/2026. Kiểm tra tại commit `a681aa0c`. Nhánh đang mở là `docs/ta-time-toi-uu-t309`, khác tên nhánh được giao nhưng đúng commit.

Đã đọc `corp.json`, chạy trực tiếp các hàm tính phiên, đối chiếu thông báo của VSDC, HOSE và HNX. Không sửa hoặc tạo tệp.

## 1. Độ mới của lịch quyền — Đúng một phần

| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| Kho nạp bốn lần mỗi ngày. Khoảng trống trong giờ giao dịch còn dài. | Cao | `runtime.js:296-297,346-347` | Giữ bốn lượt chính. Thử thêm lượt 09:30 và 14:00. Theo dõi thời gian nạp, lỗi và số đợt phát hiện sớm hơn. |
| Chart mở lâu có thể giữ lịch cũ. | Cao | `TimeEventsPanel.tsx:58,63`; `useCorpEvents.ts:8-12,21-23` | Tự hỏi lại mỗi 15 phút khi chart đang hiện. Hỏi lại khi quay về tab nếu dữ liệu đã cũ. |
| Chưa biết phần chậm thuộc VNDirect hay Gateway. | Cao | `corpEvents.js:45,72-81`; `corpEventsService.js:34-54,68` | Lưu giờ từng lượt thành công, lần đầu thấy từng sự kiện và lượt thành công gần nhất chưa thấy sự kiện đó. |

**Giờ hiện tại, theo giờ Việt Nam**

- Kho VNDirect chạy lúc 07:40, 12:10, 17:40 và 21:05, kể cả ngày nghỉ.
- CafeF cập nhật tin đầu lúc 20:40, quét đêm lúc 22:30.
- Lịch chung tự hỏi lại sau 15 phút. Chart dùng API từng mã, tắt hỏi lại khi quay về tab và không có chu kỳ tự hỏi lại.
- `dedupingInterval` 30 phút chỉ hạn chế yêu cầu trùng.
- Bản dữ liệu được nạp lúc 15:40:14 ngày 28/12. Đây là giờ nạp thực tế, khác giờ hẹn.

**Kiểm lại nhận định 5/8**

Lọc `changes.kind = NEW`, lấy bốn loại `CASH`, `STOCK`, `BONUS`, `RIGHTS`. Ghép với `events` bằng `id`. Tính hạn bằng chính `lastEntry()` và `arrivalOf()`.

| Mã | Công bố theo kho | Vào kho, giờ VN | Hạn mua còn kịp bán | GDKHQ | Kết quả |
|---|---|---|---|---|---|
| LSG | 23/12 | 27/12 20:31 | 22/12 | 25/12 | Muộn |
| VGT | 15/12 | 24/12 12:10 | 22/12 | 25/12 | Muộn |
| GEE | 23/12 | 25/12 11:33 | 24/12 | 29/12 | Muộn |
| SHB | 21/12 | 25/12 11:33 | 24/12 | 29/12 | Muộn |
| KSV | 23/12 | 28/12 11:44 | 23/12 | 29/12 | Muộn |
| BCM | 18/12 | 24/12 12:10 | 25/12 | 30/12 | Kịp |
| IDC | 23/12 | 24/12 12:10 | 30/12 | 05/01 | Kịp |
| VSC | 21/12 | 28/12 11:44 | 30/12 | 05/01 | Kịp |

**Đúng 5/8, tức 62,5% trong mẫu quan sát được.** API chỉ trả 200 thay đổi. Bản ghi cũ nhất là 17:40 ngày 22/12. Chưa đủ căn cứ khẳng định mẫu bao phủ trọn tuần.

KSV có hạn 23/12 vì tạm ngừng giao dịch ngày 24–25/12. Nếu chỉ lùi ba phiên thị trường sẽ tính sai.

**Kiểm tra nguyên nhân**

| Mã | VSDC đã đăng | Hạn còn kịp bán | Nhận xét |
|---|---|---|---|
| [LSG](https://vsdc.vn/vi/ad1/204118) | 17/12 15:21 | 22/12 | Trước hạn. [HNX](https://hnx.vn/vi-vn/m-upcom/tin-tuc/Ngay%20dang%20ky%20cuoi%20cung%20phat%20hanh%20co%20phieu%20cho%20co%20dong%20hien%20huu-645815-0.html) đăng ngày 23/12. |
| [VGT](https://vsdc.vn/vi/ad/204001) | 16/12 09:41 | 22/12 | Trước hạn. |
| [GEE](https://vsdc.vn/vi/ad/204244) | 22/12 14:56 | 24/12 | Trước hạn. |
| [SHB](https://vsdc.vn/vi/ad/204240) | 22/12 14:57 | 24/12 | Trước hạn. |
| [KSV](https://vsdc.vn/vi/ad1/204197) | 21/12 09:47 | 23/12 | Trước hạn. |

Cả năm đợt đều đã có thông báo VSDC trước hạn. Không thể quy cả năm cho doanh nghiệp công bố muộn.

`disclosed` lấy từ `disclosureDate` của VNDirect. Trường này không cho biết lúc VNDirect bắt đầu trả bản ghi. `at` là lúc Gateway phát hiện thay đổi. Chưa tách được hai phần chậm này.

**Hậu quả.** Người dùng có thể chỉ biết lịch khi đã hết cơ hội bán trước ngày quyền.

**Hiển thị.** Chữ xám trong thẻ Mốc. Khi quá lịch nạp dự kiến, hiện ngay trên thanh Quyền và tiền.

- Đầy đủ: “Kho cập nhật 15:40 ngày 28/12.”
- Điện thoại: “Kho 15:40 · 28/12”.
- Khi chậm: “Lịch quyền có thể chưa cập nhật.”

**Rủi ro.** Tăng số lần gọi VNDirect có thể tăng lỗi và tải máy chủ. Kho vừa nạp vẫn có thể thiếu quyền. Nên đo độ trễ trước khi tăng mạnh tần suất.

**Mức công: vừa.** Tích hợp thêm nguồn chính thức là việc lớn.

## 2. Đưa quyền chỉ CafeF có lên chart — Đúng một phần

| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| VSC thiếu quyền mua 2:1. | Cao | `corp.json`, ID `126595.VN`; `model.ts:37-51` | Cho phép cùng ngày có cả cổ tức cổ phiếu và quyền mua. Giữ riêng từng loại quyền. |
| Bộ đọc CafeF bỏ sót thông báo này. | Cao | `corpEvents.js:146-155` | Nhận diện thêm thông báo ĐKCC và quyền mua. Đối chiếu theo mã, loại quyền và ngày. |
| Chart không nhận `cafefOnly`. | Cao | `corpEventsService.js:68,110`; `useCorpEvents.ts:21-23` | Trả thông tin bổ sung qua API từng mã khi bật công tắc. |

**Đã xác minh VSC.** [Thông báo VSDC ngày 23/12](https://vsdc.vn/vi/ad1/204296) xác nhận:

- ĐKCC ngày 06/01/2027.
- Cổ tức cổ phiếu 20:1, tương đương 5%.
- Quyền mua 2:1, giá 10.000 đồng/cổ phiếu.
- Đăng ký và nộp tiền từ 13/01 đến 22/02/2027.

GDKHQ 05/01 phù hợp với ngày ĐKCC và bản ghi cổ tức hiện có.

Trong `corp.json`, VSC chỉ có `STOCK/STOCKDIV`, tỷ lệ 5%. Tin CafeF ngày 25/12 nằm trong `check.source`, mức `ANNOUNCED_2`. Toàn bộ `cafefOnly` rỗng.

Có ba nguyên nhân bỏ sót:

1. Tiêu đề ghi ĐKCC, không ghi GDKHQ.
2. Tiêu đề không chứa ngày cụ thể.
3. Bộ loại trùng bỏ mọi quyền trong khoảng ±5 ngày nếu đã có một đợt cổ tức hoặc quyền mua cùng mã.

Chỉ nối `cafefOnly` vào chart vẫn không giải quyết được VSC.

**Hậu quả.** Người giữ VSC chỉ thấy phần nhận thêm 5%. Họ có thể bỏ qua quyền mua cần đăng ký và nộp tiền.

**Hiển thị.** Thanh Quyền và tiền. Chữ trắng khi đã xác minh. Chữ vàng nhạt, nét đứt và dấu hỏi khi mới có tin.

- Đầy đủ: “05/01 · Cổ tức CP 5% và quyền mua 2:1”.
- Điện thoại: “05/01 · CP 5% + quyền 2:1”.
- Chưa xác minh: “CafeF có tin quyền mua, chưa rõ ngày.”
- Điện thoại: “Quyền mua? · CafeF”.
- Thẻ Mốc: “Giá 10.000 đ/CP. Đăng ký từ 13/01 đến 22/02.”

**Rủi ro.** Nhầm ĐKCC với GDKHQ. Nhầm phương án phát hành với đợt đã chốt. Đếm trùng khi VNDirect bổ sung. Tin chưa xác minh chỉ dùng để nhắc, chưa tính hạn, lợi suất hoặc màu xanh.

**Mức công: lớn.**

## 3. Tránh cảnh báo bán giả khi giá đổi gốc — Đúng

| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| Có lịch quyền thì đã chặn so sánh mức sai cũ. Thiếu riêng một đợt quyền vẫn có thể báo bán. | Cao | `model.ts:145-154` | Kiểm tra cùng gốc giá trước khi đánh giá mức sai. |
| Khi thiếu lịch, câu ngắn nhất làm mất thông tin chưa kiểm được quyền. | Cao | `say.ts:30-31` | Giữ cảnh báo về độ tin cậy ở mọi độ dài. |
| Kiểm tra hai nguồn giá hiện chỉ phục vụ mùa vụ. | Trung bình | `TimeEventsPanel.tsx:75-79,113-114` | Dùng bằng chứng điều chỉnh giá độc lập cho lô đang giữ. |

**Đã tái hiện.** Dùng lô giả định mua 24/12, mức sai 34.000 đồng, đóng cửa 25/12 là 33.000 đồng.

- Có quyền LSG ngày 25/12 → “Cần nhập lại mức sai”.
- Bỏ quyền đó nhưng giữ một sự kiện khác của mã → “Cảnh báo bán”.
- Kho trả danh sách rỗng và bật giao diện trên chart → “Dưới mức sai”.

Rủi ro có thật. Chưa có dữ liệu giá trong `corp.json` để đếm số cảnh báo giả đã xảy ra.

Tài liệu `03_DUONG_MUA_PHA_LOANG.md:84` cũng ghi nhận sai khác giá quanh quyền mua của MSB, BAF, SCL và ABB.

**Hậu quả.** Người dùng có thể hiểu điều chỉnh kỹ thuật là giá giảm thực.

**Hiển thị.** Thanh Lô đang giữ và câu dưới thanh. Màu vàng, dấu hỏi. Đường mức sai cũ chuyển nét mờ khi có bằng chứng đổi gốc.

- Đầy đủ: “Giá có thể đã đổi gốc. Cần kiểm lại mức sai.”
- Điện thoại: “Giá đổi gốc? Kiểm lại mức sai”.
- Khi chỉ thiếu lịch: “Dưới mức sai, chưa kiểm được quyền.”
- Điện thoại: “Dưới mức sai · chưa rõ quyền”.

**Rủi ro.** Giá giảm mạnh thực sự cũng có thể giống điều chỉnh quyền. Không dùng riêng tỷ lệ giảm giá để tắt cảnh báo. Cần đối chiếu hệ số điều chỉnh, giá tham chiếu hoặc lịch sử giá cùng phiên. Giữ thông tin giá thủng mức sai nếu chỉ thiếu lịch, theo `04_BO_BANG.md:64`.

**Mức công: vừa đến lớn.**

## 4. Cảnh báo, hạn chế giao dịch và cắt ký quỹ — Đúng một phần

| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| Backend có phân loại nhưng dữ liệu hiện tại không đủ xác định các diện đang hiệu lực. | Cao | `corpEvents.js:23-29,57`; `corpEventsService.js:64-68` | Kiểm tra lịch sử từng mã, ngày bắt đầu, ngày kết thúc và thông báo gỡ. |
| Hai tình trạng khác nhau cùng mang `cat=HALT`. | Cao | `corpEvents.js:27`; `corpFacts.ts:14-23` | Luôn kiểm tra cả `type`. Chỉ `suspend` được coi là tạm ngừng hoàn toàn. |

Bản ngày 28/12 có 249 sự kiện thuộc 102 mã. Khoảng dữ liệu từ 21/12/2026 đến 01/02/2028.

| `cat` | `type` | Ý nghĩa | Số mã trong `events` |
|---|---|---|---:|
| `WARNING` | `alert` | Cảnh báo | 0 |
| `CONTROL` | `control` | Kiểm soát | 0 |
| `HALT` | `halt` | Hạn chế hoặc kiểm soát đặc biệt | 0 |
| `HALT` | `suspend` | Tạm ngừng | 33 |
| `NOTICE` | `noticed` | Nhắc nhở công bố thông tin | 0 |
| `NO_MARGIN` | `nomargin` | Không đủ điều kiện ký quỹ | 0 |
| `MARGIN_OK` | `eligibleMargin` | Được ký quỹ trở lại | 0 |

Cả 33 mã tạm ngừng đều do chuyển từ HNX sang HOSE. Ngày bắt đầu 24/12, kết thúc 25/12, niêm yết HOSE ngày 28/12. **Không còn mã nào trong 33 mã này đang tạm ngừng vào 28/12.**

Nhật ký thay đổi còn có APS. Không nên cộng APS vào số mã hiện hành.

Số 0 trong bảng chỉ phản ánh cửa sổ dữ liệu đã tải. Một quyết định có hiệu lực từ trước 21/12 vẫn có thể đang áp dụng.

**Hậu quả.** Gắn nhãn sai có thể khiến người dùng hiểu nhầm mã bị cấm giao dịch hoặc không được vay.

**Hiển thị.** Gắn chữ vào thanh Nếu mua phiên này hoặc Lô đang giữ. Vàng cho cảnh báo, kiểm soát và ký quỹ. Hồng cho tạm ngừng đã xác nhận.

| Trạng thái | Đầy đủ | Điện thoại |
|---|---|---|
| Cảnh báo | “Đang thuộc diện cảnh báo” | “Cảnh báo” |
| Hạn chế | “Giao dịch bị hạn chế” | “Hạn chế GD” |
| Ký quỹ | “Không đủ điều kiện ký quỹ” | “Không ký quỹ” |
| Tạm ngừng | “Tạm ngừng đến hết 25/12” | “Ngừng đến 25/12” |

Thẻ Phiên ghi nguồn, ngày hiệu lực và phạm vi hạn chế. Chưa rõ hiệu lực thì chỉ ghi “Có thông báo ngày …, chưa rõ hiệu lực”.

**Rủi ro.** Hạn chế giao dịch có thể chỉ áp dụng một số phiên. Danh sách cho vay của từng công ty chứng khoán cũng có thể khác nhau. Không tự suy ra trạng thái hiện hành từ một thông báo cũ.

**Mức công: lớn.** Nên kiểm tra độ phủ nguồn trước khi làm giao diện.

## 5. Ghi phần trăm cổ tức và dùng màu trung tính dưới 3% — Đúng một phần

| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| Thanh hiện số đồng nhưng thiếu tỷ suất theo giá. | Trung bình | `model.ts:48,54`; `lanes.ts:49-50` | Hiện tỷ suất tiền mặt theo giá đóng cửa gần nhất cùng gốc. |
| Ngưỡng 3% có dữ liệu mô tả nhưng chưa chứng minh là ranh giới quyết định. | Trung bình | `divRunup.js:13,64-70,133`; `00_BA_Y_TUONG.md:15` | Chỉ dùng để giảm độ nổi của nhãn tiền mặt. |

**Phải phân biệt hai loại phần trăm.**

Trong 11 đợt tiền mặt của `corp.json`, trường `ratio` thể hiện tỷ lệ theo mệnh giá. Ví dụ SHB trả 600 đồng, `ratio=6`. [VSDC xác nhận](https://vsdc.vn/vi/ad/204240) đây là 6% mệnh giá 10.000 đồng.

Tỷ suất theo thị giá phải tính bằng tiền trên mỗi cổ phiếu chia cho giá cổ phiếu cùng đơn vị. `corp.json` không có giá nên chưa đếm được bao nhiêu đợt dưới 3% thị giá.

**Căn cứ ngưỡng 3%.** Nghiên cứu trong repo ghi nhận lợi suất vượt VN-Index khi giữ thêm năm phiên qua GDKHQ:

| Tỷ suất cổ tức | Trung bình | Khoảng tin cậy |
|---|---:|---:|
| Dưới 3% | −0,10% | −0,65% đến +0,47% |
| Từ 3% đến dưới 5% | −0,65% | −1,37% đến +0,04% |
| Từ 5% | −2,51% | −3,53% đến −1,62% |

Hai nhóm đầu đều có khoảng tin cậy chứa 0. Chưa có bằng chứng về bước thay đổi rõ rệt tại 3%. Mốc 5% có cơ sở mô tả mạnh hơn và đã được dùng tại `model.ts:159`.

**Hậu quả.** Hiện “600 đ · 6%” mà không nói mẫu số dễ khiến người dùng hiểu sai lợi suất.

**Hiển thị.** Thanh Quyền và tiền. Dưới 3% dùng chữ xám sáng. Từ 3% dùng chữ trắng. Giữ nguyên màu thời gian trên thanh thứ ba.

Ví dụ giả định giá đóng cửa 25.000 đồng:

- Đầy đủ: “600 đ/CP · 2,4% theo giá đóng cửa”.
- Điện thoại: “600 đ · 2,4%”.
- Thẻ Mốc: “6% mệnh giá. Tương đương 2,4% theo giá 25.000 đ, trước thuế.”

**Rủi ro.** Giá thay đổi làm tỷ suất đổi nhóm. Dùng giá đã điều chỉnh sai gốc có thể làm tỷ suất sai. Đợt có cả tiền và cổ phiếu vẫn phải giữ đủ thông tin. Thiếu giá thì chỉ hiện số đồng.

**Mức công: nhỏ đến vừa.**

## 6. Lịch nghỉ 27/07 và 24/11/2027 — Đúng

| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| Quy tắc lịch ở cả frontend và backend đều thiếu hai ngày nghỉ chính thức. | Cao | `vn-trading-calendar.ts:162-183`; `tradingCalendar/vnHolidays.js:39-55` | Bổ sung lịch chính thức năm 2027 và kiểm tra đồng bộ các nơi tính phiên. |
| Gateway có lớp lịch chính thức riêng. Chưa xác nhận được dữ liệu triển khai thực tế. | Trung bình | `runtime.js:379-381`; `tradingCalendarService.js:33-40`; `vn-trading-calendar.ts:211-220` | Kiểm tra kết quả lịch Gateway và lịch dự phòng độc lập. |

Đã xác minh bằng hai thông báo chính thức:

- [HOSE, ngày 11/12/2026](https://www.hsx.vn/lich-giao-dich/hose--thong-bao-ve-viec-cong-bo-lich-nghi-giao-dich-trong-nam-2027/2520608).
- [HNX, ngày 15/12/2026](https://hnx.vn/vi-vn/chi-tiet-lich-nghi-gd-60024060.html?_page=1).

Cả hai sở đều nghỉ giao dịch thứ Ba 27/07/2027 và thứ Tư 24/11/2027.

Đã chạy `ruleHolidays(2027)` ở cả hai phía. Kết quả có 11 ngày nghỉ trong tuần. Lịch hai sở có 13 ngày. Chênh đúng hai ngày trên.

| Phiên mua | T+2 theo quy tắc hiện tại | T+2 theo lịch chính thức |
|---|---|---|
| 26/07/2027 | 28/07 | 29/07 |
| 23/11/2027 | 25/11 | 26/11 |

**Hậu quả.** Hàng có thể được báo về sớm một phiên. Hạn mua cuối và màu xanh cũng có thể sai.

**Hiển thị.** Không thêm hàng nghỉ lễ. Cập nhật trực tiếp ngày hàng về và hạn trên thanh Nếu mua phiên này. Chữ xám trong câu giải thích hoặc thẻ Phiên.

- Đầy đủ: “Hàng về chiều 29/07 do nghỉ giao dịch 27/07.”
- Điện thoại: “Về 29/07 · nghỉ 27/07”.

**Rủi ro.** Chỉ sửa lịch dự phòng có thể vẫn sai khi Gateway trả lịch thiếu. Không áp dụng hồi tố cho các năm trước. Cần giữ nguyên bộ kiểm chứng 2017–2026.

**Mức công: nhỏ.** Nên làm sớm.

## 7. Câu ngắn trên điện thoại — Đúng

| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| “Chưa có mốc” mơ hồ. Hai dạng ngắn bỏ chữ “Nếu”. | Trung bình | `say.ts:19-22`; `04_BO_BANG.md:79,86` | Giữ câu giả định ở mọi độ dài. Dùng “chưa thấy quyền” khi đã tải được lịch. |
| Câu ngắn nhất vẫn có thể tràn. | Trung bình | `say.ts:41-42`; `OnChart.tsx:21,31,40`; `timeEvents.css:63` | Đo bề ngang thực của pane. Có thêm dạng dự phòng rất ngắn. |

**Đề xuất câu trên thanh Nếu mua phiên này và câu dưới thanh**

| Trạng thái | Đầy đủ | Điện thoại |
|---|---|---|
| Chưa thấy quyền | “Nếu mua 30/12, hàng về chiều 04/01. Chưa thấy quyền.” | “Nếu mua 30/12, chưa thấy quyền” |
| Kịp | “Nếu mua 30/12, hàng về chiều 04/01, kịp bán trước GDKHQ 05/01.” | “Nếu mua 30/12, còn kịp” |
| Không kịp | “Nếu mua 31/12, hàng về 05/01, không kịp bán trước ngày quyền.” | “Nếu mua 31/12, không kịp” |
| Lệch nguồn | “Nếu mua 30/12, chưa thể tính hạn vì ngày quyền lệch nguồn.” | “Nếu mua 30/12 · lệch nguồn” |
| Phiên đã qua | “Nếu đã mua 30/12, hàng về chiều 04/01.” | “Nếu đã mua 30/12, về 04/01” |

Màu xám khi chưa thấy quyền. Xanh dương duy nhất khi kịp bán. Vàng khi không kịp. Xám kèm dấu hỏi khi lệch nguồn.

**Kiểm tra bề ngang.** Công thức hiện tại là `0,8 × chiều rộng pane − 46`.

- Pane 390 px có ngân sách chữ 266 px.
- Pane 320 px có ngân sách chữ 210 px.
- “Nếu mua 30/12, chưa thấy quyền” có 30 ký tự. Ước lượng dự phòng của mã là 195 px. Đo thử Arial đậm 12 px được 187 px.
- Dạng hẹp hơn “Nếu mua, chưa thấy quyền” có 24 ký tự, ước lượng 156 px.

Chưa kiểm trực tiếp bằng trình duyệt với Outfit/Inter trên màn hình 390 px. Chiều rộng pane thực tế có thể nhỏ hơn màn hình do trục giá và lề.

**Rủi ro.** Câu ngắn mất ngày hàng về. Giữ ngày đó trong thẻ Phiên. Không dùng “chưa thấy quyền” cho trường hợp lỗi tải lịch. Cần sửa kỳ vọng câu chữ tại `onchart.test.ts:17` và kiểm tra tràn bằng kích thước thực.

**Mức công: nhỏ.**

## 8. Nhắc theo hạn mua cuối còn kịp bán — Đúng một phần

| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| Mô hình và thanh đã tính hạn mua cuối. | Ghi chú | `model.ts:85-98,117-121`; `lanes.ts:57-59,166-167` | Dùng lại `lastEntry()`. Không tạo công thức mới. |
| Câu ngắn và danh sách mốc chưa ưu tiên hạn này. | Cao | `say.ts:19-22`; `model.ts:169-175` | Nhắc trong câu đang có. Thay phần chữ phụ của mốc quyền bằng hạn tương ứng khi chưa có hàng. |

**Ví dụ IDC và VSC**

- GDKHQ 05/01/2027.
- Phiên cuối còn quyền 04/01.
- Hạn mua còn kịp bán 30/12/2026.
- Mua 30/12 thì hàng về chiều 04/01.
- Mua 31/12 thì hàng về 05/01, đã qua phiên cuối còn quyền.

**Hậu quả.** Nhắc sát GDKHQ có thể muộn hai phiên đối với người chưa có hàng.

**Hiển thị.** Thanh Nếu mua phiên này. Nhắc từ phiên liền trước hạn và ngay ngày hạn. Sau giờ khớp tính theo `m.next`.

| Thời điểm | Đầy đủ | Điện thoại |
|---|---|---|
| Trước hạn | “Nếu mua đến 30/12, hàng còn về kịp bán trước 05/01.” | “Nếu mua đến 30/12, còn kịp” |
| Đúng hạn | “Nếu mua hôm nay, đây là phiên cuối còn kịp bán trước 05/01.” | “Nếu mua hôm nay, còn kịp” |
| Qua hạn | “Nếu mua 31/12, hàng không về kịp để bán trước 05/01.” | “Nếu mua 31/12, không kịp” |
| Đang giữ | “04/01 là phiên cuối còn quyền.” | “Còn quyền đến 04/01” |

Xanh dương khi kịp. Vàng khi không kịp. Lô đang giữ dùng trắng hoặc vàng khi gần phiên cuối còn quyền.

**Rủi ro.** Dễ nhầm hạn mua còn kịp bán với hạn nhận quyền hoặc hạn đăng ký mua cổ phiếu phát hành thêm. Khi lệch nguồn, chưa rõ ngày giao dịch lại hoặc thiếu lịch thì không khẳng định còn kịp. Không dùng phép trừ cố định ba ngày.

**Mức công: nhỏ đến vừa.**

## Thứ tự nên làm

| Ưu tiên | Điểm | Lý do | Công |
|---|---|---|---|
| 1 | 3 — Chặn cảnh báo bán giả | Ảnh hưởng trực tiếp người đang giữ | Vừa đến lớn |
| 2 | 6 — Lịch nghỉ chính thức | Đã xác minh, sửa ít, ảnh hưởng toàn bộ phép tính phiên | Nhỏ |
| 3 | 1 — Làm mới lịch và đo độ trễ | 5/8 đợt trong mẫu vào kho muộn | Vừa |
| 4 | 2 — Quyền bổ sung, ưu tiên VSC | Đã xác nhận thiếu quyền mua thật | Lớn |
| 5 | 8 — Nhắc đúng hạn | Đã có hàm tính, hiệu quả sử dụng rõ | Nhỏ đến vừa |
| 6 | 7 — Câu điện thoại | Làm cùng điểm 8 để kiểm tra chung | Nhỏ |
| 7 | 5 — Tỷ suất và màu trung tính | Có ích khi xác định đúng mẫu số | Nhỏ đến vừa |
| 8 | 4 — Trạng thái giao dịch và ký quỹ | Cần xác minh độ phủ và hiệu lực trước | Lớn |

Riêng VSC nên xử lý dữ liệu sớm vì hạn còn kịp bán là 30/12, chỉ còn hai phiên sau ngày rà soát.

## Lỗi khác phát hiện

| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| **Đã tái hiện báo bán được ngay vào sáng T+2.** Lô DHC mua 24/12, lúc 10:00 ngày 28/12. `readLot` ghi “Bán được từ chiều nay”. `sayLot` lại ghi “bán được ngay”. | Cao | `model.ts:134-142`; `say.ts:28-31,38` | Dùng chung hàm xác định thời điểm bán được. Kiểm tra trước và sau 13:00, tạm ngừng và chuyển sàn. |
| **Nhãn hạn cũ có thể đi cùng ô xanh của đợt sau.** Đã tái hiện bằng VSC và một quyền giả định ngày 20/01. Ngày 31/12 vẫn tạo nhãn “kịp tới 30/12”, trong khi ô xanh thuộc đợt tháng 1. | Cao | `lanes.ts:57-59,167` | Gắn từng nhãn với đúng đợt và đúng đoạn ô xanh. Không vẽ hạn đã qua bên cạnh đợt sau. |
| Đúng ngày GDKHQ, `rightFrom()` chọn đợt vừa hết quyền và có thể che đợt kế tiếp. | Trung bình | `model.ts:84,95,123-124`; `say.ts:21` | Tách đợt vừa hết quyền và đợt kế tiếp cần tính hạn. |
| Nhãn điện thoại của đợt hỗn hợp luôn ghi “+ cổ phiếu”, kể cả khi phần bổ sung là quyền mua. | Trung bình | `lanes.ts:49-50` | Giữ tên “quyền mua”. Khi thiếu chỗ, dùng “+ quyền mua” hoặc “+ 2 quyền”. |
| Đường mức sai cũ vẫn được truyền sang chart khi mô hình đã yêu cầu nhập lại do đổi gốc. | Cao | `TimeEventsPanel.tsx:87,114`; `lanes.ts:43` | Ẩn hoặc làm mờ mức cũ và ghi rõ “Mức cũ, khác gốc giá”. |
| Lịch chung chỉ lấy sự kiện có ngày trọng tâm từ bảy ngày trước. Có thể bỏ sót đợt đã GDKHQ nhưng chưa trả tiền, hoặc trạng thái pháp lý còn hiệu lực. | Trung bình | `corpEventsService.js:64-68`; `corpEvents.js:63` | Khi cần xác định hiệu lực, dùng lịch sử từng mã và ngày kết thúc. Không suy ra trạng thái từ riêng cửa sổ lịch chung. |

## Điều kiện nghiệm thu chung

- Mọi tính năng mới đặt sau công tắc. Tắt công tắc thì giữ hành vi cũ và không phát sinh yêu cầu mạng mới.
- Giữ ba thanh, dải ngành, câu đọc và thẻ hiện có. Không thêm bảng, hàng hoặc thanh.
- Xanh dương chỉ mang nghĩa kịp bán trước ngày quyền.
- Giữ nguyên công thức bộ lọc, Timeline và các nghiên cứu đã đăng ký.
- Kiểm tra tối thiểu IDC, VSC, KSV, LSG, DHC, một mã thiếu lịch, một mã lệch nguồn và một mã có hai đợt gần nhau.
- Kiểm tra trước và sau 13:00, 14:45, 15:00. Kiểm tra ngày nghỉ, đổi năm và màn hình 390 px.
- Chưa đo được thời điểm VNDirect thực sự đưa từng sự kiện lên API. Chưa xác minh cấu hình lịch nghỉ đang chạy trên Gateway. Chưa kiểm giao diện bằng trình duyệt thật.

**Phạm vi hoàn thành:** chỉ đọc và kiểm chứng. Không thay đổi tệp nào trong repo.
