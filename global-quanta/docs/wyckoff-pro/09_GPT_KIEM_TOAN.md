<!-- T-005 · GPT (Codex CLI) · 2026-12-04 05:34 UTC -->

# T-005 — Kiểm toán độc lập bộ nhãn Wyckoff `wp0-gold-ai-1`

Đã kiểm **58/141 cấu trúc**, gồm **29 Ngày và 29 Tuần**, trên đủ 10 mã. Trong 51 cấu trúc có thể xác định phía độc lập, cả 51 đều khớp phía mua/bán của bộ nhãn. Sai lệch tập trung ở **ngày chuyển pha, ngày phá biên và ngày kết thúc**. Chỉ 15/29 cấu trúc Ngày và 12/29 cấu trúc Tuần có toàn bộ mốc pha được đồng ý. Vì vậy, một engine có thể nhận đúng phía nhưng bị chấm sai thời điểm, hoặc được thưởng khi lặp lại ngày sai của nhãn.

SHA-256 tính lại trên `JSON.stringify(symbols)` khớp giá trị khóa `d989d1f08eee7002e0900562002a385b796962c5075b910ac27f5d5b05d9b9d2`. Đã đối chiếu `spec.ts`, hai tài liệu tiêu chí và 20 chuỗi OHLCV đến **03/12/2026**. Các phép tính dưới đây dùng nến của đúng khung. Không có tệp nào bị sửa hoặc tạo.

## 1. Mẫu và tỷ lệ đồng ý

| Bước lấy mẫu, loại trùng theo thứ tự | Ngày | Tuần |
|---|---:|---:|
| Tất cả `high` | 5 | 9 |
| Cấu trúc đầu và cuối mỗi mã × khung chưa được lấy | 20 | 20 |
| `undetermined` hoặc `failed` chưa được lấy | 4 | 0 |
| **Tổng** | **29** | **29** |

Mẫu gồm cả **6 `undetermined` và 4 `failed`**. Với cả sáu range chưa xác định, tôi đồng ý giữ `undetermined` và chấm phía là **không đủ dữ kiện**.

Trong bảng sau, ba số lần lượt là **đồng ý / không đồng ý / không đủ dữ kiện**. Tỷ lệ đồng ý dùng cả ba loại trong mẫu số. Một pha hoặc sự kiện vắng hợp lệ được loại khỏi mẫu số của riêng mốc đó. Ở dòng “toàn bộ”, mỗi cấu trúc tính một lần. Chỉ cần một thành phần bất đồng thì cả nhóm bất đồng.

| Trường | Ngày — số lượng | Ngày — đồng ý | Tuần — số lượng | Tuần — đồng ý |
|---|---:|---:|---:|---:|
| Kiểu | 29 / 0 / 0 | 100% | 28 / 0 / 1 | 96,6% |
| Phía | 26 / 0 / 3 | 89,7% | 25 / 0 / 4 | 86,2% |
| Hỗ trợ | 29 / 0 / 0 | 100% | 28 / 1 / 0 | 96,6% |
| Kháng cự | 26 / 2 / 1 | 89,7% | 26 / 2 / 1 | 89,7% |
| **Cả hai biên** | **26 / 2 / 1** | **89,7%** | **26 / 3 / 0** | **89,7%** |
| Pha A | 27 / 0 / 2 | 93,1% | 28 / 0 / 1 | 96,6% |
| Pha B | 21 / 4 / 4 | 72,4% | 19 / 4 / 6 | 65,5% |
| Pha C | 9 / 1 / 2 | 75,0% | 5 / 1 / 3 | 55,6% |
| Pha D | 22 / 3 / 1 | 84,6% | 21 / 5 / 0 | 80,8% |
| Pha E | 23 / 1 / 1 | 92,0% | 21 / 3 / 0 | 87,5% |
| **Toàn bộ pha** | **15 / 9 / 5** | **51,7%** | **12 / 13 / 4** | **41,4%** |
| SC/BC | 24 / 0 / 1 | 96,0% | 23 / 0 / 1 | 95,8% |
| AR | 24 / 3 / 2 | 82,8% | 21 / 3 / 5 | 72,4% |
| Spring/UTAD | 9 / 1 / 0 | 90,0% | 5 / 1 / 1 | 71,4% |
| SOS/SOW | 21 / 5 / 0 | 80,8% | 20 / 6 / 0 | 76,9% |
| **Toàn bộ sự kiện chính** | **19 / 9 / 1** | **65,5%** | **15 / 10 / 4** | **51,7%** |
| Kết cục | 26 / 1 / 2 | 89,7% | 29 / 0 / 0 | 100% |
| **Ngày kết thúc, kể cả `null`** | **18 / 11 / 0** | **62,1%** | **19 / 9 / 1** | **65,5%** |

**Cách phân xử.** Tôi dùng `v` cho khối lượng nến chia trung vị **50 nến liền trước**, không đưa nến đang xét vào mẫu. `H`, `L`, `C` trong bằng chứng lần lượt là cao nhất, thấp nhất và đóng cửa. Tôi kiểm hai biên riêng với dung sai 10% chiều cao range đã khóa. Một biên mở rộng được chấp nhận khi có lần kiểm tra giá thực tế và có thể truy nguyên mốc ghi đè. Với sự kiện và pha, tôi đếm số **nến thực có** giữa hai mốc, dung sai 5 Ngày hoặc 2 Tuần.

Với SOS/SOW, tôi ưu tiên mức kích hoạt ghi cụ thể trong `spec.ts`, kể cả đỉnh UA đã được kiểm tra. Khi bản mô tả chỉ cho một cửa sổ tìm cực trị, tôi đối chiếu lần đóng cửa đầu tiên vượt biên theo hướng kỳ vọng sau C, hoặc sau B và lần kiểm tra lại nếu không có C. Tôi chấm sự kiện trên mức đã công bố và chấm tính hợp lý của mức đó ở trường biên riêng. Với E, một ngày ghi đè có thể hợp lệ dù khác công thức 25%. Với `end`, tôi tìm đỉnh/đáy của **nhịp đầu tiên** đạt một chiều cao range và kiểm phản ứng giá kế tiếp. Một nến chạm mục tiêu chưa tự xác lập cực trị. Khi có hai cách phân nhịp hợp lý, tôi ghi `?`.

