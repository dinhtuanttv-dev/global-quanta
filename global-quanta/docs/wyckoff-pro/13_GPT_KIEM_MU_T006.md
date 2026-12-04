<!-- T-006 · GPT (Codex CLI) · 2026-12-04 11:01 UTC -->

# T-006 — Kiểm toán mù bộ nhãn Wyckoff `wp0-gold-ai-2`

## 1. Tóm tắt

Đã kiểm **83/83 cấu trúc** trong danh sách T-006, gồm **41 Ngày và 42 Tuần**, trên 10 mã. **42 cấu trúc có ít nhất một trường KHÔNG ĐỒNG Ý**, gồm 17 Ngày và 25 Tuần. Cả 83 nhãn đều có bằng chứng cho phía mua hoặc bán ban đầu. Bất đồng tập trung ở thời điểm chuyển pha B, pha D và việc tiếp tục dùng một biên giá sau khi cấu trúc ban đầu đã thất bại.

Có **hai lỗi SOS/SOW ngay trên biên đã khóa** ở MWG Ngày và DXG Ngày. Bốn bất đồng SOS/SOW khác ở DGC và VHM, trên cả hai khung, xuất phát từ lựa chọn biên hoặc việc gộp hai nhịp giá. Phân biệt hai nhóm này quan trọng khi đánh giá hiệu quả của R1.

Mỗi ô dưới đây ghi **đồng ý / không đồng ý / không đủ dữ kiện**. Hai phần trăm lần lượt là **đồng ý trên toàn khung** và **đồng ý trên số trường đủ dữ kiện**.

| Trường | Ngày · 41 cấu trúc | Tuần · 42 cấu trúc |
|---|---:|---:|
| Kiểu | 40 / 1 / 0 · 97,6% / 97,6% | 42 / 0 / 0 · 100% / 100% |
| Phía | 41 / 0 / 0 · 100% / 100% | 42 / 0 / 0 · 100% / 100% |
| Hỗ trợ | 39 / 2 / 0 · 95,1% / 95,1% | 40 / 2 / 0 · 95,2% / 95,2% |
| Kháng cự | 39 / 0 / 2 · 95,1% / 100% | 40 / 1 / 1 · 95,2% / 97,6% |
| Bắt đầu A | 29 / 0 / 12 · 70,7% / 100% | 25 / 0 / 17 · 59,5% / 100% |
| Bắt đầu B | 30 / 8 / 3 · 73,2% / 78,9% | 23 / 15 / 4 · 54,8% / 60,5% |
| Bắt đầu C | 6 / 1 / 34 · 14,6% / 85,7% | 7 / 2 / 33 · 16,7% / 77,8% |
| Bắt đầu D | 30 / 11 / 0 · 73,2% / 73,2% | 36 / 6 / 0 · 85,7% / 85,7% |
| Bắt đầu E | 39 / 2 / 0 · 95,1% / 95,1% | 40 / 2 / 0 · 95,2% / 95,2% |
| SC/BC | 33 / 0 / 8 · 80,5% / 100% | 36 / 0 / 6 · 85,7% / 100% |
| AR | 33 / 4 / 4 · 80,5% / 89,2% | 31 / 8 / 3 · 73,8% / 79,5% |
| Spring/UTAD, kể cả ngoại lệ Shakeout | 6 / 1 / 34 · 14,6% / 85,7% | 7 / 2 / 33 · 16,7% / 77,8% |
| SOS/SOW | 37 / 4 / 0 · 90,2% / 90,2% | 40 / 2 / 0 · 95,2% / 95,2% |
| Kết cục | 40 / 1 / 0 · 97,6% / 97,6% | 39 / 3 / 0 · 92,9% / 92,9% |
| Ngày kết thúc | 39 / 1 / 1 · 95,1% / 97,5% | 34 / 8 / 0 · 81,0% / 81,0% |

**Cách chấm.** Tôi dùng thứ tự nến thực có trong từng chuỗi, dung sai 5 phiên Ngày hoặc 2 nến Tuần cho ngày pha và sự kiện. Với SOS/SOW, đúng loại và đúng lần đóng vượt biên là điều kiện bắt buộc. `ICE-break` cùng nghĩa phá hỗ trợ được chấp nhận theo R5. Biên được chấp nhận khi nằm trong 10% chiều cao hoặc có cực trị, lần kiểm tra hay lần từ chối giá làm căn cứ. Tôi chấm `end` theo ngày cực trị của R2, dùng dữ liệu Ngày để xác định thứ tự đỉnh và đáy trong tuần, và dùng ngày mở cấu trúc kế tiếp để kiểm điều kiện không chồng lấn.

Pha C tùy chọn hoặc SC/BC vắng đúng quy ước tái phân phối được ghi `?` khi không có sự kiện để chấm ngày. Với E, có thể chấm cả việc bỏ trống vì R3 có ngưỡng số xác định. Với A, khi `A = start` nhưng ngày đó cách xa sự kiện dừng và không có PS/PSY hoặc bằng chứng đủ rõ để chọn chính ngày ấy, tôi ghi `?`. Với AR/B, tôi xét nhịp phản ứng đầu và lần kiểm tra sau đó. Các kết luận này mang tính diễn giải cao hơn phép so giá đóng cửa của R1.

