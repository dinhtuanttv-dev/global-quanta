# T-296 — Đưa Mùa vụ vào Thời điểm và sự kiện

**Khuyến nghị chọn phương án 2, tra mùa vụ theo tháng của phiên đang xem.** Cách này có ích ngay ngày 28/12/2026, khi người dùng nhìn sang tháng 1/2027 nhưng sổ kiểm mùa chưa thể khoá vùng mới.

## 1. Sáu điểm yếu của chỉ báo hiện tại

| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| Lô về chiều T+2 có thể báo “Bán được ngay” từ buổi sáng vì chỉ so ngày bán được với phiên kế tiếp. | Cao | `global-quanta/src/lib/ta-command-center/timeEvents/model.ts:133` | Phân biệt ngày hàng về, buổi giao dịch và thời điểm hiện tại. |
| Chọn phiên sau ngày huỷ niêm yết vẫn có thể nhận câu tính hàng về bình thường. Điều kiện chặn chỉ xét `d <= m.exit.date`. | Cao | `global-quanta/src/lib/ta-command-center/timeEvents/model.ts:108-111` | Chặn cả phiên sau ngày giao dịch cuối nếu đã xác nhận huỷ niêm yết. |
| Ngày quyền lệch nguồn vẫn có thể hiện vùng THĂM DÒ, dù đặc tả yêu cầu ưu tiên thiếu dữ liệu. | Cao | `global-quanta/src/lib/ta-command-center/timeEvents/extras.ts:43-48` | Kiểm tra xung đột của mốc quyền gần nhất trước khi trả vùng giá. |
| Khi rê sang phiên khác, câu giải thích và bằng chứng PZ biến mất nhưng khung giá vẫn được truyền xuống chart. | Trung bình | `global-quanta/src/components/MainTabs/TaVnIndex/timeEvents/TimeEventsPanel.tsx:53-56,73,108` | Dùng chung điều kiện hiển thị cho khung, nhãn và bằng chứng. |
| Gộp nhiều khoản tiền cùng ngày GDKHQ bằng tổng tiền nhưng lấy ngày trả sớm nhất, dễ hiểu nhầm toàn bộ tiền về cùng ngày. | Trung bình | `global-quanta/src/lib/ta-command-center/timeEvents/model.ts:45-47,155` | Giữ danh sách khoản tiền theo từng ngày trả. |
| Ngày tương lai dưới con trỏ dùng lịch quy tắc, còn vị trí làn dùng lịch Gateway. Hai ngày có thể lệch khi lịch nghỉ khác nhau. | Trung bình | `global-quanta/src/lib/ta-command-center/chart/futureDates.ts:29-35` và `global-quanta/src/lib/ta-command-center/timeEvents/lanes.ts:10-17` | Dùng chung ánh xạ phiên tương lai cho thao tác chọn và vẽ làn. |

## 2. Đúng ba phương án tích hợp

Quy ước chung cho cả ba phương án là cờ riêng mặc định tắt, không cộng điểm, không đổi trạng thái, không tác động vùng giá hay hạn T+2. Mọi số liệu chỉ mang tính mô tả. Các số trong câu mẫu dưới đây là minh hoạ.

### Phương án 1 — Dải vùng mùa vụ đã kiểm lại

**Giao diện**

- Máy tính thêm một dải mảnh dưới dải ngành, chỉ vẽ phần vùng giao với khung đang xem. Dùng nét đứt trung tính, không tô xanh đỏ.
- Điện thoại chỉ hiện một dòng chữ, chạm để xem kết quả kiểm lại.

**Dữ liệu và luật**

Dùng `buildSeasonLedger` với chuỗi ngày đã đóng và đối chiếu như khối E. Giữ nguyên SKM-1, cửa sổ 28 ngày, năm điểm bắt đầu liên tiếp, ngưỡng trung vị 2%. Hiện `hits/checks`, mức thường và kết luận sẵn có. Không lấy 5/5 làm bằng chứng.

Mã hiện cho phép 4/4 khi thiếu một năm (`seasonPath.ts:75-77`). Nếu sản phẩm yêu cầu đúng 5/5 thì ẩn vùng thiếu năm ở tầng hiển thị, giữ nguyên công thức.

**Giao năm và Tết**

Ngày 28/12 chỉ vẽ vùng 2026 đã qua. Để trống phần 2027 tới khi có phiên cuối năm 2026 đã đóng và sổ chuyển năm. Vùng tháng 1–2 kèm cảnh báo lệch Tết, ngày nghỉ 2027 ghi dự kiến.

**Câu mẫu**

> Các vùng năm 2026 đã đi qua. Vùng năm 2027 chưa được khoá.

**Nhược điểm lớn nhất:** phần tương lai trống đúng lúc người dùng muốn xem nhất. Dải cũng dễ bị hiểu thành vùng giao dịch và trùng T-253.

### Phương án 2 — Tra mùa vụ theo phiên đang xem

**Giao diện**

- Máy tính thêm một dòng trong phần bối cảnh, cập nhật theo tháng của phiên đang rê hoặc ghim. Mặc định theo phiên kế tiếp.
- Điện thoại chạm phiên để đổi nội dung. Chạm “Mùa vụ” để mở chi tiết trung vị, cỡ mẫu và chất lượng dữ liệu.
- Không thêm làn hay thu nhỏ chart giá.

