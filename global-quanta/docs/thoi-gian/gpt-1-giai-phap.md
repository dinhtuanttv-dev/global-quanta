<!-- T-075 · GPT (Codex CLI) · 2026-12-19 23:38 UTC -->

# T-075 · Trung tâm Thời gian — giải pháp và chứng minh

**Mốc khảo sát:** `main e9869a22` · 20/12/2026 · Chỉ đọc.

**Đề xuất:** Thay Backtest bằng một trung tâm trả lời ba câu hỏi về chính cổ phiếu đang xem: **Đang ở đâu trong thời gian? Đã kéo dài bao lâu? Sắp có những mốc nào cần chú ý?**

Giá trị chính là đo thời lượng, nhận biết giai đoạn, đặt hiện tại vào lịch sử của mã và tập trung các mốc sự kiện. Chưa có đủ bằng chứng để xây dựng công cụ dự báo ngày đảo chiều.

| Kết luận quan trọng | Căn cứ |
|---|---|
| Có thể tận dụng phần lớn engine hiện hữu | [mã: src/lib/quant-core/mtf3/structure.ts:15–33,180–206] [mã: src/lib/quant-core/cycle3d/analyze.ts:56–95] |
| Chu kỳ D và W đều khả thi với mã đủ ba năm lịch sử | [mã: src/lib/quant-core/cycle3d/core/config.ts:34–36] [mã: src/lib/quant-core/cycle3d/schools/timeCycleCore.ts:78–81] |
| Stage MTF v3 khung W/M có thể thiếu lịch sử dù chart đủ 750 nến | [mã: src/lib/quant-core/mtf3/structure.ts:185–187] |
| Mùa vụ tháng và Cycle Fingerprint đã thất bại ngoài mẫu | [mã: backend/src/market/seasonality/SEAS-prereg-v2.md:49–50] [mã: backend/src/market/cycles/CF3-prereg.md:58–65] |
| Cycle3D chưa có kết quả kiểm định khóa được ghi nhận | [mã: src/lib/quant-core/validation/runs-c3d.json:1–5] |
| Không cần route tổng hợp mới cho phiên bản đầu | [suy luận] Dùng chuỗi chart, phép tính thuần và các API sẵn có, tải theo nhu cầu. |

**Quy ước đường dẫn trong báo cáo** — tương đối từ `global-quanta/`.

| Viết tắt | Thư mục |
|---|---|
| `TA/` | `src/components/MainTabs/TaVnIndex/` |
| `L/` | `src/lib/` |
| `Q/` | `src/lib/quant-core/` |
| `M/` | `backend/src/market/` |
| `H/` | `src/hooks/` |
| `BT/` | `backend/test/` |

`[mã: ...]` là dòng đã trực tiếp đọc, bao gồm tài liệu và test trong repo. `[suy luận]` là thiết kế, phép tính suy ra hoặc ước lượng. `[chưa mở]` là phần chưa đối chiếu trực tiếp.

---

## 1. Kiểm kê

### 1.1. Cấu trúc, chu kỳ và giai đoạn

**Thấy trong mã**

| Thành phần | Tệp:dòng | Đầu ra thời gian | Khung | Nơi chạy | Kiểm định | Dùng lại |
|---|---|---|---|---|---|---|
| Cycle3D v1.3 | [mã: Q/cycle3d/analyze.ts:56–95] | Trạng thái, đồng thuận, cảnh báo và thời điểm của năm trường phái | D/W/M tùy trường phái | Lõi TS dùng chung, Gateway | Chưa | Có |
| Weinstein | [mã: Q/phaseCore/weinstein.ts:12–20,27–51] | Stage S1–S4, tuổi giai đoạn, trạng thái chuẩn | D/W/M, riêng MA30 W | Lõi dùng chung | Mô tả | Có |
| Cổng 0 | [mã: M/cycle3d/cycle3dService.js:106–109] [mã: Q/cycle3d/core/config.ts:30–32] | Trạng thái trường phái và tham số tuổi giai đoạn | Theo Cycle3D | Gateway | Chưa xác nhận kết quả riêng | Dùng đầu ra sẵn có |
| Wyckoff trong Cycle3D | [mã: Q/cycle3d/analyze.ts:58,95] [mã: docs/cycle3d/README-v1.3.md:12] | Trạng thái trường phái | Tùy khung hỗ trợ | Lõi dùng chung | Chưa | Có |
| Time Cycle | [mã: Q/cycle3d/schools/timeCycleCore.ts:19–24,109–121] | Chu kỳ trội P, pha góc, sức mạnh, trạng thái, cửa sổ đáy nội bộ | D/W | Lõi dùng chung | P và pha mô tả. Cửa sổ là giả thuyết dự báo | Có, phải giữ cổng |
| Elliott trong Cycle3D | [mã: docs/cycle3d/README-v1.3.md:12] | Bối cảnh Elliott, không tham gia bỏ phiếu | Tùy khung hỗ trợ | Lõi dùng chung | Chưa | Có |
| Gateway Cycle3D | [mã: M/cycle3d/cycle3dService.js:68–76,100–114] | Chi tiết một mã, quỹ đạo, lịch sử trạng thái 104 tuần | Chủ yếu W | Gateway | Như Cycle3D | Có, tránh gọi nặng mặc định |
| Cycle Fingerprint CF2/CF3 | [mã: M/cycles/cycleService.js:49–61,78–84] [mã: M/cycles/library.js:11] | Các đoạn lịch sử tương tự, lợi suất vượt chuẩn và xác suất ở 10/20/40/60 phiên | D | Gateway | **KHÔNG ĐẠT** CF3 | Chỉ tham khảo lịch sử |
| MTF v3 | [mã: Q/mtf3/structure.ts:9–33,66–75,180–206] | Pivot, ngày xác nhận, xu hướng Dow, tuổi Stage | D/W/M | Trình duyệt và Gateway | H1–H6 **KHÔNG ĐẠT** | Rất phù hợp |
| Nền giá MTF | [mã: Q/mtf3/bases.ts:10–22,165–182] | Ngày đầu/cuối, số nến, số tuần, nhịp co, breakout | D/W | Lõi dùng chung | Mô tả | Có |
| Elliott Pro v4 | [mã: Q/elliott/v4/guidelines.ts:96,134,150–153] | Thời lượng sóng 2/4, tỷ lệ thời gian 3/1 và 5/1, Fibonacci | Theo cây sóng | Trình duyệt, dữ liệu Gateway | Chưa thấy kiểm định riêng tỷ lệ thời gian | Có điều kiện |
| Elliott cũ | [mã: Q/elliott/elliottGet.js:924–926,969–982] | `timeRatio`, xác suất khớp Fibonacci ngẫu nhiên | Theo chuỗi | Lõi phân tích | Giả thuyết | Tham khảo |
| Fibonacci Time Zones thủ công | [mã: TA/TVChartPanel.tsx:187,1286] [mã: L/ta-command-center/DrawingManager.ts:342–344] | Người dùng chọn điểm neo thời gian | Theo chart | Trình duyệt | Công cụ vẽ | Giữ nguyên |
| Wyckoff Pro | [mã: Q/wyckoffPro/engine.ts:31,53–54,192–196,235–237,442] | Pha A–E, mốc bắt đầu, hình thành và kết thúc cấu trúc | D/W | Trình duyệt | WY-r1 **KHÔNG ĐẠT** | Có, mô tả |
| Pring | [mã: M/strategies/pring/index.js:33–37] [mã: M/strategies/pring/mapItem.js:42–54] | Chiều rộng mẫu, ngày phá vỡ, xác nhận, thời điểm biết | D/W | Gateway | Tuổi mẫu là mô tả | Có |
| Smart Note | [mã: TA/SmartNotePanel.tsx:39–42,59] [mã: TA/smartnote/PringInsightBlock.tsx:62,110] | Pha, ngày tín hiệu gần nhất, số nến từ sự kiện, kỳ hạn | Theo chart | Trình duyệt | Mô tả | Dùng dữ liệu nền |

**Điểm phân biệt quan trọng**

- Cycle Fingerprint tìm hình thái lịch sử tương tự bằng khoảng cách chuỗi, gồm DTW. Đây là bài toán khác với ước lượng chu kỳ phổ. [mã: M/cycles/core.js:5,20,36]
- MTF3 dùng MA200. Weinstein W trong Cycle3D mặc định dùng MA30 tuần. Hai nhãn cần ghi rõ phương pháp. [mã: Q/cycle3d/core/config.ts:17–18,32–41]
- Smart Note là lớp trình bày. Không nên phân tích ngược câu chữ của Smart Note để lấy số liệu. [suy luận]
- Wyckoff Pro đã có ngày bắt đầu pha và ngày tạo cấu trúc khác nhau. Phân biệt hai ngày này là điều kiện chống nhìn trước. [mã: Q/wyckoffPro/engine.ts:235–237]

### 1.2. Mùa vụ, lịch sự kiện và phiên giao dịch

**Thấy trong mã**

