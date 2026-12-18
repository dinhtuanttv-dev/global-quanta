# T-049: Pring Insight PI-1

Ngày 18/12/2026. Nhãn: **Mô tả, chưa kiểm định**. Cờ: `FEATURE_PRING_INSIGHT`, mặc định TẮT.

Pring Insight là một lớp đặt trên engine `pring/P4`. Nó **không đổi** trạng thái, mức dừng, điểm hay công thức của Pring, SEPA, CANSLIM, IHS, Base Breakout, Hợp lưu hay Elite HL. Lớp này chỉ đọc lại kết quả của engine và trả lời năm câu hỏi cho một mã.

| Phần | Trả lời câu hỏi | Mã nguồn | Mức bằng chứng |
|---|---|---|---|
| 1. Chuỗi bối cảnh | Mô hình nào vừa xác nhận, thất bại hay đạt T1, và theo thứ tự nào? | `pring/insight.js` → `pringEventHistory`, `pringContext` | Mô tả |
| 2. Bẫy giảm, giằng co hai chiều | Tín hiệu mua hiện tại có đến ngay sau một tín hiệu bán (hoặc sau một bẫy tăng rồi bán) không? | `pringContext` | Mô tả 2022–2024 (đã nhìn). Bẫy giảm 1–5 phiên: +1,16%, PF 1,08, n 193. Giằng co: +2,26%, n 119. Chưa kiểm định (BT-1/BT-2 chờ duyệt) |
| 3. Cảnh báo bẫy tăng | Phá vỡ tăng gần đây đã thất bại chưa, mức nào đã bị phá? | `pringContext.bullTrap` | Mô tả. T-048: giữ tiếp sau khi phát hiện không kém đối chứng, nên **không phải lệnh bán** |
| 4. Dự báo mô hình kế tiếp | Mô hình nào đang hình thành gần điểm phá vỡ? Mô hình xác nhận kế tiếp nhiều khả năng là tăng hay giảm, nhóm nào? | `pringForecast`, `transitionProbs`, bảng `pring/forecastTable.js` (PCF-1) | Kỹ năng ngoài mẫu 2022–2024 rất thấp: Brier skill +3,1% (9 lớp), +0,8% (theo hướng). Luôn hiện cạnh tỷ lệ nền |
| 5a. Đồng thuận bộ lọc | Bao nhiêu nhóm bộ lọc **độc lập** đang cùng hướng? | `pring/consensus.js` | Mô tả. Nguồn chung bộ nhận diện chỉ một phiếu. T-047: hợp lưu ≥ 2 engine chưa có lợi thế |
| 5b. OB gần giá | Vùng Order Block nào còn hiệu lực trong ±8%, xác suất giữ vùng OBP, có trùng mức Pring không? | `pring/obContext.js` (công thức OBP-r1 nguyên vẹn) | OBP-r1 KHÔNG ĐẠT, xác suất chỉ để mô tả |

## Định nghĩa (point-in-time, đặt trước, không dò)

- **CONFIRMED.** Ghi đúng phiên xác nhận, lần đầu thấy cho mỗi khoá `type|start|end|dir`, giống hệt `validate.extractEvents`.
  - Đối chiếu trên 12 mã thật (2022–2024): 161/161 tín hiệu mua khớp khoá và phiên.
  - Bẫy giảm khớp 160/161. Ca lệch duy nhất là HPG 14/01/2022: sổ nghiên cứu cắt ở đầu 2022 nên bỏ sót tín hiệu bán cuối 12/2021, còn engine nhìn thấy. Engine đúng.
- **Ngưỡng thanh khoản (sửa sau backtest, PR 2).** Bảng PCF-1 và mọi số thống kê lấy từ `validate.extractEvents`, chỉ ghi sự kiện ở phiên đạt `eligibility`: giá ≥ 5.000, GTGD TB20 ≥ 5 tỷ, ≥ 260 nến. Engine dùng cùng bộ lọc, point-in-time vì chỉ tính lùi 20 phiên.
  - Sự kiện ở phiên không đạt vẫn hiện trong chuỗi (mờ, ghi "thanh khoản thấp"), nhưng không vào bối cảnh hay dự báo.
  - Khi phiên hiện tại không đạt, khối ghi rõ điều đó.
