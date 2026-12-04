# 12 · Bộ nhãn `wp0-gold-ai-2`: duyệt lại sau kiểm toán GPT (T-005)

> **Khoá 04/12/2026**, SHA-256 `b93882e88c5d7673aa3c1c5980985edd37c6316a78565002f45444f257962efa`. Gồm 141 cấu trúc, cùng 10 mã giai đoạn 1.
> **Thay** bản `wp0-gold-ai-1` (SHA-256 `d989d1f0…`). Mã băm bản cũ ghi trong trường `previous` của `wp0.gold.json`.
> Người dùng cho phép ngày 04/12/2026 ("làm gold-ai-2"). Engine wy-pro **chưa từng được chấm ngoài mẫu**, nên việc sửa nhãn ở phần ngoài mẫu không làm lộ kết quả cổng WY-r1.

## 1. Kết quả kiểm toán (tệp 09) và kiểm lại của Claude

- GPT kiểm 58/141 cấu trúc.
- **Phía mua/bán khớp 51/51**, kiểu và kết cục gần như khớp hết.
- Sai lệch tập trung ở **ngày**:
  - toàn bộ các pha của một cấu trúc: 41–52% đồng ý;
  - SOS/SOW: 77–81%;
  - ngày kết thúc: 62–66%.
- Claude kiểm lại 6 bất đồng nghiêm trọng trên dữ liệu nến. **Cả 6 đúng.**
- **Nguyên nhân gốc** nằm ở công cụ dựng nhãn của bản 1, không phải ở cách đọc thị trường:
  1. SOS/SOW ghi bằng cửa sổ ngày, nên công cụ lấy **cực trị của nhịp** thay vì nến đóng cửa đầu tiên vượt biên (trái quy ước tệp 10 §3).
  2. Ngày kết thúc và Phase E phần lớn **đặt tay**, không theo quy tắc mục tiêu 1× chiều cao.
  3. Một số chỗ đặt AR/ST đảo thứ tự.
  4. `goldViolations` không bắt pha nằm sau ngày kết thúc (VCB Tuần 2020).

Lỗi 1–3 có tính hệ thống, nên được sửa **bằng quy tắc trên cả 141 cấu trúc**, không chỉ 58 cấu trúc đã kiểm.

## 2. Quy tắc mới (`scripts/wyckoff-wp0-review/resolve.ts`)

| Quy tắc | Nội dung |
|---|---|
| R1 · Phá vỡ | SOS/SOW ghi bằng cửa sổ ngày được thay bằng **nến đóng cửa đầu tiên vượt biên**, tính từ sau lần kiểm tra cuối (ST / ST-B / UA / UT / Spring / Test…) trước nhãn cũ. Nhãn cũ đóng cửa còn trong range thì đổi thành `SOS-minor` / `SOW-minor`. SOS/SOW ghi rõ mức (`>mức@ngày`) giữ nguyên mức đã ghi. |
| R2 · Kết thúc | Với kết cục lên/xuống: sau Phase D, tìm nến đầu chạm mục tiêu 1× chiều cao. Từ đó theo cực trị chạy; cấu trúc kết thúc **ở cực trị** khi giá lùi ≥ ½ chiều cao. Chưa đạt mục tiêu thì cấu trúc dừng ở nến liền trước cấu trúc kế tiếp, hoặc `null` nếu là cấu trúc cuối. Kết cục "thất bại" giữ ngày ghi tay. |
| R3 · Phase E | Luôn tự suy: nến đầu tiên sau Phase D đóng cửa vượt biên thêm ≥ 25% chiều cao, và **không sau ngày kết thúc**. Bỏ mọi ngày E ghi tay. |
| R4 · Test | Test phải ở **sau** Spring/Shakeout, không trùng nến. |
| R5 · Trùng | Bỏ sự kiện trùng nhóm và trùng ngày (VD SOW và phá ICE cùng nến). |
| R6 · Kiểm tra | `goldViolations` thêm ba điều kiện: pha không được bắt đầu sau ngày kết thúc; Spring phải thủng hỗ trợ; UTAD phải vượt kháng cự. |
| R7 · Thay phiên bản | Bộ nhãn đã khoá chỉ được thay bằng `--supersede` với phiên bản mới. Phiên bản và mã băm cũ ghi vào `previous`. |