| Thành phần | Tệp:dòng | Đầu ra thời gian | Khung | Nơi chạy | Kiểm định | Dùng lại |
|---|---|---|---|---|---|---|
| Mùa vụ tháng | [mã: M/seasonality/monthly.js:30–43,48,58] | Lợi suất từng tháng, MTD, thống kê, Wilson | D→M | Gateway | Mô tả | Có |
| Sức mạnh mùa vụ | [mã: M/seasonality/strength.js:24–44,61–74] | Phương sai giữa tháng, hoán vị, p, BH q | M | Gateway | SEAS-v2 **KHÔNG ĐẠT** | Chỉ mô tả |
| Phân tích mùa vụ | [mã: M/seasonality/analyze.js:17–43,66] [mã: M/seasonality/config.js:5–11] | Mẫu 5 năm, so VN-Index, ngành, 2.000 hoán vị | M | Gateway | **KHÔNG ĐẠT** | Không chạy lại toàn bộ mỗi lần mở |
| Bộ não Chu kỳ & Thời điểm | [mã: L/timing-brain/model.ts:13–24] [mã: L/timing-brain/lanes.ts:7–17,36–44] | Gom theo mã, ghép hai làn cổ tức và KQKD | Sự kiện | Trình duyệt | Phụ thuộc từng làn | Có |
| Chuẩn hóa đếm ngược | [mã: L/timing-brain/sessions.ts:1–10,23–28] | Sắp tới, đang trong cửa sổ, đã qua, số phiên | D | Trình duyệt | Logic hiển thị | Có |
| Mùa vụ KQKD | [mã: docs/COTUC_EARNINGS_SEASONALITY.md:8–9,26] [mã: H/useKqkd.ts:21–25] | E1–E4, quá khứ theo quý, kỳ tới, cỡ mẫu | Quý/D | Gateway và trình duyệt | Có cổng mẫu riêng, chưa chứng minh dự báo cho tab mới | Có điều kiện |
| Lịch KQKD LC-v1 | [mã: M/fundamentals/earningsCalendar.js:2–14] [mã: L/kqkd/types.ts:10–16] | Ngày thật, ngày ước tính, khoảng, độ trễ, số mẫu riêng | Ngày lịch | Gateway | Ước tính mô tả | Có |
| Phản ứng quanh KQKD | [mã: M/fundamentals/eventStudy.js:14,44–51,112] | Trước −10…−1, công bố 0…+2, sau +3…+60 phiên | D | Gateway | Mô tả | Có điều kiện |
| Lịch doanh nghiệp | [mã: H/useCorpEvents.ts:13–17] [mã: L/events/calendar.ts:3–13] | Công bố, GDKHQ, ĐKCC, thanh toán, họp, thay đổi, độ tin cậy | Ngày lịch/D | Gateway và trình duyệt | Sự kiện thực tế | Rất phù hợp |
| Thói quen cổ tức | [mã: L/events/calendar.ts:95–109] | Chuỗi năm trả, tháng thường trả, độ trễ | Năm/M | Trình duyệt | Mô tả | Có |
| Giá quanh GDKHQ | [mã: backend/src/routes/corpEvents.js:45–49] [mã: H/useCorpEvents.ts:37] | Mức giảm, số phiên lấp khoảng, tỷ lệ trong 20 phiên | D | Gateway | EX-r1 **KHÔNG ĐẠT** | Mô tả |
| Lịch phiên VN | [mã: M/calendar.js:38–50,58–64] | Ngày có phiên, nghỉ lễ, phát hiện nến ma | D | Gateway | Quy tắc kỹ thuật | Có |
| Lịch VN phía máy | [mã: L/cotuc/vn-trading-calendar.ts:204–234] | Ngày nghỉ từ Gateway, quy tắc dự phòng | D | Trình duyệt | Có test lịch | Có |
| Đồng hồ phiên | [mã: M/flowDefs.js:5–13,29–47,76–88] | ATO, LO, nghỉ trưa, ATC, PLO theo sàn | Phút | Gateway | Quy tắc, còn giả định ranh giới | Có |
| Đóng nến và quy tắc giá | [mã: L/price-action/market.ts:3–4,31–41] | Giờ VN, đóng D từ 15:15, biên độ và bước giá | D | Trình duyệt | Quy tắc kỹ thuật | Có |
| Sổ phiên T-065 | [mã: M/research/sessionLedger.js:14] [mã: M/flowPressureService.js:140–152] | Sổ đối soát và dữ liệu khung của các phiên | Phút/D | Gateway | Đối soát dữ liệu | Có theo cờ |
| Hồ sơ dòng tiền trong phiên | [mã: M/flowBuckets.js:4–15] [mã: M/flowPressureService.js:17–20,107–110,133] | 18 ô, p10/p50/p90 KL, 20 phiên trước cùng sàn | Trong phiên | Gateway và trình duyệt | Mô tả | Rất phù hợp |

### 1.3. Sổ bằng chứng cần giữ nguyên khi đưa sang tab mới

| Thành phần | Kết quả thực tế đã đọc | Hệ quả |
|---|---|---|
| Cycle Fingerprint CF3 | OOS 53 ngày, 220 mã, 9.891 dự báo. IC +0,0004, KTC [−0,023, +0,028]. IC trừ placebo −0,014. Chênh nhóm sau phí −0,38%. [mã: M/cycles/CF3-prereg.md:58–65] | **KHÔNG ĐẠT** |
| SEAS-v1 | Kết quả đã thu hồi do lỗi đặc tả co rút đảo hạng. [mã: M/seasonality/SEAS-prereg.md:55–59] | Không dùng làm bằng chứng |
| SEAS-v2 | H1 mã IC +0,013, chênh −0,13%. H2 ngành IC +0,040, chênh −0,81%. Cả hai không đạt. [mã: M/seasonality/SEAS-prereg-v2.md:46–50] | Chỉ bối cảnh lịch sử |
| MTF3 | H1–H6 đều `KHONG_DAT`, 546 mã. [mã: Q/validation/registry.ts:69–75] | Stage và tuổi có ích để mô tả |
| Wyckoff Pro | WY-r1 không đạt cả (a) và (b). [mã: TA/wyckoff/WyckoffProLine.tsx:1] | Thử nghiệm, mô tả |
| Cycle3D | Sổ `runs` rỗng. [mã: Q/validation/runs-c3d.json:1–5] | **Chưa kiểm định**, chưa thể kết luận thất bại |
| H-ENS-3 | Chỉ khi đạt trên tập khóa mới được hiện cửa sổ W. [mã: Q/cycle3d/schools/timeCycle.ts:24–31] | Ẩn cửa sổ dự báo |
| Timing Brain | W1–W5 gần ngẫu nhiên theo rà soát, TO thăm dò, EX-r1 không đạt, S8 thăm dò. [mã: docs/elite-cycle-timing-brain/06_KIEM_DINH.md:7–14] | Không kế thừa nhãn mua vào tab mới |
| Kế hoạch mùa vụ Elite10 | Kế hoạch có cơ chế hạ cấp khi thất bại. [mã: docs/elite10-seasonal-timing/SEASONAL_TIMING_V2_PLAN.md:70–75] Tài liệu sau xác nhận chỉ còn bối cảnh. [mã: docs/elite-cycle-timing-brain/00_README.md:33] | Không khôi phục tín hiệu cũ |

**Kết luận kiểm kê:** Chưa có căn cứ cho một điểm tổng hợp dự báo thời điểm mua/bán. Có đủ thành phần để xây dựng trung tâm thống kê thời gian có ích.

---

## 2. Kiến trúc

### 2.1. Một phương án duy nhất

[suy luận] Đặt sau `FEATURE_TIME_CENTER`, công bố qua `/api/market/features`, dùng quy tắc chỉ bật khi nhận `true` như cơ chế hiện tại. [mã: H/useMarketFeatures.ts:1,23–32]

Thứ tự dock khi bật:

**Cấu trúc MTF · Elliott Pro · SMC·VSA·Wyckoff · Dòng tiền · Price Action · Thời gian · Nhật ký tín hiệu**

Bên trong Thời gian dùng một trang cuộn, đầu trang cố định phần tóm tắt, các khối mở rộng theo nhu cầu. Không tạo thêm bảy tab con.

### 2.2. Bố cục đề xuất

[suy luận] Minh họa dưới đây sử dụng biến mẫu, không phải dữ liệu thật.

> **THỜI GIAN · {MÃ} · Đến phiên {asOf}**  
> {Stage D} được {N} phiên · Nhịp hiện tại {K} phiên · {Sự kiện gần nhất} còn {M} phiên  
> **Mô tả, chưa kiểm định** · Lịch sử {nD} phiên · {nW} tuần đóng · {nM} tháng đóng

| Khu vực | Nội dung mặc định |
|---|---|
| Hàng đầu | Tuổi xu hướng · Tuổi nhịp · Tuổi nền · Mốc gần nhất |
| Hàng hai | Dòng thời gian D/W/M, các nhịp và giai đoạn |
| Hàng ba | Chu kỳ trội và độ ổn định |
| Hàng bốn | Mùa vụ và lịch doanh nghiệp |
| Hàng năm | Đồng hồ phiên và hồ sơ dòng tiền |
| Cuối trang | Các mốc trùng nhau, nguồn, giới hạn dữ liệu |

Mỗi số liệu có tooltip ghi phương pháp, ngày đầu/cuối, số mẫu, đơn vị, cơ sở giá, tình trạng kiểm định.

### 2.3. Chi tiết từng khối

[suy luận] Kích thước đầu ra dưới đây là ngân sách thiết kế cho dữ liệu hiển thị đã rút gọn.

| Khối | Câu hỏi | Đầu vào và hàm dùng lại | Phải viết mới | Đầu ra | Vẽ lên chart |
|---|---|---|---|---|---|
| **A. Tóm tắt** | Hiện tại có điều gì đáng chú ý? | Kết quả B–H, cách trình bày ngắn của [mã: TA/SmartNotePanel.tsx:39–42,59] | Hàm thuần tạo câu theo mức ưu tiên và độ phủ | 1 câu, 4 số, ≤1 KB | Không vẽ mặc định |
| **B. Cấu trúc thời gian** | Nhịp này dài hay ngắn so với chính mã? | `swings3`, `dowSeries3`, `baseAt` [mã: Q/mtf3/structure.ts:15–33,66–75] [mã: Q/mtf3/bases.ts:87–102] | Danh sách nhịp hoàn tất, phân vị, thời lượng, tỷ lệ và kiểm duyệt mẫu | 8 nhịp gần nhất, 3 phân bố, ≤6 KB | `band` nhịp, `vline` ngày xác nhận |
| **C. Giai đoạn** | Đang ở Stage/pha/sóng nào? Bao lâu rồi? | `stageSeries`, `stagesMa30`, `wyckoffPro`, Elliott, Pring [mã: Q/phaseCore/weinstein.ts:13–20,30–51] [mã: Q/wyckoffPro/engine.ts:442] [mã: M/strategies/pring/index.js:33–37] | Chuẩn hóa tuổi và phân biệt ngày hình thành với ngày biết | Ma trận D/W/M, tối đa 12 hàng, ≤5 KB | Dải lịch sử từng phương pháp, chỉ bật một lớp |
| **D. Chu kỳ** | Mã đang dao động theo chu kỳ nào? Có ổn định không? | `timeCycleLast` và `CYCLE3D_CONFIG` [mã: Q/cycle3d/schools/timeCycleCore.ts:163–171] [mã: Q/cycle3d/core/config.ts:32–36,118] | Độ ổn định P trên các tiền tố, phân tán, bộ lọc hiển thị | D/W, P, pha, sức mạnh, độ ổn định, ≤3 KB | Dải chu kỳ lịch sử. Cửa sổ tương lai chỉ khi đủ bằng chứng |
| **E. Mùa vụ** | Mã từng vận động ra sao theo tháng, tuần, thứ và sự kiện? | `monthlyReturns`, `describe`, dữ liệu lịch sử cổ tức và KQKD [mã: M/seasonality/monthly.js:30–43,58] [mã: H/useKqkd.ts:21–25] | Phân nhóm thứ, tuần trong tháng, tuần trong năm, bảng cỡ mẫu | 12 tháng, 5 thứ, 5 nhóm tuần, tối đa 53 tuần năm, ≤10 KB | Heatmap trong dock, chọn ô mới tô các khoảng lịch sử |
| **F. Lịch** | Mốc nào sắp tới? Còn bao nhiêu phiên? | `useCorpEventsTicker`, `useKqkdCalendar`, `buildTimingBrain` [mã: H/useCorpEvents.ts:13–17] [mã: H/useKqkd.ts:13–18] [mã: L/timing-brain/model.ts:13–24] | Hợp nhất mốc, chống trùng, phân loại đã công bố/ước tính, đếm ngược | 5 mốc gần nhất, mở rộng tối đa 20, ≤6 KB | `vline` mốc đã có nến, timeline riêng cho tương lai |
| **G. Phiên giao dịch** | Đang ở phiên nào? KL thời điểm này khác thường không? Khi nào hàng về? | `phaseOf`, `usePressure`, `CycleChart` [mã: M/flowDefs.js:76–88] [mã: TA/flowCenter/PressureViews.tsx:13–15] [mã: TA/flowCenter/CycleChart.tsx:9] | Đồng hồ hiển thị và phép tính T+n theo ngày mua giả định | 18 ô, 1 đồng hồ, ngày T+n, ≤5 KB sau rút gọn | Biểu đồ nhỏ trong dock, dải phiên ở chart phút |
| **H. Hội tụ thời gian** | Có những mốc độc lập nào cùng gần nhau? | Khoảng từ B–G đã được phép xuất bản | Giao khoảng, loại nguồn trùng, hiển thị thành phần | Tối đa 3 khoảng, ≤2 KB | `band` lịch sử, tương lai theo giới hạn bằng chứng |

