# T-059 — Rà soát chuyên sâu Pring Insight (bối cảnh mô hình trước + dự báo mô hình kế tiếp)

19/12/2026. Antigravity hết hạn mức ("Individual quota reached", 429, đặt lại sau ~98 giờ). GPT cũng hết hạn mức tới 9:23. Theo CLAUDE.md, Claude tự làm theo đúng 4 vai đã giao: kỹ sư chart, nhà phân tích Pring, thiết kế thông tin, định lượng. Chỉ đọc mã trên main `e072e0b5`. Chỗ nào là suy đoán chưa kiểm đều ghi rõ.

## C. Đường đi dữ liệu → chart và chỗ đứt gãy

```
Gateway /api/market/pring/insight/:sym (insight.js)
  context.chain[]  = {date, kind, label, group, price}       ← KHÔNG có hình học (points/lines)
  forecast.forming = {label, type, dir, group, levelNow, distancePct, startDate, endDate}  ← KHÔNG có points/lines, KHÔNG có role
  forecast.next    = xác suất theo 8 nhóm (bull/bear × G1–G4)  ← KHÔNG có giá / thời gian để chiếu lên chart
        │
        ▼ usePringInsight → PringInsightBlock (trong Smart Note)
        │   nút "Hiện trên chart" → onMarkers(doc) → TVChartPanel.pringMarkDoc
        ▼
TVChartPanel:563  if (pringMarkDoc && timeframe === "D") markers.push(...pringChainMarkers(doc))
        │   → chỉ MŨI TÊN / Ô VUÔNG chữ "P↑ P↓ Bẫy tăng T1" ở ngày sự kiện
        ▼   (forming, next: KHÔNG đi tiếp — đứt gãy ①)

Lớp riêng "Mô hình giá (Pring)" (layerState.pring, mặc định TẮT)
Gateway /api/market/strategies/patterns/:sym → pringDetail.daily (scanPatterns tại phiên cuối, tối đa 3)
  → TVChartPanel:983 pringScene → buildScene:333 pringSceneItems(bars, pring, {max: 2})
  → vẽ biên / viền cổ / điểm / phá vỡ / mục tiêu / mức thất bại      ← đứt gãy ②: nút của Insight KHÔNG bật lớp này
```

## A. Năm điểm yếu nhất (xếp hạng)

### 1. "Hiện trên chart" không vẽ mô hình nào — chỉ cắm mũi tên chữ (Cao)
- **Bằng chứng:**
  - `usePringInsight.ts:46–56`: `pringChainMarkers` chỉ sinh marker (arrowUp / arrowDown / square / circle) cho `chain`.
  - `TVChartPanel.tsx:563` chỉ đẩy các marker đó.
  - Dữ liệu chain ở backend không có hình học: `insight.js` `pringEventHistory` chỉ lưu `type / label / level / failLevel / target1`.
- **Tác động:** người dùng bấm "Hiện trên chart" mong thấy vai-đầu-vai, tam giác…, nhưng chỉ thấy vài mũi tên "P↑" lẫn với marker BOS / VSA. Đây chính là lỗi "không hiển thị các mô hình trên chart".
- **Nguyên nhân gốc:** Insight (PI-1) và lớp vẽ Pring (P5) là hai đường dữ liệu riêng, không nối với nhau. Insight không mang hình học.
- **Giải pháp:**
  - Gateway thêm hình học cho các sự kiện gần nhất của chain và cho `forming`: `points`, `lines` (dạng `d0 / d1` như `pring/index.js:42`), `breakout`, `failLevel`, `targets`. Các trường này đã có sẵn trong `scanPatterns` lúc dựng chain, không cần tính thêm.
  - Frontend dùng lại `pringSceneItems` (đã ghim nến, đã có test). "Hiện trên chart" vẽ hình thật của mô hình đã xác nhận gần nhất và của các mô hình đang hình thành.