## 2. Bất đồng nghiêm trọng, xếp theo mức ảnh hưởng

1. **DGC Tuần `W-2019-06-21` — dùng hỗ trợ cũ để gán Spring.** Có **17 tuần liên tiếp** đóng dưới hỗ trợ 5,889 từ 27/12/2019 đến 17/04/2020. Tuần 03/04 có L 4,277, C 4,626, `v=1,02`. Đến 24/04 giá mới đóng lại trên hỗ trợ, C 6,277, `v=4,49`. Cú thủng đã xảy ra nhiều tháng trước nến mang nhãn Spring. **Đề xuất** bỏ Spring và mốc C 03/04 khỏi range 2019, tách nhịp giảm và duyệt một nền mới quanh đáy tháng 3–4/2020. Chiều tăng sau đó được xác nhận.
2. **VNINDEX Ngày `D-2021-11-26`, `high` — UTAD không vượt kháng cự hiệu lực.** ST ngày 10/01/2022 lập H 1536,45, `v=1,39`, đúng bằng kháng cự đã khóa. H ngày 04/04 chỉ 1530,95, C 1524,70, `v=0,99`. Nến này vượt BC tháng 11 nhưng vẫn thấp hơn biên đã cập nhật **5,50 điểm**. **Đề xuất** đổi thành ST phía trên, bỏ C nếu không xác định được UTAD khác. Giữ kiểu phân phối và phía bán.
3. **MWG Ngày `D-2022-11-16` — `failed` không đạt cả hai điều kiện của tệp 10.** SOS ngày 21/07/2023 đóng 49,419 trên 46,971, `v=3,41`. Ngày 02/11, L 31,931 thủng SC 33,181 nhưng **C 35,162**, `v=2,71`. Không có phiên nào sau SOS đến hết dữ liệu đóng dưới 33,181. Cấu trúc kế tiếp cũng là `accumulation`, cùng phía mua. **Đề xuất** ghi `up` theo lần phá đã xác nhận, ghi riêng lần quay sâu vào range, bỏ `end=2023-11-01` và phân lại ranh giới hai nền.
4. **VCB Tuần `W-2020-03-27`, `high` — pha E nằm ngoài cấu trúc.** `end=2020-12-31`, H 43,084, `v=0,49`, nhưng `E.from=2021-01-08`, C 45,243, `v=1,12`. Mục tiêu theo biên khóa là 57,123. Nến 08/01 mở cấu trúc kế, còn SC của cấu trúc kế ở 29/01. **Đề xuất** bỏ E ngoài khoảng sống của nhãn và xét lại cách tách hai cấu trúc. Kháng cự 40,680 cũng cần sửa hoặc có bằng chứng ghi đè.
5. **VCB và MWG, cả hai khung — SOW chính được đặt sớm nhiều tháng.** VCB Ngày đóng 56,824 ngày 09/03/2026, vẫn trên 55,535. VCB Tuần đóng 58,312 tuần 27/03, vẫn trên 51,197. MWG Ngày đóng 74,821 ngày 09/03 và Tuần đóng 78,708 tuần 27/03, đều trên 72,100. **Đề xuất** hạ các nhãn tháng 3 thành dấu hiệu yếu nội bộ nếu xác định được mức nội bộ. Các lần phá biên thực là **VCB 22/07 Ngày và 20/11 Tuần**, **MWG 22/07 Ngày và 24/07 Tuần**. Các mốc D thay thế theo LPSY và số liệu KL nằm ở bảng chi tiết.
6. **VNINDEX Tuần `W-2024-03-29`, `high` — range cũ kéo qua một nhịp đã hoàn tất.** Sau Spring, tuần 23/05/2025 đã đóng 1314,46 trên 1306,01, `v=1,46`. Mục tiêu 1446,03 đạt trong tuần 11/07. Tuần 05/09 tạo đỉnh 1711,49, C 1666,97, `v=1,15`, rồi giá điều chỉnh trước khi lập đỉnh tháng 10. Gold đặt SOS tận 25/07 và kết thúc 10/10. **Đề xuất** SOS 23/05, kết thúc ở đỉnh nhịp đầu, muộn nhất 05/09. Spring và Test còn bị đặt trên cùng nến 11/04, cùng L 1073,61. Cần bỏ Test trùng hoặc dùng một tuần kiểm tra sau Spring.

## 3. Bảng chi tiết đủ 58 cấu trúc

Mỗi dòng chấm độc lập các trường theo năm nhóm, theo đúng thứ tự sau trong cột **Kết luận**.

| Nhóm | Thứ tự ký hiệu |
|---|---|
| 1 | Kiểu, phía |
| 2 | Hỗ trợ, kháng cự |
| 3 | Pha A, B, C, D, E |
| 4 | SC/BC, AR, Spring/UTAD, SOS/SOW |
| 5 | Kết cục, ngày kết thúc |

`+` **ĐỒNG Ý** · `−` **KHÔNG ĐỒNG Ý** · `?` **KHÔNG ĐỦ DỮ KIỆN** · `·` **vắng hợp lệ hoặc không áp dụng**. `TL` là tích lũy, `PP` là phân phối. Hai giá ở cột Trường là hỗ trợ và kháng cự đã khóa. Ngày trong bằng chứng dùng thứ tự ngày/tháng/năm.

### VNINDEX