### 2.4. Công thức mô tả mới

[suy luận] Đặt trong module mới `src/lib/time-center/`, không sửa engine khóa.

| Đại lượng | Quy tắc |
|---|---|
| Tuổi nhịp đang chạy | `t − pivotIndex`, tính theo số khoảng nến đã trôi qua |
| Thời gian đã biết nhịp | `t − confirmedIndex` |
| Thời lượng nhịp hoàn tất | `pivotIndex[i] − pivotIndex[i−1]`, chỉ nhận khi cả hai pivot đã xác nhận |
| Tuổi Stage | Giữ nguyên `stageAge` của engine. Hiển thị rõ đang ở nến thứ N |
| Tuổi Wyckoff | Tuổi từ mốc pha và tuổi kể từ khi hệ thống biết pha, nếu có đủ thời điểm xác nhận |
| Độ dài Pring | Giữ `width` của engine. Tuổi sau xác nhận tính riêng từ `confirmedAt` |
| Thời lượng nền | Dùng số nến gốc. Số tuần lịch lấy theo khóa tuần thật |
| Tỷ lệ thời gian | `duration(current) / duration(previous)`, mẫu số phải dương |
| Phân vị tuổi | `100 × (số mẫu nhỏ hơn + 0,5 × số mẫu bằng) / n` |
| Độ ổn định chu kỳ | Trung vị P, khoảng P25–P75 và tỷ lệ các ước lượng nằm trong ±20% trung vị P |
| Đếm ngược | Số ngày có phiên trong `(ngày tham chiếu, ngày đích]` |
| Hội tụ | Giao khoảng thời gian của ít nhất hai họ nguồn độc lập |

**Quy tắc phân vị bắt buộc**

- So cùng mã, cùng khung, cùng phương pháp và cùng loại nhịp hoặc Stage.
- Chỉ dùng các giai đoạn hoàn tất trước thời điểm đánh giá.
- Loại giai đoạn đầu bị cắt lịch sử khỏi mẫu tham chiếu.
- Không cộng giai đoạn hiện tại chưa kết thúc vào phân bố thời lượng hoàn tất.
- `[suy luận]` Dưới 10 mẫu chỉ hiện số quan sát. Từ 10–19 mẫu hiện trung vị và khoảng. Từ 20 mẫu mới hiện phân vị, kèm `n`.
- Một giai đoạn đang dài hơn 90% lịch sử không đồng nghĩa có 90% khả năng sắp kết thúc.

### 2.5. Luồng dữ liệu và phân vai

**Thấy trong mã**

| Nguồn | Đặc điểm |
|---|---|
| `useTaSeries` | `range=5y`, giới hạn 750 nến, SWR dedupe 60 giây. Nhánh legacy chỉ 250 nến. [mã: H/useTaSeries.ts:44–45,65–82] |
| MTF3 chi tiết | Gateway xin 5 năm, giới hạn 1.300 nến. [mã: M/structure/structureService.js:65,107–115] |
| Elliott lịch sử dài | Cổ phiếu có nguồn VNDirect từ 2013, hỗ trợ D/W/M, dedupe 10 phút. [mã: H/useElliottHistory.ts:1–8,40–42] |
| Cycle3D | Mặc định 1.096 ngày lịch. Lớp cấu trúc có thể nạp 5 năm nhưng phần bỏ phiếu vẫn cắt về 1.096 ngày. [mã: M/cycle3d/cycle3dService.js:19–21,92–100] |
| Bộ đệm Cycle3D | 30 mã, 10 phút, dùng chung yêu cầu đang chạy. [mã: M/cycle3d/cycle3dService.js:68–77] |
| `onceSeries` | Một Promise mỗi yêu cầu, tránh nạp lặp, không giữ chuỗi giữa các yêu cầu. [mã: M/strategies/onceSeries.js:1–15] |
| Chi phí nạp | Ghi chú đo `prepare` 1,1–1,4 giây/lần. [mã: M/strategies/onceSeries.js:1–3] |
| `cpuPool` | Một worker tạo lười, rảnh 10 phút tự tắt, hạn 60 giây. Tắt cờ hoặc lỗi có thể chạy lại trên luồng chính. [mã: M/cpuPool.js:1–12,58–77] |

**Thiết kế đề xuất [suy luận]**

| Tầng | Trách nhiệm |
|---|---|
| `TVChartPanel` | Truyền `ticker`, chuỗi D gốc, thời điểm replay, thông tin sàn, `priceBasis`, dữ liệu engine đang có |
| `TimeCenterPanel` | Chỉ kích hoạt khi tab hiển thị. Tách từng khối, tải lười, trạng thái lỗi độc lập |
| `src/lib/time-center/` | `timeContext`, `durations`, `stageAge`, `cycleSummary`, `seasonalBuckets`, `eventTimeline`, `sessionClock`, `overlap`, `evidence` |
| Trình duyệt | Tính B–E từ chuỗi đã có. Tác vụ nặng đưa vào Web Worker phía trình duyệt sau khi benchmark |
| Gateway | Cung cấp lịch, sự kiện, hồ sơ phiên, tài liệu engine đã tính |
| Lớp biểu đồ | `timeCenterScene` trả về `SceneItem[]`, bật theo lựa chọn, xóa khi đổi mã hoặc tắt tab |

**Không tạo route `/api/market/time-center/:symbol` ở PR đầu.**

Các API có thể tận dụng:

| API | Cách dùng |
|---|---|
| `/api/market/structure3/:symbol` | Ưu tiên tài liệu MTF đang có [mã: backend/src/routes/market.js:744] |
| `/api/market/cycle3d/:symbol` | Chỉ dùng khi đã có cache hoặc người dùng mở chi tiết [mã: backend/src/routes/market.js:700] |
| `/api/market/cycles/:symbol` | Hoãn tích hợp [mã: backend/src/routes/market.js:777] |
| `/api/market/trading-calendar` | Lịch nghỉ theo khoảng [mã: backend/src/routes/market.js:1251–1253] |
| `/api/corp-events/ticker/:ticker` | Lịch một mã [mã: backend/src/routes/corpEvents.js:33] |
| `/api/corp-events/ex-study/:ticker` | Thống kê GDKHQ một mã [mã: backend/src/routes/corpEvents.js:49] |
| `/api/fundamentals/kqkd/calendar` | Tận dụng SWR đã có, tránh tự tải toàn thị trường nhiều lần [mã: H/useKqkd.ts:13–18] |
| `/api/fundamentals/kqkd/seasonality/:ticker` | Chỉ gọi khi mở chi tiết KQKD [mã: H/useKqkd.ts:21–25] |
| `/api/market/flow-pressure/:symbol` | Dùng chung khóa SWR và `usePressure` [mã: TA/flowCenter/PressureViews.tsx:13–15] |

Nếu sau đo đạc cần route mới, chỉ tổng hợp dữ liệu một mã đã lưu. Không gọi HTTP vòng về chính Gateway, không dựng lại thư viện Cycle Fingerprint, không quét universe.

### 2.6. Ngân sách tài nguyên

[suy luận] Đây là tiêu chí nghiệm thu cần đo, chưa phải số đo production.

| Chỉ tiêu | Mục tiêu |
|---|---:|
| Cờ tắt, dock ẩn | 0 request riêng, 0 phép tính riêng |
| Mở lần đầu | 0 request OHLCV lặp, tối đa 3 request bổ sung đồng thời |
| Payload tổng hợp riêng nếu phát sinh | ≤48 KB trước nén |
| Cache tổng hợp Gateway | Tối đa 32 mã × 48 KB ≈1,5 MB dữ liệu tuần tự hóa |
| RAM tăng của cache thực tế | ≤6 MB heap, kiểm bằng đo |
| RAM tăng đỉnh khi thử tải | ≤20 MB RSS so với nền cùng kịch bản |
| CPU Gateway tăng cho phép tính mới | p95 ≤50 ms/yêu cầu, chưa gồm I/O |
| Tác vụ đồng bộ UI | Không có tác vụ mới >50 ms |
| Tính lại theo tick | 0 lần đối với các khối nến đóng |
| Tải khi đổi mã nhanh | Hủy hoặc bỏ kết quả cũ, chỉ render đúng mã và `asOf` |

Khóa cache cần chứa mã, phiên dữ liệu, khung, cơ sở giá, phiên bản phương pháp và phiên bản lịch. Không giữ bản sao toàn bộ chuỗi trong cache mới.

**Rủi ro cụ thể:** Lịch sử 104 tuần Cycle3D đã có ghi nhận tốn hơn một giây CPU trên Railway. [mã: M/cycle3d/cycle3dService.js:110–113] Không gọi route đó chỉ để lấy một con số P.