### 2. Mô hình đang hình thành / tiếp diễn và "mô hình kế tiếp" hoàn toàn không lên chart (Cao)
- **Bằng chứng:**
  - `forecast.forming` chỉ hiện dạng chữ (`PringInsightBlock.tsx:138–145`), không đi vào marker hay scene.
  - `forming` bỏ mất `role` (`insight.js:88–90`), dù engine có phân biệt `role: "continuation"` (`patterns.js:106, 188`).
  - Lớp Pring riêng chỉ lấy tối đa 2 mô hình (`pringScene.ts:19` `max = 2`), từ tối đa 3 mô hình engine trả về (`pring/index.js:57` `maxOut = 3`).
  - Mô hình bị bỏ **cả cái** nếu `startDate` hoặc `endDate` không trùng nến chart (`pringScene.ts:23`).
- **Tác động:** đúng phản hồi "không hiển thị các mô hình tiếp diễn trên chart". Người dùng không biết mô hình nào là tiếp diễn, đường phá vỡ nằm ở đâu, còn bao xa.
- **Suy đoán chưa kiểm:** khi có mô hình BREAKOUT / CONFIRMED, thứ hạng theo trạng thái (`patternScan.js` rank) sẽ đẩy mô hình FORMING ra khỏi 2 suất vẽ.
- **Giải pháp:**
  - Đưa `role` vào `forming` và vào chain.
  - Vẽ mô hình đang hình thành bằng nét đứt, kèm đường phá vỡ kéo tới mép phải, nhãn "tiếp diễn" / "đảo chiều", khoảng cách %, đỉnh tam giác (apex).
  - Khi người dùng chọn mô hình trong khối, chỉ vẽ mô hình đó, không giới hạn 2 suất.
  - Với mô hình rơi ngoài vùng nến đang tải: kẹp vào nến gần nhất, kèm cảnh báo.

### 3. Khung tuần và mobile hỏng im lặng (Cao)
- **Bằng chứng:**
  - `TVChartPanel.tsx:563` chỉ chạy khi `timeframe === "D"`. Ở khung W, nút vẫn đổi thành "Tắt trên chart" mà chart không có gì.
  - `onJump` chỉ có ở khung D (`TVChartPanel.tsx:1723`).
  - Khối "Dự báo khung tuần" có số liệu tuần nhưng không vẽ được gì.
  - Trên mobile, khối chỉ nằm trong sheet "Thêm" (`TVChartPanel.tsx:2186`).
  - Ở bố cục cổ điển, khối chỉ hiện khi có kết quả Wyckoff (`TVChartPanel.tsx:2023` `classic && wyckoffResult`); ở inspector thì phải chờ `wyckoffResult` (`:1628–1630`).
- **Tác động:** người dùng nghĩ tính năng hỏng.
- **Giải pháp:**
  - Hỗ trợ W: chuyển ngày sang thứ Hai bằng `toChartWeekly`, đã có sẵn.
  - Khi khung không hỗ trợ: tắt nút và ghi lý do.
  - Tách Insight khỏi điều kiện `wyckoffResult`.

### 4. Phần "Dự báo" lấy hình thức áp đảo nội dung: kỹ năng ≈ 0 nhưng hiện như dự báo chính (Cao — định lượng)
- **Bằng chứng:**
  - PCF-1 ngày có Brier skill theo hướng **+0,82%**, khung tuần **−0,16%** (`forecastTable.js`, `forecastTableW.js` `skill`). Khung tuần còn tệ hơn tỷ lệ nền.
  - Dù vậy, khối mở sẵn ở vị trí thứ 2, với 3 thanh xác suất lớn (`PringInsightBlock.tsx:137–150`).
  - Câu "rất thấp, gần tỷ lệ nền" nằm ở dòng chữ xám cuối khối.
  - Bảng chỉ dự báo **nhóm** mô hình (bull / bear × G1–G4), không có giá, thời điểm hay mức vô hiệu. Không có cách nào chiếu nó lên chart, và người dùng không dùng được.
  - `fastLag = 5` được "chọn sau khi xem 2022–2024" (`insight.js` INSIGHT); ghi trước BT-2 KHÔNG ĐẠT.