- **Bẫy tăng.** Tín hiệu mua CONFIRMED tại c. Lấy phiên đầu tiên trong [c+1, c+20] có giá đóng cửa < failLevel, với điều kiện chưa chạm T1. Nếu cùng một phiên vừa chạm T1 vừa đóng dưới failLevel thì tính là T1, giống T-048.
- **Thất bại của mô hình bán (đối xứng).** Đóng cửa > failLevel trước khi chạm T1 giảm.
- **Bẫy giảm.** Tín hiệu mua CONFIRMED gần nhất (≤ 20 phiên trước t) có tín hiệu bán CONFIRMED cùng mã trước đó 1–20 phiên. Gọi là "nhanh" khi độ trễ ≤ 5 phiên.
- **Giằng co hai chiều.** Bẫy giảm, và thêm một bẫy tăng trong 20 phiên trước tín hiệu mua.
- **Dự báo.**
  - Mốc là CONFIRMED gần nhất (dir × nhóm G1–G4), cách t đúng k phiên.
  - P(CONFIRMED kế tiếp = c trong (k, 60] | chưa có trong (0, k]) lấy từ bảng đếm, làm trơn Dirichlet về tỷ lệ nền với trọng số 10.
  - Ô 5 phiên đang trôi dở được bỏ phần đã qua, giả định sự kiện rải đều trong ô. PR 1 chỉ bỏ các ô đã trôi trọn, nên ở k = 7 vẫn đếm cả các sự kiện có w = 6–7, vốn đã biết là không xảy ra.
  - Mô hình đang hình thành được liệt kê khi cách đường phá vỡ ≤ 8%.
- **Bảng PCF-1.**
  - Nguồn: 14.776 chuỗi từ sự kiện CONFIRMED trên 267 mã, nến ≤ 31/12/2024. Chỉ đếm chuỗi, **không dùng lợi suất**, không dùng dữ liệu 2025+.
  - Kỹ năng đo bằng cách ước lượng trên 2014–2021 (n = 8.304) rồi chấm trên 2022–2024 (n = 6.472).
  - Bảng phát hành gộp 2014–2024.
  - Tái lập bằng [extract-full.mjs](extract-full.mjs) rồi [build-table.mjs](build-table.mjs). Cần snapshot `C:\Users\HP\ihs-r1-data\snap-2026-12-15-v2`.

## Kiến trúc và hàng rào

- **Route:** `GET /api/market/pring/insight/:symbol`.
  - Cờ tắt thì trả 404 (`featureGate`) và không tính gì.
  - Phần tính chạy qua `runCpu("pringInsight")`: ngoài luồng chính khi `FEATURE_CPU_WORKER=1`.
  - Đệm 10 phút theo mã. Tài liệu OBP-r1 (KV `prereg:obp-r1`) đệm 1 giờ.
- **`cpuTasks.js`:** chỉ nạp module Insight khi cờ bật. Cờ tắt thì danh sách tác vụ và bộ nhớ của worker y như main (có test). Khi bật, worker nạp thêm khoảng 1,5 MB heap (đo cục bộ).
- **Chi phí ước tính:**
  - Đo cục bộ trên 3.024 lần (backtest): trung vị 144 ms, p95 250 ms mỗi mã (80 lần `scanPatterns` lùi), chưa gồm OB.
  - Production 18/12: lần đầu 3,7–5,2 s (gồm nạp chuỗi giá), đã có đệm thì 0,4–0,5 s.
  - Chỉ tính khi Smart Note của mã đang hiện. PR 2 sửa: sheet "Thêm" luôn giữ nội dung, nên PR 1 vẫn gọi API khi sheet đóng; nay chỉ mount khi sheet mở.
  - Không thêm job, không thêm KV, không đổi job 15:45.