**Giới hạn tính mù.** Lần trích §2 của tệp 12 đã hiển thị cả đoạn thống kê tổng hợp nằm ngay sau bảng R1–R7. Tôi đã thấy các số tổng hợp đó trước khi chấm. Tôi không đọc §3–§4, báo cáo T-005, `rule-log.txt` hay lịch sử git. Các số trong báo cáo này được tính trên đúng 83 ID và chuỗi OHLCV được giao.

## 2. Bất đồng nghiêm trọng

Trong toàn báo cáo, bộ số sau một ngày có dạng **H/L/C · KL×**. `KL×` là khối lượng nến chia cho trung vị **50 nến liền trước trên cùng khung**, không đưa nến đang xét vào mẫu. Giá giữ theo đơn vị của dữ liệu nguồn.

| Mã và cấu trúc | Bằng chứng quyết định | Đề xuất |
|---|---|---|
| **VHM D-2022-10-25 và W-2022-11-11** · range cũ, Spring, lần phá, kết cục | Với trần 28.071, Ngày **17/07/2023** đã có `28.409/27.205/28.409 · 2.82×`, Tuần **21/07** có `28.601/27.205/28.409 · 1.58×`. Đến **27/10/2023**, hai khung cùng đóng 18.875, dưới cả sàn Ngày 19.982 và sàn Tuần 19.862. Nến Ngày `19.982/18.730/18.875 · 3.52×`, nến Tuần `22.125/18.730/18.875 · 2.89×`. Sau đó có **90 phiên liên tiếp** và **18 tuần liên tiếp** đóng dưới các sàn tương ứng. “Spring” tháng 8/2024 nằm giữa hai chuỗi này. | Tách nền 2022–2023 khỏi nền sau. Với nền đầu, ghi lần phá lên tháng 7/2023 và `failed` khi xuyên biên đối diện ngày 27/10/2023. Bỏ Spring tháng 8/2024 của *nền cũ*. Đánh giá cú phá tháng 4/2025 trong nền mới. |
| **HPG W-2019-08-02** · range cũ và kết cục | SOW **13/03/2020** hợp lệ tại `6.711/5.526/5.864 · 2.55×`, dưới 6.249. Tuần **29/05/2020** có `8.804/8.281/8.435 · 2.39×`, đã đóng trên cả trần khóa 8.430. Đến `end` 28/05/2021, giá là `25.512/24.459/25.249 · 1.35×`. Trần 8.430 trùng đỉnh **08/03/2019**, trước cấu trúc gần năm tháng. Đỉnh trong nền trước SOW là 8.127, chênh 0.303, lớn hơn dung sai 0.218. | Giữ giả thuyết tái phân phối ban đầu và SOW. Đổi kết cục sang `failed`. Nếu giữ trần khóa, chốt thất bại 29/05/2020. Nếu dùng trần trong nền 8.127, tuần 22/05/2020 đã xác nhận tại `8.450/7.388/8.389 · 2.45×`. |
| **SSI W-2018-04-13** · kết cục | SOW **26/07/2019** có `6.394/6.068/6.130 · 0.87×`, dưới 6.142. Ngay tuần kết thúc **08/01/2021**, `11.318/10.687/11.059 · 2.19×`, đóng vượt kháng cự 10.821. | Đổi `down` thành `failed`. Có thể giữ 08/01/2021 làm ngày xác nhận thất bại. |
| **DGC D-2024-03-14 và W-2024-06-21** · hạ hỗ trợ sau khi đã phá | Đáy kiểm tra Ngày **06/08/2024** là `81.951/77.312/81.951 · 0.87×`. AR Tuần **09/08** là `82.647/77.312/82.338 · 0.86×`. Sau ST tháng 12, lần đầu đóng dưới 77.312 là Ngày **02/04/2025**, `77.829/76.399/77.114 · 1.51×`, và Tuần **04/04**, `81.085/66.790/67.107 · 1.99×`. Sàn khóa 58.054 xuất hiện ở đáy của chính nhịp phá này. | Dùng 77.312 cho nền trước tháng 4. Đặt SOW/D ở 02/04 Ngày và 04/04 Tuần. Giữ 58.054 làm biên cho nhịp sau nếu cần theo dõi lần phá tháng 12. Kết cục giảm vẫn phù hợp. |
| **DXG D-2025-09-04** · thiếu SOW chính | Sau ST 15/09, lần đóng cửa đầu dưới 19.255 là **29/09/2025**, `19.956/18.948/19.167 · 1.93×`. Nhãn chỉ có `SOW-minor` ngày **03/10**, `17.983/17.281/17.588 · 0.94×`. Ngay cả nến mang nhãn `minor` cũng đã đóng dưới sàn. | Thêm SOW chính 29/09, giá sự kiện 18.948. Mốc D chính xác là 29/09 và E là 30/09, `19.255/17.851/18.158 · 2.41×`. Hai ngày pha khóa vẫn trong dung sai 5 phiên. |
| **MWG D-2023-11-02** · SOS sai lần phá | Sau ST-B **19/12/2023**, `38.869/37.253/38.631 · 0.63×`, phiên **21/12** đã có `40.579/39.772/40.532 · 0.78×`, đóng trên 40.389. SOS khóa **05/01/2024** có `41.910/40.864/41.672 · 1.05×`, muộn 10 phiên. | Dời SOS và D về 21/12/2023, giá SOS 40.579. E vẫn là 17/01/2024. |
| **HPG W-2023-09-15** · Shakeout không đạt điều kiện ngoại lệ | Tuần **11/04/2025** có `18.077/15.845/18.077 · 1.85×`. L 15.845 cao hơn hỗ trợ 15.284. KL là 191.936.200 so với trung vị 103.599.550, tương ứng **1,853×**, dưới ngưỡng 2×. | Đổi Shakeout thành ST-B, bỏ mốc C và dùng sơ đồ số 2 nếu không xác định được một sự kiện C khác. |
| **VCB D-2022-05-13** · sai kiểu, đúng phía | Từ đỉnh **25/01/2022**, `53.531/49.628/53.419 · 2.50×`, giá giảm đến SC **13/05**, `43.494/40.706/40.706 · 1.96×`. Giá đóng giảm 16,1% so với 60 phiên trước SC. Sau nền, SOS **09/01/2023** đóng 48.457 trên trần 48.234. | Trên khung Ngày, đổi `re-accumulation` thành `accumulation`. Giữ phía mua, Spring và kết cục lên. |

