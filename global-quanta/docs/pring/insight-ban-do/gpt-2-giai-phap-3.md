<!-- T-065 · GPT (Codex CLI) · 2026-12-19 13:12 UTC -->

# T-065 — G3: Chart là nguồn sự thật, mỗi engine tự vẽ

**Đề xuất:** biến Pring Insight thành bảng điều khiển các lớp mô hình độc lập. Mỗi engine chịu trách nhiệm nhận diện, xuất hình học và vẽ đúng mô hình của mình trên chuỗi nến chart. Insight chọn lớp, bố trí nhãn và giải thích bối cảnh. [suy luận]

**Nguyên tắc nghiệm thu:** đúng mô hình, đúng tọa độ, đúng thời điểm biết thông tin. Giữ nhãn **“Mô tả, chưa kiểm định”**. Không tổng hợp thành tín hiệu mua. [suy luận] [mã: backend/src/market/strategies/pring/insight.js:35]

Quy ước đường dẫn dưới đây tính từ `global-quanta/`. Viết tắt `M = backend/src/market/`, `S = M/strategies/`, `P = S/pring/`, `C = src/lib/ta-command-center/chart/`, `TV = src/components/MainTabs/TaVnIndex/TVChartPanel.tsx`. [suy luận]

## 1. Kiến trúc

### 1.1. Vấn đề quyết định hướng thiết kế

| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| Chart lấy 5 năm, tối đa 750 nến. Insight tải riêng bằng screener mặc định 1.096 ngày lịch. | Cao | [mã: src/hooks/useTaSeries.ts:44–45,70] [mã: S/screenerSeries.js:51,127–129] [mã: backend/src/routes/market.js:440–442] | Dùng chính phiên bản chuỗi chart làm đầu vào tính hình. [suy luận] |
| Zigzag khởi tạo bằng nến đầu. Hai chuỗi cùng ngày cuối vẫn có thể khác pivot. | Cao | [mã: P/core.js:36–45] | Kiểm cả nến đầu và toàn bộ OHLCV. [suy luận] |
| Chart đã có bộ vẽ riêng cho nhiều engine nhưng đang chọn theo từng nguồn. | Ghi chú | [mã: TV:960–983,1023,1035–1046] | Đăng ký lại các bộ vẽ hiện có, cho phép nhiều phiên bản hoạt động đồng thời. [suy luận] |
| Insight hiện lọc gần điểm phá vỡ, giới hạn ba hình đang hình thành và ba hình xác nhận. | Cao | [mã: P/insightGeometry.js:11,65–76] | Tách danh sách đầy đủ của engine khỏi danh sách tóm tắt Insight. [suy luận] |

### 1.2. Luồng dữ liệu đề xuất

```text
Chart D đã đóng / tiền tố phát lại
    ├── ChartWindow bất biến + dấu nhận dạng chuỗi
    │      ├── Engine frontend → hình học riêng → bộ vẽ riêng
    │      └── Engine Gateway → kết quả nguyên bản → bộ vẽ riêng
    └── Insight
           ├── chọn engine / mô hình / khung
           ├── kiểm tra phiên bản chuỗi và thời điểm
           └── ghép SceneItem[] → bố trí nhãn → OverlayPrimitive
```

Toàn bộ luồng trên là thiết kế đề xuất. [suy luận]

| Thành phần | Tệp mới/sửa | Trách nhiệm |
|---|---|---|
| Cửa sổ chart | Mới `C/insight/ChartWindow.ts`, sửa `TV`, `src/hooks/useTaSeries.ts` | Giữ mã, khung, ngày đầu/cuối, số nến, OHLCV, cơ sở giá, trạng thái đóng, phiên bản quyền, dấu băm và số thứ tự yêu cầu. [suy luận] |
| Sổ đăng ký mỏng | Mới `C/insight/registry.ts` | Đăng ký `id`, khung hỗ trợ, hàm tải lười, hàm liệt kê và hàm vẽ. Mỗi engine tự giữ kiểu dữ liệu nội bộ. [suy luận] |
| Engine phía Gateway | Mới `M/chartLayers/dispatch.js`, `M/chartLayers/pring.js`, các module tương ứng từng engine | Gọi hàm gốc trên chuỗi chart đã đối chiếu. Trả dữ liệu hình học nguyên bản theo engine. [suy luận] |
| API | Sửa `backend/src/routes/market.js`, `M/cpuTasks.js`, `M/cpuPool.js` | Thêm `GET /api/market/chart-layers/:symbol/:engine`. Nhận dấu nhận dạng chuỗi, khung, ngày cắt và phiên bản. [suy luận] |
| Bộ vẽ | Mới `C/insight/layers/{pring,cup,ihs,base,sepa,convergence,...}.ts` | Mỗi module gọi đúng bộ vẽ gốc, tự xử lý hình đang hình thành, thất bại, điểm neo và phần thiếu. [suy luận] |
| Điều khiển | Sửa `PringInsightBlock.tsx`, mới `src/hooks/useInsightLayers.ts`, `C/insight/compose.ts` | Chọn, ghim, đổi tiêu điểm, báo trạng thái lệch dữ liệu, ghép lớp và phân bổ nhãn. [suy luận] |
| Cờ | Sửa `M/featureFlags.js`, `src/hooks/useMarketFeatures.ts` | `FEATURE_INSIGHT_NATIVE_LAYERS`, `FEATURE_INSIGHT_NATIVE_REMOTE`, `FEATURE_INSIGHT_NATIVE_MULTI`, tất cả mặc định tắt, phụ thuộc Insight v2. [suy luận] |

