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

## Đợt 1 và đợt 2 đã làm (27/12, PR #863, đã merge và lên production)

Người dùng duyệt cả hai đợt ngày 27/12, gồm gỡ mục Xếp hạng xác suất.

**Đợt 1 (T-276), sau công tắc `FEATURE_DIV_YIELD_V3`, mặc định tắt.** Bật thì thay `FEATURE_DIV_NORMALIZE` ở Bộ lọc; Săn cổ tức TO-r1 không đổi.

- Lợi suất, chi trả, phủ dòng tiền, cờ bẫy cùng dùng tiền 12 tháng quy về số cổ phiếu hiện tại. Thưởng cùng ngày cũng tính, tỷ lệ cùng ngày cộng lại. Chưa gồm quyền mua giá thấp.
- Niên độ là dòng phụ; niên độ N−1 chỉ nhận từ 01/10 năm N; chưa có niên độ trọn thì để trống, phần tạm ứng ghi riêng.
- Khử trùng theo GDKHQ + tiền + niên độ + kỳ. Thiếu niên độ thì giữ cả hai và đếm nghi trùng.
- Chạy lại 252 mã bằng sự kiện thật, tại 27/12/2026, 04/01/2027 và 01/10/2027: công tắc tắt giống `main` từng byte (riêng đợt 2 thêm một trường ngày trả tiền). Công tắc bật: 36 mã đổi lợi suất, tất cả đều giảm.

| Mã | Tắt | Bật |
|---|---|---|
| VHM | 11,88% | 5,94% |
| TRC | 16,71% | 4,18% |
| TMB | 104,18% | 36,81% |
| DPR | 8,26% | 4,13% |
| PHR | 5,43% | 3,01% |
| PNJ | 8,30% | 5,53% |
| ANV | 6,06% | 6,06% |

- Mô phỏng 04/01/2027: `main` làm 49 mã nhảy số niên độ (FPT còn 1.000 đ, BMP 6.500 đ, DGC 3.000 đ). Bản mới: 2 mã đổi; FPT 1.818 đ (2.000 đ quy đổi sau thưởng 10%), BMP 14.860 đ, DGC 8.000 đ.
- Hồ sơ 360 (tab QUYẾT ĐỊNH) đọc cùng dữ liệu nên đổi theo khi bật.
- Ghi chú IDC đã thêm vào `TO-prereg.md`, không đụng sổ.

**Đợt 2 (T-277), không có công tắc, lên web khi merge.**

- Mặc định hiện mã có trả tiền 12 tháng hoặc có đợt tới; nút "hiện tất cả" kèm số mã bị ẩn. Mẫu "Xu hướng tăng" và "Sắp ĐHCĐ" gồm cả mã không trả.
- Bỏ câu "Sạch rủi ro tài chính!"; thêm cờ đang lỗ, cờ BCTC; thiếu số thì ghi thiếu gì.
- Giá chưa khớp không còn thành −100%; lịch sự kiện dùng giá đóng cửa khi chưa có giá khớp.
- Gỡ mục Xếp hạng xác suất và ô "yêu cầu bổ sung". API `decision-states` giữ nguyên vì Radar, Timeline, Elite còn đọc.
- Bộ lọc, ngăn sự kiện, mô phỏng TO: có trạng thái đang tải / lỗi / thử lại.
- Dưới lợi suất là tổng 12 tháng; ngày trả tiền còn hiện sau GDKHQ; sắp xếp theo mã chạy đúng; giá trị thiếu xếp cuối; URL đủ lựa chọn và giữ tham số khác; giờ Việt Nam; ô đếm khớp nút lọc.

Cần Gateway chạy mã mới thì mới có: ngày trả tiền sau GDKHQ, lưu lựa chọn "gồm mã không trả" theo tài khoản, và toàn bộ đợt 1.

## Đợt 3, 4, 5 đã làm (27/12, PR #864, lên production 28/12)

Người dùng giao làm trọn ba đợt và kiểm ngược. Kiểm ngược dùng 5.844 sự kiện VNDirect, tin CafeF của 252 mã (khoảng 06/2024–12/2026) và BCTC gốc.

**Đợt 3 (T-278), không có công tắc.**

