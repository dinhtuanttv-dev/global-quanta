# Rà soát tab Cơ bản › Kết quả kinh doanh (T-271, 27/12/2026)

Chỉ đọc, chưa sửa mã. Mã nguồn `fa1fe4de`, số production 27/12/2026, 258 mã, quý mới nhất Q3/2026. Bốn tác tử rà soát (số liệu, nhất quán, phương pháp, giao diện), một tác tử phản biện; Claude kiểm lại các điểm ghi (✔). Chưa ai mở BCTC gốc (PDF).

## Độ chính xác

| Phép kiểm | Kết quả |
|---|---|
| App so với VNDirect tải lại | 1.032/1.032 |
| LNST mẹ Q3/2026 so CafeF | 240/250; 10 mã lệch phần lớn do khác định nghĩa hoặc niên độ |
| LNST mẹ Q3/2025 (nền so sánh) so CafeF | 228/243 |
| LNTT 9T/2026 của 16 ngân hàng so báo chí | 16/16 |
| Tính lại lũy kế, tăng trưởng, 4 quý | khoảng 285.000 phép, 0 lệch |

VCI không phải bằng chứng độc lập: chép cùng lỗi SSI và ABB như VNDirect.

**Số sai do nguồn**

| Mã, kỳ | Web (tỷ) | Đúng (tỷ) | Bằng chứng |
|---|---|---|---|
| IJC Q3/2024 (✔) | 344,4 | 86,6 | trùng từng đồng với BCM trong dữ liệu VNDirect |
| ABB Q2/2025 | 818,4 | 1.002,5 | bốn quý thiếu đúng 184,1 so với năm; báo chí |
| SSI Q2/2025 | 862,3 | 969,5 | tổng trừ thiểu số không khớp |
| SSI Q4/2024 | 296,9 | khoảng 427,8 | như trên; số năm 2024 cũng sai |
| GEE Q1–Q3/2021 (✔ trùng) | bằng GEX | chưa có số đúng | trùng từng đồng với GEX |

ACV: khác định nghĩa, cần chú thích, không thay số. TPB Q3/2026: chưa rõ. Q4/2025 chưa cập nhật theo kiểm toán ở một số mã (LDG, VCG, PLC, VTZ, DXS).

## Phát hiện giữ lại sau phản biện

| # | Vấn đề | Mức | Nơi |
|---|---|---|---|
| 1 | Một mã nộp quý mới là cả bảng chuyển quý, còn 1/258 mã (✔). Năm trước MBS có số Q4 ngày 09/01 | Cao, gấp | `kqkdEngine.js` buildSummary |
| 2 | Mã đủ 4 quý mất ước cả năm nên mất phiếu `kq_nowcast` của Elite HL (✔); tiến độ kế hoạch cũng trống | Cao, gấp | `kqkdEngine.js` lq < 4 |
| 3 | Ngăn chi tiết bị thanh trên và Radar che (✔) | Cao | `KqkdTickerDrawer.tsx`, `q-glass.css:68` |
| 4 | Số sai do nguồn (bảng trên), không có kiểm khi nạp | Cao với từng mã | `statementsVnd.js` |
| 5 | Hạn hợp nhất ghi 45 ngày; luật là 30 ngày (TT 96/2020 Điều 14.3c) | Vừa | `kqkdEngine.js`, `earningsCalendar.js` |
| 6 | Ước cả năm (LNST mẹ) so kế hoạch LNST tổng: TNT 34% dù đã đạt 217% (✔) | Vừa | `agmPlans.js` attainment |
| 7 | Hoàn nhập chi phí thành chi phí vì `abs()` (✔ mã nguồn); đáng kể ở Q3/2026: DLG, POW, VAB | Vừa | `kqkdEngine.js` derive |
| 8 | EPS theo quý trong ngăn: 75 mã bằng 0, bị ghi "lỗ"; mọi ô EPS không hiện % (✔) | Vừa | derive, ngưỡng 5 tỷ |
| 9 | 27/48 kế hoạch "dự thảo" thật ra có tiêu đề nghị quyết hoặc biên bản | Vừa | `agmPlans.js` |
| 10 | "Chất lượng KQKD" chấm bất ngờ và tăng trưởng, không chấm chất lượng; ngân hàng thiếu doanh thu vẫn xếp chung | Vừa | `earningsQuality.js` |
| 11 | Cờ dồn tích, CFO áp cả cho chứng khoán, ngân hàng | Vừa | `kqkdEngine.js` |
| 12 | "LNST" là của cổ đông mẹ nhưng bảng chính không ghi; 61 mã lệch trên 10% so LNST tổng | Vừa | `KqkdCenter.tsx` |
| 13 | Ước cả năm không gắn "nền thấp" (PLC +2.559%, VIC +581%); dải chỉ đúng khoảng 55% | Vừa | nowcast, giao diện |
| 14 | Khối cổ tức đẩy nội dung xuống; điện thoại không ghim cột mã; chú thích không chạm được | Vừa | `CotucTab.tsx`, `KqkdCenter.tsx` |
| 15 | CSV xuất số đã cắt trần 300% mà không đánh dấu | Vừa | `format.ts` |