**Cách đồng bộ Gateway:** tái sử dụng kết quả `/ta-series` theo khóa hiện tại, tính dấu băm trên biểu diễn OHLCV chuẩn hóa giống frontend. Nếu cache đã đổi, trả `409 WINDOW_MISMATCH`, chỉ tải lại chart một lần. Không nhận chuỗi tùy ý do trình duyệt gửi để tính phía server. [suy luận] [mã: backend/src/routes/market.js:1133–1138]

**Khác A/B/C:** không có định nghĩa mô hình chung, kho sự kiện mới, job 15:45, IndexedDB, chuỗi Pring chạy trình duyệt hay gom năm dải giá. Phần dùng chung chỉ gồm nhận dạng đầu vào và giao diện vẽ `SceneItem[]` vốn có. [suy luận] [mã: C/scene.ts:19–22,78]

## 2. Bảo đảm chính xác

### 2a. Không nhìn trước

| Cơ chế | Cách thử và điều kiện đạt |
|---|---|
| Cắt chuỗi D trước mọi phép gộp W/M, tính chỉ báo, zigzag và trạng thái. | Với mỗi `t`, so kết quả trên tiền tố `[0..t]` với kết quả tại `t` của engine có hỗ trợ tính theo chỉ số. Thay toàn bộ tương lai bằng chuỗi tăng, giảm, gap cực đoan. Sai khác quá khứ bằng 0. [suy luận] |
| Phân biệt ngày điểm neo với ngày xác nhận pivot. | Pivot chỉ xuất hiện khi `ci ≤ t`. Phát lại từng phiên trước/sau `ci`. [mã: P/core.js:28–29,60–62] [suy luận] |
| Phân biệt phá vỡ, xác nhận, thất bại và chạm mục tiêu. | Chưa đủ hai thanh thì chưa hiện xác nhận. Kết cục chỉ được hiện từ phiên phát sinh. [mã: P/lifecycle.js:37–45] [mã: P/insightGeometry.js:41–46] [suy luận] |
| Cắt cả dữ liệu phụ trợ. | VN-Index, BCTC, RS, lịch sử chu kỳ và quyền phải có thời điểm khả dụng ≤ `t`. Thiếu phiên bản lịch sử thì đánh dấu không thể tái hiện. [suy luận] |
| Chống kết quả cũ ghi đè. | Đổi mã, khung, ngày phát lại liên tục và đảo thứ tự phản hồi mạng. Chỉ nhận đúng dấu chuỗi và số thứ tự yêu cầu mới nhất. [suy luận] |

Đã có phép thử tiền tố Pring và kiểm tra bất biến đơn vị giá làm nền. [mã: backend/test/pringPatterns.test.js:118,128]

**Điểm đặc biệt:** cắt chuỗi đã điều chỉnh bằng sự kiện quyền tương lai chưa đủ chứng minh không nhìn trước. Khi phát lại lịch sử nghiêm ngặt phải dựng lại từ giá danh nghĩa và sự kiện đã biết đến ngày cắt. [suy luận] [mã: M/adjusted/corporateActions.js:38–46,62–75]

### 2b. Chuỗi giả lập có đáp án

Sinh OHLCV từ các điểm neo định trước, nội suy từng đoạn, thêm nhiễu có hạt giống cố định, quy định trước ngày xác nhận và kết cục. Mỗi họ có ca dương, phản ví dụ gần giống và ba ca sát ngưỡng `θ−ε`, `θ`, `θ+ε`. Đáp án được viết độc lập với kết quả detector. [suy luận]