Nhật ký đầy đủ: [`gold-ai-2/rule-log.txt`](gold-ai-2/rule-log.txt), 180 dòng.

| Loại thay đổi (R1–R4) | Số |
|---|---|
| Ngày kết thúc theo R2 | 96 |
| Phase E ghi tay → R3 | 41 |
| SOS dời về lần đóng cửa đầu tiên vượt biên | 25 |
| SOW dời về lần đóng cửa đầu tiên vượt biên | 16 |
| Trong đó nhãn cũ đổi thành `-minor` | 13 |
| Test trùng nến Spring | 1 |

**So với bản 1, theo cấu trúc:**
- Giữ nguyên hoàn toàn: 54/141.
- Đổi ngày kết thúc: 44.
- Đổi Phase E: 46. Đổi Phase D: 24. Đổi Phase B: 9. Đổi Phase C: 2.
- Đổi ngày phá vỡ: 41. Đổi biên: 7. Đổi kết cục: 2. Đổi kiểu: 0.

## 3. Sửa riêng từng trường hợp (`spec.ts`)

| Mã · khung · cấu trúc | Sửa | Nguồn |
|---|---|---|
| VNINDEX Ngày + Tuần · đỉnh 2021–2022 | "UTAD" 04/04/2022 không vượt kháng cự đã cập nhật (ST 10/01/2022 H 1536,45), nên đổi thành **ST phía trên**, bỏ Phase C. Vẫn là phân phối. | T-005 #2 |
| MWG Ngày · 11/2022 | **"thất bại" → "lên"**: sau SOS 21/07/2023 không phiên nào đóng cửa dưới SC 33,181. | T-005 #3 |
| VCB Tuần · 2020 | Biên trên = AR **38,624**; SOS 20/11/2020 (R1). Phase E không còn nằm ngoài cấu trúc (R2–R3). | T-005 #4 |
| VCB, MWG · 2026 (cả hai khung) | SOW tháng 3 → `SOW-minor` (R1). Phá sàn thật: VCB 22/07 (Ngày) / 20/11 (Tuần, phá ICE); MWG 22/07 (Ngày) / 24/07 (Tuần). Phase D theo LPSY tháng 4–5. | T-005 #5 |
| VNINDEX Tuần · 2024–2025 | SOS **23/05/2025** (R1), kết thúc 11/07/2025 (R2), Test không còn trùng nến Spring (R4). | T-005 #6 |
| HPG Tuần · 2025 | AR 03/10/2025, ST 10/10/2025; đáy 01/2026 là ST-B (mở rộng sàn). | T-005 |
| VCB Ngày · 07/2021 | Biên trên = UA 46,71; ST (vào B) 04/10/2021; chưa quy thất bại riêng → "lên". | T-005 |
| SSI Ngày + Tuần · 2025 | AR 29/09 (Ngày) / 03/10 (Tuần), ST 14/10 / 17/10; Phase B tự suy. | T-005 |
| MWG Ngày · 2021 | AR 27/01, ST 29/01; đỉnh 18/02 là UA; biên trên 43,476. | T-005 |
| MWG Ngày · 04/2022 | AR 12/04, ST 14/04; các đáy tháng 5–7 là ST-B (mở rộng sàn). | T-005 |
| MWG Tuần · 2017 | Biên trên = UA **29,602**; SOS theo R1. | T-005 |
| DGC Ngày · 09/2021 | ST trong cửa sổ 05–12/10, sau AR 04/10. | T-005 |
| DGC Tuần · 2026 | AR 07/08, ST-B 21/08 (vào B); 11/09 là UA. | T-005 |
| DGC Ngày + Tuần · phân phối 2024–2025 | Sàn = ICE **58,054**: cú sập 04/2025 là SOW nội bộ; phá sàn thật là 12/2025. | Claude, khi kiểm R6 |
| VHM Tuần · 2021 | ST (vào B) 05/11/2021. | T-005 |
| FPT Ngày · 2026 | Biên trên **69,424**; SOW 15/07 (R1). | T-005 |
| VNINDEX Tuần · 07/2021, FPT Ngày · 2026 | Bỏ ngày Phase D ghi tay, vì giờ nằm trước SOS/SOW mới. | R1 |

## 4. Bất đồng còn lại (không nhận hoặc nhận một phần)

