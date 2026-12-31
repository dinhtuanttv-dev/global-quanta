# T-309, T-310 — Tối ưu chỉ báo Thời điểm và sự kiện (31/12/2026)

Rà soát và lên ý tưởng, **chưa sửa mã**. Hai tác tử và GPT rà độc lập rồi phản biện chéo; Claude kiểm lại. Bản GPT: `gpt-11-toi-uu.md`, `gpt-12-phan-bien.md`. Mã xét: main `a681aa0c`.

## 1. Kết luận từng điểm

| # | Điểm | Kết luận | Bằng chứng | Hiện ở đâu, màu, chữ (điện thoại) |
|---|---|---|---|---|
| 1 | Lịch quyền mới hơn | Đúng một phần | 5/8 đợt **còn dấu mới vào kho** đã quá hạn mua kịp bán (LSG, VGT, GEE, SHB, KSV). Không phải cả tuần: nhật ký chỉ giữ 200 thay đổi, 9 dòng khác không kết luận được. GPT dẫn thông báo VSDC cho cả 5 đợt trước hạn; tác tử mở lại 4 trang, khớp (VGT chưa mở lại). Kho nạp 07:40, 12:10, 17:40, 21:05. Chart tải lịch từng mã một lần rồi không hỏi lại (`useCorpEvents.ts:21-23`) | Thẻ Mốc, chữ xám: "Lịch quyền cập nhật 15:40 ngày 28/12". Chỉ khi quá giờ nạp mới hiện trên thanh "Quyền và tiền": "Lịch quyền có thể chưa mới" |
| 2 | Đợt chỉ CafeF có | Đúng, nhưng chỉ nối `cafefOnly` vào chart là chưa đủ | VSC: VSDC ghi cổ tức 20:1 và quyền mua 2:1 giá 10.000 đ, chốt danh sách 06/01/2027. Kho tới 12:10 ngày 31/12 vẫn chỉ có 5%. Bộ loại trùng bỏ mọi tin trong ±5 ngày, không xét loại quyền (`corpEvents.js:146-155`); tiêu đề CafeF lại không ghi ngày | "Quyền và tiền": "05/01 · +5% · quyền mua ?". Phần chưa xác minh chữ xám, nét đứt, không tính hạn mua |
| 3 | Báo bán giả | Đúng, đã tái hiện | Thiếu đợt quyền thì `readLot` ra "Cảnh báo bán" (`model.ts:152-154`). LSG: đóng cửa 24/12 là 35.500, tham chiếu 25/12 là 17.900, đợt quyền 27/12 mới vào kho | "Lô đang giữ" và câu: vàng, "Giá đổi gốc? Kiểm lại mức sai". Chỉ thiếu lịch thì vẫn cảnh báo: "Dưới mức sai, chưa kiểm quyền" |
| 4 | Cảnh báo, hạn chế, ký quỹ | Đúng một phần | Toàn kho: cảnh báo 29 mã, 12 mã chưa có ngày gỡ; ký quỹ 73 mã, 15 mã chưa có; kiểm soát và hạn chế đều đã có ngày gỡ. Không có ngày gỡ không có nghĩa là chắc còn hiệu lực | "Quyền và tiền", chữ xám: "! cảnh báo từ 30/11"; thẻ ghi thêm "chưa thấy tin gỡ". Ký quỹ chỉ hiện dòng dưới 6 tháng (ngưỡng tạm). Không dùng vàng, vì vàng đang nghĩa là "không kịp" |
| 5 | % cổ tức | Đúng phần %, đổi ngưỡng | Nghiên cứu của dự án: dưới 3% −0,10% [−0,65; +0,47], 3–5% −0,65% [−1,37; +0,04], từ 5% −2,51% [−3,53; −1,62]. Chỉ nhóm từ 5% tách khỏi 0, và mã đã dùng 5% (`model.ts:159`) | "Quyền và tiền": "05/01 · 2.000 đ · 5,1%" (số minh hoạ). Dưới **5%** chữ xám, từ 5% chữ trắng. Chỉ ghi cho đợt sắp tới, chia cho giá đóng cửa mới nhất |
| 6 | Nghỉ 27/07 và 24/11/2027 | Đúng | HNX công bố 15/12/2026 (Claude đã mở). GPT dẫn HOSE 11/12/2026, trang này chưa mở lại được. Quy tắc trong mã và Gateway đều thiếu | Không thêm chữ. Ngày hàng về và ô xanh tự đúng. Mua 26/07 về 29/07, không phải 28/07 |
| 7 | Câu ngắn điện thoại | Đúng, câu phải ngắn hơn đề nghị | Ngân sách khoảng 156 px. Đo Outfit thật: "Nếu mua 30/12, chưa thấy quyền" 172 px, quá; "Nếu 30/12: chưa thấy quyền" 146 px, vừa | Câu dưới các thanh: "Nếu 30/12: chưa thấy quyền / kịp bán / không kịp / lệch nguồn / hết quyền". Ngày hàng về vẫn nằm ở thanh ba và trong thẻ |
| 8 | Hạn mua cuối còn kịp bán | Phần lớn đã có | Thanh ba đã ghi "kịp tới 30/12", thẻ đã nói. Câu và mục Mốc thì chưa | Câu dài thêm "hạn cuối 30/12". Mốc: "Phiên cuối mua còn kịp bán 30/12 · còn 2 phiên". Đang giữ hàng thì không nhắc |

## 2. Lỗi khác tìm được

