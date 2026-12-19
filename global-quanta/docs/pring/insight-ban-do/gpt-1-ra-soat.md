<!-- T-065 · GPT (Codex CLI) · 2026-12-19 12:53 UTC -->

# T-065 · Rà soát độc lập Pring Insight và đề xuất bản đồ mức giá

**Tác nhân R · Commit `eed224ac` · 19/12/2026 · Chỉ đọc**

Đã đối chiếu mã và tài liệu trong repo. Không sửa tệp, không chạy test, benchmark hoặc truy cập Railway. Các kết quả kiểm định dưới đây là số đã ghi trong tài liệu dự án, chưa được tái lập độc lập.

Đường dẫn trong báo cáo tính từ `global-quanta/`. Tên tệp Pring backend thuộc `backend/src/market/strategies/pring/`, trừ khi ghi khác.

## 1. Kết luận điều hành

| Phát hiện | Mức độ | Kết luận |
|---|---|---|
| Ba cửa sổ chuỗi | Cao | **Claude đọc sai `MEMO_DAYS`.** Insight và job Bộ lọc cùng mặc định 1.096 ngày. Bộ đệm universe nạp 1.826 ngày rồi cắt lại. [mã: screenerSeries.js:23–24,51,129,134–149,155–157] |
| Kịch bản và engine | Cao | Mức `trigger` trên thẻ chưa bao gồm ngưỡng xuyên phá và điều kiện giữ hai nến của engine. [mã: insightGeometry.js:18–22] [mã: lifecycle.js:14,25–29,37–45] |
| Kết cục mô hình | Cao | Ba cách xác định đạt mục tiêu/thất bại có thể cho kết quả khác nhau. [mã: insight.js:82–85] [mã: insightGeometry.js:45–49] [mã: lifecycle.js:50–54] |
| Chọn mô hình tuần | Cao | Cấu trúc tuần trên chart D và mô hình chính trên chart W dùng hai hàm xếp hạng khác nhau. [mã: pringInsightFocus.ts:32–44,86–95] |
| Độ phủ bộ lọc | Cao | Phương án 11 PR mới tập trung vào sáu nguồn của vòng 15:45. Các nguồn còn lại chưa có lịch triển khai và nghiệm thu đầy đủ. [suy luận] |
| Lịch sử và hình học | Cao | KV hiện tại không đủ để tái dựng chính xác tất cả hình tại ngày cũ. [mã: sepaScan.js:19,57–58] [mã: convergence.ts:168–176] [mã: events.js:59–64] |
| Ước lượng 24 ngày | Trung bình | Tổng số học gần đúng, nhưng chưa bao gồm toàn bộ mục tiêu và chi phí kiểm chứng. [suy luận] |

**Khuyến nghị:** giữ kiến trúc adapter của B, dùng chung thành phần vẽ của A, bổ sung dải giá của C. Sửa hợp đồng thời điểm, trạng thái, nguồn dữ liệu và phép đối chiếu trước khi triển khai giao diện tổng hợp. [suy luận]

---

## 2. Đối chiếu từng khẳng định của Claude

### 2.1. Engine Pring, thời điểm và mô hình tiếp diễn

| # | Khẳng định của Claude | Đánh giá | Dẫn chứng | Ghi chú |
|---|---|---|---|---|
| 1 | Pring có 26 loại mô hình | Đúng | [mã: patterns.js:16–22] | Đếm 26 mã loại. |
| 2 | Zigzag phụ thuộc nến đầu | Đúng | [mã: core.js:32–45] | Khởi tạo `ei`, `hi`, `lo` từ chỉ số 0. |
| 3 | Pivot chỉ được dùng khi `ci ≤ t` | Đúng | [mã: core.js:48–53,60–63] | Có thời điểm xác nhận riêng. |
| 4 | Xu hướng trước dựa trên biên 120 phiên | Đúng | [mã: core.js:111–116] [mã: config.js:27] | Đo mức tăng từ đáy và giảm từ đỉnh đến giá tại điểm đầu. |
| 5 | Xu hướng chính dựa trên MA200 | Đúng | [mã: core.js:119–124] [mã: lifecycle.js:80,89–90] | Có thêm độ dốc 21 phiên. |
| 6 | MA200 cần ít nhất 221 nến | Một phần | [mã: core.js:121–123] | `i < 221` trả 0, nên cần ít nhất **222 nến** với chỉ số từ 0. |
| 7 | Hai định nghĩa xu hướng có thể trái nhau | Đúng | [mã: patterns.js:27–31,188] [mã: core.js:120–124] | Hai phép đo khác thời điểm và mục đích. Đây chưa tự thân là lỗi. [suy luận] |
| 8 | Mô hình hai chiều chưa phá vỡ được chọn theo xu hướng trước | Đúng | [mã: index.js:67–75] | Chỉ áp dụng khi nhóm có nhiều ứng viên. |
| 9 | Mô hình hai chiều chưa phá vỡ luôn thành tiếp diễn | Đúng | [mã: patterns.js:145,173–175,188] [mã: index.js:74–75] | Đúng với chữ nhật và tam giác đối xứng khi còn đủ hai hướng. |
| 10 | Tất cả tam giác, nêm, mở rộng đều hai chiều | Sai | [mã: patterns.js:149–159,173] | Các loại còn lại có hướng cố định theo hình học. |
| 11 | `priorOk` luôn đúng cho tiếp diễn | Một phần | [mã: patterns.js:102–108,192,235–237,315–316] | Có ép `true`, nhưng cờ vẫn phải qua điều kiện cột cờ, VĐV tiếp diễn có điều kiện riêng. |
| 12 | `priorOk` ảnh hưởng thứ hạng thực tế | Đúng | [mã: lifecycle.js:105–114] | Được cộng 10 điểm, có thể ảnh hưởng khử trùng và top 3. |
| 13 | Cờ, cờ đuôi nheo, cốc và VĐV tiếp diễn được gắn tiếp diễn | Đúng | [mã: patterns.js:106,235,315] | Cốc Pring luôn hướng tăng. |
| 14 | Ô khối lượng nhìn trước ba nến | Một phần | [mã: patterns.js:13,48,57,76] | Cửa sổ tới `pivot + 3`, không kẹp `t`. Số nến thực sự nhìn trước phụ thuộc độ trễ xác nhận pivot. |
| 15 | Lỗi khối lượng làm thay đổi toàn bộ nhận dạng | Không kiểm được | [mã: patterns.js:48,57,76] [mã: lifecycle.js:105–119] | Chưa thấy hai ô này trực tiếp tham gia tính điểm. Không được suy rộng thành mọi tín hiệu đều rò rỉ. |
| 16 | `scanPatterns` mặc định trả tối đa ba mẫu | Đúng | [mã: index.js:57,94–102] | Có khử trùng trước khi cắt. |
| 17 | Ba mẫu là toàn bộ mô hình engine nhận ra | Sai | [mã: index.js:59–65,78–102] | Đã lọc độ mới, vị trí giá, trùng lặp và thứ hạng. |
| 18 | PRL-v1 nới giới hạn ba mẫu | Đúng | [mã: events.js:49–56] | `maxOut: Infinity` vẫn đi qua khử trùng của engine. |
| 19 | Chuỗi chỉ nhận xác nhận đúng phiên, lần đầu thấy | Đúng | [mã: insight.js:56–68] | `seen` nằm trong cửa sổ quét hiện tại. |
| 20 | Mọi phá vỡ phải giữ hai nến mới xác nhận | Đúng | [mã: config.js:19] [mã: lifecycle.js:37–45] | Tính cả nến phá vỡ. |
| 21 | Phá vỡ Pring dùng mức cộng/trừ `max(1%, 0,5 ATR)` | Đúng | [mã: config.js:17] [mã: lifecycle.js:14,29] | Khi thiếu ATR có giá trị dự phòng. |
| 22 | `scenarioOf` loại mức sai chiều | Đúng | [mã: insightGeometry.js:18–22] | Kiểm hữu hạn và thứ tự ba mức. |
| 23 | Kịch bản trên thẻ mô phỏng đầy đủ điều kiện phá vỡ Pring | Sai | [mã: PringInsightBlock.tsx:101] [mã: insightGeometry.js:19–22] [mã: lifecycle.js:29,39–45] | Chỉ dùng `levelNow`, thiếu độ xuyên phá và xác nhận hai nến. |
| 24 | Mục tiêu sau xác nhận chỉ tính từ nến sau xác nhận | Sai | [mã: insightGeometry.js:41–49] | Bắt đầu sau **ngày phá vỡ**, có thể bao gồm chính nến xác nhận. |
| 25 | Mẫu lồng nhau giữ bản rộng nhất | Một phần | [mã: insightGeometry.js:29–33,68,74–76] | Confirmed nhóm theo loại, hướng, ngày xác nhận. Forming dùng quy tắc khác. |
| 26 | Có test chống nhìn trước | Đúng | [mã: backend/test/pringInsight.test.js:77–82] [mã: backend/test/pringInsightV2.test.js:60–67] | Test có thật, độ phủ chưa đủ để chứng minh toàn engine. |
| 27 | 30 chuỗi giả lập không đổi, 315/975 ngược MA200, 53/53 chữ nhật tiếp diễn | Không kiểm được | [chưa mở] | Chưa có script và kết quả độc lập của phép đo Claude. |