| Mã | Khung | id | Trường | Kết luận | Bằng chứng | Đề xuất |
|---|---|---|---|---|---|---|
| VNINDEX | Ngày | D-2021-01-18 | Tái TL, mua · 998,33–1178,18 · lên | `++ +? ++·−+ +?·− ++` | SC 29/01/21 L 998,33. ST 09/02 đứng trước AR 19/02. Ngay với biên 1178,18, C 1186,17 ngày 01/03, `v=0,92`. Nhịp vượt lại ngày 30/03 đóng 1186,36, `v=1,14`. SOS gold 20/04 muộn theo cả hai cách đọc. | Đặt SOS/D ở 01/03 theo lần vượt đầu, hoặc ghi lần đầu là phá giả và dùng 30/03. Duyệt lại cặp AR–ST đầu tháng 2 trước khi chốt kháng cự. |
| VNINDEX | Ngày | D-2021-11-26 | PP, bán · 1400,87–1536,45 · xuống | `++ ++ ++−?+ ++−+ +−` | UTAD hụt biên 5,50 điểm. C 1384,72 ngày 20/04/22, `v=0,89`, là lần đầu dưới 1400,87. SOW 26/04 còn trong dung sai. Chính 26/04 có L 1261,40, `v=0,91`, đạt mục tiêu 1265,29 rồi hồi tới H 1369,31 ngày 29/04. | Đổi UTAD thành ST, bỏ C. Ưu tiên D/SOW 20/04. Đặt `end=26/04/22` thay 16/05. |
| VNINDEX | Ngày | D-2024-03-28 | Tái TL, mua · 1165,99–1306,01 · lên | `++ ++ +++++ +++− ++` | Spring 09/04/25 L 1073,61, `v=2,06`. Sau C, 14/05 là phiên đầu đóng trên 1306,01, C 1309,73, `v=1,12`. SOS 03/07 muộn 36 phiên. | Đổi SOS sang 14/05/25. D 12/05 nằm trong dung sai. |
| VNINDEX | Ngày | D-2025-08-21 | Tái TL, mua · 1601,65–1711,49 · thất bại | `++ ++ ++·++ ++·+ ?−` | Lần vượt đầu 09/10/25 C 1716,47. Tại `end` 14/10, H 1794,58, C 1761,06, `v=1,21`, chưa đạt 1821,33 và vẫn trên kháng cự. Đến 07/11 mới đóng 1599,10 dưới hỗ trợ, `v=0,82`, khi range kế đã bắt đầu. | Bỏ `end=14/10`. Nếu giữ `failed`, ghi ngày biết được là 07/11 và điều chỉnh ranh giới với range kế. |
| VNINDEX | Ngày | D-2025-10-21 | Chưa rõ · 1578,42–1933,11 · mở | `+? ++ ??··· ·+·· ++` | L 1578,42 ngày 11/11/25, H 1933,11 ngày 19/05/26, C cuối 1649,74. Hai biên chứa toàn bộ giá đóng. A nằm giữa quá trình thất bại của nhãn trước. B 12/11 chỉ sau đáy AR một phiên. | Giữ range mở và phía chưa xác định. Duyệt A/B cùng nhãn trước. |
| VNINDEX | Tuần | W-2013-04-12 | Tái TL, mua · 466,56–533,15 · lên | `++ ++ ++·−+ ++·− ++` | SOS 13/12/13 có cả H 514,13 và C 506,06 dưới 533,15, `v=1,52`. Tuần 17/01/14 mới đóng 543,59, `v=1,78`, cách 5 nến. Đỉnh 28/03 đạt 609,20 so với mục tiêu 599,74. | Chuyển SOS/D sang 17/01/14. E ghi rõ 10/01 còn trong dung sai hai tuần so với 24/01. |
| VNINDEX | Tuần | W-2020-04-03 | TL, mua · 649,10–905,65 · lên | `++ ++ ++·−+ ++·− ++` | SC L 649,10, AR H 905,65. Tuần 25/09/20 đóng 908,27, `v=1,63`. Từ đó đến SOS gold 27/11 có 10 tuần liên tiếp đóng trên biên. | Đổi SOS/D sang 25/09/20. Giữ `end=22/01/21`, H 1200,85 vượt mục tiêu 1162,20. |
| VNINDEX | Tuần | W-2022-11-18 | TL, mua · 873,78–1099,45 · lên | `++ ++ ++·−+ ++·− +−` | 19/01/23 đã đóng 1108,08, `v=0,76`, rồi quay vào range. Sau ST-B tháng 3, lần vượt đầu là 09/06, C 1107,53, `v=1,78`, sớm hơn SOS 30/06 ba tuần. H tại `end` 08/09 chỉ 1255,11, `v=1,33`; H lớn nhất trước cấu trúc kế là 1291,27, dưới mục tiêu 1325,12. | Ghi riêng lần vượt giả tháng 1, dùng SOS/D 09/06/23. Bỏ `end=08/09/23`, để `null` theo quy tắc mục tiêu và duyệt ranh giới kế. |
| VNINDEX | Tuần | W-2024-03-29 | Tái TL, mua · 1165,99–1306,01 · lên | `++ ++ +++++ +++− +−` | Spring L 1073,61, C 1222,46. SOS thực 23/05/25 C 1314,46, `v=1,46`, sớm hơn gold 9 tuần. Sau khi đạt mục tiêu, H 1711,49 ngày 05/09, `v=1,15`, có nhịp điều chỉnh riêng. | SOS 23/05, kết thúc muộn nhất 05/09. Bỏ Test trùng Spring. |
| VNINDEX | Tuần | W-2025-10-17 | Chưa rõ · 1578,42–1933,11 · mở | `+? ++ ++··· ·+·· ++` | Tuần 17/10/25 tạo H 1794,58 rồi đến AR 14/11 L 1578,42. H 1933,11 tuần 22/05/26. Không có tuần đóng ngoài hai biên đến ngày chốt. | Giữ. |

### FPT