| Họ | Cách sinh và ngưỡng cần thử |
|---|---|
| Pring đôi, ba, vai–đầu–vai | Tạo W/M, năm pivot xen kẽ, đảo chiều và tiếp diễn. Đôi cách 20/40 thanh, lệch đỉnh 3%, sâu 15%/10%. Đầu vượt 3%. [mã: P/config.js:29–33] [mã: P/patterns.js:42–45,61–69] |
| Chữ nhật, tam giác, nêm, mở rộng | Sinh hai biên với độ dốc độc lập, đổi dấu và tỷ lệ chiều cao cuối/đầu quanh 0,85 và 1,15. Thử biên phẳng 0,15. [mã: P/patterns.js:132–145] [mã: P/config.js:35–41] |
| Cờ, đuôi nheo, đảo, mẫu nến | Cột ≥15%, thân 5–20 thanh, hồi 50%. Gap hai đầu, đảo tối đa 10 thanh. Biến thiên khối lượng và độ rộng nến. [mã: P/config.js:43,49–51] [mã: P/bars.js:19,25] |
| Đáy/đỉnh tròn, cốc Pring | Parabol trên log giá, 30–150 thanh, R² quanh 0,7. Cốc 35–325 thanh, sâu 12–40%, tay 5–25 thanh. [mã: P/config.js:45–47] |
| CAN SLIM cốc v2 | Đà tăng trước 30%, thay độ sâu, độ dài tay và vị trí đáy. Kiểm cả `oneil`, `extended` và từng điểm hình học. [mã: S/cupHandleV2.js:13–16,26,187–204] |
| IHS độc lập | Năm điểm vai–cổ–đầu–cổ–vai, cổ ngang/nghiêng. Đầu sâu 8%, ngưỡng phá 1,03 lần cổ, vùng setup 5%. [mã: S/ihsV1.js:19,24,157–163] |
| Base Breakout | Nền 10 phiên, biến đổi độ chặt, giá quanh pivot và khoảng cách 3%. [mã: S/baseBreakoutV2.js:75–77,111] |
| SEPA | VCP 2–6 nhịp co, nhịp cuối 10%. Nền phẳng 4–7 tuần, cốc 6–65 tuần, 3-C nghỉ 4–25 ngày, cờ cao tăng 100% trong 40 ngày, nền đầu tiên ≥15 ngày. [mã: S/sepa/config.js:24–46] |
| Hợp lưu, Wyckoff Pro | Ghép vùng giá, phá giả, quay lại, thay khối lượng cao trào D/W quanh 1,8/1,6 lần. Kiểm cửa sổ Hợp lưu 400 thanh và trường Wyckoff/OB riêng. [mã: S/convergenceV2.js:18,48–63] [mã: src/lib/quant-core/wyckoffPro/engine.ts:112–114] |
| Cổng 0, Chu kỳ 3D | Sinh xu hướng qua MA20, đảo pha, dao động sin cộng nhiễu và chu kỳ thay đổi. Kiểm xác nhận hai thanh, chu kỳ W 10–60, D 8–50, độ mạnh 0,55 của trường phái Time Cycle. [mã: src/lib/quant-core/cong0/config.ts:31–35] [mã: src/lib/quant-core/cycle3d/schools/timeCycleCore.ts:16–17] |
| Elliott, MTF v3 | Sinh sóng 1–5, ABC và ca vi phạm. Thử zigzag W 6%, tối thiểu 60 tuần. MTF sinh từng loại nền, tỷ lệ co 0,75 và khối lượng phá 1,4. [mã: src/lib/quant-core/elliott/mtf.ts:11–15] [mã: src/lib/quant-core/mtf3/bases.ts:10–15] |
| SMC/OB, Price Action | Sinh BOS, nến đối hướng, chạm lại, xuyên vùng, FVG ba nến quanh `max(0,25 ATR, 2 tick)`. Pin bar râu 60%, vùng hai lần chạm. [mã: src/lib/quant-core/zones.ts:20–54,71–83] [mã: src/lib/price-action/params.ts:38–45] |
| AI Chart Vision | Tạo D/W/M đồng thuận và trái chiều, các cụm pivot lặp lại, tháng dở. Đối chiếu vùng và cấu trúc từng khung. [mã: M/chartVision/chartVision.js:16–20,106,126,182–196] |

Các ngưỡng trên dùng để thiết kế ca biên, không đại diện toàn bộ điều kiện đủ của detector. [suy luận]

**Chỉ tiêu:** phủ đủ 26 loại trong `TYPE_VI`, tối thiểu 20 chuỗi mỗi loại, thêm 30 chuỗi mỗi họ ngoài Pring, 100% đáp án hình học và trạng thái đã xác định trước phải khớp. Không chỉnh tham số bằng dữ liệu 2025+. [mã: P/patterns.js:15–24] [suy luận]

### 2c. Nhãn tay