### 2.2. Chuỗi dữ liệu, hiệu năng và bộ nhớ

| # | Khẳng định của Claude | Đánh giá | Dẫn chứng | Ghi chú |
|---|---|---|---|---|
| 28 | Bộ lọc quét ba năm | Đúng | [mã: technicalFilters.js:28–30] [mã: strategyJobs.js:26–27] [mã: screenerSeries.js:51] | Mặc định 1.096 ngày lịch. |
| 29 | Insight quét 1.826 ngày | **Sai** | [mã: routes/market.js:441–442] [mã: screenerSeries.js:51,129,155–157] | Route một mã đi đường nạp nhỏ với 1.096 ngày. |
| 30 | `MEMO_DAYS = 1826` quyết định chuỗi đầu vào Insight | **Sai** | [mã: screenerSeries.js:23–24,134–149] | Chỉ dùng cho nạp universe từ 50 mã, sau đó `sliceResult`. |
| 31 | Chart tải 750 nến | Một phần | [mã: useTaSeries.ts:44–45,70–71] | Gateway yêu cầu `5y`, giới hạn 750. Đường dự phòng chỉ 250. |
| 32 | Chart tuần từ chuỗi 750 ngày luôn mất xu hướng MA200 | Một phần | [mã: TimeframeController.ts:31–37] [mã: core.js:121–123] | Thông thường đúng nếu đủ khoảng năm phiên/tuần. Chuỗi giao dịch thưa có thể khác. [suy luận] |
| 33 | Ba cửa sổ 3 năm/1.826 ngày/750 nến gây sai khác | **Sai** | [mã: screenerSeries.js:51,129,149,157] [mã: useTaSeries.ts:44–45] | Vẫn cần kiểm đồng nhất dữ liệu, nhưng tiền đề ba cửa sổ sai. |
| 34 | Insight quét khoảng 112 lần mỗi mã | Đúng | [mã: insight.js:25,59–62,207–208] [mã: insightTask.js:43–48] | Tối đa 81 ngày + 31 tuần, không phải 80 + 30. Chuỗi ngắn ít hơn. |
| 35 | Route còn gọi `patternDetail` để tính đồng thuận | Đúng | [mã: routes/market.js:402–412,446] | Chỉ tính lại khi cache detail trượt. |
| 36 | `patternDetail` quét cả D và W | Đúng | [mã: patternScan.js:34–40,118–128] | `dailyBars = 320` chỉ giới hạn nến trả về. |
| 37 | Insight và `patternDetail` có hai cache 10 phút | Đúng | [mã: routes/market.js:409,440] | KV nguồn Smart Note có thêm cache 5 phút. |
| 38 | Tắt worker hoặc quá 60 giây thì chạy trên luồng chính | Đúng | [mã: cpuPool.js:9–10,59–77] | Lỗi tạo worker và gửi tin cũng dùng fallback. |
| 39 | Worker chỉ nạp mã Pring khi bật Insight | Một phần | [mã: cpuTasks.js:5–10] [mã: patternScan.js:9–11] | Import động riêng `insightTask`; engine Pring còn được sử dụng bởi Pattern Scanner. |
| 40 | Cache tối đa 5.000 mục và gộp yêu cầu trùng | Đúng | [mã: util.js:42–45,68–78] | Giới hạn số mục không phải giới hạn byte. |
| 41 | Hotfix bỏ kích hoạt breadth từ route | Đúng | [mã: routes/market.js:447–451] [mã: backend/test/pringPi2.test.js:100–104] | Có kiểm tra mã nguồn route. |
| 42 | 231 ms so với 12 ms, nhanh/chậm khoảng 20 lần | Không kiểm được | [chưa mở] | Chưa có benchmark tái lập. |
| 43 | Test đòi mỗi lần quét dưới 20 ms | Một phần | [mã: backend/test/pringPatterns.test.js:140–146] | Đo **trung bình** nhiều phiên trên Node, không phải giới hạn từng lần. |
| 44 | Kết quả mỗi mã 4–11 KB, route khó gây OOM | Không kiểm được | [mã: routes/market.js:449–450] | Mã chỉ ghi nghi vấn nguyên nhân restart. Chưa có heap profile hoặc log xác nhận. |
| 45 | Đã chạy 47 test backend trong 1,3 giây | Không kiểm được | [chưa mở] | Không tái chạy trong lượt chỉ đọc. |

### 2.3. Smart Note, PR #635 và thống kê hiển thị

| # | Khẳng định của Claude | Đánh giá | Dẫn chứng | Ghi chú |
|---|---|---|---|---|
| 46 | Hai cờ mặc định tắt | Đúng | [mã: featureFlags.js:38–40] | UI v2 còn yêu cầu có `timeframe`. |
| 47 | Cờ tắt thì không gọi API Insight | Đúng | [mã: PringInsightBlock.tsx:337–339,368] [mã: usePringInsight.ts:49–53] | SWR nhận khóa `null`. |
| 48 | Cache v2 tách hoàn toàn khỏi v1 | Một phần | [mã: routes/market.js:438–440] [mã: usePringInsight.ts:50–51] | Gateway tách khóa, SWR frontend không chứa phiên bản. |
| 49 | Có ba chế độ Mô hình/Chuỗi/Tắt | Đúng | [mã: PringInsightBlock.tsx:217–230] | Nút Chuỗi vẫn bấm được ở W dù chỉ có marker D. |
| 50 | Marker P↑ P↓ chỉ trên D | Đúng | [mã: TVChartPanel.tsx:585–586] [mã: usePringInsight.ts:61–66] | Có thêm marker thất bại và T1. |
| 51 | Thẻ chính ưu tiên tiếp diễn đang hình thành | Một phần | [mã: pringInsightFocus.ts:32–38] | Phải có `scenario`; khóa người dùng chọn có ưu tiên cao nhất. |
| 52 | Vẽ đầy đủ giống hệt Bộ lọc | Sai | [mã: pringInsightDetail.ts:1–8,84–86,116–144] [mã: patternFullScene.ts:31–33,42–49] | Khác việc kéo cột cờ, apex, phạm vi mức và nhãn. |
| 53 | Mức kịch bản tối đa sáu nến tương lai | Đúng | [mã: pringInsightDetail.ts:17,117–124] | Tính từ cuối chart, không nhất thiết từ `dataAsOf` của Gateway. |
| 54 | Hai khung D/W đều đổi đúng ngày tuần | Một phần | [mã: pringInsightDetail.ts:25–37] [mã: pringInsightFocus.ts:46–53,92–95] | W đổi sang thứ Hai. Cấu trúc tuần trên D giữ phiên cuối tuần. |
| 55 | Bẫy tăng dùng thất bại 50% trong 20 phiên | Đúng | [mã: config.js:25] [mã: insight.js:27,80–85,128–134] | Chỉ xét trước T1, còn có cửa sổ độ mới riêng. |
| 56 | Dải thời gian có tối đa 12 sự kiện | Đúng | [mã: insight.js:32–33,142–144] [mã: PringInsightBlock.tsx:158–170,257] | Có nhảy ngày. |
| 57 | Thanh xác suất có vạch tỷ lệ nền | Đúng | [mã: PringInsightBlock.tsx:38–46,56–59] | Đúng với `ProbBar`. |
| 58 | Mọi phần đều ghi nguyên nhãn mô tả | Một phần | [mã: insight.js:35,210] [mã: PringInsightBlock.tsx:152,208,232–238,317] | Có nhãn chung và cảnh báo riêng, không phải mọi mục đều lặp nguyên văn. |
| 59 | Độ rộng dùng MA50 và thay đổi 10 phiên | Đúng | [mã: breadth.js:26–35] | Tính trên tập đủ điều kiện. |
| 60 | Độ rộng đặt −1,56%, PF 0,75 trước BR-1 thất bại | Đúng | [mã: breadth.js:10–12] [mã: PringInsightBlock.tsx:75–79] | Chữ “đang ghi trước” đã lỗi thời. |
| 61 | Bẫy giảm nhanh trình bày +1,16% trước kết quả thất bại | Đúng | [mã: insight.js:40] [mã: PringInsightBlock.tsx:245–247] | Tiêu đề xanh, thống kê và cảnh báo cùng dòng chữ nhỏ. |
| 62 | Tần suất ngày/tuần chiếm đầy giao diện v2 | Một phần | [mã: PringInsightBlock.tsx:264,280,301,309] | Nhiều mục đã mặc định thu gọn. |
| 63 | Điều kiện eligibility có 260 phiên | Đúng | [mã: validate.js:13,27–31] | Ngoài giá 5.000 và GTGD TB20 5 tỷ. |
| 64 | UI bỏ điều kiện 260 phiên và gọi sai thanh khoản | Đúng | [mã: PringInsightBlock.tsx:196–199,208] | Route còn có ngưỡng tối thiểu 61 phiên. [mã: routes/market.js:444] |
| 65 | Mã chưa 260 phiên không có bất kỳ hình nào | Sai | [mã: insightGeometry.js:65–76] [mã: insight.js:169–177] | Hình vẫn có thể xuất hiện, dù sự kiện không đủ điều kiện thống kê. |
| 66 | Thiếu `value` thì dùng close × volume | Đúng | [mã: validate.js:27] | Cơ sở giá phụ thuộc chuỗi nạp. |
| 67 | Thiếu verdict OB nhưng vẫn ghi “không đạt” | Đúng | [mã: obContext.js:38] [mã: PringInsightBlock.tsx:309,317] | Tiêu đề và dòng cuối tự mâu thuẫn. |
| 68 | OB tối đa bốn vùng trong ±8% | Đúng | [mã: obContext.js:8,43–47] | So một biên vùng, sau đó ưu tiên vùng mới nhất. |
| 69 | `num()` làm tròn đến một đồng | Đúng | [mã: PringInsightBlock.tsx:18] | Không dùng lưới bước giá. |
| 70 | Gateway trả `priceBasis` | Đúng | [mã: insightTask.js:61] [mã: usePringInsight.ts:29] | Trích dẫn Claude `insightTask.js:279` sai dòng. |
| 71 | Ngày ISO và lỗi mạng thô | Đúng | [mã: PringInsightBlock.tsx:104,192,208,370] | Có thể cải thiện bản địa hóa. |
| 72 | V2 chưa từng được thử trên web | **Sai** | [mã: docs/pring/t062/KET_QUA.md:30,33–36] | Đã kiểm ảnh VIC D/W, VIC và HPG với dữ liệu Gateway production. |
| 73 | Chưa kiểm điện thoại và bảng Thêm | Đúng | [mã: docs/pring/t062/KET_QUA.md:40] | Đây mới là khoảng trống kiểm thử được ghi nhận. |