| Mã | Khung | id | Trường | Kết luận | Bằng chứng | Đề xuất |
|---|---|---|---|---|---|---|
| FPT | Ngày | D-2021-01-13 | Tái TL, mua · 22,811–25,843 · lên | `++ ++ ++·++ ++·+ +−` | SOS vàng cách lần vượt 03/02/21 đúng 5 phiên. Ngày 17/02 H 29,935, `v=1,42`, vượt mục tiêu 28,875. Giá rút về L 28,268 ngày 23/02, `v=1,46`, trước nhịp tăng kế. | Đặt `end=17/02/21` thay 17/03. |
| FPT | Ngày | D-2026-03-24 | Tái PP, bán · 61,359–71,264 · xuống | `++ +− ++·+? ·+·− ++` | H cao nhất từ đầu range đến trước phá là 69,424 ngày 09/04, `v=0,59`. Đỉnh hồi 03/06 là 69,048, `v=2,76`. Chênh biên trên 1,840 bằng 18,6% chiều cao. C đầu dưới 61,359 là 59,362 ngày 15/07, `v=2,40`, trước SOW 9 phiên. | Dùng R 69,424, SOW 15/07. D 20/07 trong dung sai. Ghi rõ nếu E 01/10 là nhịp giảm thứ hai sau LPSY tháng 9. |
| FPT | Tuần | W-2014-03-21 | Tái TL, mua · 5,221–7,896 · lên | `++ ++ ++·+− +?·+ +−` | E 26/02/16 có H 7,712, C 7,584, `v=0,98`, toàn nến dưới R. Tuần 09/09 mới đóng 8,742 vượt ngưỡng E 8,565, `v=2,70`. Tại `end` 30/09 H 9,278, `v=2,52`, dưới mục tiêu 10,571. Tuần 07/07/17 H 11,093, `v=1,69`. | E 09/09/16, `end=07/07/17` theo đỉnh đầu sau khi đạt mục tiêu. AR chính xác còn phụ thuộc cách phân nhịp hồi tháng 6–9/2014. |
| FPT | Tuần | W-2025-04-11 | Tái PP, bán · 73,154–97,858 · xuống | `++ ++ ++?++ ·+·+ +−` | Tuần 06/03/26 C 71,527 dưới hỗ trợ, `v=2,51`. `end` 31/07 có L 54,652, `v=0,65`, trong khi mục tiêu 48,450. Tuần 06/11 mới chạm mục tiêu với L 48,435, `v=1,52`. Đến 27/11 còn lập L 43,059. | Bỏ `end=31/07`. Dùng 27/11 làm đáy ứng viên, chờ đủ nến xác nhận. UT tháng 1 có thể là kiểm tra cung nội bộ nên chưa chốt C. |

### HPG

| Mã | Khung | id | Trường | Kết luận | Bằng chứng | Đề xuất |
|---|---|---|---|---|---|---|
| HPG | Ngày | D-2021-01-13 | Tái TL, mua · 15,052–17,102 · lên | `++ ++ +?+++ ++++ +−` | Spring 29/01/21 L 13,923, `v=2,00`. C đầu trên biên là 17,159 ngày 26/02. Mục tiêu 19,152 đã đạt trong tháng 4. H 22,051 ngày 20/04, `v=1,77`, rồi L 20,470 ngày 27/04, `v=1,00`. Đây là nhịp hoàn chỉnh trước đỉnh tháng 6. | `end=20/04/21` thay 31/05. B không có ST độc lập rõ trong ba phiên trước Spring. |
| HPG | Ngày | D-2021-06-01 | PP, bán · 22,520–28,815 · xuống | `++ ++ ++++− ++++ ++` | UTAD H 29,890 vượt BC 28,815. SOW 19/01/22 C 22,264. E 12/04 có cả L 23,057 và C 23,083 trong range, `v=1,01`. Ở nhịp giảm tháng 4, đến 25/04 C 20,857 mới vượt ngưỡng E 20,946, `v=1,61`. | Nếu chọn nhịp giảm tháng 4 làm E như `spec.ts`, dùng 25/04/22. Theo lần vượt ngưỡng đầu sau D, ứng viên sớm hơn là 24/01, C 20,831. |
| HPG | Ngày | D-2024-03-05 | Tái TL, mua · 18,412–22,280 · lên | `++ ++ +++++ ?+++ ++` | Đáy 23/04/24 L 18,564 nhưng `v=0,70`, chưa tách được SC với đáy phản ứng. ST 06/09 xác nhận 18,412. Spring 09/04/25 L 15,845, `v=3,88`. SOS 10/07 C 22,452, `v=3,71`. | Giữ Spring, SOS và phía. Hạ độ chắc riêng của SC. |
| HPG | Ngày | D-2025-09-15 | PP, bán · 22,542–27,541 · xuống | `++ ++ ++?++ ++·+ ++` | BC H 27,541. L 22,542 ngày 23/03/26 xác nhận sàn mở rộng. SOW 13/07 C 22,400, `v=1,69`. Đáy sau phá 19,600 vẫn trên mục tiêu 17,543. UT 21/04 có H 26,291 dưới biên trên. | Giữ `down`, `end=null`. Cần chỉ rõ đỉnh nội bộ được kiểm tra khi dùng UT mở C. |
| HPG | Tuần | W-2014-09-05 | Tái TL, mua · 2,189–3,195 · lên | `++ ++ +?+++ ++++ ++` | ST-B 22/05/15 L 2,189. Spring 22/01/16 L 2,127, C 2,278, `v=2,57`. SOS 10/06 C 3,293. Đỉnh 30/09 H 4,962 vượt mục tiêu 4,201. | Giữ. B 23/01/15 thiếu ST được định danh ngay tại mốc. |
| HPG | Tuần | W-2021-06-04 | PP, bán · 22,520–28,815 · xuống | `++ ++ +?++− ++++ ++` | UTAD H 29,890. SOW tuần 21/01/22 C 22,162. Tại E 08/04, L 23,416 và C 23,748 đều trong range, `v=0,68`. Tuần 13/05 C 18,374 mới xuống dưới 20,946, `v=1,10`. | E 13/05/22. B 23/07/21 là tuần kiểm tra lại đáy AR, nhưng cũng có thể vẫn thuộc A. |
| HPG | Tuần | W-2025-09-19 | PP, bán · 22,542–27,541 · xuống | `++ ++ +−·++ +−·+ ++` | Sau BC tháng 9, tuần 03/10/25 đã có L 24,416, C 24,684, `v=1,60`, rồi hồi lên H 26,559 ngày 10/10, `v=2,09`. AR tháng 1/2026 thuộc nhịp hạ sàn sau đó. | AR 03/10/25, ST/B 10/10. Giữ sàn mở rộng 22,542 và SOW tháng 7/2026. |

### VCB