Bị bác hoặc hạ mức: bỏ năm lỗ khỏi nowcast là đúng quy ước đã đăng ký trước, không phải lỗi mã; ROE là khác định nghĩa; 67% (156/234) và 60% (156/258) là hai mẫu số; không ghi đè Q4 = kiểm toán − 9T cho mọi mã vì tạo quý giả.

## Thứ tự đề xuất

| Đợt | Nội dung | Cần duyệt công thức |
|---|---|---|
| 1, trước 09/01/2027 | Chỉ chuyển quý khi đủ độ phủ; tiến độ kế hoạch ở Q4; phiếu Elite HL khi đủ 4 quý | Có |
| 2 | Ngăn chi tiết và hộp mã ra lớp trên cùng; ẩn khối cổ tức; ghim cột | Không |
| 3 | Hạn 30 ngày; EPS trống; nhãn dự thảo; ẩn ước/kế hoạch khi lệch phạm vi; nhãn LNST mẹ; CSV; kiểm khi nạp (chỉ gắn cờ) | Không |
| 4 | Bảng đính chính có nguồn cho ABB, SSI, IJC, GEE; bỏ `abs()` | Có (đổi số, có thể đổi phiếu Elite HL) |
| 5 | Đổi tên mục Chất lượng, tách SUE, dải tóm tắt "tốt lên / đáng tin" | Không |

Không được: đổi mốc 45 ngày trong sổ và phép kiểm đã đăng ký trước; sửa công thức nowcast ngoài prereg mới; thêm doanh thu ngân hàng vào kho Alpha dùng chung; ghi đè trường `roe`. Khi đổi cách tính phải tăng `KQ_VERSION`, nếu không vẫn hiện bảng cũ.

Nơi dùng chung: Elite HL, Hồ sơ 360, Bộ lọc cổ tức, Thần Đèn, Nền giá, Trung tâm thời gian.

Chưa kiểm: BCTC gốc; con số kế hoạch so nghị quyết gốc; trình duyệt khác Chrome, điện thoại thật; dự thảo thay Thông tư 96.

## Đợt 1 đã làm (T-272, 27/12/2026)

Công tắc `FEATURE_KQ_SEASON_TURN`, mặc định tắt. Tắt thì bảng và phiếu như cũ.

Người dùng đã chốt:

1. Bảng chỉ sang quý mới khi ít nhất 50% số mã đã nộp. Trước đó bảng giữ quý cũ, có một dòng báo số mã nộp sớm và nút xem riêng các mã đó.
2. Phiếu `kq_nowcast` của Elite HL dùng tăng trưởng lãi thật cả năm khi mã đã có đủ 4 quý. Ngưỡng ±25% giữ nguyên.
3. Tiến độ kế hoạch ở Q4 so với 100% kế hoạch, không so với tỷ trọng mùa vụ.

Số thật cả năm nằm ở trường riêng `fyActual`. Trường `nowcast` vẫn trống khi đã đủ 4 quý, nên sổ KQ-L1 và prereg KQ-r1 không bị lẫn số thật.

Phát lại mùa Q4/2025 bằng BCTC thật (VNDirect nạp ngày 27/12/2026, lọc theo ngày công bố):

| Ngày | Cũ: mã trên bảng | Cũ: phiếu cộng/trừ | Mới: mã trên bảng | Mới: nộp sớm | Mới: phiếu cộng/trừ |
|---|---|---|---|---|---|
| 08/01/2026 | 1/252 | 107/14 | 251/252 (Q3) | 1 | 107/15 |
| 20/01/2026 | 39/252 | 88/13 | 251/252 (Q3) | 39 | 103/17 |
| 29/01/2026 | 109/252 | 61/9 | 251/252 (Q3) | 109 | 101/18 |
| 31/01/2026 | 196/253 | 21/7 | 196/253 (Q4) | 0 | 101/20 |
| 20/02/2026 | 253/254 | 0/0 | 253/254 (Q4) | 0 | 99/22 |

