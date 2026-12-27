# Vùng giá ngành SZ-v1 (T-263)

Phần 1 của chỉ báo ngành: đường giá của từng ngành ICB cấp 2, tô hai loại vùng. **Mô tả, không phải khuyến nghị.** Tắt mặc định.

## Luật (khoá, không chỉnh trên dữ liệu từ 2025)

- `z` = thay đổi 20 phiên của ln(chỉ số ngành) chia cho độ lệch chuẩn lợi suất ngày 120 phiên nhân √20.
- `b` = tỷ lệ mã của ngành (GTGD TB60 từ 300 triệu, cần ít nhất 3 mã) đóng cửa trên MA50 của chính mã đó.
- **Vùng mua:** mở khi z vượt lên 1,5; đóng khi z dưới 0 hoặc đủ 40 phiên.
- **Vùng tránh:** mở khi b rơi xuống 30% trở xuống và z dưới 0; đóng khi b trên 60% hoặc vùng mua mở.

Mã: `backend/src/market/sectors/zones.js`. Bài kiểm đối chiếu từng phiên với bản kiểm Python: `backend/test/sectorZones.test.js` + `fixtures/sector-zones-golden.json`.

## Số đo được phép in

Đo trên **rổ nghiên cứu** (giá CafeF, 2009 đến 14/08/2026), không phải rổ của dự án; gộp mọi ngành.

| Số | Giá trị |
|---|---|
| Sau khi vùng mua mở, 20 phiên sau giá ngành cao hơn | 58% (khoảng 54 đến 63%), bình thường 52%. Đếm thô 61%, đã co về mức nền |
| Cỡ mẫu | 639 lần mở, khoảng 200 lần độc lập |
| Kiểm trên giai đoạn để riêng 2019 đến 8/2026 | 64% so với 55%, 314 lần mở. Bỏ năm 2020 thì không còn chắc |
| Chỉ giữ ngành trong vùng mua | 5,9% mỗi năm, giảm sâu nhất 18%; VN-Index 9,1%, giảm sâu nhất 40% |
| Vùng tránh | Giá sau đó vẫn tăng 58% số lần (bình thường 55%), nên không gọi là vùng bán |

Không in: tỷ lệ riêng từng ngành, "khả năng giảm", "hơn VN-Index", 58% cho người mua giữa vùng. Viễn thông, Truyền thông và rổ dưới 3 mã: không in tỷ lệ. Bán lẻ, Du lịch, Bảo hiểm: ghi ít dữ liệu.

## Tỷ lệ trên rổ của dự án

Job 15:50 tự đếm lại trên giá trong kho của Gateway (danh sách mã hôm nay, khoảng 5 năm) và trả trong `own`. Giao diện chỉ in khi có từ 30 lần mở, luôn kèm mức bình thường, khoảng ngày và câu "mẫu ngắn, chỉ để đối chiếu". Đọc lần đầu 27/12/2026: **148 lần mở, 60,1% so với 54,7%** (17 ngành, 01/04/2022 đến 25/12/2026). Đếm lại độc lập từ chuỗi route trả về: trùng số. Phần hơn +5,4 điểm %, khoảng tin cậy 95% từ −5,0 đến +14,4 (lấy lại theo khối ngày, vì 148 lần mở chỉ rơi vào 90 ngày): **chưa thể nói là hơn mức bình thường**. Theo năm (vùng mua so nền): 2022 50/51, 2023 63/65, 2024 64/56, 2025 61/60, 2026 55/37. Vùng tránh: 212 lần mở, 50% số lần tăng sau đó.

## Bật

1. Đưa bản Gateway mới lên Railway (`railway up`).
2. Đặt `FEATURE_SECTOR_ZONES=1` trên Railway.
3. Lần mở chi tiết ngành đầu tiên tự dựng dữ liệu (tối đa một lần mỗi 10 phút), sau đó job 15:50 cập nhật mỗi phiên.

Tắt cờ: route trả 404, job không tính và không ghi, giao diện không hiện.

## Lỗi tab Ngành sửa cùng PR (không qua cờ, chỉ giao diện)

- Chi tiết ngành gọi `/api/locnganh/sector-cycle` không nơi nào phục vụ, lỗi che cả rổ cổ phiếu và sổ theo dõi. Nay dùng tín hiệu đã có trong bảng.
- Ngành chưa có xác suất thống kê vẫn hiện "xác suất tổng hợp" (thực ra là điểm Confluence hoặc 50% mặc định). Nay không in.
- Luật chưa đạt kiểm định vẫn có thể hiện "Thuận lợi để vào". Nay cao nhất là "Quan sát".
- Câu "Confluence Score đang đi ngược xác suất thống kê" hiện cả khi không có xác suất. Nay ghi chưa so được.
- Xác suất in "+68%". Nay in "68%".
- Bấm một dòng không cuộn tới chi tiết. Nay cuộn.

Còn lại: engine (gói `qmsRoutesDb.mjs`) vẫn tính như cũ và vẫn đọc bảng Top 20 cũ không kiểm ngày. Sửa ở nguồn cần dựng lại gói bằng Prisma, để PR khác.