### 2.4. Kiểm kê engine và khả năng tái sử dụng

| # | Khẳng định của Claude | Đánh giá | Dẫn chứng | Ghi chú |
|---|---|---|---|---|
| 74 | Vòng 15:45 có năm bộ lọc, thêm IHS khi bật cờ | Đúng | [mã: technicalFilters.js:19–25] [mã: strategyJobs.js:25–27,92–93,199] | Năm hoặc sáu ID. |
| 75 | Smart Note lấy cả năm bộ lọc từ KV | Sai | [mã: patternNotes.js:17–19] [mã: routes/market.js:402–412] | Bốn KV, thêm IHS tùy cờ. Pring lấy từ `patternDetail`. |
| 76 | Đồng thuận gộp CAN SLIM với cốc Pring, Base với SEPA | Đúng | [mã: consensus.js:17–26] | Nhóm cốc còn gồm cả họ tròn theo biểu thức chính quy. |
| 77 | Golden SEPA là bộ đối chiếu | Đúng | [mã: useGoldenSepa.ts:1–6,28–40] | Không nên cộng thêm phiếu nguồn độc lập. [suy luận] |
| 78 | KV Pring chỉ giữ tóm tắt | Đúng | [mã: patternScan.js:46–58,82,95] | Không chứa đầy đủ points và lines. |
| 79 | CAN SLIM có oneil và extended | Đúng | [mã: cupHandleV2.js:57,198,267–270] | Extended còn kiểm độ chuẩn mẫu. |
| 80 | CAN SLIM phá pivot + một bước, KL ≥ 1,5× TB50 | Một phần | [mã: cupHandleV2.js:254–260,265] | Chỉ `BREAKOUT` mạnh bắt buộc KL. Còn có `WEAK_BREAKOUT`. |
| 81 | CAN SLIM có hình học đủ để vẽ | Đúng | [mã: cupHandleV2.js:187,198–203] [mã: patternNotes.js:103–112] | Có môi, đáy, tay cầm, kênh và pivot. |
| 82 | IHS dùng cổ × 1,03 và pivot đã xác nhận trước t | Đúng | [mã: ihsV1.js:24,160,188,220,286] | Có cả đáy, tiếp diễn và `OTHER`. |
| 83 | Vai tối thiểu IHS 15%, Pring 30% | Một phần | [mã: ihsV1.js:19,173–174] [mã: config.js:33] [mã: patterns.js:95] | IHS còn lấy max với ATR và 3% giá cổ. |
| 84 | Cổng 0 có định nghĩa VĐV riêng | Đúng | [mã: quant-core/cong0/patterns.ts:1,13] | Có cả bản ngược ở đáy. |
| 85 | Base Breakout chỉ giữ hộp nền 10 phiên | Đúng | [mã: baseBreakoutV2.js:110–111] | Hộp từ `t−10` đến `t−1`. |
| 86 | SEPA có VCP, nền phẳng, cốc, 3-C, Power Play | Đúng | [mã: sepa/patterns/bases.js:22,48,100,153,226–229] [mã: sepa/patterns/vcp.js:12–14] | Các loại có đặc trưng riêng. |
| 87 | Swing cuối SEPA có thể trôi | Đúng | [mã: sepa/indicators.js:178–184] [mã: sepa/patterns/vcp.js:12–14] | Thêm cực trị cuối chưa hoàn thành đảo hướng. |
| 88 | SEPA chỉ giữ chi tiết mẫu tốt nhất | Đúng | [mã: sepaScan.js:19,29–31,57–58] | Các mẫu khác rút gọn, mẫu LOẠI còn bị rút gọn riêng. |
| 89 | SEPA cốc thiếu ngày đáy và môi phải trong dữ liệu đặc trưng | Đúng | [mã: sepa/patterns/bases.js:52–54,64–73] | Có giá và ngày đầu/cuối nền, chưa đủ neo nội bộ. |
| 90 | Hợp lưu dùng Wyckoff v2 | Đúng | [mã: quant-core/index.ts:39] [mã: convergence.ts:79,104–105] | Kèm cấu trúc OB/FVG. |
| 91 | Wyckoff v2 ghi đè sự kiện quyết định | Đúng | [mã: wyckoff.ts:83–88,107–110,119–121] | Có cả LPS/LPSY. |
| 92 | Wyckoff v2 nằm ngoài phép kiểm tiền tố chung | Đúng | [mã: prefixReplay.test.ts:1–3] | Phân loại hồi tố được loại trừ rõ. |
| 93 | Hợp lưu mất mọi ngày sự kiện | Một phần | [mã: convergence.ts:167–176] | Không có toàn bộ `events`, vẫn còn `signals.knownDate`, ngày tranche và range. |
| 94 | AI Chart Vision dùng pivot Pring D/W/M | Đúng | [mã: chartVision.js:11–20,129,172,196] [mã: routes/market.js:386] | Có vùng hỗ trợ/kháng cự và cache 10 phút. |
| 95 | Cổng 0 v0.4, fractal k=2, có xác nhận và replay | Đúng | [mã: cong0/analyze.ts:1–4,82] [mã: cong0/config.ts:35] [mã: cong0/swings.ts:13–16,23] [mã: cong0/__tests__/analysis.test.ts:45] | Có job 15:50 và KV riêng. [mã: cong0Service.js:3,16] |
| 96 | Chu kỳ 3D cắt dữ liệu tại `asOf` | Đúng | [mã: cycle3d/analyze.ts:1–2,58–59] [mã: cycle3d/__tests__/analyze.test.ts:10,18] | Có năm trường phái. Test nêu bốn điểm cắt. |
| 97 | Wyckoff Pro chạy trực tiếp trên trình duyệt | Đúng | [mã: TVChartPanel.tsx:869–876] | Dùng lịch sử riêng, tối đa 750 nến **mỗi khung**. |
| 98 | Sự kiện Wyckoff Pro xác nhận bất biến | Một phần | [mã: wyckoffPro/engine.test.ts:49–57] | Test kiểm sự kiện tiền tố có trong chuỗi dài, chưa chứng minh chiều ngược lại trên mọi dữ liệu. |
| 99 | Elliott có đỉnh cuối chưa xác nhận, v4 ép confirmed | Đúng | [mã: elliottGet.js:94,112] [mã: scaleTree.ts:217–225] | V4 còn phụ thuộc điều kiện `hasTail`. |
| 100 | SMC, MTF3, Price Action đều có replay | Đúng | [mã: prefixReplay.test.ts:30] [mã: mtf3/structure.test.ts:28] [mã: priceAction.test.ts:63] | Phạm vi từng test khác nhau, chưa bao phủ toàn bộ trường đầu ra. |
| 101 | `services/zigzagPivots.js` thiếu thời điểm xác nhận | Đúng | [mã: backend/src/services/zigzagPivots.js:50–55,68–73,83–88] | Cực trị cuối cũng được thêm vào. |
| 102 | `zigzagSuggest.ts` nhìn cả nến bên phải | Đúng | [mã: zigzagSuggest.ts:24] | Phạm vi chỉ dùng gợi ý nháp chưa kiểm hết nơi gọi. |
| 103 | Có đúng 17 engine và khoảng 14 cách tính pivot | Không kiểm được | [chưa mở] | Chưa có danh mục định danh duy nhất và quy tắc đếm. |
| 104 | Có bốn bản Wyckoff đang chạy | Một phần | [mã: quant-core/index.ts:39,96–97] [mã: wyckoffPro/engine.ts:12,117–120] [mã: cycle3d/schools/wyckoff.ts:13,34] | Có bốn phiên bản liên quan. Pro 1.1 chưa là mặc định chung. |
| 105 | Có duy nhất một định nghĩa OB, không có bất đồng | Một phần | [mã: zones.ts:20–25,45–56] [mã: obProbability.ts:2,85–89] [mã: obContext.js:43–47] | Dùng chung detector, khác quy tắc vòng đời và chọn vùng. |
| 106 | Trạng thái OB thay đổi tới cuối chuỗi | Đúng | [mã: zones.ts:45–56] | Phải cắt chuỗi hoặc phát lại trạng thái khi xem lịch sử. |

