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

## 6. EV2–EV5: giao diện, Gateway, sổ ghi tiến (cùng PR)

| Bước | Đã làm | Chưa làm |
|---|---|---|
| EV2 | Khối **M · Bản đồ cấu trúc sóng (v5)** trong bảng Elliott Pro, chỉ ở chế độ v4, khung Ngày / Tuần, khi cờ `elliottMap` bật. Gồm: thư viện cách đếm (trạng thái, nguồn, hạng, ghim 👁), cây cấu trúc, sơ đồ mẫu hình SVG kèm dải, vô hiệu cứng, kịch bản có kích hoạt | 13 sơ đồ mẫu "theo sách". Hiện chỉ có sơ đồ vẽ từ chính cấu trúc đang chọn |
| EV3 | Thẻ **Chiếu sóng**: chọn bậc, dải VN, nhập tỷ lệ, kết quả có mốc kích hoạt và vô hiệu, **từ chối** khi sai luật, lưu phương án. Thẻ **Tới một mức** | **Lớp chart** (đường chiếu đứt nét, dải, vô hiệu cứng trên biểu đồ): chưa làm, để T-227 |
| EV4 | Cờ `FEATURE_ELLIOTT_MAP` (mặc định tắt) và các route: `/elliott/map/bands`, `/engine`, `/summary`, `/library` (GET / PUT theo tài khoản, 409 khi xung đột) | |
| EV5 | Job `elliottV5Ledger` lúc 16:25, chỉ khi cờ bật. Ghi vào ba bảng cục bộ: thư viện engine theo mã, sổ `ew-scn-v5`, sổ dải `ew-proj-1`. Hai chuẩn được chấm trong job. Hằng đặt trước `SCR1_PREREG` | Nút Theo dõi nối cảnh báo cho phương án chiếu |

### Phát lại job Gateway trên lịch sử thật

Script `scripts/elliott-v5-job-replay.mjs` chạy `updateSymbol` mỗi 5 phiên trên VNINDEX, FPT và HPG (2016–2024, kho bộ nhớ), rồi so với script kiểm ngược trên cùng 3 mã.

| | Kịch bản ghi | Đã kích hoạt và đóng | Đạt MT1 | Vi phạm nhìn trước |
|---|---|---|---|---|
| Script kiểm ngược | 3.134 | 122 | 71 | — |
| **Job Gateway phát lại** | 3.143 | **122** | **71** | **0** |

- **Sổ kịch bản khớp tuyệt đối.** 9 kịch bản dư là kịch bản ghi ở lượt chấm cuối cùng (mỗi mã 3).
- **Sổ dải chiếu khác về số lượng:** job ghi 882, script ghi 195. Đây là khác biệt dự kiến: job không có người ghim, nên cách đếm đang theo dõi đổi theo hạng engine nhiều hơn.
- **Tốc độ:** VNINDEX khoảng 50 giây cho 452 bước, tức khoảng 0,1 giây mỗi lượt mã, gồm cả kho. Riêng lượt HPG đo được 3 giờ vì máy ngủ giữa chừng, không phải do mã.

### Kiểm tra
- `npx tsc --noEmit -p .`: 0 lỗi.
- **`npx vitest run`:** 3.861 đạt, 2 trượt, 3 bỏ qua.
  - `src/styles/uiLint.test.ts` lỗi sẵn trên Windows.
  - `src/lib/watchlistSync.test.ts` trượt khi chạy cả bộ, chạy riêng thì 9/9 đạt (test chập chờn theo tải máy, không liên quan).
- **`cd backend && npm test`:** 3 test của `featureFlags.test.js` trượt vì danh sách cờ cố định. Đã cập nhật, chạy lại đạt 22/22. Test mới `elliottV5Ledger.test.js` đạt 5/5.
- **`npm run lint:ui`:** `accent-text` 182 > 181 có sẵn trên `main` (đã kiểm trên worktree sạch). PR này không thêm lớp chữ nhấn nào.

## 7. T-227: lớp chart, 13 sơ đồ mẫu, theo dõi phương án (24/12)

**Đã làm (sau cờ `elliottMap`, cờ tắt = y như `main`):**

