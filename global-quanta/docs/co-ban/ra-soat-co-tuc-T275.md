# Rà soát tab con Cổ tức (T-275, 27/12/2026)

Phạm vi: Bộ lọc cổ phiếu, Lịch sự kiện, Thời điểm tối ưu, Xếp hạng xác suất. Chỉ rà soát, chưa sửa mã. Dữ liệu: 252 mã production ngày 27/12/2026 và sự kiện gốc VNDirect.

Bên tham gia: 4 tác tử (số liệu, Bộ lọc, lịch và thống kê, giao diện), GPT, Antigravity. Sau đó GPT và Antigravity phản biện 10 phương án sửa; Claude kiểm lại và chốt.

## Kết luận

Máy chủ tính đúng theo công thức đang có: bản viết lại độc lập khớp 252/252 mã, lịch khớp 247/247 sự kiện, mô phỏng TO-r1 khớp 101 lệnh. Lỗi nằm ở công thức, nguồn dữ liệu và cách hiển thị.

## Lỗi nặng

| # | Lỗi | Bằng chứng | Nơi sửa | Đổi công thức |
|---|---|---|---|---|
| 1 | Từ 01/01/2027 một đợt tạm ứng 2026 được coi là cổ tức cả niên độ | FPT 2.000 → 1.000 đ, BMP 14.860 → 6.500 đ, DGC 8.000 → 3.000 đ. 20 mã tụt hơn 10% và bị thêm một lần "cắt cổ tức" giả | `dividendScreener.js:57` | Có |
| 2 | Cổ tức trên số cổ phiếu cũ chia cho giá mới | 32 mã lệch từ 0,3 điểm % trở lên: VHM 11,9 → 5,9%; TRC 16,7 → 4,2%; TMB 104,2 → 36,8%. Tỷ lệ chi trả và phủ FCF sai theo | `dividendScreener.js:63,77-85` | Có |
| 3 | `FEATURE_DIV_NORMALIZE` (đang tắt) chưa sửa được lỗi 2 và gây lỗi mới | Bỏ sót thưởng cùng ngày (19 mã); xoá nhầm khoản trả thật của hai niên độ (ANV, HCM, SIP, DHC); lợi suất về 0 khi thiếu niên độ | `dividendScreener.js:22,34,68`, `divRunup.js:47` | Có |
| 4 | Bộ lọc mặc định giấu mã cổ tức cao, giữ mã không trả | 131 mã hiện, 99 mã lợi suất 0%; 36/57 mã lợi suất ≥ 5% bị ẩn | `quant-cotuc.ts:204,283` | Đổi mặc định |
| 5 | "Sạch rủi ro tài chính!" cho mã đang lỗ hoặc thiếu số | DCL, FIT, VDS, NTL, HSL, SGB, DAH đang lỗ; VHM, LCG, MSH, NTL, HPA cùng lúc có cờ bẫy | `quant-cotuc.ts:160-172` | Không |
| 6 | Cờ bẫy dùng lợi suất niên độ, bộ lọc dùng 12 tháng | PAN, VGT, DMX lọt "không bẫy" | `dividendQuality.js:110` | Có |
| 7 | Hiện −100,00% khi mã chưa khớp lệnh | 34 mã, gồm 33 mã HNX đang chuyển sàn | `CotucTab.tsx` (gốc `normalizer.js:173`) | Không |
| 8 | Lịch mất lợi suất khi không có giá trực tiếp | NTP 8,7%, IDC 5,59% sau thuế bị bộ lọc ≥ 5% bỏ sót | `EventsCalendar.tsx` | Không |
| 9 | Ngày chốt quyền họp đại hội sớm một phiên | VNDirect ghi ngày không hưởng quyền, mã coi là ngày chốt. PNJ: VNDirect 10/02/2025, danh sách chốt 11/02/2025. 28/34 cặp trùng ngày không hưởng quyền của cổ tức | `corpEvents.js:52` | Không |
| 10 | Xếp hạng xác suất gần như rỗng và trái mục Thời điểm tối ưu | 195/199 mã hiện 50% vì không có tín hiệu; 41 dòng số cũ, bấm không mở | `DecisionRanking.tsx` | Gỡ mục |
| 11 | Đang tải hoặc lỗi nguồn hiện như số thật | "0 mã", KPI bằng 0; ngăn mã "Đang tải…" mãi | `CotucTab.tsx`, `EventViews.tsx` | Không |
| 12 | Lịch thiếu đợt mà VNDirect chưa có | KSV 1.713,43 đ, GDKHQ 29/12/2026: CafeF có, VNDirect không | `corpEvents.js:93` | Không |

## Sổ theo dõi TO-L1

- Lệnh IDC ghi vào phiên 24/12/2026, nhưng IDC không có giao dịch ngày 24 và 25/12 (chuyển sàn). Prereg ghi sổ không sửa và đổi quy tắc phải lập TO-r2. Vì vậy: giữ nguyên lệnh, ghi chú trước khi chấm (05/01/2027), báo thêm kết quả khi loại IDC.
- Một số lệnh ghi trễ sau phiên vào: VHC 13 phiên, SHB 3, MSH 2. Chưa rõ nguyên nhân.
- GPT nêu thêm, có ca tái hiện nhưng chưa gặp trên sổ thật: đính chính số tiền tạo lệnh thứ hai; mất chuỗi giá bị coi là huỷ; lệnh không đủ T+2 vẫn được ghi.