### 2.5. Bốn định nghĩa cốc tay cầm

| Nguồn | Định nghĩa thấy trong mã | Đánh giá Claude |
|---|---|---|
| Pring | Sâu 12–40%, môi phải 90–105% môi trái, tay cầm nửa trên, sâu tối đa 15%, mục tiêu log. [mã: pring/config.js:47] [mã: patterns.js:302–316] [mã: lifecycle.js:49] | Đúng |
| CAN SLIM v2 | Sâu 12–40%, môi phải 85–105%, tay cầm nửa trên, mục tiêu +20%, có phân biệt phá mạnh/yếu. [mã: cupHandleV2.js:13–20,254–270] | Đúng, thiếu phá yếu |
| SEPA | Sâu 12–50% theo ngưỡng cứng, 40% là ngưỡng chấm điểm tốt hơn, hồi phục ≥85% chiều cao, tay cầm ở 1/3 trên. [mã: sepa/config.js:34–36] [mã: sepa/patterns/bases.js:58–59,75–85] | Đúng |
| MTF3 | Đáy ở 25–75% chiều dài nền, đỉnh nhịp cuối ≥85% đỉnh trái, co ≤12%, đáy nhịp cuối trên trung điểm nền. [mã: mtf3/bases.ts:70–73] | Đúng về sự khác biệt |
| CAN SLIM v1 | Detector cũ vẫn được gọi để lấy `v1Status` cho Elite và được ghi `v1Signals`. [mã: canSlimV2.js:3–4,38,89,269] [mã: technicalFilters.js:203–205,235] | **Bỏ sót** nếu kiểm kê toàn dự án |

**Kết luận:** bốn định nghĩa chính phục vụ các nguồn nêu trên là có thật. Nói toàn dự án chỉ có bốn định nghĩa là thiếu CAN SLIM v1. [mã: canSlimV2.js:38,269]

Đánh giá “12–33%” ở `patternNotes.js:83` cần giới hạn đúng phạm vi. Đây là nhánh tương thích kết quả cũ. Khi có `cup`, mã chuyển ngay sang `fromCupV2`. [mã: patternNotes.js:66–74,83]

### 2.6. Luật VN, sổ nghiên cứu và bằng chứng thống kê

| # | Khẳng định của Claude | Đánh giá | Dẫn chứng | Ghi chú |
|---|---|---|---|---|
| 107 | `venueTickSize` và `venueLimitPct` có sẵn | Đúng | [mã: price-action/market.ts:26–27] | HOSE 10/50/100, HNX và UPCoM 100. Biên độ 7/10/15%. |
| 108 | Các hàm trên đủ mô phỏng mọi phiên VN | Sai | [mã: price-action/market.ts:26–27] | Không có tham số ngày niêm yết đầu hoặc giá tham chiếu đặc biệt. |
| 109 | Nến ngày đóng từ 15:15 | Đúng | [mã: price-action/market.ts:35–41] | Đây là quy ước của hàm Price Action. |
| 110 | `exchangeOnDate` xử lý HNX sang HOSE ngày 28/12 | Một phần | [mã: exchangeOf.js:10–11,20–25,33–42] | Hàm dự phóng theo sàn, không nhận mã. Tra lịch sử cần `historicalExchange`. |
| 111 | `hoseTick` áp HOSE cho mọi mã | Một phần | [mã: adjustedHistory.js:32,49,60] [mã: cupHandleV2.js:254,269] | CAN SLIM dùng trực tiếp. Trong adjustedHistory có cả nhánh dung sai 100 đồng. |
| 112 | Không có tham chiếu sàn trong `strategies/pring/` | Sai | [mã: events.js:17,86–90] [mã: registry.js:10,66] | Có mã sàn và cửa sổ chuyển sàn trong sổ, dù nhận dạng hình chưa dùng đầy đủ. |
| 113 | `vnBacktest.js` đủ mô phỏng T+2 theo lịch sử | Sai | [mã: vnBacktest.js:9–16,31–36] | Cố định `settleBars: 2`, dùng ngưỡng khóa 6,5%. |
| 114 | Dự án có xử lý T+3 trước 29/08/2022 | Đúng | [mã: docs/pring/t046/analyze.mjs:94,117] | Nằm trong nghiên cứu T-046. |
| 115 | Dự án có mô phỏng lô 100 | Đúng | [mã: docs/pring/t046/analyze.mjs:146,149] | Là phép kiểm vốn và lô riêng. |
| 116 | Dữ liệu luôn điều chỉnh cộng dồn | Sai | [mã: screenerSeries.js:106,111–115] | Có cả `SSI_LATEST_EVENT_ADJUSTED` và `NOMINAL_UNADJUSTED`. |
| 117 | PRL-v1 chỉ có ngày, mức, không có điểm và đường | Một phần | [mã: events.js:59–64] | Còn loại, họ, điểm số, chiều cao, hướng, xu hướng. Đúng là thiếu hình chi tiết. |
| 118 | PRL-v1 lưu KV theo ngày, ghi một lần | Đúng | [mã: ledger2.js:1–5,20–29] | Có chuỗi băm và chỉ mục. |
| 119 | OBP-r1 băm toàn bộ `quantCore.mjs` | Đúng | [mã: obpR1.js:16–17] | Chuẩn hóa CRLF thành LF trước khi băm. |
| 120 | Supabase dùng chung ngân sách 5 GB | Một phần | [mã: egressMeter.js:1–5] | Đây là bối cảnh ghi trong mã tháng 10/2026. Hạn mức thực tế hiện tại chưa kiểm. |
| 121 | Pring 2.211 tín hiệu, +0,06%, −0,54%, PF 0,86 | Đúng | [mã: docs/pring/nang-cap-pring.md:8–10] | Đúng theo báo cáo T-046. |
| 122 | T+2 và trần/sàn không giải thích lợi thế thiếu hụt trong T-046 | Đúng | [mã: docs/pring/nang-cap-pring.md:61–62] | Kết luận của phép thử đó, không suy rộng cho mọi engine. |
| 123 | P3 G2 −0,49%, G3 −0,79%, G4 +2,96% | Đúng | [mã: validation.js:55–59,79–83,103–107,506] | n lần lượt 113, 217, 27. |
| 124 | G2/G4 có tỷ lệ T1 và thất bại như báo cáo | Đúng | [mã: validation.js:228–233,256–261] | Khớp sau làm tròn. |
| 125 | Phá vỡ thuận xu hướng có IS −1,81%, OOS +0,69% | Đúng | [mã: validation.js:358–361,368–373] | KTC OOS chứa 0. |
| 126 | T-060 tiếp diễn chênh R +0,02 và +0,01 | Đúng | [mã: docs/pring/t060/KET_QUA.md:31,36] | Khác số của toàn bộ mẫu. |
| 127 | T-060 toàn bộ kịch bản chênh R +0,04 và +0,01 | Đúng | [mã: docs/pring/t060/KET_QUA.md:43] [mã: PringInsightBlock.tsx:93] | Cả hai KTC chứa 0. |
| 128 | BT-2 sai dấu −0,57 và BR-1 p 0,22 | Đúng | [mã: docs/pring/t050/ket-qua.md:12,21,35–36] | Đúng theo báo cáo. |
| 129 | T-047 D1 có số nhóm, lợi suất, PF như bảng Claude | Đúng | [mã: docs/pring/t047/dev-out.md:114–122] | Khớp cả năm nhóm. |
| 130 | D1 xét 20 phiên trước đó | Một phần | [mã: docs/pring/t047/dev.mjs:117] | Vòng lặp `[t−20,t]` gồm **21 mốc**, có cả ngày t. |
| 131 | D1 không có SEPA | Đúng | [mã: docs/pring/t047/dev.mjs:9,117] | Có cốc v2, IHS, Base. |
| 132 | T-047 chỉ đề xuất chấm tiếp IHS | Đúng | [mã: docs/pring/tu-nang-cap-pring.md:32,169] | RS SEPA bị hạ ưu tiên. |
| 133 | IHS-r1 không đạt, giữ nhãn mô tả | Đúng | [mã: docs/ihs/06_KET_QUA_IHS-r1.md:3] | Không chạy bộ khóa 2025+. |
| 134 | Lực phát hiện 74% sau khoảng 52 tháng với lợi thế 1% | Đúng | [mã: docs/pring/tu-nang-cap-pring.md:19,149] | Là ước lượng cho toàn dòng sự kiện của phép thử cụ thể. |
| 135 | Bảng ngày/tuần có kỹ năng hướng khoảng +0,8%/−0,2% | Đúng | [mã: forecastTable.js:3] [mã: forecastTableW.js:2] | Giá trị gốc 0,0082 và −0,0016. |
| 136 | Bảng tần suất không phân biệt tiếp diễn/đảo chiều | Đúng | [mã: forecastTable.js:3] [mã: forecastTableW.js:2] | Phân loại theo hướng × G1–G4. |
| 137 | Bảng có thiên kiến sống sót | Một phần | [mã: forecastTable.js:3] | Xác nhận snapshot 267 mã. Mức thiên kiến và độ phủ mã hủy niêm yết chưa kiểm độc lập. |
| 138 | Snapshot lịch sử nằm ngoài repo | Một phần | [mã: docs/pring/t047/dev.mjs:10–12] | Script trỏ tới đường dẫn ngoài repo. Không xác nhận sự tồn tại hoặc bản sao ở nơi khác. |

