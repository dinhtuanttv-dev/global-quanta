# 08 · Kiểm ngược engine v5 sau tích hợp (EV0 + EV1)

*24/12/2026 · T-221 · MÔ TẢ, chỉ dữ liệu trước 2025-01-01. Không đổi engine v4.2 hay tham số. Script: `scripts/elliott-v5-backtest.ts`, số liệu: `backtest-ev1-2026-12-24.json`.*

## 1. Đã làm

| Bước | Nội dung | Tệp |
|---|---|---|
| EV0 | Bảng dải tỷ lệ VN `bandsV1.ts`, có mã băm `8b2e740aa543d033`. Phân vị học trên cấu trúc kết thúc trước 2020, độ phủ kiểm trên 2020–2024. 31 mã, cây ew-v4.2 chung Tuần → Ngày dựng ở mỗi mốc cuối năm 2012–2024 | `scripts/elliott-v5-bands.ts`, `src/lib/quant-core/elliott/v5/bandsV1.ts` |
| EV1 | Engine thuần `src/lib/quant-core/elliott/v5/` | |

Các hàm trong engine thuần:
- `checkRules`: dùng lại bộ phân loại luật của sách, không viết luật mới.
- `hardInvalidation`
- `waveSpec` / `nextWaveSpec`
- `engineCounts` / `syncLibrary` / `countStatus` / `activeCount`
- `projectStep` / `projectBand` / `reverseProject`
- `scenariosForCount` / `evaluateCountScenarios`: dùng nguyên `ew-scn-1.0`.
- `scoreTwoBaselines`
- `buildElliottMap`

Kèm 24 test đơn vị.

Chưa có mã chạy thật nào gọi tới engine mới. Giao diện, Gateway và sổ ghi tiến (EV2–EV5) nằm ở PR sau, sau cờ.

## 2. Độ phủ dải khi sinh bảng (EV0, 2020–2024)

| Loại | n học | n kiểm | Phủ 25–75% | Phủ 10–90% |
|---|---|---|---|---|
| sóng 2 / sóng 1 | 979 | 933 | 47,1% | 76,3% |
| sóng 3 / sóng 1 | 979 | 933 | 49,4% | 78,5% |
| sóng 4 / sóng 3 | 979 | 933 | 49,6% | 79,4% |
| sóng 5 / sóng 1 | 979 | 933 | 48,8% | 79,2% |
| B / A (zigzag) | 1.948 | 1.809 | 53,4% | 78,9% |
| C / A | 2.088 | 1.927 | 51,9% | 81,1% |

Danh nghĩa là 50% và 80%. Dải đã hiệu chỉnh đúng.

## 3. Kiểm ngược đi tiến sau tích hợp

- **Mẫu:** 31 mã, 2016–2024. Cứ 5 phiên dựng bản đồ v5 chỉ trên nến tới ngày đó, tổng 11.679 bước.
- **Thư viện mang sang bước sau.** Người dùng được mô phỏng là luôn ghim cách đếm đang hiện.

### 3.1 Ổn định câu chuyện (Y-1)

| | Đổi / 100 bước |
|---|---|
| Hạng 1 của engine ew-v4.2 | 9,67 |
| **Cách đếm đang theo dõi của v5** | **0,63** |

- Ổn định gấp khoảng 15 lần. 55 / 74 lần đổi là do giá **phá mức vô hiệu thật**; số còn lại là do cấu trúc đã xong.
- Có cách đếm ở 99,4% số bước.
- Dựng bản đồ mất 16 ms mỗi lần.

### 3.2 Dải chiếu (Y-6)

Dải được ghi lúc sóng **đang chạy**. Tỷ lệ thật chỉ được đo ở bước **sau**, khi sóng đó đã xác nhận xong.

| | Sóng đã đóng | Phủ 25–75% | Phủ 10–90% | Sai số một mức: sách | Sai số một mức: trung vị VN |
|---|---|---|---|---|---|
| 2016–2019 (trong mẫu học) | 307 | 52,4% | 78,8% | 0,29 | 0,31 |
| **2020–2024 (kiểm)** | **154** | **48,1%** | **79,9%** | 0,32 | 0,36 |