---

## 3. Gỡ Backtest

### 3.1. Bản đồ tham chiếu

**Thấy trong mã và hành động đề xuất**

| Vị trí | Tham chiếu | Xử lý [suy luận] |
|---|---|---|
| [mã: TA/TVChartPanel.tsx:43,53,120] | Type `ChochBacktest`, hai component Backtest | Tách nhánh cũ theo cờ, xóa sau kết thúc chuyển đổi |
| [mã: TA/TVChartPanel.tsx:286] | State `chochBacktest` | Bỏ ở chế độ mới |
| [mã: TA/TVChartPanel.tsx:453,484] | Hai lần `getChochBacktest()` | Ngừng đọc ở chế độ mới |
| [mã: TA/TVChartPanel.tsx:305,1372–1374] | Giải ID lưu, mở dock | Ánh xạ theo cờ |
| [mã: TA/TVChartPanel.tsx:1797,1876–1885] | `Record<DockTab, ReactNode>`, bảng R6, CHoCH, ghi chú intraday | Thay toàn bộ bằng `TimeCenterPanel` |
| [mã: TA/TVChartPanel.tsx:1887] | `CLASSIC_ORDER` | Thay đúng vị trí `backtest` |
| [mã: TA/TVChartPanel.tsx:2179–2182,2193–2194] | Desktop, mobile, classic, ARIA, hidden | Đồng bộ ID, tránh mount/tính ngầm |
| [mã: TA/workspace/workspaceModel.ts:11,18–23] | `DockTab`, `resolveDockTab`, `DOCK_TABS` | Thêm `time`, giữ alias cũ |
| [mã: TA/workspace/workspaceModel.ts:49,57,78] | Mặc định và sanitizer | Chấp nhận cả hai ID trước khi resolve |
| [mã: TA/workspace/workspaceModel.ts:84–91] | Preset, tiền lệ `indicators` | Giữ preset cũ |
| [mã: TA/workspace/workspaceStore.ts:12,23–28,51,72,80,115,139] | Local, tài khoản, BroadcastChannel, cập nhật cloud | Chuẩn hóa ở mọi đường đọc |
| [mã: M/watchlists/userWorkspace.js:6,13,79–82,104–113] | Bảng và whitelist phía Gateway | Cho phép cả `time` và `backtest` |
| [mã: TA/workspace/parityManifest.ts:54,113] | Điều hướng selector và manifest Backtest | Thay bằng kiểm tra Time Center khi bật |
| [mã: TA/workspace/parityManifest.test.ts:42] | Danh sách chức năng bắt buộc | Tách kỳ vọng bật/tắt |
| [mã: TA/workspace/paDockTab.test.ts:8,18–19] | Thứ tự dock, ID legacy | Cập nhật test theo cờ |
| [mã: TA/workspace/workspace.test.ts:139–144] | Lưu workspace local | Bổ sung migration |
| [mã: BT/userWorkspace.test.js:6–11] | Kiểm sanitizer Gateway | Bổ sung vòng lưu/đọc hai ID |
| [mã: TA/BacktestPanel.tsx:2,41–43] | UI Event study CHoCH | Có thể xóa sau chuyển đổi |
| [mã: TA/ChartSignalsValidation.tsx:2–4,21–27] | Đọc báo cáo tĩnh, xuất verdict | Bỏ UI và helper chỉ dùng riêng |
| [mã: TA/ChartSignalsValidation.test.tsx:5–22] | Test UI và helper | Thay test UI khi kết thúc nhánh cũ |
| [mã: L/ta-command-center/AnalysisController.ts:65,145,248,269,278] | Type, cache, reset, gán và getter | Bỏ sau xác minh không còn caller |
| [mã: Q/index.ts:126–127] | Engine tính `chochBull/Bear` | **Giữ** |
| [mã: L/ta-command-center/engineBaseline.test.ts:73] | Baseline kiểm trực tiếp kết quả CHoCH | **Giữ** |
| [mã: TA/a5Validation.test.tsx:3,9–11,18–25] | Test `eventStudy` và tuổi quét | **Giữ**, sửa chú thích lỗi thời nếu cần |
| [mã: TA/flowCenter/flowEvidence.ts:10] | Dòng tiền dẫn nguồn `chartSignalsReport.json` cho C6 | **Giữ báo cáo** |
| [mã: backend/scripts/chart-signals-validate.mjs:4,10,33] | Script kiểm định và sinh báo cáo | **Giữ** |
| [mã: BT/chartSignals.test.js:5] | Import bộ kiểm định chartSignals | **Giữ** |
| [mã: M/chartSignals/CHART-SIGNALS-prereg.md:47,52–62] | Đặc tả và kết quả R6 | **Giữ** |
| [mã: docs/ta-super-chart/SC1_SC5_WORKSPACE.md:12] | Sơ đồ dock | Cập nhật tài liệu hiện hành |
| [mã: docs/ta-super-chart/A1_A6_ACCEPTANCE.md:29–34] | Nghiệm thu Backtest cũ | Giữ lịch sử, ghi chú được thay ở T-075 |
| [mã: docs/dong-tien/T-052-gpt-3-giai-phap.md:115,217] | Báo cáo lịch sử dẫn nguồn kiểm định | Giữ |
| [mã: docs/smc-ob-probability/00_RA_SOAT_VA_PHUONG_AN.md:21] | Tham chiếu kết quả CHoCH | Giữ |
| [mã: docs/TASKS.md:80] | Sổ công việc T-075 | Claude cập nhật kết quả |

**Đính chính nhỏ:** Bảng R6 hiện kiểm C1–C6 và **W1, W3, W4**. Không thấy W2 trong danh sách test. [mã: TA/ChartSignalsValidation.test.tsx:13] Gỡ cả component để tránh phụ thuộc số hàng.

### 3.2. Có được xóa engine Backtest không?

| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| Xóa `quant-core/eventStudy` làm thay đổi đầu ra khóa | Cao | [mã: Q/index.ts:126–127] [mã: L/ta-command-center/engineBaseline.test.ts:73] | Giữ engine và baseline |
| Xóa `chartSignals` làm mất khả năng kiểm chứng R6 và nguồn C6 | Cao | [mã: BT/chartSignals.test.js:5] [mã: TA/flowCenter/flowEvidence.ts:10] | Giữ bộ nghiên cứu, JSON, prereg và script |
| Xóa getter khi cờ tắt vẫn cần hiển thị Backtest | Cao | [mã: TA/TVChartPanel.tsx:453,484] | Tách quá trình gỡ UI và dọn mã |
| Nhầm CHoCH với toàn bộ cấu trúc SMC | Cao | [mã: L/ta-command-center/AnalysisController.ts:98,106,113] | Chỉ dọn phần đóng gói kết quả Backtest |

[suy luận] Qua tìm kiếm đã thực hiện, chưa thấy caller runtime khác của `getChochBacktest` ngoài hai dòng TVChartPanel. Hai helper của `ChartSignalsValidation` có test riêng. Cần rà lại toàn repo trước PR xóa vật lý.

### 3.3. Migration ID và cờ

[suy luận] Áp dụng cách tương tự migration `indicators → priceaction` đã tồn tại. [mã: TA/workspace/workspaceModel.ts:14–20]

| ID đã lưu | Cờ tắt | Cờ bật |
|---|---|---|
| `backtest` | `backtest` | `time` |
| `time` | `backtest` | `time` |
| `indicators` | `priceaction` | `priceaction` |
| Các ID hợp lệ khác | Giữ nguyên | Giữ nguyên |
| ID không hợp lệ | Fallback hiện hành | Fallback hiện hành |

Thứ tự triển khai:

1. Gateway chấp nhận `time` trước khi frontend ghi ID này.
2. Sanitizer frontend chấp nhận cả ID cũ và mới.
3. Resolve tại lúc hiển thị, không ghi đè đồng loạt localStorage/cloud.
4. Khi người dùng thực sự thay đổi bố cục, lưu ID chuẩn theo chế độ đang dùng.
5. Giữ `gq.ta.workspace.v1`, scope tài khoản, `updatedAt`, `dirty`, chiều cao dock và các lớp khác.
6. Kiểm tra rollback, hai tab trình duyệt chạy phiên bản khác nhau, guest → đăng nhập.

**Phát hiện thêm:** Whitelist Gateway đang có `indicators`, `backtest`, chưa thấy `priceaction`. [mã: M/watchlists/userWorkspace.js:13] Cần test hồi quy riêng, không tự ý thay semantics Price Action trong PR này.

**URL:** `?tab=` hiện được đọc ở lớp MainTabs. [mã: src/components/MainTabs/MainTabs.tsx:28] Tìm kiếm chưa thấy `?tab=backtest` là hợp đồng mở dock. [suy luận] Không đổi router cấp ứng dụng. Nếu phát hiện deep link dock ở bước rà cuối, áp cùng bộ giải alias cho tham số đó.

**Điều kiện cờ tắt giống main:** PR1 gỡ hoàn toàn khỏi giao diện khi bật nhưng vẫn giữ nhánh cũ cho chế độ tắt. Xóa vật lý `BacktestPanel`, `ChartSignalsValidation` và getter chỉ sau khi có quyết định kết thúc cờ chuyển đổi. Hai yêu cầu này không thể đồng thời đạt bằng việc xóa ngay toàn bộ mã cũ.

---

## 4. Quy ước VN

### 4.1. Một ngữ cảnh thời gian dùng chung

[suy luận] Mỗi lần phân tích tạo một `TimeContext` bất biến gồm:

`ticker`, `observedAtVN`, `asOfSession`, `calendarVersion`, `exchangeByDate`, `closedDaily`, `closedWeekly`, `closedMonthly`, `priceBasis`, `replay`, `quality`.