| Hạng mục | Thiết kế [suy luận] |
|---|---|
| Mẫu | 360 cửa sổ lịch sử đến hết 2024, gồm 180 ca có mô hình, 120 ca gần giống và 60 ca ngẫu nhiên. Phân tầng D/W, sàn, thanh khoản, xu hướng và sự kiện quyền. |
| Mù | Hai người độc lập xem OHLCV đến ngày cắt, ẩn mã, thời gian tuyệt đối, tương lai, kết quả engine và lớp vẽ. Trộn thứ tự. |
| Nhãn | Họ, hướng, trạng thái, ngày neo, đường biên, ngày xác nhận, mức vô hiệu. Cho phép nhiều mô hình và nhãn không xác định. |
| Đồng thuận | Cohen’s κ theo từng họ dạng có/không, κ có trọng số cho trạng thái có thứ tự. Mục tiêu κ ≥0,75 tổng thể, ≥0,60 từng họ đủ mẫu. Báo khoảng tin cậy 95% và tỷ lệ đồng thuận thô. |
| Hình học | Mục tiêu trung vị sai lệch neo ≤1 thanh và ≤0,25 ATR. Báo phân vị 90. Người thứ ba phân xử sau khi khóa hai bộ nhãn. |
| Giới hạn | Họ hiếm dưới 20 ca dương chỉ báo mô tả. Không lấy nhãn tay làm căn cứ sửa công thức engine đã khóa. |

Nhãn tay đánh giá mức phù hợp với cách đọc biểu đồ. Phép thử khớp engine đánh giá tính trung thực của bản mô phỏng. Hai kết quả được báo riêng. [suy luận]

### 2d. Khớp engine gốc, Bộ lọc và chart

| Tình huống | Quy tắc |
|---|---|
| Cửa sổ đầu vào | So mã, ngày đầu/cuối, số thanh, OHLCV từng thanh, cơ sở giá, quyền, phiên bản engine và dữ liệu phụ. Bất kỳ khác biệt nào đều bỏ nhãn “Khớp Bộ lọc”. [suy luận] |
| 320 so với 750 thanh | `patternDetail` phân tích trước rồi mới cắt 320 thanh để trả về. Không dùng 320 thanh đó làm đầu vào nhận diện lại. [mã: S/patternScan.js:118–128] |
| Zigzag | So chạy trên 749, 750 thanh và chuỗi thêm một thanh đầu. Chấp nhận mô hình thay đổi nếu engine gốc cũng đổi. Không thêm lịch sử ngầm để ép khớp. [mã: P/core.js:36–42] [suy luận] |
| Tuần dở | Scanner vẫn quét tuần dở. Insight tuần loại tuần dở. Giữ hai lựa chọn nguyên bản, ghi rõ “W tạm” và “W đã đóng”. [mã: S/patternScan.js:28–40] [mã: P/insightTask.js:39–43] |
| Thứ Sáu/thứ Hai | Giữ ngày phiên cuối làm thời điểm biết. Chỉ đổi sang thứ Hai khi vẽ W, bao gồm xác nhận, kết cục, mục tiêu và đường cong. Thử tuần nghỉ thứ Sáu và tuần nghỉ thứ Hai. [mã: S/patternScan.js:21–29] [mã: C/pringInsightDetail.ts:25–37] [suy luận] |
| Điều kiện Bộ lọc | Tách “có hình học” khỏi “được Bộ lọc chọn”. Bộ lọc còn xét 260 phiên, ngày chung và thanh khoản. [mã: S/technicalFilters.js:28,131,153–157] |
| Lịch sử và top-N | Scanner mặc định ba kết quả, PRL-v1 gọi `maxOut: Infinity`. Cho phép xem thêm bằng lựa chọn riêng, giữ nguyên thứ hạng mặc định và ghi rõ phạm vi. [mã: P/index.js:57,95–102] [mã: P/events.js:49–53] [suy luận] |

**Nghiệm thu đối chiếu:** ít nhất 100 mã × 12 ngày cắt × D/W. Trên đầu vào đồng nhất, loại, hướng, trạng thái, thứ tự, ngày và giá sau quy tắc làm tròn gốc phải khớp 100%. Kiểm tọa độ hiển thị sai số ≤1 pixel tại ba mức zoom. [suy luận]

## 3. Bộ nhớ và CPU Gateway

### 3.1. Căn cứ

| Hiện trạng | Hệ quả |
|---|---|
| `TtlCache` mặc định 5.000 mục, đồng gom yêu cầu đang chạy theo khóa. [mã: M/util.js:42–46,61–78] [mã: M/marketDataService.js:47] | Không dùng chung giới hạn số mục này làm ngân sách bộ nhớ hình học. [suy luận] |
| Cache Insight 10 phút, TA 60 giây. [mã: backend/src/routes/market.js:440–442,1137–1138] | Có thể lấy hai phiên bản dữ liệu khác nhau. [suy luận] |
| Screener dùng bộ nhớ chung từ 50 mã, tối thiểu 1.826 ngày. Truy vấn ít mã đi nhánh riêng. [mã: S/screenerSeries.js:23–24,133–144,155–158] | Không gọi nạp universe trong đường xử lý chart. [suy luận] |
| `cpuPool` có một worker, mặc định tắt, timeout 60 giây, lỗi hoặc quá hạn có thể chuyển về chạy trực tiếp. [mã: M/cpuPool.js:3,9–10,25,59–77] | Cần nhánh từ chối có kiểm soát cho tác vụ mới. [suy luận] |
| Insight quét tối đa 81 mốc D và 31 mốc W. Test hiện có đặt mục tiêu dưới 20 ms mỗi lần quét trên chuỗi 750 thanh. [mã: P/insight.js:25,56–61] [mã: P/insightTask.js:47] [mã: backend/test/pringPatterns.test.js:140–146] | Không dựng lại toàn bộ chuỗi sự kiện khi người dùng chỉ chọn một hình. [suy luận] |