| Mã | Khung | id | Trường | Kết luận | Bằng chứng | Đề xuất |
|---|---|---|---|---|---|---|
| VCB | Ngày | D-2021-01-07 | Tái TL, mua · 36,911–44,034 · lên | `++ ++ ++·++ ++·+ +−` | `spec.ts` nêu mức xác nhận riêng 46,840 sau UA. Ngày 23/06/21 C 47,358 vượt mức. H tại `end` 30/06 chỉ 50,596, `v=1,50`, dưới mục tiêu 51,157. Ngày 01/07 H 50,423, `v=0,98`, còn SC kế ở 20/07. | Bỏ `end=30/06`, giữ `up`; để `null` theo quy tắc mục tiêu và duyệt lại chỗ tách tháng 7. |
| VCB | Ngày | D-2021-07-01 | Tái TL, mua · 40,364–50,596 · thất bại | `++ +− +−·++ ++·+ ?−` | R 50,596 đúng bằng đỉnh **cấu trúc trước**. AR 17/08 H 44,466, `v=1,00`; UA 26/11 H 46,710, `v=0,99`. Ngày 04/10 đã test L 40,753, `v=0,80`, trước B 26/10. Tại `end` 25/01/22 H 53,531, C 53,419, `v=2,50`, dưới mục tiêu 60,828 và chưa có thất bại. Lần đầu đóng dưới 40,364 là 11/07, C 40,148, `v=0,71`, sau khi một cấu trúc mua khác đã bắt đầu. | Dùng R 44,466 rồi cập nhật 46,710 tại UA. Đưa B về lần test đầu, muộn nhất 04/10. Bỏ `end=25/01`; chưa quy `failed` cho riêng cấu trúc này. |
| VCB | Ngày | D-2023-07-28 | Tái TL, mua · 52,752–66,186 · thất bại | `++ ++ ++++· ++++ ++` | Spring 09/04/25 L 51,197, `v=5,01`. SOS 27/08 C 68,033 vượt cả UA 67,541, `v=4,16`. Ngày 28/08 tạo BC của phân phối kế. Ngày 16/12 C 56,428, `v=1,99`, đã quay sâu vào range. | Giữ theo điều kiện hồi sâu và cấu trúc sau đổi phía. `failed` chỉ xác định được hồi cứu. |
| VCB | Ngày | D-2025-08-28 | PP, bán · 55,535–69,510 · xuống | `++ ++ +?+−+ +?+− ++` | UTAD 14/01/26 H 78,146, `v=6,85`. SOW 09/03 C 56,824, `v=2,89`, trên sàn. Ngày 22/07 mới đóng 54,048 dưới sàn, `v=2,18`. Trước đó có LPSY rõ ngày 21/05 H 65,651, `v=3,13`. | Dùng LPSY 21/05 cho D và 22/07 cho SOW. Ghi 09/03 là yếu nội bộ nếu xác định được mức. AR/B còn phụ thuộc cách chia nhịp giảm tháng 9–12. |
| VCB | Tuần | W-2013-04-18 | TL, mua · 5,669–7,348 · lên | `++ ++ ++·++ ++·+ ++` | SC 30/08/13 L 5,669. Đáy 16/05/14 L 5,718 cao hơn SC. Sau UA 7,811, tuần 22/08 đóng 7,928, `v=1,87`. Đỉnh 12/12 H 9,415 vượt mục tiêu 9,027. | Giữ sơ đồ không Spring và mức kích hoạt riêng sau UA. |
| VCB | Tuần | W-2020-03-27 | TL, mua · 24,237–40,680 · lên | `++ +− ++·+− ++·+ +−` | AR 12/06/20 H 38,624, `v=1,12`. Biên 40,680 cao hơn 2,056, bằng 12,5% chiều cao khóa. Tới trước nhịp vượt tháng 11, các lần thử vẫn dưới AR. Với mức 40,680 đã ghi, SOS 11/12 đúng. E 08/01/21 ở sau `end` 31/12/20. | Dùng R 38,624 nếu không bổ sung được căn cứ ghi đè. Khi đó SOS là 20/11/20, C 39,609, `v=1,36`. Bỏ E ngoài cấu trúc và bỏ mốc kết thúc chưa đạt mục tiêu. |
| VCB | Tuần | W-2023-07-28 | PP, bán · 51,197–69,510 · xuống | `++ ++ +?+−· ·?+− ++` | UTAD 16/01/26 H 78,146, `v=5,70`. SOW 27/03 C 58,312, `v=1,20`, cao hơn sàn 7,115. Tuần 20/11 C 50,200, `v=1,05`, mới phá 51,197. Tuần 22/05 có LPSY H 65,651, `v=2,55`. | D 22/05 theo LPSY. Dùng 20/11 cho SOW/phá ICE. Giữ `down`, `end=null`. Giữ riêng cách đọc khung Ngày. |

### SSI

| Mã | Khung | id | Trường | Kết luận | Bằng chứng | Đề xuất |
|---|---|---|---|---|---|---|
| SSI | Ngày | D-2021-01-15 | Tái TL, mua · 8,323–12,063 · lên | `++ ++ ++·++ ++·+ ++` | SC 02/02/21 L 8,323. AR H 11,496. Giá kiểm tra lại H 11,950 ngày 13/04, `v=1,42`, cách R ghi đè 0,113, dưới dung sai 0,374. SOS 20/05 C 12,468, `v=2,45`. H 04/06 đạt 16,192 trên mục tiêu 15,803. | Giữ. Có thể bổ sung lần kiểm tra tháng 4 vào ghi chú biên. |
| SSI | Ngày | D-2025-08-29 | PP, bán · 22,380–31,526 · xuống | `++ ++ +−?++ +−·+ ++` | Sau BC, ngày 29/09/25 đã phản ứng xuống L 27,085, `v=0,66`, rồi hồi tới H 31,526 ngày 14/10, `v=1,30`. Gold gọi đỉnh tháng 10 là ST nhưng đợi đến 04/11 mới có AR. Sàn 22,380 được xác nhận sau đó. | Đặt AR ở nhịp giảm tháng 9, dùng 29/09 làm mốc. ST/B 14/10. Giữ hai biên cuối cùng và SOW 19/03/26. |
| SSI | Tuần | W-2014-04-11 | Tái TL, mua · 3,224–5,905 · lên | `++ ++ ++·++ +?·+ ++` | SC L 3,224, `v=2,63`. Sau một số đỉnh hồi sớm, giá lập H 5,490 tháng 10/2014 rồi UA 5,905 tháng 9/2015. SOS 19/05/17 C 6,089, `v=4,26`. Đỉnh 02/02/18 H 9,042. | Giữ biên mở rộng, SOS và kết thúc. AR là đỉnh hồi đầu hay cuối của chuỗi hồi còn chưa rõ. |
| SSI | Tuần | W-2025-08-29 | PP, bán · 22,380–31,526 · xuống | `++ ++ +−?++ +−·+ ++` | Tuần 03/10/25 L 27,085, `v=1,28`; tuần 17/10 H 31,526, `v=1,82`. Hai chân phản ứng rồi kiểm đỉnh đã hoàn tất trước AR gold 07/11. SOW 20/03/26 C 21,541 dưới 22,380. | AR 03/10, ST/B 17/10. UT tháng 3 dưới đỉnh đôi nên giữ bất định ở C. |