| Vấn đề | Thấy trong mã | Quy ước đề xuất [suy luận] |
|---|---|---|
| Múi giờ | [mã: L/price-action/market.ts:31–41] | `Asia/Ho_Chi_Minh`, ngày nghiệp vụ `YYYY-MM-DD`, không phụ thuộc máy người dùng |
| Nến ngày đóng | Price Action dùng 15:15, Gateway `lastCompletedSessionDate` dùng 15:05. [mã: L/price-action/market.ts:35–41] [mã: M/calendar.js:105–113] | Tab mới chỉ dùng D chính thức từ 15:15 và có dữ liệu hoàn chỉnh |
| Ngày nghỉ | [mã: M/calendar.js:38–50] [mã: L/cotuc/vn-trading-calendar.ts:204–220] | Lịch Gateway ưu tiên trong khoảng phủ. Ngoài khoảng dùng quy tắc dự phòng và ghi rõ ước tính |
| Nến ma | [mã: M/calendar.js:54–59] | Loại ngày không có phiên. Kiểm tra định dạng ngày trước hàm lịch |
| Tuần có lễ | [mã: Q/mtf3/series.ts:67–75] | Gom theo tuần lịch, không mặc định đủ 5 phiên |
| Tuần đã đóng | [mã: Q/cycle3d/validate/prereg.ts:12–14] | Với engine hiện hữu, tuần k chỉ khả dụng từ nến ngày đầu tuần k+1 |
| Khóa W | [mã: L/ta-command-center/chart/pringScene.ts:44–56] | Dữ liệu giữ ngày phiên cuối. Khi vẽ mới chuyển sang Monday key |
| Tháng đã đóng | [mã: M/seasonality/monthly.js:30–41] | MTD hiển thị riêng, loại khỏi mẫu lịch sử hoàn tất |
| Số tuần nền | Engine dùng `Math.round(nb / 5)`. [mã: Q/mtf3/bases.ts:133–136] | Giữ số engine khi dẫn lại. Nếu trình bày tuần lịch thì đếm khóa tuần thật |
| Mã nghỉ giao dịch | [mã: M/exchangeOf.js:10–11] | Phân biệt phiên thị trường, nến thực có của mã và ngày tạm ngừng |
| Thời điểm biết | [mã: Q/mtf3/structure.ts:9,27–33] [mã: M/strategies/pring/mapItem.js:42–54] | Mọi sự kiện có `eventAt`, `knownAt`, `asOf`. Không cho phép `knownAt > asOf` |

### 4.2. Đồng hồ theo sàn

Quy ước bucket đã có, theo phút bắt đầu nến. [mã: M/flowDefs.js:5–13,29–47]

| Khoảng | HOSE | HNX | UPCoM |
|---|---|---|---|
| 09:00–09:15 | ATO, gồm nến 09:15 | Liên tục | Liên tục |
| 09:16–11:29 | Liên tục | Liên tục | Liên tục |
| 11:30–12:59 | Nghỉ | Nghỉ | Nghỉ |
| 13:00–14:29 | Liên tục | Liên tục | Liên tục |
| 14:30–14:45 | ATC | ATC | Liên tục |
| Từ 14:46 | Nhóm khớp đóng cửa theo bucket | PLO theo bucket | Liên tục đến hết nến 15:00 |
| Sau 15:00 | Không suy ra còn nhận lệnh từ tên bucket | Không suy ra còn nhận lệnh từ tên bucket | Sau phiên |
| 15:15 | Đủ điều kiện xét D đóng | Như HOSE | Như HOSE |

Không diễn giải bucket kéo đến cuối ngày thành giờ sàn thực tế còn nhận lệnh. Chính mã ghi chú các ranh giới HNX 14:45 và UPCoM 15:00 còn là giả định. [mã: M/flowDefs.js:10–12]

ATO/ATC/PLO có khối lượng nhưng không gán chiều mua/bán chủ động. [mã: M/flowDefs.js:22–23,87–88]

### 4.3. Chuyển sàn và thanh toán

| Quy tắc | Thiết kế |
|---|---|
| Chuyển HNX → HOSE | Dùng `sessionExchange`, `historicalExchange`, danh sách mã chuyển và ngày hiệu lực. [mã: M/flowDefs.js:107–111] [mã: M/exchangeOf.js:33–42] |
| Mốc chuyển | Repo cấu hình nghỉ 24–25/12/2026, hiệu lực 28/12/2026, grace đến 15/01/2027. [mã: M/exchangeOf.js:10–11] |
| Dữ liệu trước chuyển | Giữ sàn lịch sử của từng phiên. Không áp ngược HOSE cho toàn bộ quá khứ |
| Hồ sơ sau chuyển | Chỉ dùng phiên trước cùng sàn, chấp nhận thiếu hồ sơ trong thời gian đầu. [mã: M/flowPressureService.js:107–110] |
| Biên độ | HOSE 7%, HNX 10%, UPCoM 15%. [mã: L/price-action/market.ts:3–4] |
| Bước giá | HOSE 10/50/100 đồng theo ngưỡng 10.000/50.000. HNX và UPCoM 100 đồng. [mã: L/price-action/market.ts:3] |
| Lô chuẩn | 100 theo yêu cầu dự án. Không mô phỏng lệnh lẻ trong tab này |
| Thanh toán lịch sử | Theo quy ước giao việc, mua trước 29/08/2022 xét bán sớm nhất T+3 mở cửa, từ ngày đó T+2 chiều. [mã: docs/ihs/04_DAC_TA_IH2.md:148–149] |
| Ví dụ lễ | [suy luận] Mua thứ Sáu, thứ Hai nghỉ, thứ Ba T+1, thứ Tư T+2 |
| Lệnh không thể thực hiện | [suy luận] Tách thời điểm hàng về và thời điểm có thể bán thực tế khi tạm ngừng hoặc khóa sàn |

**Cảnh báo:** `vnBacktest.js` hiện có `settleBars: 2` và ngưỡng 6,5% chung. [mã: M/strategies/vnBacktest.js:9–16] Không sử dụng nguyên trạng làm bộ lịch thanh toán lịch sử ba sàn. Không sửa engine này trong T-075.

### 4.4. Chống nhìn trước

[suy luận]

- Replay dùng đúng tiền tố OHLCV tới ngày chọn, bao gồm cả trường hợp đổi khung.
- Chỉ dùng pivot sau `confirmedIndex`, không lấy ngày cực trị làm ngày phát tín hiệu.
- KQKD sử dụng ngày thông tin được biết, phân biệt ngày kết thúc quý, ngày công bố thật và ngày dữ liệu được nhập.
- Cổ tức sử dụng phiên bản thông báo có hiệu lực tại thời điểm đánh giá.
- Không hiển thị lịch hiện tại trong replay quá khứ nếu thiếu bản lưu lịch sử tương ứng.
- Chuỗi điều chỉnh hiện tại chưa đủ chứng minh point-in-time cho toàn bộ lịch sử. Khi thiếu lịch sử điều chỉnh theo thời điểm, hạ nhãn hoặc loại khỏi kiểm định.
- Không tự điền nến thiếu bằng giá hôm trước để tính chu kỳ.

---

## 5. Chia PR

[suy luận] Ước lượng cho một người phát triển đã quen repo, gồm test và rà soát, chưa gồm thời gian chờ kiểm định thị trường.

| PR | Nội dung | Nghiệm thu đo được | Ngày công |
|---|---|---|---:|
| PR1 | Cờ, thay Backtest bằng khung Thời gian, migration ID, desktop/mobile/classic | Bật không còn 3 selector Backtest. Tắt giống main. Hai ID lưu/đọc đúng. Baseline engine không đổi | 1,5–2 |
| PR2 | `TimeContext`, lịch, phiên đóng, đổi sàn, replay, chất lượng dữ liệu | Test 15:14/15:15, tuần lễ, Tết, chuyển sàn, prefix đều đạt | 2–3 |
| PR3 | Cấu trúc thời gian, tuổi nhịp, nền, Stage D/W, tóm tắt | Đối chiếu từng mốc với MTF. Không phân vị khi thiếu mẫu. Không tải OHLCV lặp | 3–4 |
| PR4 | Lịch doanh nghiệp, KQKD, đếm ngược, T+n | Không nhầm GDKHQ/ĐKCC/ngày trả, không trùng sự kiện, replay an toàn | 2–3 |
| PR5 | Wyckoff, Elliott, Pring, overlay lịch sử | Tuổi đúng theo khung và xác nhận. Tối đa một lớp tô, tắt sạch khi đổi mã | 3–4 |
| PR6 | Đồng hồ, tái sử dụng hồ sơ T-065 | 18 ô khớp bảng Dòng tiền, thiếu dữ liệu để trống, không thêm job | 1,5–2,5 |
| PR7 | Chu kỳ D/W, sức mạnh, độ ổn định | Khớp giá trị lõi Cycle3D cùng đầu vào. H-ENS-3 chưa đạt thì không có cửa sổ | 2–3 |
| PR8 | Mùa vụ tháng/thứ/tuần và thống kê sự kiện | Đúng cỡ mẫu, loại MTD, khớp oracle tháng, ghi rõ mẫu nhỏ | 2–3 |
| PR9 | Hội tụ mô tả, kiểm tải, kiểm hồi quy, tài liệu | Không tính trùng nguồn, đạt ngân sách RAM/CPU và không tác động tab khác | 2–3 |
| PR10 | Dọn nhánh Backtest cũ sau khi kết thúc chuyển đổi | Không còn caller UI cũ, R6 và baseline giữ nguyên, đọc được ID lịch sử | 0,5–1 |

**Tổng ước lượng:** 19,5–28,5 ngày công. **Bản có giá trị đầu tiên PR1–PR4:** 8,5–12 ngày công.

PR10 phụ thuộc quyết định kết thúc cơ chế quay lại Backtest. Có thể giữ nguyên trạng thái PR9 nếu yêu cầu cờ tắt giống main vẫn còn hiệu lực.

---

## 6. Chứng minh khả thi

### 6.1. Độ sâu dữ liệu thực tế

**Thấy trong mã**

| Nguồn | Độ sâu |
|---|---|
| Chart Gateway | Tối đa 750 D [mã: H/useTaSeries.ts:44–45,70] |
| Chart legacy | Tối đa 250 D [mã: H/useTaSeries.ts:71] |
| Screener | 1.096 **ngày lịch** [mã: M/strategies/screenerSeries.js:51] |
| MTF3 chi tiết | 5 năm, tối đa 1.300 D [mã: M/structure/structureService.js:65] |
| Lịch sử Elliott | Nguồn cổ phiếu từ 2013, tùy ngày niêm yết và dữ liệu thực có [mã: H/useElliottHistory.ts:1–8] |
| Wyckoff Pro | Cắt 750 nến của **khung đang xét**, yêu cầu UI 60 D hoặc 30 W [mã: TA/TVChartPanel.tsx:871–883] |
| Cycle3D Gateway | Tối thiểu 260 D cho chi tiết [mã: M/cong0/cong0Service.js:20] [mã: M/cycle3d/cycle3dService.js:100] |

[suy luận] Với mã giao dịch đều, 750 D hoặc 1.096 ngày lịch thường tương ứng khoảng 150–157 W và 35–37 M. Đây là ước lượng, không được dùng thay cho việc đếm nến thật.