### 3.2. Ngân sách đề xuất

| Khoản | Ước lượng / trần [suy luận] |
|---|---|
| Nến | 750 × 6 số Float64 ≈35 KiB dữ liệu số. Dự trù 0,15–0,4 MiB mỗi bản đối tượng gồm ngày và trường phụ. |
| Hình học | Ước 2–6 KiB/hình JSON, căn cứ các điểm, biên, ba mục tiêu và hệ số đường cong. Tối đa 12 hình Insight D/W ≈24–72 KiB. [mã: P/insightShape.js:7–17] [mã: P/insightGeometry.js:11] |
| Cache mới | Tối đa 48 mục, đồng thời ≤4 MiB JSON mã hóa, TTL 60 giây. Loại theo LRU. Không lưu chuỗi nến lần hai. |
| Tác vụ | Một tác vụ nặng đang chạy, tối đa hai yêu cầu chờ, gộp khóa giống nhau. Tối đa 750 nến D mỗi yêu cầu theo cấu hình chart hiện tại. |
| Phản hồi | ≤128 KiB/lần chưa nén. Quá giới hạn thì phân trang theo mô hình, không cắt mất điểm neo của một hình. |
| CPU | Quét Pring hiện tại D/W ước dưới 40 ms theo ngân sách test cũ. Quét lịch sử đầy đủ có thể tới khoảng 2,24 giây theo phép nhân 112 × 20 ms, chưa gồm phần khác. Đây không phải số đo Railway. |
| Bộ nhớ tăng thêm | Mục tiêu RSS tăng ≤35 MiB khi tải ổn định, ≤55 MiB lúc đỉnh. Worker dùng chung, không mở một worker cho mỗi engine. |

Mốc heap khoảng 688 MB và RSS 300–380 MB lấy từ bối cảnh giao việc, chưa đo lại trên Gateway. [chưa mở]

**Trần vận hành:** khi RSS ≥450 MiB hoặc heap sử dụng ≥75% giới hạn thực, ngừng nhận tác vụ hình học mới và trả kết quả cache còn hợp lệ hoặc `503`. Từ chối nếu worker chưa bật hoặc đang bận tác vụ quan trọng. Thời hạn 1.500 ms cho quét tức thời, không chạy bù trên luồng chính. Không tự ý chấm dứt worker đang phục vụ tác vụ khác. [suy luận]

**Đo:** ghi `process.memoryUsage()`, thống kê heap V8, `Buffer.byteLength`, độ trễ vòng lặp sự kiện, thời gian tính từng engine, độ dài hàng chờ và cache hit. Chạy tải lạnh/ấm 30 phút với 1/5/20 người dùng, đổi 100 mã, kiểm sau thời điểm quét cuối ngày. Mục tiêu p95 quét tức thời <300 ms khi dữ liệu đã ấm, độ trễ vòng lặp p99 <50 ms, không restart và không tăng RSS kéo dài. [suy luận]

## 4. Cách vẽ trên chart

| Lớp | Tái sử dụng |
|---|---|
| Scanner đầy đủ | `patternFullSceneItems` giữ điểm, biên, đường cong, đỉnh tam giác, mục tiêu và xác nhận. [mã: C/patternFullScene.ts:14–25,32–57] |
| Pring Insight | `insightDetailSceneItems`, `insightToChartWeekly`, `layoutLevelLabels` giữ chi tiết, cắt mép trái và trạng thái. [mã: C/pringInsightDetail.ts:26–37,46–76,131–162] |
| CAN SLIM, IHS, Base, SEPA | Gọi lại `cupHandleSceneItems`, `ihsSceneItems`, `patternSketchGeometry`, `sepaGeometry` bằng chính dữ liệu engine tương ứng. [mã: TV:960–982] |
| Elliott, Wyckoff, MTF, PA, SMC | Giữ bộ vẽ riêng và đầu vào đã kiểm tra đồng nhất. [mã: TV:869–876,1023,1035–1046] [mã: C/buildScene.ts:334–338] |

**Bố trí đề xuất:** [suy luận]

| Thứ tự | Nội dung |
|---|---|
| 1 | Vùng nền W/M, vùng cung cầu và OB, độ mờ thấp. |
| 2 | Biên các mô hình ghim phụ, nét mảnh, chỉ hiện tên khi rê chuột. |
| 3 | Hình tiêu điểm, điểm neo, đường cong, phá vỡ và vô hiệu. |
| 4 | Điểm xác nhận, diễn biến đã biết và nhãn giá. |
| 5 | Hình người dùng, lựa chọn và thao tác hiện hành. |