### MWG

| Mã | Khung | id | Trường | Kết luận | Bằng chứng | Đề xuất |
|---|---|---|---|---|---|---|
| MWG | Ngày | D-2021-01-15 | Tái TL, mua · 36,049–43,476 · lên | `++ ++ +−·++ +−·+ ++` | Sau SC 20/01/21 L 36,049, giá hồi tới H 41,922 ngày 27/01, `v=1,90`, rồi test L 36,981 ngày 29/01, `v=2,49`. Chuỗi AR–ST này đi trước AR gold 18/02 và B 26/03. | AR 27/01, ST/B 29/01. Có thể giữ 43,476 làm trần mở rộng tháng 2. |
| MWG | Ngày | D-2022-04-06 | PP, bán · 54,784–76,124 · xuống | `++ ++ +−·++ +−·+ ++` | Sau BC 06/04, ngày 12/04 L 68,269, `v=2,48`, rồi 14/04 test đỉnh H 76,124, `v=2,55`. Nếu đọc 14/04 là BC cuối và 16/05 là AR, ST sau AR nằm ở 16/06 H 74,363, `v=3,41`. Cả hai chuỗi đều thiếu căn cứ cho B 17/05. | Với BC 06/04 đang khóa, dùng AR 12/04 và ST/B 14/04. Ghi các đáy tháng 5–7 là mở rộng sàn. |
| MWG | Ngày | D-2022-11-16 | TL, mua · 33,181–46,971 · thất bại | `++ ++ ++·++ ++·+ −−` | SOS 21/07/23 C 49,419, `v=3,41`. H tốt nhất trước nền kế là 56,355, dưới mục tiêu 60,761. `end` 01/11 có C 33,357, `v=2,72`. Ngày 02/11 L 31,931 nhưng C 35,162, `v=2,71`. Nền kế vẫn mua. | Đổi `failed` thành `up` kèm ghi chú quay sâu. Bỏ `end=01/11`; để `null` theo quy tắc mục tiêu cho đến khi phân lại hai nền. |
| MWG | Ngày | D-2025-10-20 | PP, bán · 72,100–85,413 · xuống | `++ ++ +++−+ +++− ++` | UTAD 03/02/26 H 91,729. SOW 09/03 có cả H, L, C bằng 74,821, `v=0,74`. LPSY 20/04 H 85,996, `v=1,54`. SOW thứ hai 22/07 C 68,602, `v=3,36`, là lần phá sàn đầu tiên. | Bỏ SOW chính 09/03, dùng D 20/04 theo LPSY và giữ SOW 22/07. |
| MWG | Tuần | W-2017-11-24 | Tái TL, mua · 21,835–30,881 · lên | `++ +− ++·++ ++·+ +−` | R 30,881 lấy từ đỉnh đầu kỳ 24/11/17, `v=2,93`. AR sau SC chỉ 28,472 ngày 15/06/18, `v=1,53`. UA 12/10 đạt 29,602, `v=1,49`. Ngay cả UA còn cách R 1,279, quá dung sai 0,905. Với biên khóa, H tốt nhất 39,689 ngày 04/10/19, `v=1,13`, chưa đạt 39,927. | Dùng R 29,602 theo UA hoặc 28,472 theo AR. Bỏ `end=04/10` khi dùng biên khóa và tính lại đỉnh kết thúc sau khi chốt biên mới. |
| MWG | Tuần | W-2020-04-03 | TL, mua · 17,255–27,981 · lên | `++ ++ ++·++ ++·+ ++` | SC L 17,255, `v=2,05`. SOS 28/08/20 C 28,441, `v=2,04`. Tuần 15/01/21 H 39,871 vượt mục tiêu 38,707 rồi tuần sau lùi về L 36,049. | Giữ. |
| MWG | Tuần | W-2022-04-15 | PP, bán · 54,784–76,124 · xuống | `++ ++ ++·++ ++·+ ++` | BC H 76,124, ST 17/06 H 74,363, `v=2,84`. SOW 07/10/22 C 50,831, `v=2,19`. Tuần 18/11 chạm 33,181, qua mục tiêu 33,444 và đồng thời mở SC nền kế. | Giữ `end=11/11`, đúng ngoại lệ nến liền trước climax chung. |
| MWG | Tuần | W-2025-10-24 | PP, bán · 72,100–85,413 · xuống | `++ ++ +++−+ +++− ++` | SOW 27/03/26 chỉ chạm L 72,100, C 78,708, `v=1,24`. LPSY 24/04 H 85,996, `v=0,99`. Đến tuần 24/07 mới đóng 66,076 dưới sàn, `v=1,10`. | Bỏ SOW chính tháng 3. D 24/04 theo LPSY, SOW 24/07. |

### DGC