### 6.2. Chứng minh theo khối

| Khối | Dữ liệu tối thiểu và khả năng đáp ứng | Hàm và test đã có | Chi phí ước tính [suy luận] | Kết luận |
|---|---|---|---|---|
| A. Tóm tắt | Ít nhất một khối có thông tin. Mã mới vẫn có thể có lịch | [mã: TA/smartNoteSummary.test.ts:17,25] | O(số khối), không gọi mạng | **Khả thi ngay** |
| B1. Nhịp | ATR14 và ít nhất hai pivot xác nhận cho một nhịp hoàn tất. [mã: Q/mtf3/series.ts:35–41] | [mã: Q/mtf3/structure.ts:15–33] [mã: Q/mtf3/structure.test.ts:28] | Quét nến và pivot O(N), phân vị O(K) | **Khả thi**, số mẫu tùy mã |
| B2. Nền | 15–325 nến theo cấu hình, cần cấu trúc hợp lệ. [mã: Q/mtf3/bases.ts:10–11,87–92] | [mã: Q/mtf3/bases.test.ts:29,44] | Dùng kết quả cuối sẵn có. Tránh dựng lại nền ở mọi tiền tố | **Khả thi** |
| B3. Phân vị tuổi | ≥20 giai đoạn hoàn tất cùng loại theo đề xuất | Chưa thấy hàm phân vị tuổi riêng. `trailingPct` tham khảo [mã: Q/mtf3/series.ts:78–79] | O(K) mỗi nhóm | **Một phần**, khó đủ mẫu Stage |
| C1. MTF Stage D | MA200 và dốc 20, tối thiểu 220 D. [mã: Q/mtf3/ribbon.ts:7,43] [mã: Q/mtf3/structure.ts:7,185–187] | [mã: Q/phaseCore/__tests__/weinstein.parity.test.ts:8,14] | Quét O(N) cho Stage sau khi có ribbon | **Đủ với 750 D** |
| C2. MTF Stage W/M | Tối thiểu 220 nến của từng khung | [mã: Q/phaseCore/weinstein.ts:13–20] | O(W+M) | **750 D thiếu cả hai**. 5 năm có thể đủ W. M cần khoảng 18,3 năm |
| C3. Weinstein W30 | MA30, dốc 4, có trạng thái đầu từ 34 W, đổi pha thêm điều kiện xác nhận [mã: Q/phaseCore/weinstein.ts:27,33–47] | Test chung [mã: Q/phaseCore/__tests__/weinstein.parity.test.ts:8–14] | Hai vòng quét W | **Khả thi** |
| C4. Wyckoff Pro | 60 D hoặc 30 W theo UI. Đủ nến vẫn có thể không có pha hiện tại | [mã: Q/wyckoffPro/engine.test.ts:31,49] | Quét chính và các vòng cục bộ, có sort. Dùng lại kết quả, tránh replay toàn bộ | **Khả thi có điều kiện** |
| C5. Elliott | Phải có cây sóng và các đoạn tương ứng. Không đảm bảo đủ sóng chỉ từ số nến | [mã: Q/elliott/v4/guidelines.ts:96,150–153] [mã: Q/elliott/v4/guidelines.test.ts:36,45] | Đọc node có sẵn, O(số sóng). Không chạy lại bộ tìm cây lớn | **Một phần** |
| C6. Pring | Cần mô hình, ngày đầu/cuối, ngày xác nhận. Cấu hình chung `minBars=15`. [mã: M/strategies/pring/config.js:23] | [mã: BT/pringPatterns.test.js:27,40] | O(số mẫu + N) với bản đồ ngày | **Khả thi khi có mẫu** |
| D. Chu kỳ | 151 D và 101 W đóng theo cấu hình thật | [mã: Q/cycle3d/__tests__/timeCycleCore.test.ts:16,31–33,43–44] [mã: Q/cycle3d/__tests__/analyze.test.ts:29] | Khoảng dưới 1 triệu lượt tích lũy DFT cho lần cuối D+W, chưa tính lọc | **Đủ với mã ba năm** |
| E1. Mùa vụ tháng | Hai cuối tháng liên tiếp mới có một lợi suất. Nguồn chuẩn chọn 5 năm hoàn tất. [mã: M/seasonality/analyze.js:17–23] | [mã: BT/seasonality.test.js:34] | O(N) gom tháng. Hoãn hoán vị trên Gateway | **750 D chỉ đủ mô tả sơ bộ** |
| E2. Thứ/tuần | Hai phiên liên tiếp hợp lệ, nhóm đủ n. 750 D cho khoảng 150 quan sát/thứ, chỉ khoảng 3 quan sát/tuần năm | Chưa thấy test riêng cho cách nhóm mới | O(N), khoảng 75 nhóm | **Thứ khả thi, tuần năm yếu** |
| E3. KQKD | E1–E4 yêu cầu tối thiểu 8 sự kiện theo tài liệu. LC3 cần ≥60 quan sát ước lượng [mã: docs/COTUC_EARNINGS_SEASONALITY.md:26] [mã: M/fundamentals/eventStudy.js:14,51] | [mã: BT/seasonalityBundle.test.js:5,11] [mã: BT/eventStudy.test.js:25,38] | Đọc kết quả đã tính, O(số sự kiện) | **Một phần** |
| E4. Cổ tức | Có lịch sử GDKHQ và giá phù hợp, phải chờ đủ cửa sổ sau sự kiện | [mã: BT/exDateStudy.test.js:12,26] | Dùng tổng hợp theo mã đã có | **Một phần** |
| F. Lịch | Không phụ thuộc độ dài chuỗi giá. Cần thông báo hoặc thông tin kỳ tới | [mã: BT/corpEvents.test.js:12,25] [mã: BT/earningsCalendar.test.js:24,32,48] | O(E log E), lọc đúng mã | **Khả thi ngay** |
| G. Phiên | Hồ sơ tối đa 20 phiên trước cùng sàn, tối thiểu 10. Trạng thái áp lực cần 20 [mã: M/flowPressureService.js:17–20,107–110] [mã: M/flowPressure.js:20–22] | [mã: BT/flowPressureApi.test.js:35,46] [mã: TA/flowCenter/CycleChart.test.tsx:14,29] | Đọc tối đa 120 dòng, 18 ô mỗi phiên | **Khả thi khi có T-065** |
| H. Hội tụ | Ít nhất hai khoảng hợp lệ, độc lập, biết tại `asOf` | Chưa có test riêng cho hội tụ mới | O(K log K), giới hạn số khoảng | **Khả thi về kỹ thuật, chưa có bằng chứng dự báo** |

### 6.3. Tính cụ thể chi phí và ngưỡng Cycle3D

Đây là điểm cần đọc đúng cấu hình hoạt động.

- Mặc định nguyên mẫu `TIME_CYCLE_W1` có `maxPeriod=60`, `windowMult=2`. [mã: Q/cycle3d/schools/timeCycleCore.ts:16–17]
- Cấu hình Cycle3D v1.3 thực tế dùng W 10–40 với `windowMult=1,5`, D 8–50 với `windowMult=2`. [mã: Q/cycle3d/core/config.ts:34–36,118]
- `analyzeCycle3d` lấy `CYCLE3D_CONFIG`, dùng chỉ số W đã đóng. [mã: Q/cycle3d/analyze.ts:57,67–70,84]
- `warm = win + maxPeriod`, chỉ tính khi chỉ số `i ≥ warm`. [mã: Q/cycle3d/schools/timeCycleCore.ts:78–81]

| Tham số | D | W |
|---|---:|---:|
| P nhỏ nhất | 8 | 10 |
| P lớn nhất | 50 | 40 |
| Cửa sổ DFT | 100 | 60 |
| Chỉ số bắt đầu tính | 150 | 100 |
| **Số nến tối thiểu** | **151** | **101** |
| Số P thử | 43 | 31 |
| Số thanh tối đa tính ở `timeCycleLast` | 151 | 121 |
| Lượt tích lũy phổ tối đa [suy luận] | 649.300 | 225.060 |

Tổng cận trên khoảng **874.360 lượt tích lũy**, cộng các vòng lọc và thống kê phụ. [mã: Q/cycle3d/schools/timeCycleCore.ts:61–68,85–101,163–171]

[suy luận] Phù hợp để benchmark trên trình duyệt. Khi cần độ ổn định dài hạn, tính một chuỗi `timeCycleSeries` rồi lấy các mốc đã chốt, tránh gọi `timeCycleLast` lặp lại hàng trăm lần.

**Điều kiện:** Dùng cấu hình v1.3 thật. Gọi hàm với mặc định W nguyên mẫu sẽ tăng mức tối thiểu thành 181 W và tạo ra tình trạng thiếu dữ liệu không cần thiết.

### 6.4. Dữ liệu thiếu và mã mới

[suy luận]

| Dữ liệu thực có | Khối vẫn hữu ích | Phần cần hạ cấp |
|---|---|---|
| <30 D | Lịch, đồng hồ, số phiên kể từ dữ liệu đầu | Không phân vị, Stage, chu kỳ |
| 30–59 D | Nhịp nếu đã có pivot xác nhận | Wyckoff Pro D và Stage |
| 60–150 D | Nhịp, nền, Wyckoff nếu nhận diện được | Chu kỳ D và Stage D |
| 151–219 D | Bổ sung chu kỳ D | Stage D |
| ≥220 D | Bổ sung Stage D | W/M tùy số nến thực |
| ≥101 W đóng | Bổ sung chu kỳ W | Stage MTF W nếu chưa đủ 220 W |
| ≥220 W đóng | Stage MTF W | Stage M nếu chưa đủ |
| Thiếu ngày hoặc thanh khoản quá mỏng | Lịch, số nến quan sát, cảnh báo khoảng trống | Không làm như chuỗi liên tục được xác nhận |
| Index | Cấu trúc, chu kỳ, mùa vụ chỉ số | Ẩn cổ tức, KQKD doanh nghiệp, thanh toán cổ phiếu |

Không dùng ngày đầu chuỗi tải về làm ngày niêm yết nếu chưa có dữ liệu niêm yết thật.

### 6.5. Phép kiểm kỹ thuật Claude cần chạy sau