- **Dải đúng độ phủ cả khi chạy đi tiến.** Đây là bằng chứng chính cho D2: hiện dải, không hiện một mức.
- **Một mức vẫn lệch nhiều.** Sai số |ln| là 0,3–0,4, tức khoảng −26% / +35% trở lên. Trên mẫu này mức sách **không kém** trung vị VN, thậm chí hơi tốt hơn (chưa có khoảng tin cậy). Vì vậy giữ mức sách làm tâm tham chiếu, đúng như 04 §2.
- Theo loại, mẫu nhỏ ở sóng 3 (19 sóng) và B (11 sóng): xem tệp JSON. Không chỉnh dải theo các số này.

### 3.3 Lớp kịch bản trên bản đồ v5 (I-1, I-3)

| | n | Đạt MT1 | Chuẩn ngẫu nhiên | z (ngẫu nhiên) | z (giả cùng hình học) |
|---|---|---|---|---|---|
| Tất cả | 1.707 | 49,0% | 44,3% | 4,57 | **0,19** |
| 2016–2019 | 606 | 51,5% | 45,3% | 3,54 | 1,22 |
| 2020–2024 | 1.101 | 47,7% | 43,7% | 3,06 | −0,05 |

- Giống vòng 3 (tệp 07): hơn chuẩn ngẫu nhiên nhưng **không hơn chuẩn giả**. Có thể kiểm định SC-r1 sẽ trượt cổng S2.
- Lớp kịch bản vẫn giữ nhãn **MÔ TẢ** và hiện kèm hai chuẩn. Không quảng bá như tín hiệu.

### 3.4 Luật cứng

Chiếu tại trung vị dải: **7,3%** phương án bị từ chối vì vi phạm luật cứng (1.373 / 18.846). Ví dụ: sóng 4 ở trung vị lấn vùng sóng 1 khi sóng 1 dài so với sóng 3. Bộ chiếu chặn đúng các trường hợp này.

## 4. Lỗi tìm ra khi kiểm ngược và đã sửa

| # | Lỗi | Sửa | Test hồi quy |
|---|---|---|---|
| 1 | Cách đếm ghim **đã xong** vẫn là "đang theo dõi" mãi (VNINDEX: cấu trúc 2009→2018 vẫn là câu chuyện chính tới 2024; số lần đổi đo được = 0) | `activeCount` chỉ giữ cách đếm đang phát triển hoặc kéo giãn; cái đã xong chỉ còn là lịch sử | Trượt trên mã cũ, đạt trên bản sửa |
| 2 | Cấu trúc **đã đủ sóng** vẫn bị xét vô hiệu bởi giá về sau | `countStatus` xét "đã xong" trước "vô hiệu" | Trượt trên mã cũ, đạt trên bản sửa |
| 3 | Phép đo: sóng cuối (5, C) không bao giờ được ghi tỷ lệ thật | Ghi khi cả cấu trúc xong | Chỉ trong script |
| 4 | Phép đo: tỷ lệ "thật" bị đo ngay **cùng bước** ghi dải (độ dài tạm thời), làm 100% "đóng" | Chỉ đo ở bước sau, khi sóng con đã xác nhận | Chỉ trong script |

**Lỗi có sẵn, chưa sửa:** `buildJointV42` văng lỗi (chỉ số nến âm, `v4/jointParse.ts:56`) trên SHB, ở 66 / 11.679 bước và 2 mốc sinh dải. Bản đồ v5 bắt lỗi và hiện "Engine lỗi" thay vì làm hỏng bảng. Sửa engine cần một việc riêng có kiểm hồi quy với v4, vì luật dự án cấm đổi engine trong PR này.

## 5. Giới hạn

- 31 mã lớn. Giai đoạn 2016–2024 là dữ liệu phát triển: dải học trước 2020, nên chỉ 2020–2024 là kiểm.
- Kiểm ngược dùng cách đếm của engine. Cách đếm và phương án chiếu do người dùng đặt chưa được kiểm; việc đó cần sổ ghi tiến (EV5) và PJ-r1.
- Kịch bản chồng thời gian nhau. t cụm theo mã × tháng giảm sai lệch nhưng không khử hết. Chưa trừ phí giao dịch.