| Mã | Khung | id | Trường | Kết luận | Bằng chứng | Đề xuất |
|---|---|---|---|---|---|---|
| DGC | Ngày | D-2021-09-23 | Tái TL, mua · 45,994–52,551 · lên | `++ ++ +++++ ++++ +−` | Spring 18/01/22 L 40,751, `v=0,74`. SOS 07/03 C 61,417 vượt UA 58,497, `v=5,47`. H 62,711 ngày 10/03, `v=1,93`, đã qua mục tiêu 59,108. Ngày 14/03 giá lùi về 58,215, `v=3,20`, trước nhịp tăng kế. | `end=10/03/22` thay 29/03. ST gold 30/09/21 đứng trước AR 04/10; đáy 06/10 ở 47,280 phù hợp hơn và vẫn nằm trong dung sai của B. |
| DGC | Ngày | D-2026-07-28 | Chưa rõ · 29,716–39,746 · mở | `+? ++ ++··· ·+·· ++` | L 29,716 ngày 28/07. AR 07/08 H 37,964, `v=1,35`, rồi test 17/08 L 33,736. H 39,746 ngày 07/09. C cuối 33,800 trong range. | Giữ. B 10/08 cách lần test 17/08 đúng 5 phiên. |
| DGC | Tuần | W-2019-06-21 | TL, mua · 5,889–7,546 · lên | `?? −? ??−++ ??−+ +−` | 17 tuần liên tiếp đóng dưới 5,889. Ngày 03/04/20 L 4,277, C 4,626, `v=1,02`; đến 24/04 mới lấy lại sàn. Ngay trên biên cũ, mục tiêu 9,203 đã đạt trong tháng 6. Tuần 12/06 H 9,764, C 8,950, `v=6,01`, trước đợt điều chỉnh. `end` bị kéo đến 27/11. | Bỏ S cũ cho nền 2020, bỏ Spring/C 03/04. Duyệt nền mới quanh 4,277. Nếu vẫn đo nhịp phá 7,546 thì chốt `end=12/06/20`. |
| DGC | Tuần | W-2026-07-31 | Chưa rõ · 29,716–39,746 · mở | `+? ++ +−··· ·−·· ++` | Sau đáy 31/07, tuần 07/08 H 37,964, C 36,637, `v=0,27`. Tuần 21/08 đã điều chỉnh về L 33,736, `v=0,20`. Mốc mang tên AR 11/09 H 39,746 là đỉnh mở rộng sau lần test này. | AR 07/08, ST/B 21/08. Giữ R cuối 39,746 và `open`. |

### VHM

| Mã | Khung | id | Trường | Kết luận | Bằng chứng | Đề xuất |
|---|---|---|---|---|---|---|
| VHM | Ngày | D-2021-06-30 | PP, bán · 35,414–43,250 · xuống | `++ ++ ++·++ ++·+ +−` | BC 16/08/21 H 43,250, `v=4,39`; SOW 08/03/22 C 34,900. Mục tiêu 27,578. L tại `end` 26/04 là 27,695, `v=1,62`, hụt 0,117. Ngày kế L 29,333, `v=1,22`, không phải climax chung. | Giữ `down`, bỏ ngày kết thúc và dùng `null` theo ngưỡng khóa. Nếu cho phép dung sai giá ở `end`, cần ghi thành quy ước riêng. |
| VHM | Ngày | D-2026-05-11 | PP, bán · 62,114–83,444 · xuống | `++ ++ ++·++ ++·+ ++` | BC H 83,444, AR L 62,114. SOW 14/10 C 61,000, `v=1,65`. Ngày 03/12 C 55,000 qua ngưỡng E, L 54,900 còn trên mục tiêu 40,784. | Giữ `down`, `end=null`. |
| VHM | Tuần | W-2021-08-20 | PP, bán · 35,414–43,250 · xuống | `++ ++ +−·++ ++·+ +−` | Sau AR tháng 9, tuần 05/11/21 đã test H 40,654, `v=2,30`, trước B 24/12. L 29/04/22 là 27,695, `v=1,24`, chưa đạt 27,578. Tuần kế L 29,707, `v=0,61`. | B 05/11/21. Bỏ `end=29/04/22`, cùng cách xử lý như khung Ngày. |
| VHM | Tuần | W-2026-05-15 | PP, bán · 62,114–83,444 · xuống | `++ ++ ++·++ ++·+ ++` | SOW 16/10 C 61,000, `v=1,39`. Nến cuối chuỗi C 55,000, `v=1,13`, đủ E nhưng L 54,900 chưa đạt 40,784. | Giữ `down`, `end=null`. |

### PNJ

| Mã | Khung | id | Trường | Kết luận | Bằng chứng | Đề xuất |
|---|---|---|---|---|---|---|
| PNJ | Ngày | D-2021-07-09 | Tái TL, mua · 39,673–50,550 · lên | `++ ++ ++·++ ++·+ +−` | UA 15/11/21 H 50,550 xác nhận biên mở rộng. SOS 01/04/22 C 53,527, `v=4,41`. H tốt nhất trước cấu trúc sau là 56,632 ngày 18/04, `v=2,45`, dưới mục tiêu 61,427. SC kế ở 10/05, L 42,703, `v=0,60`. | Giữ `up`, bỏ `end=18/04` và dùng `null` theo ngưỡng hiện hành. |
| PNJ | Ngày | D-2026-01-30 | PP, bán · 66,670–84,671 · xuống | `++ ++ ++·++ ++·+ ++` | BC 30/01 H 84,671, `v=6,45`; đáy 07/04 là 66,670. SOW 18/05 C 64,700. Ngày 08/07 L 47,250 dưới mục tiêu 48,669, C hồi 52,000, `v=28,55`, hôm sau H 54,000. | Giữ đợt kết thúc đầu tiên ở khung Ngày. Sửa riêng số KL trong ghi chú nếu dùng mẫu số 50 nến của kiểm toán. |
| PNJ | Tuần | W-2018-04-06 | PP, bán · 23,658–43,716 · xuống | `++ ++ ++·+· ++·+ ++` | BC H 43,716. ST-B 06/07/18 L 23,658 xác lập sàn mở rộng. Tuần 27/03/20 C 22,533, `v=2,04`. Đáy của cùng nhịp ở tuần 03/04, L 19,537, đồng thời là SC nền kế. | Giữ 27/03 theo ngoại lệ climax chung. Mục tiêu hình học 3,600 chưa đạt. |
| PNJ | Tuần | W-2020-04-03 | TL, mua · 19,537–29,589 · lên | `++ ++ ++·++ ++·+ +?` | SOS 16/10/20 C 30,210, `v=1,84`. Mục tiêu 39,641 đã đạt 02/04/21. Có cụm H 44,231 ở 29/04 và 07/05, rồi H 47,345 tuần 21/05, `v=0,79`. Hai cách chia nhịp cho hai ngày kết thúc. | Giữ `up`; ghi rõ độ lớn nhịp điều chỉnh cần có để chọn giữa cụm cuối tháng 4 và 21/05. |
| PNJ | Tuần | W-2026-01-30 | PP, bán · 66,670–84,671 · xuống | `++ ++ ++·++ ++·+ ++` | ST-B 10/04 L 66,670, `v=1,19`. SOW 22/05 C 65,500, `v=1,61`. Sau khi thủng mục tiêu 48,669, tuần 31/07 tạo L 30,250, `v=15,16`. | Giữ. Nhịp hồi ngày 09/07 không tách thành một nhịp hồi tuần. |