- **Tác động:** người dùng tin vào một dự báo không có kỹ năng, và vẫn không biết "tiếp theo nhìn vào đâu".
- **Giải pháp:**
  - Đổi trọng tâm "dự báo" sang **kịch bản có điều kiện theo giá** từ mô hình đang hình thành: "nếu đóng cửa trên X → mục tiêu 1× Y, vô hiệu khi Z". Dữ liệu `levelNow`, `targets`, `failLevel` đã có. Kịch bản có thể vẽ lên chart và kiểm được.
  - Thu bảng PCF-1 thành một dòng "tham khảo (kỹ năng ≈ 0)", mặc định đóng.
  - Khung tuần (kỹ năng âm): chỉ hiện cảnh báo.

### 5. Giao diện là chữ dày trong Smart Note, không có thứ bậc và không nối với chart (TB)
- **Bằng chứng:**
  - 6 khối gập liên tiếp (`PringInsightBlock.tsx:108–191`), chữ `text-[11px]` / `text-[10px]`, nhiều câu thống kê dài.
  - Chuỗi sự kiện là danh sách ngày; bấm ngày chỉ nhảy chart ở khung D.
  - Không có "mô hình chính" nổi bật ở đầu.
  - Insight nằm sâu trong tab Smart Note của inspector, xa lớp "Mô hình giá (Pring)" trong menu lớp. Người dùng phải tự biết bật cả hai.
- **Giải pháp:**
  - Đầu khối có thẻ "Mô hình chính": tên, đảo chiều / tiếp diễn, trạng thái, khoảng cách tới phá vỡ, mục tiêu, vô hiệu. Kèm một nút "Vẽ" bật đúng hình đó.
  - Thêm dòng thời gian ngang (mini timeline) cho chuỗi bối cảnh, thay danh sách.
  - Các khối thống kê dời xuống "Bằng chứng", mặc định đóng.

## B. Danh sách lỗi

| Vấn đề | Mức độ | File:dòng | Tái hiện | Đề xuất |
|---|---|---|---|---|
| Nút "Hiện trên chart" ở khung W / phút không làm gì nhưng vẫn đổi nhãn | Cao | TVChartPanel.tsx:563; PringInsightBlock.tsx:92–96 | khung W → bấm Hiện | hỗ trợ W (toChartWeekly) hoặc tắt nút + lý do |
| Insight chỉ cắm marker, không vẽ hình mô hình | Cao | usePringInsight.ts:46–56 | bấm Hiện ở D | thêm hình học + dùng pringSceneItems |
| `forming` không có hình học / `role` | Cao | insight.js:88–90 | mã có tam giác đang hình thành | thêm points / lines / role / breakout line |
| Lớp Pring vẽ tối đa 2, bỏ cả mô hình khi đầu mút lệch nến | TB | pringScene.ts:19,23 | mô hình bắt đầu trước vùng nến đã tải | kẹp đầu mút + cảnh báo; chọn mô hình để vẽ riêng |
| Insight phụ thuộc `wyckoffResult` (inspector chờ; cổ điển ẩn hẳn) | TB | TVChartPanel.tsx:1628–1630, 2023 | mã chưa có Wyckoff / đang phân tích | tách khỏi Wyckoff |
| Mobile chỉ có trong sheet "Thêm" | TB | TVChartPanel.tsx:2186 | điện thoại | lối tắt từ thanh lớp / thẻ mô hình chính |
| Dự báo kỹ năng ≈ 0 (tuần âm) trình bày nổi bật | Cao | PringInsightBlock.tsx:137–165; forecastTable*.js skill | mọi mã | thu gọn, đổi sang kịch bản theo giá |
| Bảng dự báo không phân biệt tiếp diễn / đảo chiều | TB | forecastTable.js categories | — | nếu giữ: thêm role (cần dựng lại bảng trên 2014–2021, prereg) |
| Chuỗi chỉ ghi CONFIRMED; phá vỡ chưa xác nhận / thất bại sớm không có | Thấp | insight.js pringEventHistory | phá vỡ rồi rơi lại trong phiên xác nhận | thêm BREAKOUT chưa xác nhận dạng mờ |
| Mốc Pring trộn chung với marker SMC / VSA, cùng hình dạng | Thấp | TVChartPanel.tsx:536–564 | bật SMC + Insight | dùng hình học riêng (scene), nhãn "Pring" |
| 80 lần scanPatterns mỗi mã mỗi lần tính (chi phí Gateway) | Thấp (đã có đệm) | insight.js pringEventHistory; insightTask.js | — | tái dùng kết quả scan cho hình học, không quét thêm |

