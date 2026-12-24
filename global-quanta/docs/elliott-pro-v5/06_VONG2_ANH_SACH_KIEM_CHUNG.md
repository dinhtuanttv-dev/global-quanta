# 06 · Vòng 2: ảnh mẫu bổ sung, toàn bộ sách trong kho, kiểm chứng trên mẫu gộp

*24/12/2026 · T-220 (bổ sung) · Script `scripts/elliott-v5-research2.ts` · kết quả `research2-2026-12-24.json`.*
*Mẫu: VNINDEX + 30 mã VN30, **chỉ dữ liệu trước 01/01/2025**. Cây v4.2 dựng ở mỗi mốc cuối năm 2015–2024, vì `buildTreeV42` chỉ dựng trên khoảng 532 phiên cuối. Cấu trúc trùng ngày bị bỏ. Có 15.564 tỷ lệ.*

## 1. Toàn bộ sách trong "Tài liệu dự án" có nội dung Elliott

Kho có 63 thẻ từ 32 PDF. Tôi tìm mọi lần nhắc "Elliott", "impulse", "zigzag", "sóng đẩy", "sóng điều chỉnh", "Fibonacci".

| Sách | Nội dung liên quan | Dùng cho v5 |
|---|---|---|
| **Lý thuyết sóng Elliott** (dd422e, 43 tr.) | Toàn bộ quy tắc, 13 mô hình, kênh, Fibonacci từng sóng | Nguồn trích dẫn chính |
| **SongElliot** (c6ba90, 34 tr.) | Bản chụp, **chưa có chữ** (cần OCR) | Chưa dùng được (D5) |
| **Forex – Bí mật giao dịch thành công** (2b831c) | Ch. 5: tỷ lệ Fibonacci, AB = CD. Giá **có thể lệch 4–5%** khỏi mức. Mức Fibonacci từ nhiều sóng **trùng nhau** dễ là điểm đảo chiều. Ch. 8 "Phân tích sóng" **không trích được chữ** (trang hình) | Biện minh sai số ±5%; ý tưởng "vùng hợp lưu" |
| **Wyckoff-VSA** (Uneeb) | Sóng đẩy khối lượng tăng, sóng điều chỉnh khối lượng giảm; coi Elliott là chủ quan | Đã có ở hướng dẫn `volume3` |
| **DaoTrading 2020** | Không đếm Elliott vì "luôn có nhiều phương án đếm"; dùng "hai nhịp sóng"; dự phóng hồi 38,2 / **50 (chủ yếu)** / 61,8% | Ủng hộ thư viện nhiều cách đếm; ý tưởng chế độ "hai nhịp" khi mơ hồ |
| **Elder – Trading for a Living** | Elliott là tìm "trật tự hoàn hảo", "hấp dẫn nhưng vô ích" | Giữ nhãn MÔ TẢ |
| **Peter Brandt** | Elliott nhạy với khung thời gian | Đã có (lồng Ngày trong Tuần) |
| **Phù thuỷ thị trường** | Một số nhà giao dịch kết hợp Elliott với Fibonacci và chu kỳ | Không thêm gì mới |
| **Price Action tập 2, 3; John Carter** | Fibonacci hồi 38,2 / 50 / 61,8; Carter: "đôi khi hiệu quả, đôi khi thị trường xuyên qua" | Nhất quán với kết quả P5 |

Kết luận: trong kho **chỉ có một sách chuyên về Elliott đọc được**. Các sách còn lại chủ yếu là chương ngắn hoặc nhận xét.

## 2. Đối chiếu 13 ảnh mẫu với đặc tả

| Ảnh | Nội dung | Đối chiếu |
|---|---|---|
| "Impulse" ×2, "Basic Elliott Wave Structure", "Elliott Wave", "Anatomy" ×2 | Tỷ lệ "chuẩn" (sóng 3 = 161,8%, sóng 4 = 38,2%, sóng 5 = 100% sóng 1 hoặc 61,8% sóng 3) và 3 luật cứng | Đã kiểm: tâm phân bố VN gần các mức này, nhưng sai số một mức là khoảng 25–70% (sai số |ln| 0,26–0,52, tức thấp hơn 23–41% hoặc cao hơn 30–68%) (P5) |
| "Impulse": "một trong sóng 3 hoặc 5 phải mở rộng"; "sóng 5 phải đạt 38% dự phóng" | Quy tắc mở rộng | **Engine thiếu.** Chỉ 38,8% xung lực engine đếm có sóng mở rộng (P7) |
| Bảng kiểu Neely ("Elliott Rules / Alternation") | Ràng buộc định lượng từng mẫu hình; thống kê luân phiên 61,8% | Engine đã thoả gần 100% ràng buộc (P7); luân phiên chỉ 29,9% (P6) |
| "Terminal Impulse" (Neely, Fig. 11-31) | Tam giác tạo phá vỡ **giả** đường 2-4 / 0-B; sóng 4 chồng sóng 1 trong xung lực kết thúc | Mức vô hiệu cứng chỉ dùng luật giá, **không** dùng phá vỡ đường xu hướng (bổ sung Y-7) |
| "Elliott Wave Patterns" (9 hình), "Rising / Falling market" (tam giác) | Thư viện hình mẫu | Bổ sung bộ SVG: tam giác đối xứng / tăng / giảm / mở rộng, phẳng chạy / mở rộng / thường |
| "Market Patterns", "Chart Patterns and Elliott Waves" | Cờ, cờ đuôi nheo, đáy đôi, vai đầu vai, harmonic nằm ở vị trí nào của cấu trúc sóng | Ý tưởng mới Y-13: hợp lưu với bộ lọc mẫu hình có sẵn |