### DXG

| Mã | Khung | id | Trường | Kết luận | Bằng chứng | Đề xuất |
|---|---|---|---|---|---|---|
| DXG | Ngày | D-2021-02-24 | Tái TL, mua · 12,733–15,605 · lên | `++ ++ +++++ ++++ +−` | Spring 20/07/21 L 11,252, `v=0,87`. SOS 27/10 C 15,972, `v=3,25`. Mục tiêu 18,477 đã đạt ngày 09/11. Đỉnh 15/11 H 19,071, `v=2,62`, rồi L 16,517 ngày 23/11, `v=1,59`, trước nhịp tăng sang tháng 12. | Đặt `end=15/11/21` thay 01/12. |
| DXG | Ngày | D-2026-03-11 | Chưa rõ · 9,300–14,474 · mở | `+? ++ ??··· ·+·· ++` | L dừng giảm 11,228 ở 10/03, `v=1,96`, ngay trước A. AR 01/04 H 13,333. H 14,474 ở 12/05 và L 9,300 ở 06/10. C cuối 10,150. Ngày B 02/04 được ghi đè ngay sau AR. | Giữ range mở. Duyệt mốc dừng giảm chung với cấu trúc trước và ghi căn cứ cho B. |
| DXG | Tuần | W-2015-08-14 | Tái TL, mua · 3,749–5,322 · lên | `++ ++ +??++ ++?+ +−` | Spring 13/05/16 thực sự thủng sàn, L 3,671, `v=0,43`. Tuần 23/09 lại có L thấp hơn 3,618 và C 3,880, `v=0,38`, nên chưa đủ căn cứ chọn lần nào kết thúc C. Sau SOS, H 7,956 tuần 14/04/17, `v=4,58`, vượt mục tiêu 6,895. Tuần kế L 6,596, `v=4,64`. | `end=14/04/17` thay 19/05. Ghi cả hai lần thủng sàn và duyệt lại vai trò của lần tháng 9. |
| DXG | Tuần | W-2020-04-03 | TL, mua · 4,270–7,729 · lên | `++ ++ ++·++ ++·+ ++` | SC L 4,270, AR H 7,729. SOS 13/11/20 C 8,113, `v=2,44`. Tuần 29/01/21 H 13,532, C 11,608, `v=2,75`, đã vượt mục tiêu 11,188 rồi điều chỉnh xuống L 10,542 tuần kế. | Giữ. |
| DXG | Tuần | W-2026-03-20 | Chưa rõ · 9,300–14,474 · mở | `+? ++ +?··· ·?·· ++` | L 11,228 ở tuần 13/03 trước A. Sau đó giá hồi qua H 13,816 tuần 17/04 tới H 14,474 tuần 15/05, `v=1,13`. Gold bắt đầu chuỗi sự kiện bằng ST 15/05 và thiếu AR để phân biệt lần hồi đầu với lần test. C cuối 10,150. | Giữ kiểu, biên và `open`. Duyệt AR của nhịp hồi tháng 3–5 trước khi chốt B. |

## 4. Thiên lệch hệ thống

- **Thiên về chọn cực trị của nhịp để đặt tên SOS/SOW.** Ở VNINDEX, các nhãn SOS Tuần 27/11/2020, 30/06/2023 và 25/07/2025 đều muộn hơn lần vượt biên của nhịp tương ứng. Chiều sai ngược lại xuất hiện ở VCB và MWG khi nhịp yếu *bên trong* range được gọi SOW trước lần đóng dưới sàn. Cả hai cách đều làm sai ngày sự kiện, nhưng cần hai cách sửa khác nhau.
- **Có hiện tượng giữ range cũ và đóng range theo cấu trúc kế.** DGC Tuần giữ sàn đã mất suốt 17 tuần. VHM hụt mục tiêu ở cả hai khung, PNJ Ngày hụt mục tiêu trước nền kế, còn VCB Tuần có E ở ngoài cấu trúc. Trái lại, MWG Tuần tháng 11/2022 có một climax thực sự dùng chung cho hai cấu trúc và việc cắt ở nến trước là hợp lý. Cần kiểm riêng hai điều kiện “đạt mục tiêu” và “có climax chung” khi duyệt v2.
- **Pha B kém ổn định hơn pha A.** B được đồng ý ở 21/29 cấu trúc Ngày và 19/29 cấu trúc Tuần. Một nguyên nhân quan sát được là thứ tự AR–ST bị đảo khi đỉnh/đáy được chọn ở cuối cửa sổ. SSI cuối 2025 thể hiện lỗi này ở cả hai khung. Với range mở, một ngày B được ghi rõ trong `spec.ts` vẫn có thể thiếu bằng chứng về lần test trên giá.
- **Biên hồi cứu có thể làm phép chấm thời gian dễ sai.** Một số biên cuối hợp lý chỉ được xác lập ở ST-B hoặc UA nhiều tháng sau A. PNJ Ngày xác lập 50,550 ở UA tháng 11/2021, SSI Tuần xác lập 5,905 ở UA tháng 9/2015. Nếu dùng biên cuối để chấm engine từ đầu A, cần ghi thêm ngày biên có thể được biết. Ngược lại, FPT Ngày 2026 và VCB Ngày 2021 có biên trên lấy từ bên ngoài nền mà thiếu lần kiểm tra tương xứng bên trong.
- **Chưa có bằng chứng rằng bộ nhãn luôn ưu tiên tái tích lũy hoặc luôn đặt D quá sớm.** Không phát hiện trường hợp đủ bằng chứng để đảo hẳn mua thành bán hoặc ngược lại trong mẫu. D vừa có trường hợp quá sớm ở VCB/MWG, vừa có trường hợp quá muộn ở VNINDEX. Mẫu xác định này ưu tiên `high`, đầu/cuối chuỗi và các trường hợp đặc biệt, nên các tỷ lệ trên chỉ mô tả **58 cấu trúc đã kiểm**.
