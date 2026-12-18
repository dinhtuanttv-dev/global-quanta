# T-046 — Ghi trước: chẩn đoán vì sao Pring không có lợi thế (viết 18/12/2026, TRƯỚC khi chạy)

## Phạm vi dữ liệu

| Mục | Giá trị |
|---|---|
| Bộ chụp | `snap-2026-12-15-v2` (267 mã, sàn lịch sử theo phiên, `closeNominal`) |
| Cửa sổ chẩn đoán | Tín hiệu từ 2022-01-01 đến 2024-12-31 |
| Nến đưa vào engine | Từ 2013 đến 2025-03-31 |

- Cửa sổ 2022–2024 đã bị IHS-r1 dùng, nên ở đây chỉ dùng để mô tả và chẩn đoán, không chọn tham số.
- Nến chạy tới 2025-03-31 chỉ để đo kết quả T+20 và T+60 của các tín hiệu cuối 2024, giống cách IHS-r1 làm.
- Không chạy 2013–2021: giữ khúc này cho phép thử của giải pháp.
- Không chạy 2025 trở đi: đó là giai đoạn khoá và giai đoạn P3.
- Số P3 (10/2024–09/2026) chỉ đọc lại từ `pring/validation.js`.

**Engine:** `pring/` trên main 09af5403, tham số mặc định `PRING`, quy tắc sự kiện và tập mã của P3:
- CONFIRMED, mỗi mô hình một lần;
- khử trùng 20 phiên;
- tập mã: ≥ 260 nến, giá ≥ 5.000đ, GTGD TB20 ≥ 5 tỷ.

**Đo lường chính:**
- x = (đóng cửa T+20 / mở cửa T+1 − 1) − TB cùng ngày của tập mã.
- "Gộp" là x chưa trừ phí; "ròng" là x trừ 0,6%.
- KTC 95% là bootstrap cụm theo ngày (`bootstrapCi`).
- Mô phỏng lệnh dùng luật VN chuẩn, gồm biên theo sàn lịch sử, T+3 trước 2022-08-29 và chi phí như IHS-r1 (mua 0,25%, bán 0,35%).

## Cách bác bỏ từng giả thuyết (ghi trước)

| # | Giả thuyết | ĐÚNG khi | SAI khi | Còn lại |
|---|---|---|---|---|
| H1 | Không có lợi thế thật | KTC 95% của x gộp chứa 0 hoặc nằm dưới 0, **và** không hơn giả dược (p ≥ 0,05) | Cận dưới KTC x gộp > 0 **và** hơn giả dược p < 0,05 | CHƯA ĐỦ |
| H2 | Chi phí ăn mất lợi thế | Cận dưới KTC x gộp > 0 nhưng cận dưới KTC x ròng ≤ 0 | TB x gộp ≤ 0, tức không có gì để phí ăn | CHƯA ĐỦ |
| H3 | Trần/sàn ăn lợi thế | Lệnh bị bỏ vì khoá trần, hoặc bị kẹt sàn, chiếm ≥ 5% số tín hiệu **và** TB x của nhóm bị bỏ cao hơn nhóm vào được ≥ 1 điểm %, có ý nghĩa | Bị bỏ < 5% hoặc nhóm bị bỏ không tốt hơn | CHƯA ĐỦ |
| H4 | T+2/T+3 ăn lợi thế | Mô phỏng "bán được ngay T+1" có PF ≥ 1,2 trong khi luật thật có PF < 1 | Cả hai đều PF < 1, hoặc chênh TB lệnh < 0,3 điểm % | CHƯA ĐỦ |
| H5 | Lô 100 ăn lợi thế | Với vốn 100 triệu và 5 vị thế, tiền nhàn rỗi do làm tròn lô ≥ 5% vốn và đổi dấu kết quả | Tiền nhàn rỗi < 5% (lợi suất theo % không đổi) | — |
| H6 | Khớp quá mức | Tham số đã được dò trên dữ liệu và kết quả trong mẫu dương, ngoài mẫu âm | Tham số đặt trước, không dò, **và** cả trong mẫu P3 lẫn 2022–2024 đều âm | — |
| H7 | Nhận dạng trễ | Vào ở phá vỡ hơn vào ở xác nhận ≥ 1 điểm % (KTC của hiệu > 0), hoặc ≥ 50% quãng tăng tới mục tiêu 1× đã diễn ra trước điểm vào | Hiệu ≤ 0, hoặc KTC chứa 0 và quãng đã chạy < 30% | CHƯA ĐỦ |
| H8 | Lợi thế chỉ ở một nhóm hay một chế độ | Có ô (nhóm G1–G4 × chế độ VN-Index trên/dưới MA200 × bậc thanh khoản) có q BH < 0,1 với x ròng > 0, **và** cùng dấu ở ≥ 2/3 năm | Không ô nào đạt q < 0,1 | — |
| H9 | Dữ liệu hoặc sàn sai | Biên khoá 6,5% chung so với biên theo sàn lịch sử khác nhau ở ≥ 5% số lệnh, hoặc lọc giá điều chỉnh so với danh nghĩa đổi ≥ 10% tập tín hiệu, **và** đổi dấu kết quả | Khác < 5% / 10%, hoặc không đổi dấu | — |
| H10 | Mẫu nhỏ | Hiệu ứng nhỏ nhất phát hiện được (MDE, 80% power, α 5%, tính theo số cụm ngày) > 1 điểm %, trong khi TB đo được nằm trong ±MDE | MDE ≤ 1 điểm % và TB vẫn ≤ 0 | — |