So phiếu từ số ước hồi Q3 với phiếu từ số thật cả năm: 160 mã giống, 36 mã đổi (ví dụ VHM ước −35%, thật +32%).

Giới hạn:

- Phát lại dùng BCTC đang có hôm nay; nếu nguồn đã sửa số sau ngày công bố thì phát lại không thấy.
- Chuỗi bằng chứng của `kq_nowcast` từ nay gồm cả số ước lẫn số thật. Khi chấm cần tách hai loại.
- Tab Chất lượng KQKD giữ nguyên, vì tab đó đã lấy quý phổ biến nhất.
- Trong ngăn kéo, mã nộp sớm được so với mã cùng ngành theo quý của bảng, không theo quý mới.

## Đợt 2 đã làm (T-273, 27/12/2026)

Chỉ sửa giao diện, không đổi số hay công thức. Không có công tắc: merge là lên web.

- Ngăn chi tiết KQKD, hộp mã và ngăn Lịch sự kiện (cùng nguyên nhân) dựng thẳng vào `<body>` qua `GlassLayer`, nên thanh trên và Radar không che. Esc chỉ đóng lớp trên cùng, Tab không ra ngoài, đóng thì trả tiêu điểm về nút đã mở.
- Đầu ngăn KQKD (mã, nút Đóng) dính trên khi cuộn. Mũi tên trái/phải chuyển thẻ.
- Khối cổ tức (ô tìm mã, trạng thái quét, 4 ô Yield/GDKHQ/ĐHCĐ) chỉ còn ở nhóm Cổ tức và Timeline. Danh sách mã đã ghim vẫn hiện.
- Ghim cột mã ở bảng KQKD và bảng Chất lượng, cột năm ở ma trận quý.
- Thẻ So với ngành trên điện thoại: thanh so sánh trước đây rộng 0, nay nằm riêng một dòng.

Chưa làm: tiêu đề bảng dính khi cuộn dọc, chú thích đọc được bằng chạm, biểu đồ 3D trên điện thoại.

## Đợt 3 đã làm (T-274, 27/12/2026)

Chỉ sửa nhãn, ngày hạn và thêm cờ. Không có công tắc: cần merge và `railway up`. Phát lại 258 mã bằng BCTC thật (nạp 27/12): 0 dòng đổi số, cờ cũ, phiếu hay ước tính.

- Hạn BCTC hợp nhất hiện là 30 ngày, dời qua ngày nghỉ (Q4/2026: thứ Bảy 30/01 thành 01/02/2027). Mốc 45 ngày ghi riêng là hạn muộn nhất nếu có soát xét. Trạng thái "Quá 45 ngày", sổ KQ-L1 và prereg KQ-r1 vẫn dùng 45 ngày.
- EPS quý bằng 0 trong khi có lãi hoặc lỗ: để trống. EPS từng quý không so % vì chưa điều chỉnh theo thưởng, chia tách. EPS 4 quý ở nơi khác không đổi.
- Nhãn dự thảo theo tiêu đề văn bản: 36 kế hoạch có nghị quyết hoặc biên bản đại hội được bỏ nhãn. 12 mã còn nhãn: BCM, CTF, DAH, KOS, MSN, NVL, SAB, SCR, TCX, TNC, VIC, VPL. Bảng chính ghi "Tờ trình" thay "KH" cho các mã này.
- Ước cả năm là LNST cổ đông mẹ, nên không so với kế hoạch LNST tổng khi lũy kế hai số lệch quá 5%: ẩn ở 17 mã.
- Các cột và ô LNST ghi rõ "LNST mẹ". CSV xuất tăng trưởng thô, không cắt ở +300%.
- Cờ ⚠ số cần soát, chỉ gắn cờ, nằm ở trường riêng `checks`, không trộn vào `flags`: LNST trùng từng đồng với mã khác; LNST tổng trừ thiểu số không bằng LNST mẹ; tổng 4 quý lệch BCTC năm quá 5%. Bảng chính hiện ở 11 mã (ABB, AMS, BCM, HDA, IJC, LDG, NAF, PLC, SSI, VCG, VTZ); ngăn chi tiết ghi cả điểm cũ hơn.

Giới hạn: cờ chỉ nói số không khớp, chưa nói số nào sai; chưa đối chiếu BCTC gốc. Nhãn dự thảo dựa vào tiêu đề, chưa mở lại từng nghị quyết.