- **Giao diện:**
  - `PringInsightBlock` nằm trong Smart Note, ngay dưới "Mô hình bộ lọc phát hiện".
  - Cờ tắt thì trả `null` và không gọi mạng.
  - Nút "Hiện trên chart" thêm mốc P↑ / P↓ / Bẫy tăng / Bán thất bại / T1 lên chart ngày. Chưa bấm thì `pringMarkDoc = null`, các mốc khác của chart y như main.
- **`/api/market/features`:** thêm khoá `pringInsight` (mặc định `false`).

## Kiểm tra

| Lệnh | Kết quả |
|---|---|
| `node --test test/pringInsight.test.js` | 12/12 đạt (PR 2): chuỗi, bẫy tăng, point-in-time (nối thêm nến sau t không đổi kết quả), bẫy giảm / giằng co, bảng (tổng = 1, có điều kiện theo k), dự báo, đồng thuận, OB, cờ, cpuTasks theo cờ |
| `cd backend && npm test` | 1509/1509 đạt |
| `npx vitest run src/.../PringInsightBlock.test.tsx` | 5/5 đạt: cờ tắt không hiện và không tải; cờ bật đủ phần; nút chart; OBP KHÔNG ĐẠT; mốc chart |
| `npx tsc --noEmit -p .` | 0 lỗi |
| `npm run lint:ui` | accent-text 180/181, không nâng trần |
| `npx vitest run` | 2 tệp lỗi có sẵn, không do PR này: `uiLint.test.ts` (CRLF trên Windows, đã biết) và `watchlistSync.test.ts` (2 test, lỗi y hệt trên cây không có thay đổi này) |

## Backtest ngược (18/12, sau khi bật trên production)

Phát lại engine thật (`buildPringInsight`) trên tiền tố nến ≤ t, mỗi 20 phiên trong 2022–2024, trên 114 mã. Bảng chỉ dựng từ 2014–2021, nên đây là chấm ngoài mẫu. Kết quả được đối chiếu với CONFIRMED thật xảy ra sau đó trong (k, 60] phiên. Script: [backtest.mjs](backtest.mjs) và [backtest-merge.mjs](backtest-merge.mjs).

| Chỉ số | Kết quả |
|---|---|
| Số dự báo | 3.024 |
| Mốc "từ mô hình nào" lệch sổ nghiên cứu | PR 1: 91/204 (chạy thử 6 mã), do thiếu ngưỡng thanh khoản. PR 2: 0/3.024 |
| Brier skill so với tỷ lệ nền **có điều kiện theo k** (nền công bằng) | 9 lớp **+1,8%**, theo hướng **+0,9%**, log-loss +0,049 |
| Brier skill so với tỷ lệ nền không điều kiện | 9 lớp +7,4%, hướng +10,8%. Phần lớn đến từ việc biết đã k phiên trôi qua mà chưa có sự kiện, không phải từ loại mô hình |
| Hiệu chuẩn P(tăng), dự báo → thực tế | 0,08→0,02 · 0,16→0,12 · 0,26→0,23 · 0,37→0,36 · 0,45→0,42 · 0,54→0,53. Khớp tốt, hơi lạc quan ở dải thấp |
| Mô hình "đang hình thành" xác nhận trong 20 phiên | 33,1% (n 1.524) |
| Ảnh chụp có bẫy tăng | 579 |

Kết luận:
- Dự báo đã hiệu chuẩn và đúng point-in-time, nhưng lợi thế nhỏ: chỉ hơn nền có điều kiện +1,8%.
- Giữ nhãn **Mô tả, chưa kiểm định**. Không dùng làm tín hiệu giao dịch.

### Phát hiện của rà soát ngược (tác nhân độc lập, Claude kiểm từng điểm)