---

## 3. Claude BỎ SÓT

### 3.1. Sai khác giữa mô hình, kịch bản và kết cục

| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| Thẻ gọi đường biên hiện tại là mức kích hoạt, trong khi engine còn yêu cầu độ xuyên phá và giữ hai nến | Cao | [mã: insightGeometry.js:18–22] [mã: lifecycle.js:14,29,37–45] [mã: PringInsightBlock.tsx:101] | Tách đường biên, ngưỡng phá vỡ tại phiên và điều kiện xác nhận. Giữ nguyên công thức engine. [suy luận] |
| Thứ tự xét T1 và thất bại trái nhau | Cao | [mã: insight.js:82–85] [mã: insightGeometry.js:47–49] [mã: lifecycle.js:50–54] | Tạo fixture cùng nến có High chạm T1 và Close dưới failLevel. Hiện rõ nguồn của từng kết cục. [suy luận] |
| `targetsHitAfter` bắt đầu sau breakout, còn chuỗi bắt đầu sau confirmation | Cao | [mã: insightGeometry.js:44–49] [mã: insight.js:82–85] | Phân biệt ngày phá, ngày xác nhận, ngày đạt đầu tiên và ngày kết thúc. [suy luận] |
| Chuỗi chỉ xét kết cục 20 phiên, dấu ✓ tiếp tục xét tới t | Cao | [mã: insight.js:27,82] [mã: insightGeometry.js:47–49] [mã: pringInsightDetail.ts:128–137] | Có thể xuất hiện ✓ trong lúc thẻ nói chưa đạt trong 20 phiên. Ghi rõ chân trời quan sát. [suy luận] |
| Engine xét cả mức vô hiệu riêng, chuỗi và dấu ✓ chỉ xét failLevel | Cao | [mã: lifecycle.js:51–52] [mã: insight.js:80–85] [mã: insightGeometry.js:42–49] | Không đồng nhất `invalidated`, `failed50` và kết cục nghiên cứu. [suy luận] |
| Kết cục đã kết thúc nhưng hình vẫn được đưa vào danh sách confirmed | Cao | [mã: insightGeometry.js:63–76] [mã: pringInsightFocus.ts:32–38] | Tách hình lịch sử khỏi hình còn hiệu lực khi chọn mặc định. [suy luận] |
| Gộp mẫu theo ngày xác nhận có thể làm mất hai cấu trúc độc lập cùng loại | Trung bình | [mã: insightGeometry.js:29–33,74] | So thêm neo, mức phá và mức giao nhau trước khi coi là cùng cấu trúc. [suy luận] |
| DTO hình không giữ `bidirectional` và `degree` | Cao | [mã: patterns.js:191] [mã: index.js:29–31] [mã: insightShape.js:5–17] | Adapter phải bảo toàn thuộc tính cần thiết để giải thích hướng và bậc mô hình. [suy luận] |

**Ví dụ phản chứng về kết cục** [suy luận]

Giả sử mẫu tăng đã xác nhận có T1 = 110, thất bại = 95. Phiên sau có High = 112, Close = 94.

| Bộ phận | Kết quả theo nhánh mã |
|---|---|
| Chuỗi Insight | TARGET1 vì xét High trước. [mã: insight.js:83–85] |
| Dấu ✓ trên chart | Không ghi T1 vì kiểm thất bại trước. [mã: insightGeometry.js:47–49] |
| Lifecycle | FAILED vì kiểm Close trước mục tiêu. [mã: lifecycle.js:50–54] |

Đây là ca nghiệm thu bắt buộc trước khi gọi bản đồ là mô phỏng chính xác. [suy luận]

### 3.2. PR #635 — chọn mô hình và khung tuần

| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| Gateway trả `mainKey` theo phần tử đầu, frontend tự xếp hạng lại | Cao | [mã: insightGeometry.js:77–78] [mã: pringInsightFocus.ts:32–38] [mã: PringInsightBlock.tsx:112–113] | Quy định một nguồn quyết định mặc định hoặc công bố rõ từng chính sách chọn. [suy luận] |
| D chọn nền tuần ưu tiên confirmed, W chọn ưu tiên tiếp diễn có kịch bản | Cao | [mã: pringInsightFocus.ts:32–44,86–95] | Khi chuyển D→W, giữ được định danh cấu trúc tuần người dùng vừa xem. [suy luận] |
| Đổi timeframe xóa khóa chọn | Trung bình | [mã: TVChartPanel.tsx:282–285] | Giữ lựa chọn riêng cho D/W theo mã và phiên bản dữ liệu. [suy luận] |
| Chọn mô hình không xét `eligible` | Trung bình | [mã: insightGeometry.js:74–76] [mã: pringInsightFocus.ts:19–38] | Vẫn cho xem hình nhưng ghi rõ điều kiện dữ liệu tại phiên xác nhận. [suy luận] |
| Không xét `outcome` khi ưu tiên mô hình | Cao | [mã: pringInsightFocus.ts:19–44] [mã: insightGeometry.js:74–76] | Một tiếp diễn đã thất bại có thể vượt một đảo chiều đang hình thành. [suy luận] |
| Chỉ có nền tuần vẫn có thể làm ẩn lớp Pattern Scanner | Cao | [mã: pringInsightFocus.ts:86–90] [mã: TVChartPanel.tsx:1015–1019] | Chỉ ẩn lớp trùng khi chi tiết cùng nguồn và cùng khung thực sự được vẽ. [suy luận] |
| Nền tuần không tính vào `drawn/dropped/clipped` | Trung bình | [mã: pringInsightFocus.ts:73–75,90–96] | Bổ sung thống kê riêng cho nền và mô hình chính. [suy luận] |
| Nút Chuỗi vẫn bật ở W nhưng không có marker | Trung bình | [mã: PringInsightBlock.tsx:217–228] [mã: TVChartPanel.tsx:585–586] | Khóa lựa chọn hoặc chuyển sang D có giải thích. [suy luận] |
| Câu “20 phiên sau xác nhận” dùng cả ở W | Cao | [mã: PringInsightBlock.tsx:103–104,184,230] [mã: insightTask.js:46–50] | Trên W phải là 20 tuần. [suy luận] |
| Thẻ W sử dụng cùng dòng backtest khung ngày | Trung bình | [mã: PringInsightBlock.tsx:92–93,151,230] | Ẩn ở W hoặc tách thành chứng cứ khung ngày có nhãn rõ. [suy luận] |