## 3. Bảng chi tiết 83 cấu trúc

**Cách đọc cột kết luận.** `×` là KHÔNG ĐỒNG Ý, `?` là KHÔNG ĐỦ DỮ KIỆN. **Mọi trường không liệt kê trong một dòng đều là ĐỒNG Ý**. `✓` nghĩa là cả 15 trường đều đồng ý.

`K` kiểu, `P` phía, `S` hỗ trợ, `R` kháng cự, `A–E` ngày bắt đầu từng pha, `X` SC/BC, `AR` phản ứng tự động, `T` Spring/UTAD/Shakeout, `F` SOS/SOW, `O` kết cục, `Z` ngày kết thúc. Trong bảng này ngày viết `năm-tháng-ngày`, năm rút còn hai chữ số. Khi có nhiều nến, đề xuất ngày theo đúng thứ tự nến trong cột bằng chứng.

| Mã | Khung | id | Kết luận | Bằng chứng | Đề xuất |
|---|---|---|---|---|---|
| VNINDEX | Ngày | D-2021-07-02 | ? A,C,T | 21-10-11 `1394.64/1377.30/1394.09 · 1.11×`, trên 1379.70 | Giữ SOS. |
| VNINDEX | Ngày | D-2022-05-17 | × D · ? B,C,X,T | D khóa 22-09-21 đóng 1210.55. SOW 22-09-29 `1159.49/1126.07/1126.07 · 0.75×`, dưới 1142.80, trễ 6 phiên so với D khóa | Dời D đến 22-09-29. |
| VNINDEX | Ngày | D-2022-11-16 | ? C,T | 23-06-22 `1127.54/1122.27/1125.30 · 1.25×`, trên 1124.30 | Giữ SOS chính. |
| VNINDEX | Ngày | D-2023-11-01 | ? C,T | 24-01-03 `1144.17/1128.32/1144.17 · 1.05×`, trên 1132.75 | Giữ. |
| VNINDEX | Tuần | W-2014-09-05 | × D · ? A | D khóa 16-05-06 `608.94/592.43/606.52 · 0.64×`. SOS 16-07-08 `665.53/641.96/658.68 · 1.17×`, trên 641.06 | Dời D đến 16-07-08, sau Test. |
| VNINDEX | Tuần | W-2018-04-13 | × B,AR,Z · ? C,T | 18-05-04 `1053.52/1003.79/1026.80 · 0.54×`, sau đó 18-05-18 `1084.20/1013.57/1040.54 · 0.99×`. Tuần kết thúc khóa 20-03-13 có L 723.42, nhưng đến 20-03-27 vẫn lập đáy `703.22/652.27/696.06 · 1.53×` | AR 18-05-04, B 18-05-18. Cực tiểu rơi vào tuần mở cấu trúc kế tiếp 20-04-03, chốt cấu trúc trước ở 20-03-27. |
| VNINDEX | Tuần | W-2021-07-02 | ? A,C,T | 21-10-15 `1400.78/1377.30/1392.70 · 1.12×`, trên 1379.70 | Giữ. |
| VNINDEX | Tuần | W-2021-11-26 | ? A,C,T | 22-04-22 `1456.47/1352.43/1379.23 · 1.02×`, dưới 1400.87 | Giữ SOW. |
| FPT | Ngày | D-2021-07-05 | × D · ? C,T | D khóa 22-03-01 đóng 41.556. SOS 22-03-29 `46.672/43.869/46.672 · 6.93×`, trên 45.293 | Dời D đến 22-03-29. |
| FPT | Ngày | D-2022-04-07 | × B,D,AR · ? C,T | Sau BC, 22-04-26 `46.717/43.157/46.405 · 2.85×`, hồi lên 22-04-29 `47.651/46.361/46.717 · 1.86×`, rồi mới lập đáy sâu hơn tháng 5. SOW 22-10-07 `41.532/40.333/40.333 · 1.54×` | AR 22-04-26, B 22-04-29, D 22-10-07. Giữ đáy tháng 5 làm biên mở rộng. |
| FPT | Ngày | D-2022-11-16 | ? B,C,AR,T | H 43.059 ở nhịp tháng 12, sau đó H 46.601 ngày 23-01-27. SOS 23-06-21 `47.092/46.547/46.765 · 1.07×` | Giữ biên và SOS. Hai nhịp hồi cho các cách chọn AR/B khác nhau. |
| FPT | Ngày | D-2023-09-07 | ? A,C,AR,T | SC 23-11-01 có L 52.989. SOS 24-02-01 `64.087/61.392/64.087 · 5.28×`, trên 62.483 | Giữ SOS. |
| FPT | Ngày | D-2024-07-05 | × D · ? R,C,T | LPSY đầu sau ứng viên UTAD là 25-03-18 `98.885/97.239/97.239 · 1.58×`. Có 55 phiên liên tiếp đóng trên trần 106.076, bắt đầu 24-11-29 `108.008/103.254/107.191 · 4.01×` | Dời D từ 25-03-03 đến 25-03-18. Trần và cách đọc một UTAD đơn lẻ còn bất định. |
| FPT | Ngày | D-2025-04-09 | × B,D,AR · ? C,X,T | Sau đáy 73.154, nhịp hồi 25-04-14 `89.759/85.271/88.637 · 1.73×`, kiểm tra 25-04-22 `83.177/77.791/82.578 · 1.64×`. SOW 26-03-06 `74.157/71.440/71.527 · 2.47×` | AR 25-04-14, B 25-04-22, D 26-03-06. UT tháng 1 chỉ lên 95.282 dưới 97.858, cần nêu mức nội bộ để xác nhận C. |
| FPT | Tuần | W-2017-12-01 | × B,AR | 18-01-12 `14.444/13.596/13.802 · 2.85×`, rồi 18-01-19 `14.100/13.206/13.504 · 2.23×`. Cặp nhãn khóa là 02/02 và 09/02, mỗi mốc muộn 3 tuần | AR 18-01-12, B 18-01-19. Giữ trần 15.017 của nhịp sau. |
| FPT | Tuần | W-2019-11-15 | × B,Z · ? A,C,T | ST 20-07-31 `17.029/16.176/16.510 · 1.07×`. Tuần khóa Z 21-02-05 có đáy trước đỉnh. Cực đại 21-06-04 `38.962/35.884/37.289 · 1.67×`, tuần sau L 34.780, đủ lùi 3.357 | B 20-07-31, Z 21-06-04. |
| FPT | Tuần | W-2021-07-09 | × D · ? C,T | D khóa 22-03-04 đóng 41.600. SOS 22-04-01 `49.386/42.357/49.386 · 2.18×`, trên 45.293 | D 22-04-01. Nếu lưu ngày E chính xác sau D mới, dùng 22-04-08, lệch nhãn E một tuần. |
| FPT | Tuần | W-2022-04-15 | ? C,T | 22-10-07 `43.767/40.333/40.333 · 0.90×`, dưới 40.933 | Giữ. |
| FPT | Tuần | W-2022-11-18 | ? B,C,AR,T | 23-06-30 `47.855/46.111/46.874 · 1.01×`, trên 46.601 | Giữ SOS. |
| FPT | Tuần | W-2024-07-05 | × D · ? R,C,T | Giá đóng trên 106.076 trong 12 tuần liên tiếp. LPSY 25-03-28 `97.164/90.582/92.751 · 1.48×`, sau D khóa 4 tuần | Dời D đến 25-03-28. |
| HPG | Ngày | D-2022-06-21 | ? C,X,T | 22-10-03 `14.337/13.357/13.357 · 1.38×`, dưới 13.864 | Giữ SOW. |
| HPG | Ngày | D-2022-11-16 | ? C,AR,T | H 13.796 ngày 22-12-05, L 11.970 ngày 07/12, rồi H 14.371 ngày 19/12. SOS 23-06-08 `15.656/15.352/15.420 · 2.67×` | Giữ SOS. Chưa phân định dứt khoát đỉnh AR đầu hay đỉnh của cả nhịp. |
| HPG | Ngày | D-2023-09-13 | ? A,C,T | 24-02-27 `20.593/19.477/20.526 · 4.25×`, trên 19.883 | Giữ. |
| HPG | Tuần | W-2018-02-02 | ? A,C,T | 18-12-21 `7.933/6.867/7.092 · 1.37×`, dưới 7.862 | Giữ. |
| HPG | Tuần | W-2019-08-02 | × R,B,O,Z · ? C,X,T | Kiểm tra sau AR 19-09-13 `6.973/6.495/6.957 · 0.93×`. Đỉnh nội vùng 20-01-22 `8.127/7.604/8.096 · 0.87×`. Tuần 20-05-29 đóng 8.435 trên trần khóa | B 19-09-13, R 8.127, `failed`. Hai ngày xác nhận theo hai lựa chọn trần ghi ở §2. |
| HPG | Tuần | W-2022-11-18 | ? C,T | 23-06-09 `15.656/14.574/15.487 · 1.42×`, trên 15.318 | Giữ. |
| HPG | Tuần | W-2023-09-15 | × C,T · ? A | 25-04-11 `18.077/15.845/18.077 · 1.85×`. S 15.284 và ngưỡng Shakeout 2× | Đổi sang ST-B, bỏ C. |
| VCB | Ngày | D-2022-05-13 | × K · ? B | SC 22-05-13 `43.494/40.706/40.706 · 1.96×` sau nhịp giảm từ 53.531. Spring 22-10-11 có L 34.572 dưới sàn 38.420 | Đổi sang tích lũy sau giảm, giữ phía mua. |
| VCB | Ngày | D-2023-01-27 | × B · ? C,T | Sau AR 23-02-06, có kiểm tra 23-02-07 `53.252/51.300/51.300 · 1.00×`, rồi hồi 23-02-08 `53.642/51.356/52.527 · 0.74×`. B khóa tận 20/03 | B 23-02-07. Giữ đáy tháng 3 làm lần kiểm tra sâu hơn. |
| VCB | Tuần | W-2015-07-10 | × B,AR · ? A,C,T | 15-09-11 `13.938/12.479/13.342 · 2.21×`, sau đó 15-10-02 `13.134/12.598/12.806 · 0.88×` | AR 15-09-11, B 15-10-02. Trần tháng 11 vẫn có căn cứ giá. |
| VCB | Tuần | W-2016-09-09 | × Z · ? A,C,X,T | Tuần khóa 18-01-12 `24.891/22.210/24.305 · 1.75×` có L ngày 08/01 trước H ngày 12/01. Cực đại hợp lệ 18-02-02 `29.962/27.573/28.244 · 1.54×`, mức lùi cần 2.036 | Z 18-02-02. |
| VCB | Tuần | W-2018-03-23 | ? A,C,T | 19-07-19 `33.870/31.281/33.531 · 1.03×`, trên 32.057. Mức này trùng đỉnh đầu cấu trúc | Giữ biên ghi đè và SOS. |
| VCB | Tuần | W-2021-01-08 | × B · ? A,AR | Sau nhịp hồi tháng 2, 21-03-05 đã kiểm tra tại `43.947/40.192/41.616 · 1.12×`. B khóa 21-07-23 có L 40.364, còn cao hơn đáy kiểm tra tháng 3 | Dùng 21-03-05 cho B theo AR tháng 2 đang khóa. |
| SSI | Ngày | D-2021-07-02 | ? A,C,T | 21-11-15 `22.548/21.729/22.066 · 2.67×`, trên 21.825 | Giữ. |
| SSI | Ngày | D-2021-11-30 | × D · ? C,T | D khóa 22-01-14 `23.825/23.271/23.463 · 0.40×`. LPSY 22-03-08 `23.222/22.211/22.644 · 2.42×`. ICE-break 22-04-15 đóng 19.272 dưới 19.705 | D 22-03-08. Giữ lần phá tháng 4. |
| SSI | Ngày | D-2022-05-13 | ? C,X,T | 22-06-14 `12.382/11.635/11.732 · 1.24×`, dưới 12.069 | Giữ. |
| SSI | Ngày | D-2022-06-21 | ? R,C,X,T | Có 28 phiên liên tiếp đóng trên 11.706. UT 22-08-25 `13.866/13.519/13.599 · 0.83×`. SOW 22-10-11 đóng 8.640 dưới 8.696 | Giữ SOW. Chưa đủ căn cứ coi 11.706 là trần cho toàn nhịp tháng 8. |
| SSI | Ngày | D-2022-11-16 | ? C,AR,T | H 11.173 ngày 22-12-06 và H 11.653 ngày 19/12. SOS 23-04-03 `11.813/11.679/11.733 · 1.99×` | Giữ trần và SOS. |
| SSI | Ngày | D-2023-09-21 | ? A | 25-04-09 `15.656/14.627/14.627 · 3.88×`. L trên SC 14.218, KL đủ ngoại lệ Shakeout. SOS 25-07-16 đóng 22.437 trên 21.757 | Giữ Shakeout, cập nhật con số KL ghi chú thành 3.88× nếu dùng cùng mẫu 50 phiên. |
| SSI | Tuần | W-2018-04-13 | × O · ? C,T | 21-01-08 `11.318/10.687/11.059 · 2.19×`, qua biên đối diện 10.821 sau SOW | `failed`, giữ Z 21-01-08. |
| SSI | Tuần | W-2021-01-15 | ? A,C,T | 21-05-21 `13.051/11.302/12.630 · 2.41×`, trên 11.496 | Giữ. |
| SSI | Tuần | W-2021-12-03 | × B,AR · ? C,T | 21-12-10 `25.920/23.608/25.535 · 1.32×` cho phản ứng đầu. Đợt hồi kiểm tra đạt H 26.258 trong tuần 21-12-24 `26.258/23.126/23.632 · 1.28×`. AR khóa tận 22-01-28 | AR 21-12-10, B ở đợt kiểm tra tháng 12, lấy tuần 21-12-24. Giữ 19.705 làm sàn mở rộng. |
| SSI | Tuần | W-2022-11-18 | × Z · ? C,T | Tuần khóa 23-08-25 `18.015/15.438/17.849 · 2.19×` có đáy ngày 22/08 trước đỉnh ngày 25/08. Tuần 23-09-15 `20.288/18.514/19.678 · 1.87×`, sau đó cực đại 20.510 trùng tuần mở cấu trúc sau | Z 23-09-15 theo quy ước không chồng lấn. |
| SSI | Tuần | W-2023-09-22 | ? A | 25-04-11 `16.650/14.627/16.650 · 2.65×`, đủ điều kiện Shakeout dù L trên SC | Giữ Shakeout, cập nhật KL ghi chú thành 2.65×. |
| MWG | Ngày | D-2021-07-09 | ? A,C,T | 21-09-13 `58.449/55.550/58.449 · 2.17×`, trên 55.906 | Giữ. |
| MWG | Ngày | D-2023-11-02 | × D,F · ? C,T | 23-12-21 `40.579/39.772/40.532 · 0.78×`, lần đầu sau ST-B đóng trên 40.389 | SOS và D 23-12-21. |
| MWG | Ngày | D-2024-08-26 | × B,AR · ? A | Sau SC 24-11-20, có đỉnh hồi 24-11-27 `58.336/56.995/57.666 · 0.74×`, rồi đáy kiểm tra 24-12-04 `57.283/55.558/55.654 · 1.38×` | AR 24-11-27, B 24-12-04. Spring tháng 4/2025 vẫn thủng sàn. |
| MWG | Tuần | W-2022-11-18 | × B,AR | 22-12-09 `45.983/40.947/43.488 · 1.26×`, rồi 22-12-30 `43.065/39.064/40.382 · 0.70×`. Spring 23-11-03 có L 31.931 dưới 33.181 và đóng lại 37.016 | AR 22-12-09, B 22-12-30. Giữ trần 46.971 và Spring. |
| MWG | Tuần | W-2024-09-06 | × B,Z · ? A | Sau AR tháng 12, 25-01-10 `56.804/54.026/55.079 · 0.46×` đã kiểm tra sàn 53.643. Cực đại 25-07-25 `69.088/66.095/68.116 · 0.99×`, tuần sau `68.991/63.355/63.355 · 1.76×` | B 25-01-10, Z 25-07-25. |
| DGC | Ngày | D-2022-04-19 | × B,D,AR · ? C,T | 22-04-26 `72.445/66.624/72.122 · 1.13×`, hồi 22-05-04 `79.852/76.650/77.426 · 0.50×`. LPSY 22-09-06 `72.642/70.537/70.607 · 2.07×` | AR 22-04-26, B 22-05-04, D 22-09-06. |
| DGC | Ngày | D-2022-11-22 | ? C,T | 23-06-22 `49.693/47.522/49.393 · 2.65×`, trên 48.779 | Giữ. |
| DGC | Ngày | D-2023-09-25 | ? A,C,T | 24-02-21 `79.632/77.080/78.627 · 3.41×`, trên 76.539 | Giữ. |
| DGC | Ngày | D-2024-03-14 | × S,B,D,E,F · ? C,T | B khóa ngay sau AR. Lần trở lại đúng đỉnh BC là 24-05-24 `101.666/96.640/98.187 · 2.69×`. S 77.312 bị phá 25-04-02 `77.829/76.399/77.114 · 1.51×`. E 25-04-04 `68.060/66.790/67.107 · 5.13×` | B ở lần kiểm tra 24-05-24. D/SOW 25-04-02 và E 25-04-04 trên sàn 77.312. |
| DGC | Ngày | D-2025-12-30 | ? C,X,T | S 48.242 có ở nến liền trước cấu trúc. 26-03-20 `48.076/46.004/46.004 · 8.06×` xác nhận SOW | Giữ, ghi nguồn của biên ở nến 25-12-29. |
| DGC | Tuần | W-2022-04-22 | × B,AR · ? C,T | 22-04-29 `78.881/66.624/77.911 · 1.35×`, hồi 22-05-06 `79.852/73.577/74.709 · 0.58×`, rồi mới xuống 56.275 | AR 22-04-29, B 22-05-06. Giữ 56.275 làm sàn sau khi mở rộng. |
| DGC | Tuần | W-2022-11-25 | × B · ? C,T | Sau AR 22-12-16, tuần 22-12-30 `43.320/39.649/43.247 · 0.70×` đã kiểm tra, trước B khóa 23-03-03 hơn hai tháng | B 22-12-30. |
| DGC | Tuần | W-2024-06-21 | × S,D,E,F · ? C,T | AR có L 77.312. Tuần 25-04-04 `81.085/66.790/67.107 · 1.99×` phá mức này. Tuần kế 25-04-11 `66.710/58.054/66.393 · 1.20×`, đủ R3 sau D | S 77.312, D/SOW 25-04-04, E 25-04-11. |
| DGC | Tuần | W-2026-01-09 | ? C,X,T | S 48.242 ở tuần liền trước. Tuần 26-03-20 `64.406/46.004/46.004 · 4.59×` | Giữ SOW. |
| VHM | Ngày | D-2022-04-27 | ? C,X,T,Z | 22-09-23 `27.783/27.446/27.542 · 0.33×`, dưới 27.695. Mục tiêu chạm ngày 24/10, cực tiểu giá tiếp diễn đến 08/11 trong cấu trúc sau | Giữ SOW. Z 24/10 có căn cứ cắt để tránh chồng lấn, nhưng cực tiểu không trùng ngày mở nền sau. |
| VHM | Ngày | D-2022-10-25 | × S,C,D,E,T,F,O,Z | 23-02-27 `19.693/18.971/19.693 · 2.53×`, hôm sau đóng lại 19.982. D/SOS 23-07-17 `28.409/27.205/28.409 · 2.82×`. E 23-07-31 `30.335/29.372/30.335 · 3.20×`. Thất bại 23-10-27 `19.982/18.730/18.875 · 3.52×` | Giữ 19.982 cho nền đầu. Ứng viên C là phép thử tháng 2/2023. D/E tháng 7, `failed` và Z 23-10-27. Tách đoạn có Spring khóa 24-08-05. |
| VHM | Ngày | D-2025-07-21 | ? C,T | 25-08-20 `47.669/44.635/47.669 · 1.87×`, trên 47.187. Hai nhịp 05/08 và 15/08 đều có H 47.428, trong dung sai biên | Giữ. |
| VHM | Ngày | D-2025-10-15 | ? A,C,T | 26-04-15 `66.399/62.258/65.966 · 1.18×`, trên 63.317 sau ST-B tháng 3 | Giữ. |
| VHM | Tuần | W-2022-05-06 | × B,AR,Z · ? C,X,T | 22-05-13 `33.309/30.175/31.812 · 0.95×`, kiểm tra 22-05-20 `31.859/29.613/31.251 · 0.79×`. Đáy tiếp tục tới tuần mở cấu trúc sau 22-11-11, L 19.862. Tuần liền trước 22-11-04 `22.534/20.464/21.427 · 0.79×` | AR 22-05-13, B 22-05-20, Z 22-11-04. |
| VHM | Tuần | W-2022-11-11 | × S,C,D,E,T,F,O,Z | 23-03-03 `20.199/18.971/19.717 · 0.91×`, tuần sau đóng lại 20.632. D/SOS 23-07-21 `28.601/27.205/28.409 · 1.58×`. E 23-08-04 `31.875/28.938/30.335 · 2.13×`. Thất bại 23-10-27 `22.125/18.730/18.875 · 2.89×` | Giữ 19.862 cho nền đầu. Ứng viên C 23-03-03, D 23-07-21, E 23-08-04, `failed` và Z 23-10-27. Tách nền 2024–2025. |
| VHM | Tuần | W-2025-10-17 | ? A,C,T | 26-04-17 `70.540/56.913/65.340 · 1.19×`, trên 63.317. ST tuần 25-12-19 cho thấy nhịp phản ứng đã có trước AR khóa 26/12, nhưng sai biệt ứng viên AR vẫn trong hai tuần | Giữ theo dung sai. |
| PNJ | Ngày | D-2022-04-19 | ? A | Spring 22-11-16 `44.878/41.640/44.878 · 1.52×` thủng và lấy lại 42.703 ngay cùng phiên | Giữ Spring và C. |
| PNJ | Ngày | D-2024-03-15 | × D · ? A | 24-11-18 `59.593/58.495/59.334 · 0.91×` còn trên sàn 56.773, mang nhãn `SOW-minor`. LPSY 25-02-06 `64.564/63.466/64.306 · 3.38×` là mốc D đủ loại đầu tiên | D 25-02-06. SOW chính 25-03-26 giữ nguyên. |
| PNJ | Ngày | D-2025-04-09 | ? C,T | 25-12-30 `64.313/63.191/63.917 · 1.28×`, trên 63.521 | Giữ. |
| PNJ | Tuần | W-2021-07-09 | ? A,C,X,T | SC khóa 21-09-01 `39.266/38.319/38.499 · 0.75×`, biên độ chỉ 0.51× trung vị biên độ 50 tuần. SOS 24-03-01 đóng 60.551 trên 59.875 | Giữ hỗ trợ và SOS. Bằng chứng climax yếu dù đáy giá xác định được. |
| PNJ | Tuần | W-2024-08-23 | ? B,C,T | 25-03-14 `60.998/56.515/56.775 · 1.08×`, dưới 58.495. Không có ST rõ ở B khóa ngay sau AR | Giữ SOW. |
| PNJ | Tuần | W-2025-04-11 | ? C,T | 25-12-31 `64.709/62.861/64.049 · 0.42×`, trên 63.521 | Giữ. |
| DXG | Ngày | D-2022-01-10 | ✓ | UTAD 22-03-24 `32.319/30.650/31.433 · 2.22×`, trên 27.925. SOW 22-05-13 `19.548/18.288/18.288 · 0.60×`, dưới 19.412 | Giữ. |
| DXG | Ngày | D-2022-06-22 | ? C,X,T | S 11.715 có ở phiên liền trước A. SOW 22-10-07 `11.919/11.136/11.136 · 2.36×` | Giữ. |
| DXG | Ngày | D-2022-11-16 | × B · ? C,T | Sau AR 05/12, ngày 22-12-13 `9.706/8.582/9.706 · 1.52×` đã kiểm tra rồi hồi tới H 10.693 ngày 16/12. B khóa ngày 27/12 | B 22-12-13. |
| DXG | Ngày | D-2023-09-22 | × B · ? A,C,T | Sau AR 23-11-23, ngày 23-11-28 `13.486/12.703/13.452 · 0.97×`, rồi hồi tới H 14.610 ngày 06/12. B khóa 24-03-12 | B 23-11-28. |
| DXG | Ngày | D-2025-09-04 | × F · ? C,T | 25-09-29 `19.956/18.948/19.167 · 1.93×`, dưới 19.255. Ngày 03/10 mang nhãn `minor` đóng 17.588 | Thêm SOW chính 25-09-29. D/E chính xác lần lượt 29 và 30/09, đều trong dung sai của nhãn pha. |
| DXG | Tuần | W-2018-04-13 | × D · ? C,T | D khóa 18-07-13 `11.384/9.149/10.406 · 1.13×`, còn trên sàn 9.149. LPSY 18-09-28 `14.248/13.712/14.015 · 0.77×` | D 18-09-28. Giữ SOW chính 19-05-10. |
| DXG | Tuần | W-2021-06-04 | × B · ? A,C,T | Ngay sau AR 21-08-20, tuần 21-08-27 `13.059/12.141/12.822 · 0.70×` đã kiểm tra. L của B khóa 21-10-08 là 12.464 | B 21-08-27. |
| DXG | Tuần | W-2022-01-14 | × B | Từ 22-01-28, H tăng liên tục 24.043 → 24.656 → 26.870 → 30.888 → 30.922. Đỉnh kiểm tra 22-03-04 `30.922/28.368/29.969 · 1.25×` rồi giá mới phản ứng xuống | B ở lần kiểm tra 22-03-04. Giữ UTAD 22-03-25. |
| DXG | Tuần | W-2022-07-01 | ? B,C,X,T | S 11.715 ở tuần 22-06-24 `14.542/11.715/13.963 · 0.86×`. SOW 22-10-07 `13.895/11.136/11.136 · 1.20×` | Giữ SOW. B sau AR chưa có ST rõ. |
| DXG | Tuần | W-2022-11-18 | ? C,T | 23-06-23 `10.966/9.740/10.762 · 1.83×`, trên 10.693 | Giữ. |
| DXG | Tuần | W-2023-09-29 | ? A,B,C,AR,T | Đỉnh hồi tháng 11 và tháng 12 gần nhau. ST-B 24-08-09 `9.711/8.668/9.567 · 0.55×` cho sàn mở rộng. SOS 25-07-18 đóng 17.062 trên 15.802 | Giữ biên và SOS. Mốc AR/B phụ thuộc cách tách hai nhịp hồi đầu. |
| DXG | Tuần | W-2025-09-05 | × B,AR · ? C,T | Sau BC, 25-09-12 `21.184/19.255/21.097 · 1.71×`, rồi 25-09-19 `21.491/19.430/20.176 · 1.39×` kiểm tra đúng đỉnh BC. Đáy 17.281 đến tháng 10 mới xuất hiện | AR 25-09-12, B 25-09-19. Giữ 17.281 làm sàn mở rộng và SOW 25-11-07. |