| # | Phát hiện | Kết luận | Xử lý trong PR 2 |
|---|---|---|---|
| 1 | Xác suất có điều kiện chỉ đúng khi k là bội số của 5 | Đúng | Bỏ phần lẻ của ô; test k = 5 / 7 / 10 |
| 2 | Kỹ năng chấm tại k = 0 nhưng hiện ở mọi k | Đúng | Ghi "chấm tại phiên xác nhận"; backtest theo k ở trên |
| 3 | Bảng lọc thanh khoản, engine không lọc | Đúng (cũng tìm ra bằng backtest) | Thêm `eligibility` |
| 4 | Sheet "Thêm" luôn mount, nên gọi API khi sheet đóng | Đúng (`Modal` giữ children) | Chỉ mount khi sheet mở |
| 5 | Nhiều bản khối, mỗi bản giữ `shown` riêng; bản unmount xoá mốc | Đúng | Trạng thái do `TVChartPanel` giữ; test |
| 6 | Giằng co: thứ tự các bước cố định | Đúng một phần: định nghĩa T-048 không bắt thứ tự | Sắp theo ngày |
| 7 | Cùng phiên T1 và dưới failLevel thì tính T1 | Khớp T-048 | Ghi vào định nghĩa |
| 8 | Đệm cả tài liệu OBP; giá trị null đệm 1 giờ | Đúng | Chỉ đệm phần rút gọn; null đệm 5 phút |
| 9 | Phiên t bị quét hai lần | Đúng | Dùng lại kết quả quét |
| 10 | Đồng thuận tính cả mô hình FORMING | Thiết kế | Giữ |
| 11 | Bấm ngày ở khung tuần không làm gì | Đúng | Chỉ cho bấm ở khung ngày |

## Bật thử

1. Cần câu cho phép riêng: `railway variable set FEATURE_PRING_INSIGHT=1 --skip-deploys`, rồi `railway up` từ gốc repo.
2. Kiểm `/api/market/features` có `pringInsight: true`, rồi gọi `/api/market/pring/insight/FPT`.
3. Đo heap qua `/health` vài lần khi mở Smart Note nhiều mã.

## PI-2 (18/12): độ rộng thị trường và dự báo khung tuần

| Phần | Mã nguồn | Bằng chứng |
|---|---|---|
| Độ rộng: % mã đạt `eligibility` trên MA50, breadthChg10 | `pring/breadth.js` (thuần). Job 15:45 `scanStrategies` ghi KV `pring:breadth`, dùng lại bộ đệm chuỗi cỡ universe. Job `pringBreadth` được route gọi lười khi KV thiếu hoặc cũ, tối đa 1 lần / 30 phút | Ghi trước BR-1 (T-050) **KHÔNG ĐẠT** trên 2014–2021. Chỉ hiển thị, nhãn mô tả |
| Dự báo kế tiếp khung tuần | Bảng `pring/forecastTableW.js` (PCF-1W: 26 tuần, ô 2 tuần, M = 10, chọn trước, không dò), sinh bằng [weekly-extract.mjs](weekly-extract.mjs) + [weekly-table.mjs](weekly-table.mjs). `insightTask.pringWeeklyForecast` bỏ tuần đang dở | 2.397 chuỗi. Ngoài mẫu tại tuần xác nhận: 9 lớp +2,5%, hướng −0,2%. Backtest theo k ([weekly-backtest.mjs](weekly-backtest.mjs), 4.094 dự báo, lệch mốc 0) so với nền có điều kiện: 9 lớp +0,8%, **hướng −1,1%**. Giao diện cảnh báo "không đoán được hướng" |

Hàng rào:
- Cờ `FEATURE_PRING_INSIGHT` tắt: không có job `pringBreadth`, kết quả `scanStrategies` không có trường `breadth`, không ghi KV (có test).
- Kết quả bộ lọc và sổ tín hiệu không đổi khi cờ bật (có test).
- Chi phí tuần: khoảng 50 ms mỗi mã (FPT, đo cục bộ).

## Chưa làm

- Sổ tiến PRL-v1 (L0–L4 của T-047): PR riêng, sau `FEATURE_PRING_LEDGER2`.