### 3.3. PR #635 — hình học và `layoutLevelLabels`

| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| Nội suy khi cắt mép trái dùng thời gian lịch, còn engine dùng chỉ số nến | Cao | [mã: core.js:68–71] [mã: pringInsightDetail.ts:74–80] | Nội suy theo chỉ số phiên gốc, kể cả cuối tuần và kỳ nghỉ dài. [suy luận] |
| Ngày thiếu được đẩy sang nến đầu tiên ≥ ngày đích | Cao | [mã: pringInsightDetail.ts:52–60,97] | Không tự dịch điểm xác nhận sang phiên kế tiếp. Phân biệt thiếu dữ liệu và quy đổi khung. [suy luận] |
| Đường hình thành kéo sáu nến sau cuối chart dù dữ liệu Insight cũ | Trung bình | [mã: pringInsightDetail.ts:117–124] | Neo theo `dataAsOf`, gắn cờ dữ liệu cũ. [suy luận] |
| Đường cong bị bỏ khi bắt đầu trước vùng chart | Trung bình | [mã: pringInsightDetail.ts:89–93] | Cắt miền tham số đường cong, giữ phần còn nhìn thấy. [suy luận] |
| Đỉnh tam giác tương lai chỉ có trong khoảng `futureDates(...,60)` | Trung bình | [mã: pringInsightDetail.ts:51,106–113] | Báo rõ đỉnh nằm ngoài miền vẽ nếu cần thiết. [suy luận] |
| `LABEL_SPAN_BARS = 12` không biết zoom và độ rộng chữ thật | Cao | [mã: pringInsightDetail.ts:153–169] | Kiểm va chạm theo pixel ở renderer sau khi có `measureText`. [suy luận] |
| `align: "end"` chỉ tránh tràn phải, có thể vượt mép trái | Trung bình | [mã: OverlayPrimitive.ts:300–304] [mã: scene.ts:90–98] | Thử vị trí dự phòng bên trái/phải và kiểm biên viewport. [suy luận] |
| Nhãn bị loại ngoài viewport không được tính vào số nhãn ẩn | Trung bình | [mã: OverlayPrimitive.ts:60–63] [mã: scene.ts:90–98] | Đếm riêng nhãn ngoài khung và nhãn bị loại vì va chạm. [suy luận] |
| Đẩy nhãn khỏi nến có thể tách chữ khỏi mức giá thật | Trung bình | [mã: pringInsightDetail.ts:181–186] | Thêm đường nối ngắn hoặc dấu neo mức gốc. [suy luận] |
| Nhãn điểm halo được vẽ trực tiếp, không đi qua `placeLabels` | Trung bình | [mã: OverlayPrimitive.ts:351–359] | Kiểm va chạm điểm với nhãn giá và các lớp đang bật. [suy luận] |
| Bộ vẽ cũ vẫn có thể kéo dài cột cờ, Insight đã chặn | Cao | [mã: patternFullScene.ts:26–33] [mã: pringInsightDetail.ts:84–86] | Không lấy toàn bộ hình cũ làm đáp án chuẩn một cách máy móc. [suy luận] |

**Phản chứng nội suy mép trái** [suy luận]

Đường đi qua ba nến thứ Sáu, thứ Hai, thứ Ba với giá đầu 100 và cuối 110. Khi cắt ở thứ Hai, nội suy theo chỉ số nến cho 105, nội suy thời gian lịch cho 107,5. Độ lệch có thể vượt nhiều bước giá.

### 3.4. Dữ liệu, OB và thông tin cho người xem

| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| `isPartialWeek` không biết lịch nghỉ lễ | Cao | [mã: patternScan.js:25,29] [mã: sepa/indicators.js:127–130] | Xác định phiên giao dịch cuối tuần bằng lịch sàn. [suy luận] |
| Gateway không luôn ghi ngày thứ Sáu | Cao | [mã: patternScan.js:25] | Ghi `S.date[w.end]`, tức phiên giao dịch cuối thực tế. [suy luận] |
| Nến W trên chart không giữ cờ `partial` khi gộp | Cao | [mã: TimeframeController.ts:20–37] | Truyền trạng thái đóng tuần và ngày biết dữ liệu riêng. [suy luận] |
| Insight tuần có thể trả `null` do thiếu nến hoặc lỗi bị nuốt | Trung bình | [mã: insightTask.js:43,59–61] | Trả trạng thái `INSUFFICIENT_HISTORY`, `PARTIAL_ONLY`, `ERROR` riêng. [suy luận] |
| Một nguồn có thể đóng nhiều phiếu thô trong cùng nhóm | Trung bình | [mã: consensus.js:41–48,51–59] [mã: PringInsightBlock.tsx:301–305] | `votes` đếm mô hình, `sources` là tập tên duy nhất. Sửa chữ “nguồn”. [suy luận] |
| Bề rộng bằng 0 bị gắn DOWN | Trung bình | [mã: breadth.js:39–40] | Giữ định nghĩa nghiên cứu, nhưng diễn giải giao diện thành “không tăng” nếu bằng 0. [suy luận] |
| Lỗi dựng OB có thể hiện thành không có vùng | Trung bình | [mã: obContext.js:39–41] [mã: PringInsightBlock.tsx:309–310] | Phân biệt lỗi, chưa có dữ liệu và không tìm thấy OB. [suy luận] |
| OB đối chiếu với tập mức rút gọn, không theo mô hình người dùng chọn | Trung bình | [mã: insightTask.js:19–25] [mã: pringInsightFocus.ts:32–38] | Tính giao nhau theo nguồn và khóa mô hình đang xem. [suy luận] |
| OBP-r1 dùng chuỗi 1.500 ngày, Insight mặc định 1.096 ngày | Cao | [mã: obpR1.js:12] [mã: screenerSeries.js:51] [mã: insightTask.js:61] | Kiểm độ tương đương đầu vào trước khi so vùng và xác suất. [suy luận] |
| Hợp lưu truyền cố định `limitPct: 0.07` cho FVG | Cao | [mã: convergence.ts:105] | Ghi provenance quy tắc hiện hữu, không lặng lẽ thay đổi engine đã kiểm định. [suy luận] |
| Các KV chiến lược được ghi lần lượt | Cao | [mã: strategyJobs.js:92–93] [mã: routes/market.js:404–407] | Một lần đọc có thể gặp kết quả khác phiên/quá trình quét. Dùng `runId` và manifest hoàn tất. [suy luận] |

---

## 4. Claude SAI hoặc phóng đại

### 4.1. Những kết luận cần sửa

| Kết luận | Đánh giá của R |
|---|---|
| Cần đồng nhất ba cửa sổ 3 năm, 1.826 ngày, 750 nến | Sai tiền đề. PR2 nên kiểm chuỗi thực tế sau chuẩn hóa và điều chỉnh quyền. [mã: screenerSeries.js:51,129,134–149,155–157] |
| Insight hoàn toàn không nhìn trước | Chưa được chứng minh cho toàn bộ trường. Ô khối lượng, điều chỉnh quyền, thời điểm xác nhận và trạng thái hồi tố cần kiểm riêng. [mã: patterns.js:13,48,76] [mã: screenerSeries.js:111–115] |
| Cần hợp nhất hai định nghĩa xu hướng | Không nên thay công thức đã kiểm định. Xu hướng trước cấu trúc và xu hướng chính là hai biến hợp lệ khác nhau. [mã: core.js:111–124] [suy luận] |
| Ghi dữ liệu lúc 15:45 tự động bảo đảm point-in-time | Không đủ. Cần biết phiên dữ liệu, thời điểm công bố, cơ sở điều chỉnh, dữ liệu nguồn và trạng thái hoàn tất. [suy luận] |
| Chỉ dùng KV hiện có là đủ cho sáu adapter | Không đủ với mọi mẫu SEPA và sự kiện Wyckoff. [mã: sepaScan.js:19,57–58] [mã: convergence.ts:168–176] |
| Mọi engine đều có bộ vẽ riêng tại TVChartPanel:959–982 | Đoạn này chỉ chứng minh một số nguồn Smart Note, còn có nhánh `noteSceneItems` dự phòng. [mã: TVChartPanel.tsx:962–982] |
| Chưa ai kiểm web | Đã có kiểm ảnh và dữ liệu production. [mã: docs/pring/t062/KET_QUA.md:30,33–40] |
| Chỉ có năm lỗi nhỏ | Đánh giá thấp mức độ. Sai khác trạng thái, hướng, thời điểm và hình học ảnh hưởng trực tiếp mục tiêu mô phỏng. [suy luận] |
| Dải tối đa năm vùng đủ cho tất cả mô hình | Không có căn cứ. Năm vùng chỉ nên là giới hạn hiển thị mặc định, phải truy cập được toàn bộ nguồn. [suy luận] |
| Các engine riêng lẻ không đạt nên ghép thêm không có ích | Không suy ra được cho giá trị mô tả và khả năng mô phỏng. Kết quả lợi suất không đo độ trung thực hình học. [suy luận] |