## D. Giải pháp tổng thể — chia PR (cờ mới `FEATURE_PRING_INSIGHT_V2`, tắt = y như main)

1. **PI-3a Gateway (hình học):** `forming[]` và tối đa 3 sự kiện gần nhất của chain mang thêm `role`, `points`, `lines{d0, d1}`, `breakout`, `failLevel`, `targets`. Lấy từ chính các lần `scanPatterns` đang chạy, không quét thêm. Có test point-in-time: chỉ nến ≤ t.
2. **PI-3b Chart:** "Hiện trên chart" vẽ bằng `pringSceneItems`:
   - mô hình đã xác nhận: nét liền;
   - đang hình thành / tiếp diễn: nét đứt, đường phá vỡ kéo tới mép phải, nhãn "tiếp diễn" / "đảo chiều", khoảng cách %;
   - kịch bản: mục tiêu 1× và mức vô hiệu.

   Hỗ trợ D và W (`toChartWeekly`); các khung khác tắt nút kèm lý do. Đầu mút lệch nến thì kẹp vào nến gần nhất, kèm cảnh báo.
3. **PI-3c Giao diện:**
   - thẻ "Mô hình chính" ở đầu khối, kèm nút "Vẽ";
   - dòng thời gian bối cảnh dạng ngang, bấm vào thì nhảy chart (D / W);
   - PCF-1 thu thành một dòng tham khảo, mặc định đóng;
   - tách khỏi `wyckoffResult`; lối vào trên mobile.
4. **PI-3d Kiểm:**
   - test cờ tắt = main;
   - test vẽ W;
   - test mô hình tiếp diễn có nhãn;
   - test đầu mút lệch nến;
   - kịch bản giá "nếu → thì" chỉ mô tả. Muốn có nhãn bằng chứng phải có prereg riêng trên 2014–2021 (đã có dữ liệu engine).

Không đổi engine pring/P4, không đổi bộ lọc, không ảnh hưởng tab khác. Mã chung `pringScene.ts` chỉ được mở rộng; tham số mặc định giữ nguyên, nên lớp "Mô hình giá (Pring)" hiện tại vẫn y như cũ.

## E. Bất đồng giữa các vai
- **Nhà phân tích Pring** muốn giữ bảng chuyển tiếp ("bối cảnh mô hình trước" là ý chính của Pring). **Định lượng** muốn bỏ vì kỹ năng ≈ 0. **Chọn:** giữ bảng nhưng thu gọn, ghi kỹ năng ngay trên nhãn; trọng tâm chuyển sang kịch bản theo giá.
- **Kỹ sư chart** đề xuất bật luôn lớp "Mô hình giá (Pring)" khi bấm nút Insight (sửa nhanh). **UX** phản đối vì như vậy là hai nút cùng điều khiển một lớp. **Chọn:** Insight tự vẽ hình của chính nó, tái dùng hàm vẽ; lớp cũ giữ nguyên.