- Mặc định một mô hình chính, tối đa ba mô hình phụ ghim đồng thời. Danh sách vẫn cho xem toàn bộ kết quả, chuyển tiêu điểm không chạy lại detector. [suy luận]
- Chỉ ẩn bản vẽ trùng cùng engine, cùng định danh và cùng phiên bản chuỗi khi thật sự có hình. Hai engine nhận diện cùng một đoạn giá vẫn có thể chồng lên nhau để đối chiếu. [suy luận] [mã: TV:1015–1019]
- Đường đang hình thành nét đứt, đã xác nhận nét liền, thất bại giảm độ đậm. Phần kéo dài tương lai ghi “kịch bản”, không ghi như sự kiện đã xảy ra. [suy luận]
- `placeLabels` hiện có ngân sách mặc định 12 nhãn. Renderer đã đo chiều rộng chữ thật, nhưng một số nhãn điểm được vẽ trực tiếp bằng `fillText`. [mã: C/scene.ts:82–92] [mã: C/OverlayPrimitive.ts:55–60,350–373]
- Bổ sung bố trí ở tọa độ pixel sau chuyển đổi giá và thời gian. Đánh dấu vùng thân/râu nến đã chiếm, thử tám vị trí quanh neo, dùng đường dẫn nếu dịch nhãn, chuyển nhãn không đặt được sang bảng bên. Đưa cả `nodeLabels` của lớp mới vào cùng phép tránh va chạm. [suy luận]
- Giữ hình học thực, không dịch đường giá để tránh chữ. Mục tiêu 0 nhãn đè nhau, 0 nhãn che thân nến trong bộ ảnh kiểm thử 360/768/1440 px. [suy luận]

## 5. Luật Việt Nam

| Quy tắc | Mã có thể dùng lại | Áp dụng |
|---|---|---|
| HOSE ±7%, HNX ±10%, UPCoM ±15% | `normalizeVenue`, `venueLimitPct`. [mã: src/lib/price-action/market.ts:18–27] | Hiển thị biên phiên theo giá tham chiếu danh nghĩa. Không ép mục tiêu nhiều phiên vào biên một ngày. [suy luận] |
| Phiên đầu niêm yết | Chưa xác minh hàm chuyên biệt. [chưa mở] | Bổ sung bảng quy tắc hiệu lực theo ngày và dữ liệu trần/sàn chính thức. Thiếu thông tin thì ghi chưa xác định, không dùng biên thông thường. [suy luận] |
| Bước giá | `venueTickSize` dùng HOSE dưới 10.000 là 10 đồng, dưới 50.000 là 50 đồng, còn lại 100 đồng. HNX/UPCoM 100 đồng. [mã: src/lib/price-action/market.ts:26] | Giữ giá engine gốc và hiển thị thêm giá hợp lệ gần nhất. Kiểm riêng các mốc 9.990/10.000/49.950/50.000. [suy luận] |
| Sai khác bước giá engine | Cốc CAN SLIM v2 tính pivot bằng `hoseTick`. [mã: S/cupHandleV2.js:254,269] | Với mã ngoài HOSE, chú thích mức gốc và mức theo sàn. Không âm thầm sửa pivot đã dùng để phân loại. [suy luận] |
| T+2, trước 29/08/2022 T+3 | Backtest VN dùng `settleBars: 2`, Cổng 1 dùng giả định ba phiên. [mã: S/vnBacktest.js:3,12,31] [mã: src/lib/quant-core/cong0/gate1/execution.ts:7] | Thêm `settlementOnDate` theo ngày giao dịch và lịch phiên, ghi rõ chiều T+2. Chỉ dùng cho chú thích khả năng thực hiện. Không đổi backtest gốc. [suy luận] |
| Lô chẵn 100 | Đã có phép làm tròn xuống theo lô. [mã: src/lib/tradeLevels.ts:49–54] | Chỉ áp dụng khi minh họa số lượng. Bản đồ mặc định không tính quy mô lệnh. [suy luận] |
| HNX → HOSE 28/12/2026 | `EXCHANGE_TRANSITIONS`, `historicalExchange`, `loadMovedSymbols`, `toCong0Bars`. [mã: M/exchangeOf.js:10–11,40–42] [mã: M/cong0/cong0Service.js:54–56,68–72] | Tra đúng mã trong danh sách chuyển sàn và ngày từng thanh. Thử 23/12, 24–25/12, 28/12 và mã HNX không chuyển. [suy luận] |
| Quyền và giá điều chỉnh | `nominalizeBars`, `adjustOhlcSeries`, `repairUnexplainedGaps`. [mã: M/adjusted/taSeries.js:17,75–86] [mã: M/adjusted/corporateActions.js:38–46,155–173] | Hình học dùng cùng cơ sở giá với chart. Bước giá và biên lịch sử dùng giá danh nghĩa. Cảnh báo vùng sửa gap, thiếu quyền hoặc hệ số không khôi phục được. [suy luận] |
| Chỉ số | `isIndexTicker` và `INDEX_POINTS`. [mã: src/lib/price-action/market.ts:12–13,55–57] [mã: src/hooks/useTaSeries.ts:11] | Không áp bước giá, lô và thanh toán cổ phiếu lên chỉ số. [suy luận] |