1. **Câu nói "bán được ngay" vào sáng ngày hàng về**, trong khi thẻ ghi đúng là "từ chiều nay" (`say.ts:28`). Claude đã chạy lại.
2. **Nhãn hạn cũ đứng cạnh ô xanh của đợt sau** (`lanes.ts:59,167`): qua ngày 30/12 vẫn ghi "kịp tới 30/12".
3. **Mức sai cũ vẫn vẽ trên chart** sau khi đã yêu cầu nhập lại vì giá đổi gốc (`TimeEventsPanel.tsx:87`).
4. **Che cảnh báo thật:** quyền mua có giá phát hành cao hơn thị giá không làm giá đổi gốc, nhưng vẫn bị bắt nhập lại mức sai (PVC 18/12).
5. **Ngoài chỉ báo này, trong Elite HL:** `legalStatus` (`eliteHlUpgrade.js:61-78`) coi chuyển từ HNX sang HOSE là sự kiện pháp lý mức đỏ. Quyết định ngày 25/12: NTP, VTZ bị "không mua"; IDC, VGS đang giữ bị cảnh báo đỏ. Tác tử đếm 33 mã bị vậy, kéo dài 180 ngày. Hàm cũng không đọc ngày gỡ. Đây là luật chọn mã, cần duyệt riêng.

## 3. Chỗ ba bên khác nhau và lựa chọn

- **Phát hiện giá đổi gốc:** lưu ngày, giá đóng cửa và loại giá lúc đặt mức sai, sau này so lại cùng phiên. Chỉ so khi cả hai lần là giá điều chỉnh đầy đủ; đang dùng giá dự phòng thì giữ mốc cũ. Cách này không bắt được mọi quyền mua, nên HOSE và HNX so thêm giá tham chiếu với đóng cửa phiên trước. UPCoM nhiễu nên không dùng.
- **Ngưỡng cổ tức:** tác tử giao diện và GPT giữ 3%, tác tử dữ liệu chọn 5%. Chọn 5% vì chỉ nhóm này có bằng chứng và khớp ngưỡng đang dùng.
- **Trạng thái cảnh báo:** GPT rút đề xuất màu vàng ở thanh ba. Chọn xám ở thanh một.
- **Nạp kho dày hơn:** không bỏ cơ chế hoãn việc nặng trong giờ giao dịch. Chưa thêm lượt 09:30 và 14:00 cho tới khi đo được tải.
- **Nguồn VSDC:** tốt hơn CafeF vì có giờ đăng, tỷ lệ và quyền mua. Chưa đọc được quy định dùng tự động của trang, nên cần người dùng quyết.

## 4. Thứ tự nên làm

| Đợt | Gồm | Công | Rủi ro lớn nhất | Kiểm bắt buộc |
|---|---|---|---|---|
| A. Sửa cái đang sai | Điểm 3, điểm 6, lỗi 1–4 | Vừa | Che mất cảnh báo thật | LSG thiếu quyền, PVC, giá dự phòng rồi phục hồi, lô cũ, sáng và chiều ngày hàng về, 10 năm lịch cũ không đổi |
| B. Chữ và màu trên thanh | Điểm 7, 8, 5, phần tự hỏi lại 15 phút của điểm 1 | Nhỏ | Chữ chồng nhau trên điện thoại | Màn 360 và 390 px, hai đợt gần nhau, KSV tạm ngừng |
| C. Bổ sung dữ liệu | Điểm 2, điểm 4, phần nguồn của điểm 1 | Lớn | Báo sai ngày quyền | VSC hai loại quyền, tin gõ sai ngày, mã đã gỡ cảnh báo |

Mỗi đợt một PR và sau công tắc. Riêng lịch nghỉ là sửa dữ liệu dùng chung, chạm các tab có đếm phiên (Cổ tức, nền giá, cảnh báo giá, Elliott, Elite 10), nên không đặt công tắc.

## 5. Chưa kiểm

- VNDirect trả từng đợt lúc nào, nên chưa tách được phần chậm của nguồn và của ta.
- Số lần báo bán giả đã xảy ra với người dùng thật.
- Bề ngang chữ trên máy thật (253 px đo từ ảnh mẫu 390 px).

## 6. Đợt C (T-314, 31/12/2026)

Cờ `FEATURE_TA_TIME_SOURCES`, mặc định tắt, cần `FEATURE_TA_TIME_REFINE`.

- **Quyền chỉ CafeF có.** Đọc từng quyền trong tiêu đề GDKHQ và so theo từng loại với VNDirect. Phần thiếu hiện chữ xám có dấu hỏi trên thanh một, nói rõ trong thẻ, không dùng để tính hạn mua. Đo trên 60 mã, tin từ đầu 2025: đọc được 110 quyền, 104 quyền khớp ngày và mức với VNDirect. Sáu quyền còn lại: ba quyền VNDirect không có (VSC, QNS, VGT), ba quyền là tổng của hai đợt cùng ngày (DGC, ANV hai lần). Không thấy trường hợp đọc sai. Ba tiêu đề gõ sai ngày bị bỏ, không đoán.
- **Tin công bố trong ngày.** Năm lượt hỏi nhẹ VNDirect mỗi ngày giao dịch (09:20, 10:40, 14:05, 15:25, 19:15), mỗi lượt lấy tin công bố trong 3 ngày. Kết quả chỉ nằm trong bộ nhớ và trong trường `more` của địa chỉ theo mã. Kho chung không đổi, nên Lịch sự kiện, Cổ tức và Elite như cũ.
- **Nhãn trạng thái.** Cảnh báo, kiểm soát, hạn chế giao dịch, và "chưa đủ 6 tháng". Nguồn không báo gỡ đều đặn, nên nhãn luôn kèm "chưa thấy tin gỡ". Ngày 31/12 có 12 mã trong tập có cảnh báo chưa thấy gỡ. Lý do ký quỹ khác không hiện vì nguồn không cập nhật đều.
- **Không làm.** VSDC (chưa rõ điều khoản dùng tự động) và quét CafeF từng mã trong phiên (quá nặng).