## 3. Kiểm chứng vòng 2

### 3.1 Fibonacci có dồn cụm không (hoán vị trong cùng mã + cùng bậc)

> **Đính chính phương pháp.** Lần chạy đầu của vòng 2 hoán vị giữa mọi mã và mọi bậc. Cách đó ghép sóng của các thang khác nhau, làm tỷ lệ trúng "ngẫu nhiên" thấp giả và p trông mạnh hơn thực tế. Kết quả dưới đây là bản đã sửa (hoán vị theo tầng).

| Tỷ lệ | n | Trúng ±5% | Ngẫu nhiên (tầng) | p | p25 | p50 | p75 |
|---|---|---|---|---|---|---|---|
| Zigzag thuần 10% (0,382 / 0,5 / 0,618), **độc lập engine** | 1.830 | 10,9% | 8,8% | 0,001 | — | 0,97 | — |
| W2/W1 | 2.014 | 21,6% | 12,0% | < 0,001 | 0,41 | 0,58 | 0,76 |
| W3/W1 | 2.014 | 19,5% | 8,4% | < 0,001 | 1,41 | 1,74 | 2,51 |
| W4/W3 | 2.014 | 15,5% | 8,5% | < 0,001 | 0,26 | 0,33 | 0,44 |
| W5/W1 | 2.014 | 9,6% | 7,0% | < 0,001 | 0,70 | 1,13 | 1,84 |
| B/A (zigzag) | 3.611 | 16,1% | 8,3% | < 0,001 | 0,40 | 0,56 | 0,73 |
| C/A | 3.897 | 18,5% | 11,0% | < 0,001 | 0,75 | 1,05 | 1,50 |

**Đọc kết quả:**
- **Vòng 1 kết luận "không dồn cụm" là do thiếu mẫu** (15 cấu trúc). Với mẫu gộp, mức Fibonacci **có dồn cụm thật nhưng nhẹ**: độc lập engine chỉ hơn ngẫu nhiên khoảng 2 điểm %.
- Trong cấu trúc engine đếm, mức chênh lớn hơn (3–10 điểm %). Một phần do engine tự chấm điểm bằng `zigzagEquality` (C ≈ A) và `equality15` (sóng 1 ≈ sóng 5).
- Trung vị VN gần đúng mức "chính" của sách: sóng 2 ≈ 0,58, sóng 3 ≈ 1,74, sóng 4 ≈ 0,33, sóng 5 ≈ 1,13, C ≈ 1,05 × A.
- **Giới hạn:** các mã cùng thị trường tương quan với nhau, nên giá trị p có phần lạc quan.

### 3.2 Kiểm ngược dự báo: học trước 2020, thử 2020–2024

| Tỷ lệ | Học / thử | Mức sách | Trung vị VN (học) | Sai số trung vị \|ln\| sách / VN | Hiệu (CI 95%) | Dải 25–75% (học) phủ phần thử |
|---|---|---|---|---|---|---|
| W2/W1 | 932 / 1.082 | 0,618 | 0,586 | 0,299 / 0,302 | −0,003 (−0,012; 0,008) | **48,8%** |
| W3/W1 | 932 / 1.082 | 1,618 | 1,745 | 0,320 / 0,307 | 0,014 (−0,012; 0,035) | **48,7%** |
| W4/W3 | 932 / 1.082 | 0,382 | 0,343 | 0,285 / 0,262 | 0,022 (0,005; 0,036) | **48,2%** |
| W5/W1 | 932 / 1.082 | 1,0 | 1,156 | 0,519 / 0,518 | 0,002 (−0,027; 0,028) | **45,3%** |
| B/A zigzag | 1.704 / 1.907 | 0,618 | 0,555 | 0,272 / 0,287 | −0,014 (−0,025; −0,003) | **50,2%** |
| C/A | 1.845 / 2.052 | 1,0 | 1,069 | 0,337 / 0,339 | 0,000 (−0,011; 0,011) | **51,2%** |