Đề xuất đặt các hàm hiển thị mới tại `src/lib/price-action/venueHistory.ts`. Không lấy ngưỡng khóa trần 6,5% của backtest làm giá trần chính thức. [suy luận] [mã: S/vnBacktest.js:11,15–16]

## 6. Phủ engine

| Giai đoạn | Engine | Mức phủ và giới hạn |
|---|---|---|
| 1 | Pattern Scanner v2/Pring D/W | Đủ 26 loại hình và lớp mẫu nến. Giữ riêng kết quả Scanner hiện tại, hình lịch sử Insight và lựa chọn mở rộng. [mã: P/patterns.js:15–24,360–365] [mã: P/index.js:13–14,57] [suy luận] |
| 1 | CAN SLIM cốc v2, IHS, Base Breakout | Ưu tiên hình gốc có điểm neo, cổ, nền, pivot và trạng thái. [mã: S/cupHandleV2.js:187–204] [mã: S/ihsV1.js:332,342] [mã: S/baseBreakoutV2.js:111] |
| 2 | SEPA | VCP, cốc, nền phẳng, 3-C, cờ cao và nền đầu tiên. Xuất thêm chi tiết nguyên bản nếu dữ liệu rút gọn không đủ dựng hình. [mã: S/sepa/index.js:18–20] [mã: S/sepaScan.js:19,37] [suy luận] |
| 2 | Hợp lưu v2 | Vùng, mức và cấu trúc Wyckoff. Giữ OB và Wyckoff Pro là lớp mô tả độc lập. [mã: S/convergenceV2.js:48–63] |
| 2 | Wyckoff Pro, Elliott, SMC/OB, MTF v3, Price Action | Giữ bộ phân tích và bộ vẽ riêng, kiểm lại nguồn nến trước khi ghép. SMC phải lấy danh sách đầy đủ trước khi giới hạn hiển thị. [mã: TV:356–357,869–876,1023,1035–1046] [mã: src/lib/ta-command-center/AnalysisController.ts:29,101–108] [suy luận] |
| 3 | Cổng 0, Chu kỳ 3D | Vẽ pha, vùng, mốc thời gian và quỹ đạo khi đủ lịch sử. Giữ dữ liệu trường phái và lịch sử lệch riêng. [mã: M/cong0/cong0Service.js:143–146] [mã: M/cycle3d/cycle3dService.js:102–109,117–132] |
| 3 | AI Chart Vision | Dùng cấu trúc, pivot và vùng D/W/M. Mô hình Pring dùng lại lớp Pring, tránh đếm hai lần. [mã: M/chartVision/chartVision.js:11–20,195–196,264–267] [suy luận] |

### Không thể cam kết tái hiện đầy đủ chỉ từ nến chart

| Phần thiếu | Nguyên nhân và xử lý |
|---|---|
| Xếp hạng CAN SLIM, SEPA và tư cách vào Bộ lọc | Cần BCTC, RS toàn universe, ngành, VN-Index và điều kiện thanh khoản. Chỉ vẽ cấu trúc khi thiếu dữ liệu phụ. [mã: S/technicalFilters.js:131–157] [mã: S/sepaScan.js:68–79] [suy luận] |
| Chu kỳ 3D lịch sử đầy đủ | Có phụ thuộc `lechHistory`, trường phái và dữ liệu bổ sung. Thiếu phiên bản đúng ngày thì bỏ phần tương ứng. [mã: M/cycle3d/cycle3dService.js:102–109,127] [suy luận] |
| Wyckoff Pro W dài hạn | Chart hiện có thể lấy riêng đến 750 nến W, trong khi 750 nến D chỉ tạo khoảng 150 tuần. Không gắn nhãn khớp nếu đầu vào khác. [mã: TV:870–875] [mã: src/hooks/useTaSeries.ts:44–45] [suy luận] |
| OBP-r1, PRL-v1 | Chỉ đọc kết quả hợp lệ. Giữ nguyên `quantCore.mjs`, công thức xác suất, sổ ghi một lần và chuỗi băm. [mã: P/obContext.js:1–6] [mã: P/ledger2.js:1–3,20–29] [suy luận] |
| Mô hình thiếu điểm neo gốc | Không nội suy đỉnh, đáy hoặc đường cong không có bằng chứng. Hiện phần xác định được kèm “Thiếu hình học”. [suy luận] |

## 7. Chia PR nhỏ sau cờ

Toàn bộ ngày công và tiêu chí dưới đây là dự toán, chưa thực hiện. [suy luận]