## Lỗi vừa

- Sắp xếp theo Mã không chạy. Giá và hạng tăng dần thì mã thiếu số lên đầu.
- Ngày thanh toán biến mất ngay sau GDKHQ: 9 mã đang chờ tiền về.
- Số tiền dưới Yield là đợt gần nhất, không phải tổng 12 tháng (VNM 11% kèm 1.500 đ, tổng 5.850 đ).
- "Chi cổ tức ≥ 5 năm" tính cả tiền trả cổ đông thiểu số: VIC đạt 15 năm dù chưa trả tiền từ 2014 (theo CafeF).
- Dự báo Lintner bỏ hệ số chặn: 74/155 mã lệch từ 20%.
- ROE, P/B gồm lợi ích thiểu số (`FEATURE_FUND_FIX` tắt): ROE lệch hơn 10% ở 63 mã, P/B ở 62 mã.
- Lịch sử cổ tức thật chỉ từ 2022, màn hình ghi "từ 2015": 54 mã dừng ở đúng 5 năm.
- Radar vẫn xanh và ghi kỳ vọng +1,48% cho đợt đã qua điểm vào.
- "191 sự kiện mới" phần lớn là lịch sử của mã mới vào danh mục. "Lệch nguồn" NTP là báo nhầm do CafeF gõ 29.2.2026.
- Mục Cổ tức gọi thêm 74 API, hầu hết lấy nến cho một ô "RS 3T" chỉ phủ 70 mã; `rsRating` đã có sẵn cho 243 mã.
- Dòng đầu bảng ở y = 855/900 trên máy tính, 1340/844 trên điện thoại. Bốn cột trống 95–98%. Cột Mã không ghim.
- URL và lưu bộ lọc thiếu hai lựa chọn; chip "−-121"; ô "yêu cầu bổ sung" là tàn dư; dòng bảng không mở được bằng bàn phím.

## Phản biện đã đổi phương án

| Phương án ban đầu | Kết quả |
|---|---|
| Niên độ trọn = đại hội + 90 ngày, hoặc ≥ năm trước | Bác. Dùng mốc 01/10 năm sau: khi đó 76–82% mã đã trả đủ (niên độ 2022–2024), so với 4–7% ở 01/01 |
| Khoá trùng `ex\|cash\|year` | Sửa: thêm kỳ (`period`). 421/711 đợt thiếu kỳ, nên không chắc trùng thì giữ cả hai và gắn cờ nghi vấn |
| Nhân hệ số từng loại thưởng cùng ngày | Sửa: cộng tỷ lệ cùng ngày rồi mới nhân (20% + 10% = 1,30, không phải 1,32) |
| Mặc định "có trả cổ tức 12 tháng" | Sửa: thêm "hoặc có đợt sắp tới", kèm nút hiện tất cả |
| Huỷ lệnh IDC | Bác: trái prereg |
| Đổi lại ngày chốt quyền họp | Đồng ý, nhưng phải chặn hàng loạt thông báo "đổi ngày" giả ở lần nạp đầu |
| Lợi suất chính 12 tháng đã quy đổi, niên độ là dòng phụ | Đồng ý |
| Gỡ mục Xếp hạng | Đồng ý, giữ nguồn vì Radar, Timeline, Elite còn đọc |

## Thứ tự đề xuất

| Đợt | Nội dung | Cần duyệt |
|---|---|---|
| 1, trước 01/01/2027 | Lỗi 1, 2, 3, 6 sau công tắc mới tắt sẵn; ghi chú IDC trước 05/01 | Đổi công thức |
| 2 | Lỗi 4, 5, 7, 8, 10, 11 và lỗi hiển thị nhỏ | Mặc định bộ lọc, gỡ mục Xếp hạng |
| 3 | Lỗi 9, 12, tin "mới" và "lệch nguồn" nhầm | Lịch Elite đổi ngày theo |
| 4 | Bố cục: bảng lên trên, ghim cột Mã, ẩn cột trống, dạng thẻ điện thoại, bỏ 74 lượt gọi | Duyệt bản mẫu |
| 5 | ROE/P-B công ty mẹ, "≥ 5 năm" theo công ty mẹ, Lintner | Đổi công thức |

Không được: sửa TO-r1, FM-v1, BL-r2 đã đăng ký; sửa bản ghi sổ TO-L1; chỉnh tham số bằng dữ liệu từ 2025. Hồ sơ 360 của tab QUYẾT ĐỊNH đọc cùng dữ liệu nên đợt 1 và 5 đổi số ở đó.

## Chưa kiểm

Công bố gốc HOSE/VSDC từng đợt (mới xem qua kết quả tìm kiếm); ảnh hưởng của −100% ở tab khác; giá nháy trong phiên; xuất CSV và .ics; điện thoại thật; hệ số pha loãng của quyền mua.
