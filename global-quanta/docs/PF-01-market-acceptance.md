# PF-01 · Nghiệm thu P3 trên dữ liệu thị trường ngày 30/12/2026

> Bản ban đầu trước khi đối chiếu chuyển sàn. Xem [kết quả thay thế trên Railway staging](PF-01-railway-staging.md). Độ phủ 63 phiên sau hiệu chỉnh là 245/252. Phân loại HOSE hiện tại của 33 mã chuyển từ HNX đã được xác nhận.
**Đạt phần chạy PF-2.0 cục bộ trên dữ liệu thực. Chưa nghiệm thu triển khai từ Vercel qua Railway đến kho dữ liệu thật.** Đây là kiểm tra tính đúng của luồng xử lý và giao diện. Chưa đánh giá khả năng dự báo lợi nhuận.

## Ranh giới kiểm thử

Đọc bằng GET tại [Gateway của dự án](https://gateway-production-1da0.up.railway.app/api/market/scanner/universe). Danh sách lấy từ scanner/universe, không lấy danh sách 100 mã của universe. Nến từ ta-series với khung 5y và giới hạn 760 nến, chốt 30/12/2026. Đã thử lại TCX, DMX, VPX sau khi quá thời gian. Chốt bản thu lúc 17:23:44 giờ Việt Nam. Không gửi dữ liệu tài khoản tới Gateway thật. Không phát hành.

Gateway thật chưa trả cờ patternFinder tại /features, trả 404 tại /pattern-finder/status. Railway CLI báo tài khoản hiện tại không có quyền vào tài nguyên. Máy chủ kiểm thử dùng loopback, router PF thật, Worker thật và dịch vụ xác thực dự án với hai tài khoản tạm. Feed đã tải thay cho bộ đọc kho nội bộ loadAdjustedUniverse. Kho tạm trong bộ nhớ được dùng lại khi khởi tạo lại dịch vụ. Không có kiểm chứng khởi động lại máy chủ hoặc Supabase thật. Chrome chạy panel React với marketDataClient của dự án, thay địa chỉ Gateway, cung cấp phiên tạm và mô phỏng các hook danh mục cùng thao tác mở biểu đồ bên ngoài panel.

## Chất lượng nguồn

- Nhận 252/252 chuỗi SSI_FC_V2 có cơ sở giá ADJUSTED_CUMULATIVE với 181.084 dòng giá. Cả 252 đều có ngày cuối trùng ngày chốt. 45 mã có cảnh báo từ nguồn, trong đó 43 có ghi nhận sửa khoảng trống giá. Các mã này vẫn tham gia nếu đạt điều kiện chuỗi.
- Đối chiếu ngày cuối, giá đóng cửa và khối lượng của FPT, MBB, VIC và TCX với /ohlcv đều khớp. Hai API cùng hệ thống. Không suy ra hai lịch sử điều chỉnh giống nhau. Không có phép đối chiếu với nhà cung cấp độc lập.
- Danh sách nguồn gắn 215 HOSE, 37 UPCOM, không có nhãn HNX. Cần kiểm chứng nhãn sàn tại kho trước khi dùng bộ lọc theo sàn. Không tự gán lại sàn.
- Trong cửa sổ 63 phiên, 33 mã cùng thiếu 24 và 25/12/2026. API /ohlcv cũng thiếu hai ngày này cho SHS, PVS, CEO, trong khi FPT có đủ. 9 mã khác thiếu ngày hoặc lịch sử quá ngắn. Chưa kết luận nguyên nhân ở thượng nguồn. Không điền nến giả.

| Khung | Đủ phiên liên tục | Bị loại | Độ phủ |
|---|---:|---:|---:|
| 21 | 216 | 36 | 85,71% |
| 63 | 210 | 42 | 83,33% |
| 126 | 204 | 48 | 80,95% |
| 252 | 195 | 57 | 77,38% |

Số mã đủ chuỗi được đếm lại trực tiếp bằng cách so từng ngày và biên OHLC với lịch kỳ vọng. Kết quả khớp số mã Worker đã quét. Mã thiếu ở khung 63 gồm SHS, PVS, CEO, NVB, IDC, MBS, VC3, VBB, HUT, VTZ, MST, TNG, NTP, VGS, VFS, BVS, TIG, VGR, KSF, HDA, TNC, PVC, L14, TLD, TMB, THD, DXP, KSV, AMY, PLC, CST, LAS, HGI, L40, NRC, C69, SCG, DST, PCH, TIN, DVV và GCF.

## Lỗi phát hiện khi chạy thật và bản vá

1. Lịch quy tắc thiếu năm ngoại lệ. Đối chiếu thông báo HNX cho [29/04/2024](https://www.hnx.vn/vi-vn/chi-tiet-lich-nghi-gd-60018631.html?_page=1), [02/05/2025](https://qtcb.hnx.vn/vi-vn/chi-tiet-lich-nghi-gd-60020906.html?_page=1), [02/01/2026](https://hnx.vn/vi-vn/ket-qua-tim-kiem/chi-tiet-tin-591376-0.html), [31/08/2026](https://stoxvn.hnx.vn/vi-vn/chi-tiet-lich-nghi-gd-60023268.html?_page=1) và [24/11/2026](https://knowledge.hnx.vn/vi-vn/chi-tiet-lich-nghi-gd-60023839.html?_page=1). Bổ sung riêng cho PF. Sau vá không còn khoảng trống VNINDEX trong 760 phiên kiểm tra. Vẫn cần cập nhật khi có công bố mới.
2. Một nến GEE và tám nến NAB có giá đóng ngoài biên. Cách ly từng nến, giữ lại các đoạn đủ phiên, cấm tính xuyên ngày thiếu và khởi tạo lại EMA sau gián đoạn. Không thay đổi dữ liệu gốc. Đã bổ sung kiểm thử hồi quy lịch, OHLC và EMA.

## Kết quả chạy

- Kiểm tra 15 nhóm quy tắc, 10 mẫu vẽ, 18 bộ lọc riêng lẻ, 4 khung và loại mã nguồn khi dùng FPT. Mẫu vẽ Hồi chữ V có 3 kết quả ở 63 phiên, ngưỡng 65%. VCP quy tắc 84 phiên có 1 mã, VCP hình dạng 63 phiên có 0. Hai tiêu chí khác nhau.
- Truy vấn lịch sử mẫu tăng 63 phiên nâng cao chạy 59.275 cửa sổ, 19 mã đạt, kiểm tra lại 71 cặp mã và phiên đích có lợi suất sau mẫu. Một lần đo cục bộ khoảng 1,24 giây, truy vấn lặp khoảng 5 ms. RSS tiến trình kiểm thử tại thời điểm đo khoảng 460 MiB, gồm cả dữ liệu đầu vào và máy chủ cục bộ, không phải đỉnh bộ nhớ trên Railway. Chưa thử tải đồng thời.
- Mô phỏng chuyển ngày chốt 29 sang 30/12 bằng chuỗi giá thực đã tải, mỗi phiên 3 mã khớp, 1 thay đổi ở phiên sau. Không chạy lại khi phiên đã hoàn thành. Không phải ảnh chụp dữ liệu từng ngày trong quá khứ. Thử cách ly hai tài khoản, lưu, đọc lại và xóa mẫu cục bộ thành công.
- 77 kiểm thử Node, 23 Vitest và 3 bài phản chứng đạt. Chrome 1440 và 390 px kiểm tra số đếm cả 15 thẻ, mở kết quả, quét, đổi biểu đồ và chiều rộng. Có cảnh báo không chặn của Vitest về timeout và của trình đóng gói về lucide-react.

[Ảnh thư viện](PF-01-rules-2026-12-30.png) · [Ảnh máy tính](PF-01-market-2026-12-30-1440.png) · [Ảnh di động](PF-01-market-2026-12-30-390.png)

## Điều kiện trước khi bật rộng

Xác minh nhãn sàn, kiểm tra nguồn lịch sử 24–25/12, đối chiếu các mã có sửa giá. Chạy thử phiên bản PF đã cài trên môi trường được cấp quyền với kho thực, đo RSS và tải đồng thời, kiểm tra lịch chạy và khôi phục trạng thái sau khởi động lại. Xem [hướng dẫn chạy lại](AI-Pattern-Finder-Pro.md). Tệp giá thô nằm trong tests/pf-market-2026-12-30-1798626221143.log và đã được Git bỏ qua.
