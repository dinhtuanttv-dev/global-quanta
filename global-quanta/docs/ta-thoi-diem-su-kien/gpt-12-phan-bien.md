<!-- T-310 · GPT (Codex CLI) · 2026-12-31 09:33 UTC -->

# T-310 — Phản biện chéo chỉ báo Thời điểm và sự kiện

Đối chiếu tại `a681aa0c`. Đã chạy 13/13 test về chuỗi giá và lịch chạy, đồng thời thử trực tiếp các hàm bằng dữ liệu giả lập. Chưa kiểm đếm độc lập toàn kho hoặc đo lại Outfit trên trình duyệt.

## 1. Kết luận tám ý

| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| **1. Sửa — Mỏ neo giá** | Cao | `taSeries.js:59-86`, `corporateActions.js:23-29`, `store.ts:15`, `abnormalReaction.js:27-35` | Đã mô phỏng cùng một phiên có giá 9.400 → 10.000 → 9.400 chỉ vì Gateway mất rồi phục hồi nguồn quyền. Ngược lại, quyền mua có giá bị bỏ qua khi điều chỉnh nên neo đứng yên vẫn có thể sai gốc. Lưu ngày, đóng cửa đã chốt và `priceBasis`. Chỉ so neo cùng cơ sở, có dung sai làm tròn. Khi dự phòng, giữ neo cũ, nhắc vàng «Chưa xác minh được gốc giá». Khi nguồn phục hồi, tự kiểm lại. Giá tham chiếu chỉ là bằng chứng bổ sung, đặc biệt trên UPCoM. |
| **2. Giữ — PVC che cảnh báo thật** | Cao | `model.ts:44-49,152-154`, `sharesEps.js:52-69` | Đã tái hiện với mức sai 9.300, đóng cửa giả lập 9.200. Có quyền mua thì báo nhập lại, bỏ quyền thì cảnh báo bán. Nếu 9.400 là đóng cửa danh nghĩa trước GDKHQ và chỉ có quyền mua giá 10.000, giữ so sánh mức sai. Không dùng máy móc `RIGHTS_NO_BONUS` vì hàm cũng trả kết quả này khi thiếu giá trước quyền. |
| **3. Sửa — Chọn XÁM ở Quyền và tiền** | Trung bình | `corpEventsService.js:64-68,109-110`, `corpEvents.js:26-29,57`, `OnChart.tsx:13` | Rút đề xuất vàng ở thanh 3. Thống kê 29/12 và 73/15 không mâu thuẫn với bản đầu vì cửa sổ dữ liệu khác nhau. Thiếu ngày kết thúc chưa chứng minh còn hiệu lực. Ghi «Diện cảnh báo từ 30/11 · chưa ghi ngày gỡ». Kiểm tra cả `MARGIN_OK` xuất hiện sau `NO_MARGIN`. Không biến hạn chế thành tạm ngừng. |
| **4. Giữ — Tỷ suất cổ tức sắp tới** | Trung bình | `lanes.ts:44-50,143`, `model.ts:48,159`, `divRunup.js:9-13,69` | Chỉ hiện tỷ suất tiền mặt khi `ex > today`, lấy tiền chia đóng cửa gần nhất cùng đơn vị và đúng gốc. Giữ số đồng nếu thiếu giá. Dưới 3% dùng chữ xám, xét trước làm tròn. Không làm mờ quyền mua đi kèm. Ngưỡng 3% chỉ phục vụ hiển thị, giữ nguyên nghiên cứu 5%. |
| **5. Sửa — Ngân sách chữ** | Trung bình | `OnChart.tsx:21,31,40`, `say.ts:19-22,41-42`, `timeEvents.css:63` | Với pane 253 px, còn 156,4 px. Câu cũ «Nếu mua 30/12, chưa thấy quyền» không đạt theo ước lượng 195 px. `fitSay` vẫn trả câu cuối khi tất cả đều tràn. Chọn năm câu bên dưới. |
| **6. Sửa — Nhắc hạn mua** | Cao | `model.ts:30-34,86-98,120,169-175`, `lanes.ts:57-59,167` | Thêm «hạn cuối 30/12» vào câu dài và «Hạn mua còn kịp bán 30/12 · còn 2 phiên» vào Mốc khi chưa có hàng. Giữ câu ngắn gọn. Tuy nhiên, đã tái hiện lúc 14:45 ngày 30/12, hạn cũ vẫn đi cùng ô xanh của đợt sau. Gắn nhãn theo từng đợt, bỏ hạn đã qua, tính từ `m.next`. |
| **7. Sửa — Làm mới lịch** | Cao | `useCorpEvents.ts:21-23`, `scheduler.js:32-39,83-90,133-146`, `corpEventsService.js:23-30,51-53` | Giữ hỏi lại 15 phút và khi quay lại tab, giảm khoảng chống gọi trùng 30 phút. Bác miễn hoãn toàn bộ `corpEvents` lúc này. Việc đúng giờ vốn được chạy trong phiên. Lượt 2,5 giây chưa phản ánh trường hợp thử lại, thời gian ghi và nén đồng bộ. Thử thêm lịch 09:30 và 14:00, đo độ trễ bảng giá trước khi miễn hoãn lượt chạy bù. |
| **8. Sửa — Quyền một nguồn** | Cao | `corpEvents.js:106-109,125-137,146-155`, `corpEventsService.js:68,110`, `model.ts:49,95-97` | So theo mã, loại và ngày. Đã tái hiện tin quyền mua bị dùng để xác nhận cổ tức cổ phiếu. Phải sửa cả kiểm chéo và loại trùng. Tin riêng CafeF dùng nét đứt, chữ xám, không tính hạn. Chưa rõ ngày thì chỉ ghi trong Mốc. Không tự động loại mọi `SINGLE` của VNDirect vì đây là lịch có ngày cấu trúc sẵn. |