| PR | Nội dung | Nghiệm thu đo được | Ngày công |
|---|---|---|---:|
| 1 | Cờ, `ChartWindow`, dấu chuỗi, kiểm thử đối chiếu | Cờ tắt không thêm request, DOM và scene cũ không đổi | 2 |
| 2 | Sổ đăng ký, lựa chọn và ghép lớp | Hai engine mẫu độc lập, 100 lần đổi mã không nhận phản hồi cũ | 2 |
| 3 | Gateway một mã, giới hạn cache và CPU | 409 khi lệch chuỗi, không chạy bù trực tiếp, hàng chờ ≤2 | 3 |
| 4 | Pring Scanner D/W và Insight nguyên bản | Đủ 26 loại, khớp tiền tố và tuần dở | 3 |
| 5 | CAN SLIM, IHS, Base | Đúng toàn bộ neo, cổ, nền, pivot trong bộ ca chuẩn | 3 |
| 6 | SEPA, Hợp lưu | Phủ sáu họ SEPA, vùng Hợp lưu và tình huống thiếu dữ liệu phụ | 3 |
| 7 | Wyckoff Pro, SMC/OB, Price Action | Đúng vùng, ngày xác nhận, trạng thái và giới hạn lớp | 3 |
| 8 | Elliott, MTF v3 | Đúng phiên bản sóng, khung, phát lại và mức cấu trúc | 2,5 |
| 9 | Cổng 0, Chu kỳ 3D, AI Chart Vision | Khớp dữ liệu khả dụng, không dựng giả phần thiếu | 3 |
| 10 | Luật VN, nhiều lớp, tránh nến | Đạt ca biên sàn, quyền, thanh toán, ba kích thước màn hình | 3 |
| 11 | Kiểm thử tổng hợp, tải, phát hành thử | 2.400 cửa sổ đối chiếu, đạt ngân sách RSS/CPU, tắt cờ phục hồi | 3 |
| | **Tổng kỹ thuật** | | **30,5** |

**Nhãn tay:** thêm khoảng 6–9 ngày công cho hai người đánh giá và phân xử, giả định 4–5 phút mỗi lượt trên 360 cửa sổ. **Tổng khoảng 36,5–39,5 ngày công**, bất định kỹ thuật khoảng ±30%, chủ yếu ở dữ liệu phụ, lịch sử điều chỉnh và hình học các engine chưa xuất đầy đủ. [suy luận]

Có thể triển khai thử sau PR4 với khoảng **10 ngày công**, trước khi đầu tư toàn bộ phạm vi. [suy luận]

## 8. Rủi ro lớn nhất và cách dừng sớm

| Rủi ro | Ngưỡng dừng đề xuất [suy luận] |
|---|---|
| **Chart và Bộ lọc thực tế không thể tái tạo cùng đầu vào** | Sau PR1–3, thử 50 mã × 10 ngày. Nếu hơn 5% cửa sổ không xác định được nguyên nhân lệch, dừng mở rộng engine, xử lý nguồn dữ liệu trước. |
| Nhìn trước do quyền, tuần hoặc dữ liệu phụ | Một ca xác nhận sớm, chạm mục tiêu sớm hay dùng dữ liệu tương lai cũng chặn phát hành lớp liên quan. |
| Mô phỏng khác engine gốc | Một sai khác chưa giải thích được trên đầu vào đồng nhất cũng chặn engine đó. Không sửa tham số để che sai lệch. |
| Gateway quá tải | RSS tăng >55 MiB lúc đỉnh, đạt 450 MiB, có restart hoặc tác vụ mới chạy bù trên luồng chính thì tắt `FEATURE_INSIGHT_NATIVE_REMOTE`. |
| Chart khó đọc | Nếu nhãn còn che thân nến hoặc thời gian tương tác p95 >100 ms trên bộ thử, tắt `FEATURE_INSIGHT_NATIVE_MULTI`, giữ một hình tiêu điểm. |
| Người đọc thiếu đồng thuận | κ <0,60 ở họ đủ mẫu thì giữ nhãn mô tả và báo rõ độ bất định. Không nâng thành tín hiệu. |

**Khuyến nghị quyết định:** duyệt thử PR1–4. Điều kiện đi tiếp là chứng minh một hình Pring có thể được nhận diện, phát lại và đặt đúng lên cùng chuỗi chart, đồng thời giải thích được mọi khác biệt với Bộ lọc. Đây là phép thử trực tiếp cho tính khả thi của hướng G3 trước khi nhân rộng sang các engine còn lại. [suy luận]

**Phạm vi rà soát:** chỉ đọc mã, không sửa tệp, không chạy test hay đo Gateway. Các con số hiệu năng, chi phí và ngưỡng nghiệm thu là dự toán. Quy tắc phiên đầu niêm yết và hàm chuyển T+3/T+2 theo ngày chưa được xác minh đầy đủ trong repo. [suy luận] [chưa mở]