## 4. Thiên lệch hệ thống còn lại

1. **Nhãn B thường chọn lần kiểm tra sâu hoặc rõ nhất về sau.** Có 23 bất đồng B, trong đó 15 ở khung Tuần. DXG Ngày 11/2022 và 09/2023 đều đã có một đáy kiểm tra rồi một nhịp hồi mới trước ngày B khóa. Theo chiều ngược lại, ở DXG Tuần 01/2022, B bắt đầu ngay sau AR trong khi giá còn đang đi lên đến vùng kiểm tra BC. Một nhãn B có thể kiểm lại được cần gắn với chính nến kiểm tra hoặc nêu lý do chọn ngày khác.

2. **Đổi tên một lần phá thành `minor` có thể để lại ngày D cũ.** Có 17 bất đồng D. Ở PNJ Ngày 03/2024, D trùng `SOW-minor` dù C còn trên sàn. Ở SSI Ngày 11/2021 và DXG Tuần 04/2018, LPSY đủ loại xuất hiện muộn hơn. R3 tái lập được trên cả 83 cấu trúc khi giữ nguyên D, biên và Z đã khóa. Bốn bất đồng E chỉ xuất hiện sau khi sửa cách xác định nền ở DGC và VHM.

3. **Biên có thể khớp một giá lịch sử nhưng sai thời điểm sử dụng.** Với DGC, 58.054 là giá có thật, hữu ích cho lần phá tháng 12, nhưng chưa tồn tại trước lần phá tháng 4. Với VHM, bằng chứng mạnh hơn một lần xuyên biên là 90 phiên và 18 tuần đóng liên tiếp dưới hỗ trợ. Hai trường hợp này giải thích vì sao phép kiểm `L < S` đơn lẻ vẫn có thể cho qua một Spring gắn nhầm nền.