| Trường hợp | GPT đề xuất | Quyết định | Lý do |
|---|---|---|---|
| DGC Tuần · 2019–2020 | Bỏ Spring 04/2020, tách thành nền mới | **Giữ một cấu trúc**, hạ sàn về ST-B 5,324 (10/01/2020); Spring 03/04/2020 xuyên sàn mới, lấy lại sau 2 tuần | 12/2019–03/2020 giá đi ngang 5,3–6,0, tức range tiếp diễn với sàn thấp hơn. Ghi "bất đồng còn lại, độ tin thấp". |
| FPT Tuần · 2014 | Phase E 09/09/2016 | E **13/11/2015** (R3) | Tuần 13/11/2015 đóng cửa 8,666, trên ngưỡng E 8,565. GPT chỉ xét từ ngày E ghi tay. |
| VNINDEX Ngày · 08/2025 (thất bại) | Nếu giữ "thất bại", ghi ngày biết được 07/11 | Giữ như bản 1 | GPT tự chấm "không đủ dữ kiện"; ranh giới với range kế còn bất định. |
| PNJ Tuần · 2020 | Hai cách chọn ngày kết thúc | Theo R2 | Quy tắc thay cho lựa chọn tay. |
| Ngày kết thúc "null" khi hụt mục tiêu (VHM, PNJ, VNINDEX Tuần 2022…) | `null` | `null` nếu là cấu trúc cuối; ngược lại dừng ở nến liền trước cấu trúc kế (R2) | Giai đoạn 1 không cho cấu trúc chồng nhau. |
| DXG Ngày · phân phối 09/2025 | (ngoài mẫu kiểm) | R2 kết thúc trước lần SOW chính 03/11 | Biên dưới có thể đặt chưa đúng. **Đưa vào lần kiểm mù tiếp theo.** |

Chưa làm: **"ngày biên được biết"**, cho các biên mở rộng nhờ UA/ST-B nhiều tháng sau Phase A (T-005 §4). Việc này cần đổi cách chấm W5 và W1, nên để PR riêng trước WY-r1.

## 5. Ảnh hưởng

**Số mốc v2/v3** (tệp 08) đã chạy lại trên bản 2; thay đổi nhỏ. **Mức cổng WY-r1 (a), ngoài mẫu:**

| Thước đo | Ngày | Tuần |
|---|---|---|
| W1 ≥ v2 + 15 điểm % | ≥ 0,358 | ≥ 0,371 |
| W2 ≤ v2 | ≤ 0,480 | ≤ 0,722 |
| W3 ≤ 5% và ≤ ½ v2 | ≤ 0,050 | ≤ 0,050 |
| W6 ≥ v2 + 0,10 | ≥ 0,159 | ≥ 0,151 |
| W7 | ≤ 0,010 | ≤ 0,010 |
| W4a ≥ 75% và ≥ v2 + 15 điểm % | ≥ 0,750 | ≥ 0,761 |
| W4b | ≥ 0,40 | ≥ 0,40 |

**Engine wy-pro, trong mẫu, trên bản 2:**

| Khung | W1 | W2 | W3 | W4a | W4b | W5 | W6 | W7 |
|---|---|---|---|---|---|---|---|---|
| Ngày | 0,418 | 0,443 | 0 | 0,930 | 0,482 | 0,514 | 0,178 | 0 |
| Tuần | 0,362 | 0,352 | 0 | 0,971 | 0,425 | 0,413 | 0,179 | 0 |

- Quét lại lưới trong mẫu: phương án tốt nhất chỉ hơn tham số hiện tại ≤ 0,03 điểm gộp, nhỏ hơn mức dao động.
- **Giữ nguyên `PRO_PARAMS`** để tránh khớp quá mức.

## 6. Bước tiếp theo

1. **T-006:** GPT kiểm **mù** 83 cấu trúc chưa kiểm ở T-005, cộng cấu trúc DXG Ngày 09/2025, trên bộ nhãn bản 2. Báo tỉ lệ đồng ý từng trường để đo hiệu quả của R1–R7.
2. **"Ngày biên được biết"** cho chấm W5/W1 (PR riêng).
3. Nâng cấp engine U1–U6, thử thêm/bớt trong mẫu (tệp 11 §5).