## 2. Năm câu cuối cùng trên điện thoại

| Trạng thái | Câu chọn | Ước lượng dự phòng |
|---|---|---:|
| Chưa thấy quyền | Nếu mua, chưa thấy quyền | 156 px |
| Kịp | Nếu mua 30/12, kịp bán | 143 px |
| Không kịp | Nếu mua 31/12, không kịp | 156 px |
| Lệch nguồn | Ngày quyền lệch nguồn | 136,5 px |
| Phiên đã qua | Nếu đã mua, về 04/01 | 130 px |

Giữ đủ hai ngày trong thẻ Phiên. Đúng GDKHQ dùng riêng «Hết quyền đợt này». Lỗi tải lịch phải nói rõ lỗi. Các số trên dùng công thức dự phòng 6,5 px/ký tự, cần nghiệm thu bằng phông thật.

## 3. Thứ tự thực hiện

| Đợt | Phạm vi | Rủi ro lớn nhất | Test bắt buộc |
|---|---|---|---|
| **1** | Mỏ neo và PVC, ý 1–2 | Che cảnh báo thật hoặc báo bán giả | PVC, LSG thiếu quyền, quyền hỗn hợp, mất và phục hồi nguồn giá, lô cũ thiếu neo, sáng và chiều T+2. |
| **2** | Lịch, quyền bổ sung và hạn mua, ý 7–8–6 | Báo còn kịp sai ngày | VSC hai loại quyền, hai đợt gần nhau, KSV tạm ngừng, IDC sau giờ khớp, nghỉ lễ 2027, thử lại trong phiên, quay lại tab. |
| **3** | Câu điện thoại, tỷ suất và trạng thái, ý 5–4–3 | Người dùng hiểu sai hoặc mất cảnh báo vì thiếu chỗ | Máy 390 px, pane 253 px, Outfit và Inter, năm câu, tỷ suất 2,99%/3%/3,01%, trạng thái đã gỡ nhưng thiếu ngày kết thúc. |