4. **R2 trên nến tuần nhạy với thứ tự H và L.** Sáu ngày kết thúc Tuần cần sửa khi đối chiếu với các phiên thành phần và ngày mở cấu trúc kế tiếp, gồm VNINDEX 04/2018, FPT 11/2019, VCB 09/2016, SSI 11/2022, MWG 09/2024 và VHM 05/2022. Hai bất đồng Z Tuần còn lại thuộc HPG và VHM do đổi kết cục sang `failed`. Với FPT, SSI và MWG, dữ liệu Ngày trực tiếp cho thấy đáy của tuần đã xảy ra **trước** đỉnh đang được dùng để đo lần lùi.

5. **Tỉ lệ đồng ý về phía và tỉ lệ xác nhận pha C đo hai việc khác nhau.** Có 83/83 trường hợp đồng ý về phía ban đầu, trong khi chỉ 16/83 cấu trúc đủ căn cứ để chấm dứt khoát nhóm Spring/UTAD/Shakeout. Trong 16 trường hợp đó, 13 đồng ý và 3 bất đồng. Phần lớn dấu `?` của nhóm này đến từ sự kiện tùy chọn vắng mặt. Hai trường hợp FPT 07/2024 còn có vấn đề riêng là giá duy trì phía trên trần quá lâu để quy toàn bộ chuyển động cho một UTAD đơn lẻ.