| Bộ kiểm | Phép kiểm | Điều kiện đạt [suy luận] |
|---|---|---|
| Hồi quy engine | `engineBaseline.test.ts`, test MTF, Cycle3D, Wyckoff | Baseline nguyên trạng |
| Workspace | `paDockTab.test.ts`, `parityManifest.test.ts`, `workspace.test.ts`, `userWorkspace.test.js` | Cả hai trạng thái cờ, migration, rollback đều đúng |
| Prefix invariance | So phân tích tiền tố `[0…t]` với kết quả tại t sau khi nối thêm dữ liệu | 100% kết quả đã xác nhận không đổi |
| Nến biên | 150/151 D, 100/101 W, 219/220 D, 33/34 W | Đúng ngưỡng, không lệch một nến |
| Lịch | Tết, giỗ Tổ, tuần thiếu thứ Sáu, tháng kết thúc cuối tuần | Không đếm ngày nghỉ thành phiên |
| T+ | Trước/sau mốc 29/08/2022, qua lễ, mã nghỉ chuyển sàn | Đúng ngày theo đặc tả đã chọn |
| Dữ liệu xấu | Trùng ngày, đảo thứ tự, thiếu ngày, giá 0, NaN, nến chưa đóng | Không crash, không sinh số giả |
| Đồng bộ mã | Đổi FPT → ACB → mã khác khi request đang chạy | Không có kết quả lẫn mã |
| Dòng tiền | So cùng ticker/date với `usePressure` | 18 ô, số mẫu và trạng thái đối soát khớp |
| Cờ | Theo dõi request, timer, worker khi tắt | Không phát sinh tác vụ Time Center |
| Hiệu năng | Chromium, thiết bị yếu, Gateway thử tải, đo RSS/heap/event-loop | Đạt ngân sách mục 2.6 |

Lệnh đề xuất từ `global-quanta/`, chưa chạy:

- `npx tsc --noEmit`
- `npx vitest run src/lib/quant-core/mtf3 src/lib/quant-core/cycle3d src/lib/quant-core/wyckoffPro`
- `npx vitest run src/components/MainTabs/TaVnIndex/workspace src/lib/ta-command-center/engineBaseline.test.ts`
- `npx vitest run src/lib/timing-brain src/lib/cotuc/vn-trading-calendar.test.ts src/lib/price-action/market.test.ts`
- `node --test backend/test/userWorkspace.test.js backend/test/onceSeries.test.js backend/test/cycle3dService.test.js`
- `node --test backend/test/flowDefs.test.js backend/test/flowPressureApi.test.js backend/test/tradingCalendar.test.js`
- `node --test backend/test/seasonality.test.js backend/test/seasonalityV2.test.js backend/test/corpEvents.test.js backend/test/earningsCalendar.test.js`

Bổ sung test mới cho module và UI Time Center trước khi nghiệm thu từng PR.

---

## 7. Phép đo hiệu quả

### 7.1. Hiệu quả sản phẩm và khả năng tính đúng

[suy luận] Tách riêng ba mục tiêu gồm độ hữu ích, độ chính xác kỹ thuật và sức dự báo. Không dùng tỷ lệ thắng giả định để thay cho hiệu quả sản phẩm.

| Chỉ tiêu | Cách đo | Ngưỡng nghiệm thu đề xuất |
|---|---|---|
| Độ phủ tổng thể | Số mã có ít nhất 2 khối hữu ích / toàn bộ mã hợp lệ tại ngày khảo sát | ≥90% mã có ≥250 D |
| Độ phủ Stage D | Mã có Stage khác NA / mã có ≥220 D hợp lệ | ≥95% |
| Độ phủ chu kỳ | Báo riêng số đủ lịch sử, có P, đủ sức mạnh, đủ ổn định | Công bố cả bốn tỷ lệ, không ép engine luôn sinh P |
| Độ phủ phân vị | Mã có ≥20 mẫu cùng loại / toàn bộ mã | Đo thực tế trước khi quyết định mặc định |
| Độ phủ lịch | Mã-event hiển thị đúng / mã-event hợp lệ đã có ở nguồn | ≥99%, không tính mã không có sự kiện là lỗi |
| Chính xác số phiên | So với lịch chuẩn và mẫu tính tay | 100% bộ fixture |
| Không nhìn trước | Sai khác trên kiểm thử prefix | 0 cho trường đã xác nhận |
| Nhất quán engine | Đối chiếu cùng dữ liệu, khung, cấu hình, `asOf` | 100%, sai số số thực ≤10⁻⁸ khi phù hợp |
| Tốc độ mở | Từ click tới hiển thị phần cục bộ | p95 ≤300 ms với chuỗi đã có |
| Tải bổ sung | Từ click tới trạng thái hoàn tất hoặc thông báo thiếu | p95 ≤2 giây khi cache nóng, ≤4 giây cache lạnh |
| RAM Gateway | Chênh RSS/heap so với cùng số người dùng không mở tab | Theo mục 2.6 |
| Độ dễ hiểu | Người thử trả lời đúng Stage, tuổi nhịp và mốc gần nhất | ≥90% trả lời đúng trong 20 giây |
| Hiểu nhầm dự báo | Người thử cho rằng phân vị cao chắc chắn sắp đảo chiều | ≤10%, nếu cao hơn phải sửa nội dung |

Không chọn mẫu chỉ từ VN100 hiện tại. Báo cáo riêng HOSE, HNX, UPCoM, thanh khoản thấp, mã mới, mã ngừng và chuyển sàn.

### 7.2. Dữ liệu và quy tắc nghiên cứu

**Thấy trong mã:** Repo đã có quy ước thời gian nghiêm ngặt hơn yêu cầu chung. [mã: Q/validation/periods.ts:2–9,21]

| Giai đoạn | Vai trò |
|---|---|
| 2012–2020 | Phát triển, chọn tham số |
| 2021–2024 | Chỉ báo cáo mô tả, không chọn tham số |
| 2025+ | Tập khóa, chỉ chạy một lần sau đăng ký |

**Đề xuất áp dụng [suy luận]**

1. Dùng **snapshot ngoài repo 2013–2024** được giao, chia 2013–2020 để phát triển và 2021–2024 để báo cáo ổn định. Không tự coi đó là tập khóa chính thức của Cycle3D.
2. Snapshot phải có OHLCV, giá danh nghĩa, giá điều chỉnh và lịch sử quyền, ngày giao dịch, sàn từng thời kỳ, VN-Index, thành phần universe theo ngày, mã hủy niêm yết và tạm ngừng.
3. Kiểm tra đơn vị giá. Bộ nhập Cycle3D có định dạng `[date,o,h,l,c,closeNominal,volume,value]` và tùy chọn `priceScale`. [mã: Q/cycle3d/validate/data.ts:2–13,28–32]
4. Dữ liệu sự kiện phải có phiên bản công bố hoặc `knownAt`. Nếu snapshot chỉ chứa giá thì không kiểm được khả năng biết trước lịch công bố.
5. Không dùng dữ liệu 2025+ để điều chỉnh cửa sổ, ngưỡng, cách phân nhóm, điều kiện lọc hay lựa chọn giả thuyết tốt nhất.
6. Không chạy lại các kiểm định CF3 và SEAS đã có kết quả để tìm phương án đạt.
7. Nếu sau này có phép thử xác nhận mới, ghi trước commit, cấu hình, hash dữ liệu, ngày khóa, cỡ mẫu và phương pháp thống kê. Cơ chế hiện hữu đã chặn chạy khóa lặp. [mã: Q/cycle3d/validate/lock13.ts:14–26]

### 7.3. Đo độ ổn định của chu kỳ ngoài thời gian phát triển

[suy luận] Chu kỳ trội có thể thay đổi theo chế độ thị trường. Không nên mặc định P năm trước phải lặp lại nguyên vẹn vào năm sau.

| Phép đo | Thiết kế |
|---|---|
| Tái lập chu kỳ | Tại cuối Y ước lượng P từ lịch sử tới Y. Đánh giá năng lượng quanh P trên đoạn Y+1 tách biệt |
| Sai lệch chu kỳ | `abs(log(P_Y+1 / P_Y))` khi hai đoạn có đủ chu kỳ quan sát |
| Độ bền pha | Đo sai số góc vòng tròn của pha tại các mốc P/4, P/2, P |
| Độ bền ngắn hạn | Tỷ lệ P tại t và t+20 D hoặc t+4 W nằm trong dải ±20% |
| Nền so sánh | Hoán vị lợi suất theo khối, chuỗi giả giữ biến động từng cụm, chu kỳ chọn ngẫu nhiên cùng miền |
| Cỡ mẫu độc lập | Tổng hợp theo mã và năm, bootstrap theo cụm mã và thời gian |
| Hạn chế W | Một năm có khoảng 52 tuần, chỉ chứa khoảng 1,3 chu kỳ khi P=40 W. Không thể kết luận vững về P dài chỉ từ một năm |

Đặc biệt, so P tại hai thời điểm bằng các cửa sổ dữ liệu chồng nhau dễ tạo ổn định giả. Phải báo riêng thử nghiệm trên đoạn tương lai độc lập.

### 7.4. Đăng ký trước cho mọi nâng cấp có tính dự báo

[suy luận] Bảng này là đề xuất nghiên cứu tương lai. Chưa có giả thuyết mới nào được phép xuất bản dưới dạng dự báo.

| Mã | Giả thuyết | Đo và nền so sánh | Ngưỡng đạt đề xuất |
|---|---|---|---|
| TC-1 | P quá khứ có khả năng tái lập trên đoạn tương lai | Tỷ lệ đỉnh phổ trong ±20% P so với chuỗi giả theo khối | Lift ≥1,2, cận dưới KTC95% >1, ≥200 cặp mã–giai đoạn đủ độ dài |
| C3D/H-ENS-3 | Cửa sổ Cycle3D W trúng đáy nhiều hơn placebo | Giữ nguyên phép kiểm hiện hữu, cửa sổ giả cùng độ dài | **Giữ chuẩn gốc** n≥30, lift ≥1,2, cận dưới KTC90% >1 [mã: Q/cycle3d/validate/evaluate.ts:164–166] |
| TC-2 | Tuổi xu hướng giúp ước lượng kết thúc Stage trong 20 D tới | Brier skill so với mô hình chỉ biết Stage và tần suất nền, placebo xáo tuổi trong cùng nhóm | Skill ≥0,02, cận dưới KTC95% >0, ECE ≤0,05, ≥500 quan sát độc lập |
| TC-3 | Tỷ lệ Fibonacci thời gian có giá trị ngoài độ dài sóng thông thường | So tỷ lệ phát hiện pivot xác nhận với tỷ lệ ngẫu nhiên cùng phân bố và khoảng dung sai | Lift ≥1,2, cận dưới KTC95% >1, ≥200 sự kiện |
| TC-4 | Thứ hoặc tuần mang lợi thế dự báo | Lợi suất vượt VN-Index sau phí, so phiên giả trong cùng tháng/mã, BH cho toàn bộ nhóm | Cận dưới KTC95% >0, q≤0,10, cùng chiều ≥3/4 năm đánh giá |
| TC-5 | Ước tính ngày công bố có ích hơn nền | MAE theo ngày lịch, so trung vị trễ lịch sử cùng loại quý. Kiểm độ phủ khoảng dự kiến | Giảm MAE ≥10%, cận dưới cải thiện >0, độ phủ khoảng 80% trong 75–85%, ≥200 sự kiện |
| TC-6 | Hội tụ có giá trị tăng thêm | So với nguồn đơn tốt nhất được chốt trước, kiểm placebo dịch thời gian từng nguồn | Lift tăng thêm ≥1,15, cận dưới KTC95% >1, ≥200 sự kiện không chồng |
| TC-7 | Hồ sơ KL trong phiên dự báo phần còn lại của ngày | Sai số dự báo KL cuối ngày so với đường cong sàn và trung vị mã, tại giờ cố định | Giảm MAE ≥10%, KTC95% cải thiện >0, ≥1.000 mã–phiên |