### 4.2. Hiệu năng và ngày công

| Ước lượng của Claude | Nhận xét độc lập |
|---|---|
| A: 80–150 ms/mã | Chưa có benchmark. Việc phải xét nến thô bác bỏ cách tối ưu chỉ cập nhật tại pivot, chưa bác bỏ mọi khả năng đạt tốc độ đó. [mã: patterns.js:202,216,258,309,331,364] [suy luận] |
| A: 54–60 ngày công sau phản biện | Không kiểm được phép cộng từng PR vì chưa có bản chi tiết PR0–PR11 trong nội dung được đối chiếu. [chưa mở] |
| B: dưới hai giây/ngày | Thiếu số đo tuần tự hóa, ghi KV, retry và trích hình trước khi rút gọn. [suy luận] |
| B: 40 MB/năm | Với 280 mã × 250 phiên, tương đương khoảng 571 byte/mã/phiên. Chưa rõ tỷ lệ có mẫu và độ lớn hình thực tế. [suy luận] |
| B: đọc một truy vấn 30–50 KB/mã | Kho theo ngày và kho theo mã có mô hình đọc khác nhau. Chưa có thiết kế chỉ mục để chứng minh. [suy luận] |
| C: Gateway còn 0 CPU | Sai nếu vẫn gọi đồng thuận và `patternDetail`. [mã: routes/market.js:409–412,446] |
| C: điện thoại 0,7–1,3 giây | Chưa có đo thiết bị thật. Test Node dưới 20 ms trung bình không suy ra giới hạn điện thoại. [mã: backend/test/pringPatterns.test.js:140–146] |
| 112 × 20 ms = tối đa 2,2 giây | Sai về cách sử dụng ngưỡng trung bình làm giới hạn trên. [mã: backend/test/pringPatterns.test.js:143–146] [suy luận] |
| 24 ngày kỹ thuật | Cộng bảng PR0–10 được **23,5 ngày**, làm tròn hợp lý. Phạm vi chưa đầy đủ. [suy luận] |
| Ba ngày gắn nhãn | Hai người × 300 biểu đồ = 600 lượt. Ba ngày công tám giờ chỉ cho 2,4 phút/lượt, chưa tính phân xử và neo giá. [suy luận] |
| Mỗi engine bổ sung 1–1,5 ngày | Chỉ khả thi với adapter có đủ đầu ra, hình học, thời điểm và fixture sẵn. Chưa đủ căn cứ cho Elliott, Cycle 3D hoặc Wyckoff hồi tố. [suy luận] |

**Dự toán dùng để lập kế hoạch, chưa phải cam kết:** khoảng 32–45 ngày kỹ thuật cho nhóm sáu nguồn đầu tiên có kiểm lịch sử và giao diện, thêm 15–30 ngày cho các nguồn còn lại. Tổng 47–75 ngày kỹ thuật. Nên đo lại sau hai adapter đại diện và một đợt gắn nhãn thử. [suy luận]

---

## 5. Đánh giá phương án hợp nhất 11 PR

### 5.1. Nhận xét từng PR

| PR | Đánh giá | Điều chỉnh đề nghị |
|---|---|---|
| 0 — Đo nền | Giữ | Đo p50/p95/p99, tải đồng thời, CPU, RSS, heap, external memory, thời gian chờ worker, số fallback, KV egress. [suy luận] |
| 1 — MapItemV1 | Thiếu | Bổ sung định danh cấu trúc, phiên bản nguồn, timeframe, độ đầy đủ hình, thời điểm biết từng neo, vòng đời và lý do thiếu dữ liệu. [suy luận] |
| 2 — Cửa sổ chuỗi | Sai tiền đề | Đổi thành kiểm tương đương chuỗi thực, chuẩn hóa ngày, giá, volume, quyền, lịch phiên và tuần đã đóng. [mã: screenerSeries.js:51,149,157] [suy luận] |
| 3 — Pring | Thiếu | Phân biệt đường biên với điều kiện xác nhận, giải quyết bất đồng kết cục, không sửa `priorOk` hoặc thứ hạng engine gốc. [suy luận] |
| 4 — Năm adapter khác | Quá lớn | Tách CAN SLIM/IHS/Base và SEPA/Hợp lưu. Nhóm sau cần lấy dữ liệu trước bước rút gọn. [mã: sepaScan.js:19,57–58] [mã: convergence.ts:168–176] |
| 5 — Bộ vẽ chung | Đúng hướng | Dùng thành phần hình học chung, giữ chính sách riêng từng nguồn. Khóa các ca hồi quy của PR #635 trước khi tách. [suy luận] |
| 6 — Dải mức giá | Sai thứ tự một phần | Quy tắc sàn, lịch và cơ sở giá phải vào hợp đồng sớm. Gom dải thực hiện sau khi đã có nguồn đúng. [suy luận] |
| 7 — Bảng bất đồng | Thiếu dữ liệu | Không thể kết luận CAN SLIM loại chỉ vì KV không có dòng. Cần lý do không đạt/không chạy/không đủ dữ liệu. [suy luận] |
| 8 — Fixture và replay | Quá muộn | Đưa khung kiểm vào PR1–2, mỗi adapter phải kèm fixture và replay ngay khi thêm. [suy luận] |
| 9 — Lịch sử KV | Quá muộn về thiết kế | Thiết kế định danh snapshot, idempotency, chỉ mục và phiên bản từ PR1. Có thể bật ghi thật sau khi ổn định. [suy luận] |
| 10 — Gắn nhãn | Quá muộn về phương pháp | Khóa quy tắc gắn nhãn và lấy mẫu trước khi xem kết quả. Chạy thử 20–30 biểu đồ để đo thời gian và độ nhất trí. [suy luận] |

Không PR nào hoàn toàn thừa. Có thể gộp phần nguyên tắc PR7 vào hợp đồng PR1 và phát triển phần giao diện sau. Không nên giữ nguyên giới hạn 11 PR nếu cam kết phủ toàn dự án. [suy luận]

### 5.2. Thứ tự triển khai đề nghị

| Thứ tự | Phạm vi | Điều kiện qua |
|---|---|---|
| 0 | Đo nền, danh mục nguồn và các phiên bản | Có số đo thật và ma trận độ phủ. [suy luận] |
| 1 | Hợp đồng dữ liệu, bộ kiểm thời điểm, mẫu gắn nhãn | Phân biệt trạng thái thực, tạm, hồi tố và chưa đủ dữ liệu. [suy luận] |
| 2 | Chuỗi đầu vào, lịch VN, điều chỉnh quyền, quy đổi D/W/M | Có dấu nhận diện chuỗi và fixture ngày đặc biệt. [suy luận] |
| 3 | Bộ kiểm replay và các lỗi hồi quy #635 | Có phản chứng kết cục, nhãn, lựa chọn và tuần nghỉ lễ. [suy luận] |
| 4 | Adapter Pring D/W | Khớp đầu ra engine trước khi lọc hiển thị. [suy luận] |
| 5 | Bộ vẽ chung và chọn mô hình | Không thay đổi kết quả engine, xử lý đầy đủ clipping và zoom. [suy luận] |
| 6 | CAN SLIM, IHS, Base | Giữ đúng định nghĩa và trạng thái từng nguồn. [suy luận] |
| 7 | SEPA và Hợp lưu | Trích hình trước khi dữ liệu bị rút gọn. [suy luận] |
| 8 | Dải mức, bất đồng và giao diện thu gọn | Mỗi mức truy được nguồn, mọi mô hình truy được từ danh sách. [suy luận] |
| 9 | Snapshot lịch sử theo ngày | Khôi phục được hình tại ngày biết dữ liệu, không ghi vào sổ nghiên cứu cũ. [suy luận] |
| 10 | Đối chiếu người dùng, hiệu năng, kiểm thử điện thoại | Đạt tiêu chí theo từng họ và từng nguồn. [suy luận] |
| 11–14 | Cổng 0, MTF3, SMC/OB, Price Action, Dòng tiền | Có adapter, kiểm tra thời điểm và hình học riêng. [suy luận] |
| 15–17 | Wyckoff Pro, Chu kỳ 3D, Elliott, Chart Vision | Phân biệt hình xác nhận, hình hồi tố và kịch bản tạm. [suy luận] |

---

## 6. Tiêu chí nghiệm thu cần sửa