**Đọc kết quả. Đây là phát hiện quan trọng nhất cho "tỷ lệ đúng":**
1. **Dự báo một mức sai rất nhiều.** Sai số điển hình |ln| ≈ 0,27–0,52, tức thực tế thường lệch khoảng **khoảng 25–70% (sai số |ln| 0,26–0,52, tức thấp hơn 23–41% hoặc cao hơn 30–68%)** so với mức dự báo. Mức sách và trung vị VN gần như ngang nhau: trung vị VN tốt hơn một chút ở W4/W3, sách tốt hơn một chút ở B/A.
2. **Dải 25–75% được hiệu chỉnh tốt.** Học trên dữ liệu trước 2020, dải phủ đúng **45–51%** trường hợp 2020–2024, so với 50% danh nghĩa. Tức là dải nói đúng "một nửa số lần giá kết thúc trong dải này".
3. **Hệ quả:** muốn hiển thị "đúng" thì phải hiển thị **dải có độ phủ đã kiểm** thay cho mục tiêu một mức. Mục tiêu một mức (cả sách lẫn VN) chỉ là tâm của dải.

### 3.3 Luân phiên và sóng mở rộng (cấu trúc engine đếm)

| Thước đo | Giá trị | Tham chiếu |
|---|---|---|
| Luân phiên họ mô hình sóng 2 / sóng 4 (nhọn = zigzag; ngang = phẳng / tam giác / kết hợp) | **29,9%** (n = 107: nhọn/nhọn 74, nhọn/ngang 18, ngang/nhọn 14, ngang/ngang 1) | Neely: 61,8% |
| Xung lực có một sóng mở rộng (≥ 1,618 × sóng đẩy dài thứ hai) | **38,8%** (781 / 2.014) | Neely: bắt buộc; nhãn chuẩn gold-1: 1/1 có mở rộng |
| Ràng buộc Neely khác (w2 < w1, w3 > w2, w5 ≥ 0,7·w4, zigzag B < A và C > 0,7·B, phẳng 0,5·A ≤ B < 2·A) | 98,8–100% | Engine đã thoả |

**Đọc kết quả:**
- Hai chỗ engine lệch xa nhất so với lý thuyết là **sóng mở rộng** và **luân phiên họ mô hình**. Đây là hai ứng viên tăng độ đúng của *cách đếm*.
- **Nhưng chưa chứng minh được** vì bộ nhãn chuẩn gold-1 chỉ có **1 xung lực hoàn chỉnh** (Primary 2003–2007). Không thể đo xem thêm hai tiêu chí này có làm nhãn đúng hơn không.
- Có thể thị trường VN thật sự ít luân phiên. Cũng có thể engine nhận diện cấu trúc con thiên về zigzag. Chỉ nhãn chuẩn mới phân biệt được hai khả năng.

## 4. Thay đổi đặc tả do vòng 2

| # | Thay đổi | Tệp |
|---|---|---|
| C1 | Sửa kết luận Fibonacci: "dồn cụm nhẹ nhưng có thật, sai số một mức khoảng 25–70% (sai số |ln| 0,26–0,52, tức thấp hơn 23–41% hoặc cao hơn 30–68%), dải 25–75% phủ 45–51%" | 00, 03 |
| C2 | Bộ chiếu sóng: **dải đã hiệu chỉnh là chính**, ghi rõ "độ phủ đã kiểm 45–51%" và sai số điển hình; mức sách là tâm tham chiếu | 02 (Y-6), 04 |
| C3 | **Y-10 "Kiểm tra cấu trúc"**: hiện từng luật cứng, ràng buộc Neely, cờ "không có sóng mở rộng" và "không luân phiên" kèm tỷ lệ VN. Chỉ cảnh báo, không đổi điểm engine | 02, 04 |
| C4 | **Y-11 "Mở rộng nhãn chuẩn gold-2"**: con đường duy nhất để chứng minh tăng độ đúng của cách đếm. Đề xuất 8 mã lớn khung Tuần + VNINDEX khung Ngày 2008–2019, anh duyệt như D1 của v4 | 02, 05 |
| C5 | **EW-r2** (đặt trước, sau gold-2): thử thêm tiêu chí `extension` và luân phiên họ mô hình vào điểm hướng dẫn. Đạt nếu M2 nhãn ngoài mẫu tăng ≥ 10 điểm % và M5 lật không tăng | 05 |
| C6 | **Y-12 "Vùng hợp lưu"** (sách Forex): khi ≥ 2 dải từ các sóng khác nhau chồng nhau, tô đậm. Mô tả, kiểm ở PJ-r1 | 02, 04 |
| C7 | **Y-13 "Mẫu hình giá trong sóng"**: hiện cờ, đáy đôi, vai đầu vai… từ bộ lọc mẫu hình có sẵn kèm vị trí sóng. Chỉ hiển thị | 02 |
| C8 | Mức vô hiệu cứng chỉ dùng luật giá; phá vỡ đường 2-4 hoặc 0-B **không** vô hiệu (tam giác tạo phá vỡ giả, Neely) | 04 (Y-7) |
| C9 | Bộ SVG mẫu hình thêm biến thể tam giác (đối xứng / tăng / giảm / mở rộng) và phẳng (thường / mở rộng / chạy) | 04 |