| Phần | Nội dung |
|---|---|
| Thẻ **Hiển thị** | 4 lớp chart: nhãn sóng, đường chiếu đứt nét (phương án đang 👁), vô hiệu cứng, dải 25–75%. Mặc định tắt, không nhớ qua lần mở, chỉ khung Ngày / Tuần, neo theo (ngày, giá) của nến. Giá đổi đơn vị bằng `v4PriceUnit`; không khớp đơn vị thì không vẽ. |
| **13 sơ đồ mẫu** | `v5/templates.ts`: một hình chuẩn cho mỗi mẫu của engine (IM, LD, ED, ZZ, DZ, FL, EX-FL, RFL, TR, RTR, ETR, D3, T3). Khối 3 vẽ mẫu của sách cạnh sơ đồ thật, tô sóng đang chạy hoặc sóng kế tiếp; phần mở rộng có đủ 13 mẫu. Hình là minh hoạ, không phải tỷ lệ đo được. |
| **👁 và Theo dõi** | Mỗi phương án đã lưu có nút ẩn / hiện đường chiếu và nút Theo dõi. Theo dõi tạo một lần 3 cảnh báo trong kho cảnh báo Elliott có sẵn: kích hoạt (theo **giá đóng cửa**, máy chủ kiểm sau phiên bằng giá ATC), mục tiêu (mức chiếu), vô hiệu (gốc sóng chiếu). Giá đổi sang đơn vị quote như kịch bản v3. |

Không đổi Gateway: bundle `quantCore.mjs` sau `npm run bundle:gateway` giống hệt, không cần `railway up`.

**Lỗi tìm ra khi kiểm 13 sơ đồ bằng chính luật của engine, đã sửa:**

1. **Sơ đồ ED vẽ sai:** sóng 4 dài hơn sóng 2, trái luật nêm thu hẹp (`diag-wedge`). Đã sửa toạ độ.
2. **`checkRules` từ chối oan điều chỉnh kép D3:** luật "W / Y là điều chỉnh 3 sóng" bị tính là vi phạm khi chưa đếm được sóng con, nên mọi phương án chiếu sóng Y của D3 đều bị từ chối. Giờ chưa biết thì không chấm; biết (W đã xong, đếm được) thì vẫn chấm.
3. **`checkRules` chấm T3 (W-X-Y-X-Z) bằng luật tam giác mở rộng** (`etr-grow`). Bộ phân loại không có luật riêng cho T3, nên giờ không chấm luật hình học cho T3.

Lỗi 2 và 3 có test hồi quy, trượt trên mã cũ (5 test) và đạt trên bản sửa.

**Kiểm ngược lại (cùng script, cùng 31 mã, 2016–2024, `backtest-t227-2026-12-24.json`):**

| Đo | Trước | Sau |
|---|---|---|
| Phương án tại p50 bị từ chối theo luật | 1.373 / 18.846 (7,29%) | 1.356 / 18.846 (7,20%) |
| Ổn định câu chuyện, lớp kịch bản, dải chiếu | — | giống hệt (chỉ thời gian dựng một bản đồ dao động 16,28 → 16,23 ms) |

17 phương án D3/T3 trước đây bị từ chối oan. Các số liệu khác ở §3 không đổi.

**Giới hạn còn lại:**
- Nhãn sóng của T3 vẫn dùng A–E như tam giác, vì kiểu `Token` chưa có `Z`. Sửa cần đổi kiểu dùng chung với bộ gold, nên để việc riêng.
- Lớp chart gỡ khi rời thẻ Elliott hoặc chuyển sang chế độ v3.

**Kiểm tra:**
- `tsc`: 0 lỗi.
- `npx vitest run`: 3.947 đạt, 2 tệp trượt, 3 bỏ qua.
  - `uiLint.test.ts` lỗi sẵn trên Windows.
  - `watchlistSync.test.ts` trượt 2/9 cả trên mã `main` (đã kiểm bằng cách cất tạm thay đổi), nên không liên quan.
- Test mới: `templates.test.ts` 32, `elliottMapScene.test.ts` 5, `mapProjectionAlerts.test.ts` 2, thêm 3 test hồi quy trong `v5.test.ts`, thêm 2 test giao diện trong `ElliottProPanelV2.test.tsx` (14/14).
- `lint:ui`: `accent-text` 182 > 181, giống `main`.