- Ngày chốt quyền họp: `effectiveDate` là GDKHQ, danh sách chốt là phiên kế. So với GDKHQ trong tin CafeF: 541/545 bản ghi trùng, 4 bản lệch một phiên (VND, CSV, DXP, DLG). 1.358 bản ghi đổi ngày; loại sự kiện khác không đổi. Lịch Elite và Hồ sơ 360 lùi lại một phiên theo.
- Kho đã lưu được chuyển ngay khi đọc, khớp từng byte với nạp mới. Không chuyển thì lần nạp đầu sinh 2.716 dòng "đổi ngày" giả.
- "Mới công bố" chỉ tính mã đang theo dõi và tin trong 30 ngày hoặc sự kiện chưa tới. Trong 200 dòng mới nhất ngày 27/12, 122 dòng là tin nhầm và bị bỏ; kho còn thay đổi cũ hơn nên web vẫn hiện 200 dòng.
- Kiểm chéo bỏ ngày không tồn tại (NTP), ngày gõ sai năm (QNS, TCM), tin của quyền khác (VHM, ELC), tin họp HĐQT (TNC). Sự kiện từ 09/2024: "lệch nguồn" từ 19 còn 12; đợt cổ tức tiền từ 4 còn 1. Loại không được kiểm chéo thì thôi ghi "1 nguồn".
- Báo riêng đợt sắp tới chỉ CafeF đưa tin, không tính vào lịch và lợi suất. Ngày 27/12 có đúng KSV. Kiểm ngược mỗi tuần từ 07/2024: một báo khác, VGT 30/12/2025 (đợt này sau dời sang 03/02/2026).
- Radar Săn cổ tức nay nhận được mức kiểm chéo (trước luôn trống). Nếp lịch sử không còn "5/4 năm".

**Đợt 4 (T-279), không có công tắc.**

| Đo bằng trình duyệt | Trước | Sau |
|---|---|---|
| Dòng đầu bảng, 1440 × 900 | y = 855 | y = 539 |
| Dòng đầu, điện thoại 390 × 844 | y = 1340 | y = 505 |
| Bề rộng bảng / khung | 1025 / 958 | 958 / 958 |
| Lượt tải nến khi mở mục | 72 trở lên | 0 |

- Bốn cột gần rỗng tự ẩn khi dưới 20% số dòng có nội dung, tự hiện khi lọc "Sắp GDKHQ". Ẩn thì vẫn còn dấu "TO" cạnh mã và ngày trả / ĐHCĐ dưới GDKHQ. Bật, tắt tay được ưu tiên.
- Cột ghim và Mã đứng yên khi cuộn ngang; mã là nút, mở được bằng Enter; điện thoại dùng thẻ.
- "RS 3T" thay bằng hạng RS 0–99 có sẵn. Hai con số khác thang.
- Radar: chỉ đợt còn vào đúng phiên quy tắc mới xanh. Hiện 4 đủ điều kiện, 0 còn vào được. Quy tắc TO-r1 không đổi.

**Đợt 5 (T-280), hai công tắc, mặc định tắt; tắt giống `main` 252/252 mã.**

- `FEATURE_DIV_QUALITY_V2`: "≥ 5 niên độ liên tục" và "không cắt cổ tức" theo tiền trả cổ đông công ty mẹ. Nguồn chỉ có từ 2022, nên chuỗi chạm mép dữ liệu ghi "—", không ghi "không đạt".

| "≥ 5 năm liên tục" (246 mã) | Số mã |
|---|---|
| Đạt, vẫn đạt | 51 |
| Đạt giả, nay không đạt (VIC, NVL, DXG, HPG, GEX…) | 55 |
| Đạt, nay chưa đủ dữ liệu (DGC, TLG, PHR…) | 13 |
| Không đạt, nay đạt (BVH, OIL, LAS) | 3 |

- Lintner cộng hệ số chặn: 71/155 mã lệch từ 20%. Kiểm ngược một năm tới, 2015–2024, 946 lượt: sai số trung vị 26,6% → 26,1% LNST bình quân. Đoán bằng đúng mức năm trước chỉ sai 14,4%, nên màn hình ghi rõ mô hình này kém hơn cách đơn giản đó.
- `FEATURE_FUND_FIX` (có sẵn từ T-085): ROE lệch hơn 10% ở 63 mã, P/B ở 62 mã. VIC P/B 7,78 → 9,52; GEX 0,62 → 1,08.
- FM-v1, TO-r1, sổ TO-L1 không đổi. Hồ sơ 360 đổi theo khi bật. "Chi trả 5 năm" và "phủ dòng tiền 5 năm" vẫn là số hợp nhất, có ghi trên màn hình.

## Chưa kiểm

Công bố gốc HOSE/VSDC từng đợt (mới xem qua kết quả tìm kiếm); ảnh hưởng của −100% ở tab khác; giá nháy trong phiên; xuất CSV và .ics; điện thoại thật; hệ số pha loãng của quyền mua.