| Tiêu chí Claude | Vấn đề | Tiêu chí thay thế [suy luận] |
|---|---|---|
| Mọi ngày ≤ `knownAt` | Quá đơn giản. Một hình có thể dùng dữ liệu tương lai rồi gắn ngày cũ. Đỉnh dự phóng hợp lệ có thể ở tương lai. | Tách `anchorAt`, `confirmedAt`, `knownAt`, `projectedAt`. Kiểm thời điểm dữ liệu tạo ra neo, cho phép hình dự phóng được đánh dấu. |
| 30 mã × 260 phiên, 0 khác biệt | Chưa định nghĩa khác biệt, không bảo đảm có đủ mẫu hiếm hoặc lịch sử tuần. | So tập sự kiện theo hai chiều, khóa định danh, giá gốc, trạng thái, thời điểm biết. Mỗi họ phải có ca thực sự được kích hoạt. |
| Insight trùng `patternDetail` 100% | Hai đầu ra đang khác mục đích. Insight có lịch sử confirmed và lọc forming ≤8%, detail là scan hiện tại. [mã: insightGeometry.js:65–78] [mã: patternScan.js:118–128] | So đầu ra cùng bước xử lý, cùng cửa sổ, cùng chính sách tuần. Kiểm riêng tập con sau lọc. |
| Ngày trùng, giá lệch ≤1 tick | Quá dễ cho lỗi mức giá và quá chặt cho điểm giá điều chỉnh lịch sử. | Giá gốc khớp sai số số học đã định. Giá hiển thị kiểm riêng theo tick và cơ sở giá. |
| `SceneItem` trùng Bộ lọc | Có thể sao chép lỗi cũ như kéo cột cờ. [mã: patternFullScene.ts:31–33] | So neo hình học chuẩn và các bất biến hiển thị. Cho phép khác biệt có chủ ý đã ghi trước. |
| 5 ca dương và 5 ca suýt đạt mỗi họ | Mẫu quá ít, dễ chọn ca thuận lợi. | Thêm kiểm biên từng điều kiện, gần ngưỡng ±1 tick, thiếu nến, đứt chuỗi, đồng thời nhiều mẫu, ngày quyền và đổi sàn. |
| 300 biểu đồ, κ ≥0,6 | Không rõ đơn vị gắn nhãn, tần suất họ hiếm và phương pháp ghép hình. | Định nghĩa matching một-một, theo họ/hướng/timeframe, ngưỡng giao nhau và sai số neo. Báo n, κ, precision, recall và KTC từng họ. |
| Precision ≥0,8, recall ≥0,7 | Không thể kết luận nếu ít mẫu hoặc chỉ lấy biểu đồ đã phát hiện. | Dùng cả mẫu dương, âm, không có mô hình và kết quả bị engine bỏ sót. Họ thiếu dữ liệu ghi “chưa đủ mẫu”. |
| Không có nguồn vẽ lại được xác nhận | Quá thô với engine có cả phần ổn định lẫn phần tạm. | Gắn độ ổn định theo từng neo và sự kiện, không áp một nhãn cho toàn engine. |
| Cốc sâu 45% thì SEPA nhận, CAN SLIM loại | Độ sâu chỉ là một điều kiện. [mã: sepa/patterns/bases.js:75–81] | Fixture thỏa mọi điều kiện khác, kiểm lý do loại cụ thể và trường hợp sát 40%/50%. |
| 100% mức hiển thị nằm trên lưới giá | Không phù hợp với đường xu hướng liên tục và lịch sử đã điều chỉnh. | Chỉ ép lưới cho mức quy đổi có ý nghĩa giao dịch hiện hành. Giữ giá gốc để vẽ hình học. |
| p95 lạnh ≤300 ms | Thiếu cấu hình tải, định nghĩa lạnh và mốc đo. | Phân biệt cold process, cold symbol, warm cache, worker bật/tắt. Đo riêng API, dựng scene và thời gian hiển thị. |
| RSS tăng ≤50 MB | Chưa xác định baseline, thời điểm GC, worker và tải đồng thời. | Đo peak RSS toàn tiến trình, heap, external, sau GC, chạy mở liên tiếp nhiều mã và lúc job 15:45. |
| Không restart trong năm phiên | Quá dễ để kết luận an toàn dài hạn | Dùng làm điều kiện vận hành bổ sung. Cần stress test, soak test, giới hạn hàng đợi và kiểm phục hồi khi timeout. |
| Bắt 100% lỗi PIT cài sẵn | Có thể chỉ bắt các lỗi đã biết | Thêm phép biến đổi hậu tố cực đoan, thay dữ liệu sau t, kiểm biến động quyền, đảo thứ tự ghi KV, thiếu snapshot. |

---

## 7. Ma trận kiểm bắt buộc cho luật thị trường VN

Các ca dưới đây xuất phát từ yêu cầu thị trường của T-065. Đây là đề nghị kiểm thử, chưa xác minh độc lập quy định pháp lý bên ngoài repo. [suy luận]

| Nhóm | Ca kiểm cần có | Cơ sở mã |
|---|---|---|
| HOSE | 9.990, 10.000, 10.050, 49.950, 50.000, 50.100 và mức nằm giữa hai tick | [mã: price-action/market.ts:26] |
| HNX/UPCoM | Bước 100 đồng ở mọi vùng giá, so với mức gốc CAN SLIM đang dùng HOSE | [mã: price-action/market.ts:26] [mã: cupHandleV2.js:254] |
| Biên độ | HOSE ±7%, HNX ±10%, UPCoM ±15%, mức trần/sàn sau làm tròn | [mã: price-action/market.ts:27] |
| Phiên đầu niêm yết | Không dùng mặc định biên độ thông thường khi thiếu tham số đặc biệt | [mã: price-action/market.ts:27] [suy luận] |
| Chuyển sàn | Mã chuyển và mã không chuyển, phiên 23/12, ngừng 24–25/12, hiệu lực 28/12/2026, truy ngược lịch sử | [mã: exchangeOf.js:10–11,20–25,33–42] |
| Thanh toán | Trước và từ 29/08/2022, kể cả ngày nghỉ xen giữa | [mã: docs/pring/t046/analyze.mjs:94,117] |
| Lô chẵn | Dưới 100 cổ, đúng 100 và số lượng lẻ | [mã: docs/pring/t046/analyze.mjs:146,149] |
| Quyền | Cổ tức, chia tách, nhiều sự kiện cộng dồn, thiếu sự kiện và dữ liệu danh nghĩa | [mã: screenerSeries.js:106,111–115] |
| Tuần | Thứ Sáu nghỉ lễ, tuần chưa đóng, tuần thiếu nến, lần xem trước/sau 15:15 | [mã: patternScan.js:25,29] [mã: price-action/market.ts:35–41] |

Không cần đưa khối lượng giao dịch hay T+2 thành thành phần mặc định của bản đồ mức giá. Các quy tắc này cần được kiểm ở lớp mô phỏng giao dịch, nếu có. Không nên để chúng thay đổi giá trị nhận dạng cấu trúc đã kiểm định. [suy luận]

---

## 8. Điều kiện để gọi là “mô phỏng chính xác”

Đề nghị nghiệm thu riêng bốn cấp, không gộp thành một điểm tổng hợp. [suy luận]

| Cấp | Câu hỏi nghiệm thu | Điều kiện |
|---|---|---|
| 1. Đúng nguồn | Có tái hiện chính xác kết quả engine gốc không? | Tên, phiên bản, hướng, trạng thái, neo và mức gốc đối chiếu được. |
| 2. Đúng thời điểm | Người xem tại ngày t thực sự biết điều gì? | Không dùng thông tin xác nhận, sự kiện quyền hoặc kết cục chưa biết tại t. |
| 3. Đúng hình | Hình trên chart có phản ánh đúng dữ liệu đã nhận không? | Không dịch neo, sai độ dốc, mất trạng thái, nhầm D/W hoặc làm tròn phá hình. |
| 4. Đúng diễn giải | Người xem phân biệt được mức cấu trúc, mẫu tạm và bất đồng không? | Có nguồn, cơ sở giá, trạng thái, lý do thiếu dữ liệu và nhãn “Mô tả, chưa kiểm định”. |

**Quyết định đề xuất cho Claude:** chấp nhận một phần phương án hợp nhất. Giữ các engine đã khóa, giữ bộ nhận dạng riêng từng nguồn, không sửa sổ PRL-v1 hay thay đổi tệp được OBP-r1 băm. Sửa trước các sai khác về thời điểm, kết cục, lựa chọn D/W và hình học. Chỉ sau khi kiểm được các bất biến này mới gom mức và mở rộng sang toàn bộ engine. [suy luận]

**Trạng thái rà soát:** đã đối chiếu tĩnh 138 khẳng định và các định nghĩa cốc tay cầm. Chưa xác minh benchmark, log Railway, số lần chạy test của Claude, dữ liệu snapshot ngoài repo hoặc chất lượng trên thiết bị thật. Không có đường dẫn nào được sửa hoặc tạo mới.