**Dữ liệu và luật**

Dùng `seasonTimeV2(reference, false)` và lấy đúng `months[tháng - 1]`. Tái sử dụng `buildLongSeries` để đối chiếu nguồn dài. Loại tháng chưa hoàn tất, kiểm tra hai đầu kỳ theo logic hiện có (`seasonTimeV2.ts:251-317`).

- Dưới 10 mẫu chỉ hiện số mẫu và lý do thiếu.
- 10–19 mẫu hiện trung vị, ghi mẫu ít.
- Từ 20 mẫu mới thêm tỷ lệ tháng tăng nếu trường tương ứng hợp lệ.
- Giữ cảnh báo chất lượng nguồn. Không chạy bootstrap lúc rê chuột.

**Giao năm và Tết**

Chạm tháng 1/2027 vào ngày 28/12/2026 sẽ xem các tháng 1 lịch sử đã hoàn tất. Không cần tạo vùng SKM-1 năm 2027. Tháng 1–2 luôn nhắc Tết xê dịch 21/01–20/02 và giữ nhãn lịch nghỉ dự kiến.

**Câu mẫu**

> Tháng 1 trong 12 năm trước có trung vị +1,3%. Tết đổi ngày nên nhịp từng năm có thể lệch.

**Nhược điểm lớn nhất:** thống kê cả tháng dễ bị suy diễn thành lợi suất từ phiên đang chọn đến cuối tháng. Phải ghi rõ “cả tháng dương lịch”.

### Phương án 3 — Mùa vụ quanh công bố KQKD

**Giao diện**

- Máy tính đặt nút “Các quý trước” cạnh mốc KQKD, mở biểu đồ nhỏ phản ứng giá quanh công bố.
- Điện thoại mở thẻ dọc khi chạm mốc, mỗi cửa sổ một dòng.

**Dữ liệu và luật**

Chỉ khi mở mới gọi `useSeasonalityBundle(ticker)`. Đọc `items["stats:q"]` đúng quý tài chính, dùng các cửa sổ có sẵn E1–E4, lần lượt từ phiên −10 đến −1, −2 đến +3, +2 đến +7 và +3 đến +20.

Hiện số kỳ và thống kê có sẵn, dưới 8 kỳ ghi mẫu ít. Không chọn cửa sổ tốt nhất, không hiện nhãn ĐẠT hay THEO DÕI. Thiếu dữ liệu hoặc nguồn cũ phải ghi rõ.

**Giao năm và Tết**

Công bố Q4/2026 trong tháng 1/2027 vẫn so với Q4 các năm trước. Neo theo ngày công bố thực tế của từng kỳ. Ngày ước tính và lịch nghỉ dự kiến không tạo cửa sổ giao dịch tương lai.

**Câu mẫu**

> Có 6 kỳ công bố quý IV để đối chiếu phản ứng giá, mẫu còn ít để kết luận.

**Nhược điểm lớn nhất:** chỉ trả lời mùa vụ quanh KQKD, không đáp ứng đầy đủ nhu cầu mùa vụ theo lịch của người dùng.

## 3. Vì sao có thể không nên thêm

- SEAS-prereg-v2 không đạt. Tài liệu T-253 ghi nhận chuỗi ngẫu nhiên vẫn sinh trung bình khoảng 1,1 vùng trong chế độ 5 năm.
- T-253 đã trả lời hình dạng mùa vụ, khối E đã trả lời độ tin cậy. Thêm cả hai lần nữa làm tăng tải nhận thức.
- Đặt mùa vụ cạnh THĂM DÒ và hạn vào dễ tạo cảm giác nhiều yếu tố cùng xác nhận một quyết định, dù không cộng điểm.
- Khoảng 26 nến trên điện thoại vốn đã chật. Một dải 28 ngày có thể chiếm gần toàn bộ phần lịch sử đang thấy.

## 4. Lựa chọn và nghiệm thu

**Chọn phương án 2.** Giá trị mới là tra cứu đúng tháng của phiên người dùng đang cân nhắc, trong khi vẫn giữ ba vai trò hiện tại.

| Tiêu chí | Ngưỡng nghiệm thu đề xuất |
|---|---|
| Cờ hoặc lớp tắt | 0 yêu cầu mạng mới, 0 lần tính mùa vụ |
| Lớp bật | Tối đa một lần tải lịch sử dài mỗi mã trong cửa sổ cache 10 phút, dùng chung `useElliottHistory` |
| Độ đúng | 50 mã × 12 tháng, trung vị và cỡ mẫu trùng 100% với khối E trên cùng nguồn |
| Bất biến | 100% câu đọc chính, trạng thái, hạn vào, T+2 và vùng giá giữ nguyên khi bật/tắt |
| Giao năm | Chọn tháng 1/2027 từ 28/12/2026 không sinh vùng 2027, không dùng tháng chưa hoàn tất |
| Hiệu năng | 100 lần rê liên tiếp không tải lại, không tính lại lịch sử |
| Giao diện | Kiểm ở 390 px và 1440 px, không thêm chiều cao pane, không tràn ngang |
| Kỷ luật dữ liệu | Không chỉnh tham số bằng dữ liệu từ 2025, không sửa SKM-1 |

Đây là kết quả đọc mã và đề xuất nghiệm thu, chưa chạy thử trên giao diện thật. Không sửa tệp hay gọi API.