**Quy tắc dừng chung [suy luận]**

- Chốt định nghĩa nhãn đích, horizon, khoảng loại mẫu, cỡ mẫu tối thiểu và công suất trước khi xem kết quả.
- Tách tập theo thời gian, loại sự kiện chưa đủ kỳ hạn, không cho mục tiêu vượt qua biên chia mẫu.
- Dùng tối thiểu 2.000 hoán vị có seed ghi trước cho phép thử mới và bootstrap cụm phù hợp.
- Điều chỉnh đa kiểm định theo từng họ giả thuyết. Giữ ngưỡng riêng đã khóa cho nghiên cứu cũ.
- Chỉ xét một lần ở thời điểm chốt. Thiếu mẫu → **CHƯA KẾT LUẬN**. Không đạt → **KHÔNG ĐẠT**. Không thay ngưỡng rồi chạy lại cùng tập.
- Các phép thử lợi nhuận phải dùng giao dịch thực hiện được, trượt giá, phí, thuế, thanh khoản, ngày hàng về và đúng biên độ từng sàn.
- TC-5 và TC-7 cần dữ liệu công bố và nội phiên tương ứng. Snapshot giá ngày 2013–2024 riêng lẻ không đủ.

**Điều kiện phát hành cửa sổ tương lai:** Cổng kiểm định phải đạt đúng giả thuyết, phương pháp, khung và phiên bản. Không tự lấy `nextTrough` nội bộ để vượt qua `window=null`. [mã: Q/cycle3d/schools/timeCycle.ts:24–31] Nếu có `CK_LECH_XU_HUONG`, engine còn chủ động xóa cửa sổ. [mã: Q/cycle3d/analyze.ts:92]

---

## 8. Rủi ro

| Rủi ro | Mức độ | Dấu hiệu sớm | Cách giảm [suy luận] |
|---|---|---|---|
| Người dùng hiểu nhầm thống kê thành dự báo | Cao | Hỏi “phân vị 95% thì ngày mai đảo chiều?”, gọi dải thời gian là tín hiệu mua | Nhãn **Mô tả, chưa kiểm định**, hiện n, giải thích ý nghĩa, không chấm điểm mua/bán, ẩn cửa sổ chưa đạt |
| Chu kỳ phổ và giai đoạn không ổn định | Cao | P thay đổi lớn khi thêm vài nến, D/W mâu thuẫn, mã thanh khoản thấp vẫn có P đẹp | Hiện độ phân tán và khoảng dữ liệu, trạng thái không rõ, giữ cấu hình khóa, kiểm placebo |
| Thiếu dữ liệu, nhìn trước, sai lịch hoặc chuyển sàn | Cao | Replay thấy lịch tương lai, Stage bắt đầu trước xác nhận, nến D nhảy 15:05, hồ sơ lẫn HNX và HOSE | `TimeContext` chung, prefix test, `knownAt`, sàn theo ngày, test tuần lễ và chuyển sàn |
| Gateway quá tải hoặc OOM | Cao | RSS tăng sau đổi mã, `cpuPool.waiting` tăng, tick SSI trễ, nhiều yêu cầu chuỗi trùng | Ưu tiên trình duyệt, SWR chung, `onceSeries`, tải lười, không gọi Cycle3D lịch sử mặc định, giới hạn RAM |
| Mất bố cục và ảnh hưởng tab khác | Trung bình | Sau đăng nhập mất lựa chọn, mobile mở sai tab, classic vẫn render Backtest, thay đổi baseline | Whitelist hai phía, alias hai chiều, test cờ, giữ engine chung, kiểm ARIA và selector cũ |

Rủi ro bổ sung cần kiểm trong phép hội tụ là đếm một tín hiệu nhiều lần. Weinstein, Cổng 0 và MTF có thể dùng chung giá và MA. Một mô hình Elliott được trình bày ở hai nơi vẫn chỉ là một nguồn.

---

## 9. Khuyến nghị làm trước/hoãn

### Ba khối đáng làm trước nhất

| Ưu tiên | Khối | Giá trị thật | Lý do khả thi |
|---|---|---|---|
| **1** | **Cấu trúc thời gian và tuổi nhịp** | Biết nhịp tăng/giảm, nền đã kéo dài bao lâu và so với lịch sử cùng mã | Có pivot, ngày xác nhận, chuỗi chart, test không vẽ lại |
| **2** | **Giai đoạn hiện tại** | Biết đang ở Stage nào, bao nhiêu phiên, khung nào khác nhau | Có sẵn `stageAge`, W30, Wyckoff và Pring. Tận dụng kết quả đã có |
| **3** | **Lịch và đồng hồ giao dịch** | Biết mốc GDKHQ, công bố, thanh toán, phiên hiện tại và T+n | Dữ liệu sự kiện và lịch đã có, ít phụ thuộc giả thuyết thị trường |

Tóm tắt một dòng là phần giao diện chung của ba khối này.

### Ba khối nên hoãn hoặc bỏ

| Ưu tiên hoãn | Khối | Lý do |
|---|---|---|
| **1** | Dự báo cửa sổ đảo chiều, ngày mua/bán bằng Cycle3D hoặc Fibonacci | H-ENS-3 chưa có kết quả khóa, Fibonacci có thể trùng ngẫu nhiên |
| **2** | Dự báo qua Cycle Fingerprint và điểm hội tụ tổng hợp | CF3 thất bại ngoài mẫu, nguồn có tương quan, truy vấn nặng |
| **3** | Xếp hạng mùa vụ theo tuần năm hoặc phát tín hiệu từ tháng tốt | Khoảng ba quan sát mỗi tuần năm với chart thường, SEAS-v2 không đạt, rủi ro đa kiểm định |

Vẫn nên đưa chu kỳ trội, pha và mùa vụ lịch sử vào các PR sau dưới dạng mô tả khi đủ mẫu.

---

## 10. Điều chưa chắc

| Vấn đề | Mức độ | Bằng chứng hoặc giới hạn | Đề xuất |
|---|---|---|---|
| Snapshot ngoài repo 2013–2024 | Cao | [chưa mở] Chưa kiểm tra đường dẫn, checksum, số mã, ngày thiếu, điều chỉnh và universe | Claude lập manifest và xác nhận trước nghiên cứu |
| Dữ liệu lịch sử point-in-time của thông báo | Cao | [mã: L/events/calendar.ts:3–10] Có trường công bố và thay đổi. [chưa mở] Chưa chứng minh lưu đủ phiên bản lịch sử | Tắt lịch replay khi không tái dựng được |
| Độ phủ lịch sử dài thực tế từng mã | Trung bình | [mã: H/useElliottHistory.ts:1–8] Có nguồn từ 2013, chưa chứng minh đủ mọi mã | Đo phân bố `nD/nW/nM`, không cam kết trước |
| Độ phủ phân vị Stage | Cao | [suy luận] Nhiều mã khó đủ 20 giai đoạn cùng loại | Hiện số mẫu, tránh phân vị giả chính xác |
| Phiên chuyển tiếp T+ năm 2022 | Trung bình | [mã: docs/pring/T-046-gpt-phan-bien.md:37] Có phản biện về cách chọn mốc theo ngày mua | Dùng quy ước nhiệm vụ, kiểm riêng các ngày sát chuyển tiếp trước mô phỏng thực tế |
| Lịch HNX → HOSE cuối 2026 | Cao | [mã: M/exchangeOf.js:6–11] Là cấu hình repo. [chưa mở] Chưa kiểm danh sách mã chính thức tại ngày hiệu lực | Dùng sàn từng phiên và danh sách thực tế, không suy rộng mọi mã |
| Ranh giới phút và giờ nhận lệnh | Trung bình | [mã: M/flowDefs.js:10–12] Có giả định ghi rõ trong mã | Kiểm chứng trước khi gọi là đồng hồ giao dịch chính thức |
| Route mùa vụ tháng trực tiếp theo mã | Trung bình | Có hàm engine, chưa tìm thấy route tương ứng trong phạm vi rà | Dùng phép nhóm lịch sử cục bộ đã đối chiếu oracle, không khởi chạy phân tích toàn thị trường |
| Deep link dock và caller ngoài phạm vi tìm kiếm | Thấp | [chưa mở] Chưa kiểm mọi tài liệu ngoài repo hoặc selector sinh động | Rà lại trước PR dọn mã |
| RAM, CPU, latency, hiệu quả sử dụng | Cao | [chưa mở] Chưa chạy benchmark, test hay khảo sát người dùng | Đo theo mục 6–7 trước bật mặc định |

**Kết luận cuối:** Phương án khả thi ngay là **Trung tâm Thời gian ưu tiên mô tả, tính chủ yếu tại trình duyệt, dùng lại dữ liệu Gateway và hiển thị theo mức độ đủ mẫu**. Có thể cung cấp giá trị rõ ràng ngay từ PR1–PR4 mà chưa cần thêm engine dự báo hay job nặng trên Railway.

Bằng chứng hiện có đủ để xác nhận khả năng xây dựng. Hiệu quả dự báo và các chỉ tiêu hiệu năng thực tế vẫn cần được đo. Không có tệp nào được sửa hoặc tạo trong lần khảo sát này.
