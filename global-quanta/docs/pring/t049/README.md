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
- **Bẫy tăng.** Tín hiệu mua CONFIRMED tại c. Lấy phiên đầu tiên trong [c+1, c+20] có giá đóng cửa < failLevel, với điều kiện chưa chạm T1.
- **Thất bại của mô hình bán (đối xứng).** Đóng cửa > failLevel trước khi chạm T1 giảm.
- **Bẫy giảm.** Tín hiệu mua CONFIRMED gần nhất (≤ 20 phiên trước t) có tín hiệu bán CONFIRMED cùng mã trước đó 1–20 phiên. Gọi là "nhanh" khi độ trễ ≤ 5 phiên.
- **Giằng co hai chiều.** Bẫy giảm, và thêm một bẫy tăng trong 20 phiên trước tín hiệu mua.
- **Dự báo.**
  - Mốc là CONFIRMED gần nhất (dir × nhóm G1–G4), cách t đúng k phiên.
  - P(CONFIRMED kế tiếp = c trong (k, 60] | chưa có trong (0, k]) lấy từ bảng đếm, làm trơn Dirichlet về tỷ lệ nền với trọng số 10.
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
  - 100–190 ms mỗi mã (80 lần `scanPatterns` lùi) cộng OB, đo cục bộ trên 5 mã.
  - Chỉ tính khi người dùng mở Smart Note của mã đó. Không thêm job, không thêm KV, không đổi job 15:45.
- **Giao diện:**
  - `PringInsightBlock` nằm trong Smart Note, ngay dưới "Mô hình bộ lọc phát hiện".
  - Cờ tắt thì trả `null` và không gọi mạng.
  - Nút "Hiện trên chart" thêm mốc P↑ / P↓ / Bẫy tăng / Bán thất bại / T1 lên chart ngày. Chưa bấm thì `pringMarkDoc = null`, các mốc khác của chart y như main.
- **`/api/market/features`:** thêm khoá `pringInsight` (mặc định `false`).

## Kiểm tra

| Lệnh | Kết quả |
|---|---|
| `node --test test/pringInsight.test.js` | 11/11 đạt: chuỗi, bẫy tăng, point-in-time (nối thêm nến sau t không đổi kết quả), bẫy giảm / giằng co, bảng (tổng = 1, có điều kiện theo k), dự báo, đồng thuận, OB, cờ, cpuTasks theo cờ |
| `cd backend && npm test` | 1509/1509 đạt |
| `npx vitest run src/.../PringInsightBlock.test.tsx` | 5/5 đạt: cờ tắt không hiện và không tải; cờ bật đủ phần; nút chart; OBP KHÔNG ĐẠT; mốc chart |
| `npx tsc --noEmit -p .` | 0 lỗi |
| `npm run lint:ui` | accent-text 180/181, không nâng trần |
| `npx vitest run` | 2 tệp lỗi có sẵn, không do PR này: `uiLint.test.ts` (CRLF trên Windows, đã biết) và `watchlistSync.test.ts` (2 test, lỗi y hệt trên cây không có thay đổi này) |

## Bật thử

1. Cần câu cho phép riêng: `railway variable set FEATURE_PRING_INSIGHT=1 --skip-deploys`, rồi `railway up` từ gốc repo.
2. Kiểm `/api/market/features` có `pringInsight: true`, rồi gọi `/api/market/pring/insight/FPT`.
3. Đo heap qua `/health` vài lần khi mở Smart Note nhiều mã.

## Chưa làm

- Chưa có độ rộng thị trường (breadthChg10) trong khối. Cần tính trên toàn bộ tập mã, dự kiến PI-2.
- Chưa ghi sổ tiến PRL-v1 (L1 của T-047). Pring Insight hiện chỉ hiển thị.
- Bảng PCF-1 chỉ cho khung ngày. Khung tuần chưa có.
