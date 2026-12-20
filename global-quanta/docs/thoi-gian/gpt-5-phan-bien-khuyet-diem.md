<!-- T-076 · GPT (Codex CLI) · 2026-12-20 05:49 UTC -->

# T-076 · Phản biện và rà soát Trung tâm Thời gian

**Phạm vi:** T-075 đang triển khai, đối chiếu `claude-4-khuyet-diem.md` và `gpt-1-giai-phap.md` với mã nguồn hiện tại.

**Kết luận chính [suy luận]:** Bảng có nền tảng tính toán tốt hơn những gì người dùng nhìn thấy. Ba nguyên nhân lớn nhất là dữ liệu lịch sử chưa được khai thác, nhiều thông tin hữu ích nằm trong mục thu gọn và các thống kê chưa trả lời được câu hỏi về mức độ bất thường, tính lặp lại hay độ tin cậy. Chỉ tăng lịch sử lên 3.481 D sẽ giải quyết một phần vấn đề.

Quy ước đường dẫn tương đối từ `global-quanta/`:

| Viết tắt | Đường dẫn |
|---|---|
| `L/` | `src/lib/time-center/` |
| `T/` | `src/components/MainTabs/TaVnIndex/timeCenter/` |
| `V/` | `src/components/MainTabs/TaVnIndex/` |
| `Q/` | `src/lib/quant-core/` |
| `H/` | `src/hooks/` |
| `M/` | `backend/src/market/` |
| `R/` | `backend/src/routes/` |
| `G1` | `docs/thoi-gian/gpt-1-giai-phap.md` |
| `C4` | `docs/thoi-gian/claude-4-khuyet-diem.md` |

`[mã]` là đã đọc trực tiếp. `[suy luận]` là kết luận hoặc đề xuất từ bằng chứng. `[chưa mở]` là chưa kiểm tra độc lập nguồn hoặc kết quả thực nghiệm. Các số production do người dùng và Claude cung cấp được giữ nguyên tư cách quan sát, chưa được GPT đo lại.

---

## 1. Phản biện bốn phát hiện gốc F1–F4

| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| **F1 — Đúng một phần.** 750 là giới hạn yêu cầu của frontend. 745 là số nến quan sát được trong một lần chạy. 3.481 D không được bảo đảm cho mọi cổ phiếu. | Cao | [mã: H/useTaSeries.ts:44–45,65–71] [mã: M/elliott/history.js:21,61–72,146,174–185,225–232] [chưa mở: C4:9, ảnh và phản hồi production] | Phân biệt `limit`, số dòng trả về và số nến đóng hợp lệ. VNDirect được truy vấn từ 2013, nhưng mã niêm yết sau 2013 hoặc thiếu dữ liệu không thể mặc nhiên có đủ lịch sử. |
| **F1 — Phép thử `range=max&limit=6000` chưa chứng minh Gateway chỉ có 1.245 D.** | Cao | [mã: M/adjusted/taSeries.js:13,38–42] | `max` không thuộc danh sách range, nên rơi về 5 năm. `limit` bị chặn ở 2.500. Kết quả 1.245 D phù hợp với giới hạn 5 năm của route này. |
| **F2 — Đúng.** `history` không tham gia mô hình. | Cao | [mã: T/useTimeCenter.ts:338–375,458–465,516] [mã: T/TimeCenterPanel.tsx:1405–1420] | `job.bars` lấy từ `dailyBars`, có xử lý `partialToday`. `historyForTicker` chỉ phục vụ thông tin nguồn. Đây còn là lựa chọn có chủ đích để giữ cơ sở giá nhất quán với biểu đồ. |
| **F3 — Đúng nhưng thiếu điều kiện.** | Cao | [mã: V/TVChartPanel.tsx:878–881,1893–1898] [mã: src/lib/ta-command-center/LayerManager.ts:59] [mã: T/useTimeCenter.ts:458–465] | Wyckoff Pro mặc định tắt. Khi bật, chỉ D/W gọi history. Tại W, `wyProHist.data.tf` là W nên vẫn bị `historyForTicker` loại. Tại M không gọi. Chỉ D, đúng mã, không stale và không replay mới được nhận. |
| **F4 — Quan sát hợp lý, kết luận nhân quả quá rộng.** | Cao | [mã: L/stageTime.ts:108–137] [mã: L/cycleTime.ts:79–90,129–147] [mã: L/types.ts:210–246] [chưa mở: C4:12–16] | 155 W đã vượt 101 W của Cycle3D. Nhãn “Không rõ” phụ thuộc sức mạnh phổ. Tăng lịch sử không bảo đảm chu kỳ rõ hơn, đủ 20 nhịp cùng loại hay H có hội tụ. |

### Hai phép phản chứng quan trọng

**[suy luận] F4 có một bất nhất số học cần kiểm tra lại.** Nếu E có đúng 35 lợi suất tháng hoàn tất thì tổng `n` của 12 ô phải bằng 35. Không thể đồng thời có 12 ô đều `n=3`, vì tổng sẽ bằng 36. Mỗi lợi suất chỉ được đưa vào một ô và tăng bộ đếm một lần. [mã: L/seasonTime.ts:127–140,178–188]

**[suy luận] Chưa cần tải ba chuỗi D/W/M.** MTF3 gộp W/M từ D, gắn ngày phiên cuối kỳ như Elliott. Khác biệt quan trọng là MTF3 chỉ sử dụng kỳ sau khi có nến D đóng của kỳ kế tiếp. Do đó 722 W và 168 M trả từ Gateway chưa chắc đều là nến được sử dụng.

[mã: M/elliott/history.js:124–143] [mã: Q/mtf3/series.ts:47–70] [mã: L/timeContext.ts:203–210,315–316,456–466]

**Đề xuất:** tải lười một chuỗi D dài, dựng lại W/M bằng quy tắc hiện hữu. Giữ chuỗi TA gốc cho biểu đồ và phép tính gần đây cho tới khi đối chiếu xong cơ sở giá.

---

## 2. Ưu điểm cần giữ lại

| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| Tách nến đã đóng, nến đang hình thành, ngày quan sát và ngày dữ liệu cuối | Ghi chú | [mã: L/timeContext.ts:167–180,251–283,315–318] | Giữ nguyên khi mở rộng lịch sử. |
| Tách ngày cực trị, ngày xác nhận, tuổi thực và tuổi đã biết | Ghi chú | [mã: L/structureTime.ts:130–145,193–222] [mã: T/TimeCenterPanel.tsx:389–405] | Đây là cơ sở để định lượng độ trễ và tránh đánh giá tín hiệu bằng ngày chưa thể biết. |
| Đã có phân bố cùng mã, cùng hướng và lịch sử nhịp | Ghi chú | [mã: L/structureTime.ts:183–191,223–228] [mã: T/TimeCenterPanel.tsx:457–497] | Đưa thông tin có giá trị ra vị trí dễ thấy hơn. |
| Đã có lịch sử Stage và loại đoạn bị cắt khỏi mẫu tham chiếu | Ghi chú | [mã: L/stageTime.ts:193–235,260–264] [mã: T/TimeCenterPanel.tsx:628–669] | Giữ phân biệt giai đoạn đang chạy và đã kết thúc. |
| Ngưỡng mẫu rõ ràng, phân vị xử lý đồng hạng | Ghi chú | [mã: L/types.ts:210–257] [mã: L/seasonTime.ts:49–90] | Giữ các ngưỡng 10/20. Phân vị không được diễn giải thành xác suất kết thúc. |
| Chu kỳ công bố pha, sức mạnh, độ ổn định và số ước lượng | Ghi chú | [mã: T/TimeCenterPanel.tsx:686–719,747–763] | Giữ lệnh chặn cửa sổ dự báo và cảnh báo mẫu chồng lấn. |
| Lịch có phân biệt ngày thực, khoảng dự kiến, số phiên đến đầu/cuối khoảng | Ghi chú | [mã: L/calendarTime.ts:185–221,329–370] [mã: T/TimeCenterPanel.tsx:898–912] | Mở rộng nguồn theo cùng quy tắc biết thông tin. |
| Đồng hồ theo sàn và mô phỏng thanh toán có xét ngày giao dịch | Ghi chú | [mã: L/sessionTime.ts:50–86,126–133] [mã: L/calendarTime.ts:90–155] | Giữ nhãn mô phỏng. Quy ước chuyển tiếp năm 2022 còn cần kiểm chứng riêng. |
| Hội tụ loại trùng họ nguồn và nguồn gốc | Ghi chú | [mã: L/convergeTime.ts:22–34,72–85,97–119] | Giữ nguyên. Hai chỉ báo cùng dùng giá không tạo thành hai bằng chứng độc lập. |
| Tách tính toán nặng sang worker, chặn kết quả của yêu cầu cũ | Ghi chú | [mã: T/useTimeCenter.ts:85–162,392–439] | Đo lại khi tăng độ dài chuỗi. |

**Hai ưu điểm trong C4 cần hạ mức khẳng định [suy luận].** Có kiểm tra tiền tố không đủ chứng minh toàn bộ giá điều chỉnh và sự kiện là point-in-time. Có worker và tải lười cũng chưa chứng minh chi phí Gateway bằng không. [mã: L/timeContext.ts:375–383] [mã: T/useTimeCenter.ts:232–269,284–290] [chưa mở: kết quả 142 test, log RSS và E2E trong C4:20–25]

---

## 3. Khuyết điểm theo bốn trục

Phân loại **T** = thiếu tính năng, **D** = dữ liệu có nguồn nhưng chưa được cấp đầy đủ, **G** = giới hạn nguồn hoặc bằng chứng chưa thể khắc phục bằng giao diện. Phán quyết đúng/sai dưới đây đối chiếu từng mục của C4.

### 3.1. Thiếu phân tích CHI TIẾT

| Vấn đề | Mức độ | Bằng chứng | Chứng minh và phản chứng | Dữ liệu/nguồn để lấp | Khả thi |
|---|---|---|---|---|---|
| **a1 — Sai phần lớn.** Thiếu khả năng khám phá lịch sử đầy đủ và so sánh trực quan | Cao | [mã: T/TimeCenterPanel.tsx:457–497,628–669] | B đã có phân bố bốn nhóm và tám nhịp D nhỏ. C có ba đoạn mỗi phương pháp. Tuy nhiên người dùng không xem được lịch sử từng nhịp D lớn/W và toàn bộ đoạn mẫu trong model. | [mã: L/structureTime.ts:147–174,223–228] [mã: L/stageTime.ts:260–264] | **T**, 750 D đủ để cải thiện ngay. Muốn toàn bộ lịch sử phải bỏ giới hạn đầu ra 8/12 có kiểm soát. |
| **a2 — Đúng một phần.** Thiếu MTF3 W/M | Cao | [mã: L/stageTime.ts:24–25,116–137] [mã: L/stageTime.test.ts:36–39] | W30 chỉ cần 34 W, nên vẫn có một cách đọc khung tuần. MTF3 cần 220 W/M. 168 M vẫn thiếu tối thiểu 52 tháng, trước khi trừ kỳ chưa đóng. | [mã: M/elliott/history.js:174–185] | **D** cho W, cần khoảng 4,3 năm. **G** cho M, cần ít nhất 18 năm 4 tháng đã đóng. |
| **a3 — Sai một phần.** Lịch chưa khai thác đủ loại sự kiện | Cao | [mã: L/calendarTime.ts:288–326,373–400] [mã: T/TimeCenterPanel.tsx:924–965] | GDKHQ, ĐKCC, thanh toán đã có. Mặc định F chỉ hiện năm mốc chưa kết thúc, có nút Đã qua. Một mốc HPG chưa chứng minh thiếu toàn bộ lịch. Ngày họp thực sự bị bỏ khi ánh xạ dữ liệu. | [mã: src/lib/events/calendar.ts:4–10] [mã: M/events/corpEvents.js:16–17,52–53] [mã: T/useTimeCenter.ts:292–303] | **T** với ĐHĐCĐ, loại quyền, kỳ và năm. **G** với lịch đáo hạn/cơ cấu chưa xác nhận nguồn. |
| **a4 — Đúng, chi phí thấp hơn C4 dự kiến.** Thiếu so sánh thời gian với thị trường/ngành | Cao | [mã: L/types.ts:120–135] [mã: V/TaCommandCenterTab.tsx:35–37,72–74] | Mã có thể đang ở Stage tăng 40 phiên nhưng thị trường đã đổi trạng thái. Tuổi riêng lẻ không trả lời mã đi trước hay sau. VN-Index đã được tải ở component cha. | [mã: V/TVChartPanel.tsx:501–502,1895–1898] [mã: M/sectors/icbTaxonomy.js:8–14] | **T**, 750 D đủ cho VN-Index, không cần request mới. **D/G** cho ngành lịch sử đúng thành phần từng thời điểm. |
| **a5 — Chưa chứng minh tần suất “gần như luôn trống”.** H thiếu giải thích nguyên nhân | Trung bình | [mã: L/convergeTime.ts:72–85,179–181,245–258,266–330] | Ba mã không đại diện toàn thị trường. Giá chỉ đóng góp ngày xác nhận đã biết, tối đa tám mốc kỹ thuật hiện hành. Thêm nhiều chỉ báo giá vẫn cùng họ. Với chỉ số, nguồn ngoài giá bị loại nên H không thể đạt hai họ theo cấu hình hiện tại. | [mã: L/types.ts:280–306] [mã: L/calendarTime.ts:382–390] | **T**, hiện số mốc theo họ và lý do thiếu. **G** với chỉ số nếu chưa có họ nguồn hợp lệ khác. |
| **a6 — Claude bỏ sót.** Chưa định lượng độ trễ xác nhận | Cao | [mã: L/structureTime.ts:199–212] [mã: L/stageTime.ts:246–259] | Có hai ngày và hai tuổi nhưng người dùng vẫn phải tự trừ. Chưa biết lần xác nhận này chậm hay nhanh so với lịch sử, bao nhiêu phần nhịp đã qua khi tín hiệu xuất hiện. | `L/structureTime.ts`, `L/stageTime.ts`, [mã: Q/mtf3/frame.ts:119–121] | **T**, tính tại trình duyệt từ pivot và chỉ số xác nhận. |
| **a7 — Claude bỏ sót.** Thiếu phân biệt thời gian theo nến, phiên thị trường và ngày lịch | Trung bình | [mã: L/structureTime.ts:142–144,207–210,324–329] [mã: L/timeContext.ts:385–410] | Hai nhịp cùng 20 nến có thể kéo dài số ngày khác nhau khi mã nghỉ giao dịch. Cảnh báo thiếu phiên toàn chuỗi không đo mức gián đoạn của riêng nhịp. | `L/timeContext.ts`, [mã: M/tradingCalendar/tradingCalendarService.js:15–40] | **T+D**, hiện ba đơn vị và số phiên thiếu trong đoạn. Phải có lịch của khoảng tương ứng. |

### 3.2. Thiếu ĐỊNH LƯỢNG

| Vấn đề | Mức độ | Bằng chứng | Chứng minh và phản chứng | Dữ liệu/nguồn để lấp | Khả thi |
|---|---|---|---|---|---|
| **b1 — Đúng vấn đề, sai phép chứng minh trong C4.** Mùa vụ thiếu độ bất định và hiệu ứng so nền | Cao | [mã: L/seasonTime.ts:39–90] [mã: T/TimeCenterPanel.tsx:768–819] | P25–P75 là độ phân tán quan sát. Không phải KTC của trung vị. C4 giả định độ lệch chuẩn 2%, dùng sai số chuẩn trung bình để kết luận về trung vị và chênh lệch giữa hai nhóm. Chưa có căn cứ kết luận tất cả khác biệt đều nằm trong sai số. | [mã: M/seasonality/monthly.js:46–65] [mã: M/seasonality/strength.js:39–61] | **T**, có sẵn Wilson 90% cho tỷ lệ dương nhưng model đang bỏ qua `positiveCi`. Bootstrap khối cho hiệu ứng mới cần đo chi phí. |
| **b2 — Sai phần “không nói nghĩa”.** Thiếu đối chứng và độ bền ngoài mẫu | Cao | [mã: T/TimeCenterPanel.tsx:747–763] [mã: L/cycleTime.ts:120–147] | Giao diện giải thích rõ tỷ lệ P nằm trong ±20% trung vị. 100% ổn định vẫn có thể “Không rõ”, vì trạng thái dựa trên sức mạnh phổ hiện tại. Hai phép đo khác nhau. | [mã: Q/cycle3d/schools/timeCycleCore.ts:98–110] [mã: Q/cycle3d/core/config.ts:33–36] | **T**, giải thích hai đại lượng, hiển thị phân tán P và số cửa sổ độc lập gần đúng. Kiểm định ngoài mẫu thực hiện ngoại tuyến. |
| **b3 — Đúng nhu cầu, chưa đủ điều kiện thống kê.** Thiếu xác suất có điều kiện theo tuổi | Cao | [mã: L/types.ts:228–246] [mã: T/TimeCenterPanel.tsx:452–455] | Phân vị 88,9% chỉ nói tuổi hiện tại nằm cao trong phân bố. Không suy ra xác suất đảo chiều 88,9%. Có 20 nhịp tổng cộng vẫn có thể chỉ còn hai nhịp từng sống tới tuổi đang xét. | [mã: L/structureTime.ts:147–191] [mã: L/stageTime.ts:193–235] | **T+D**. Cần đếm số còn trong tập rủi ro tại tuổi xét, xử lý kiểm duyệt và thời điểm xác nhận. Chưa công bố dự báo cá nhân. |
| **b4 — Đúng nhu cầu, sai nếu coi tổng hợp sẵn luôn đủ mẫu từng mã.** | Cao | [mã: M/fundamentals/eventStudyService.js:71–84] [mã: M/events/exDateStudy.js:64–68] | KQKD chỉ giữ tối đa tám sự kiện gần nhất, có thể gồm sự kiện thiếu mẫu. GDKHQ giữ tối đa 12 sự kiện chi tiết và chỉ nghiên cứu cổ tức tiền đủ điều kiện. Không có quy tắc chung “tám sự kiện là đạt”. | [mã: H/useKqkd.ts:62–64] [mã: M/fundamentals/kqkdService.js:191] [mã: H/useCorpEvents.ts:37] | **T+D**, dùng dữ liệu đã tính để xem từng sự kiện. Mẫu dài hoặc KTC riêng mã có thể cần route tổng hợp nhẹ từ cache. |
| **b5 — Claude bỏ sót.** Nhãn chất lượng không phản ánh đầy đủ chất lượng chỉ số đang đọc | Cao | [mã: T/TimeCenterPanel.tsx:399–405,424,575–586,681–683] | Hàng nhịp lấy chất lượng của tuổi. Tuổi có thể `ok` trong khi phân vị `na`. Stage có thể hợp lệ nhưng trung vị lịch sử chưa đủ mẫu. Người đọc dễ hiểu trạng thái của một trường thành chất lượng cả hàng. | [mã: L/types.ts:175–183,210–257] | **T**, tách chất lượng dữ liệu đầu vào, độ đủ mẫu và trạng thái kiểm định. |
| **b6 — Claude bỏ sót.** Giao diện hứa hiển thị khoảng nhưng bảng mùa vụ không có cột khoảng cực trị | Trung bình | [mã: T/TimeCenterPanel.tsx:227–242,776–809,888–892] [mã: L/types.ts:213–226,250–257] | Với 10–19 mẫu, median/min/max có giá trị, P25/P75 chưa có. `SeasonTable` không render min/max. Sau khi có khoảng 13 năm, bảng vẫn không hiện được “khoảng” như lời giải thích. | `L/types.ts` đã trả min/max. | **T**, sửa ngay, không cần dữ liệu mới. |
| **b7 — Claude bỏ sót.** Chưa đo độ nhạy theo thời kỳ | Cao | [mã: L/seasonTime.ts:112–140,178–203] [mã: L/cycleTime.ts:120–147] | Một trung vị toàn bộ 2013–2026 có thể che giấu hai giai đoạn trái dấu. Lịch sử dài làm tăng n nhưng không bảo đảm quy luật ổn định. | `M/seasonality/monthly.js`, `L/cycleTime.ts` | **T+D**, báo cáo theo các giai đoạn cố định, không chọn giai đoạn tốt nhất sau khi xem kết quả. |

**Sửa thêm b1 [suy luận].** 12 tháng cộng 5 thứ là 17 ô. Số kiểm định phụ thuộc giả thuyết được đăng ký. So từng cặp thứ đã có 10 cặp, so từng cặp tháng có 66 cặp. Engine `seasonalStrength` hiện kiểm phương sai giữa tháng bằng hoán vị trong năm, không cung cấp sẵn p-value cho từng thứ. [mã: M/seasonality/strength.js:24–57]

### 3.3. Thiếu QUY LUẬT thời gian — phản biện c1–c7

| Vấn đề | Mức độ | Bằng chứng | Chứng minh và phản chứng | Dữ liệu/nguồn để lấp | Khả thi |
|---|---|---|---|---|---|
| **c1 — Thiếu.** Tính lặp độ dài nhịp/Stage | Cao | [mã: L/structureTime.ts:185–191,223–228] [mã: L/stageTime.ts:218–235] | CV thấp chỉ chứng minh độ dài ít phân tán. Xáo thứ tự không làm thay đổi CV. Muốn chứng minh tính lặp theo trình tự phải kiểm tương quan trễ hoặc khoảng cách giữa các lần xuất hiện. | `L/structureTime.ts`, `L/stageTime.ts` | **T+D**, theo nhóm đủ mẫu. |
| **c2 — Đúng một phần.** Tỷ lệ thời gian | Trung bình | [mã: L/structureTime.ts:213–222] [mã: T/TimeCenterPanel.tsx:396–402] | Tỷ lệ tuổi hiện tại/nhịp trước đã có. Chưa có phân bố tỷ lệ giữa các nhịp hoàn tất. TC-3 yêu cầu ≥200 sự kiện, không ghi bắt buộc nhiều mã. | [mã: G1:613] | **T** cho phân bố thông thường. **G** cho kết luận Fibonacci khi chưa đủ bằng chứng. |
| **c3 — Đúng một phần.** Thiếu hiệu ứng lịch mở rộng | Cao | [mã: L/seasonTime.ts:118–119,144–180] | Ngày cuối tháng có khoảng 36 lần trong ba năm, cuối quý khoảng 12, Tết khoảng ba. Không thể dùng một điều kiện mẫu cho tất cả rồi khẳng định F1 đủ. Chỉ hiện ô q≤0,10 còn làm mất mẫu đối chứng và che kết quả âm. | `M/tradingCalendar/`, `M/seasonality/strength.js` | **T+D+G**, ưu tiên ngày trong tháng và vị trí phiên, cần nguồn lịch chuyên biệt cho đáo hạn/cơ cấu. |
| **c4 — Sai cửa sổ và ngưỡng được dẫn.** | Cao | [mã: M/fundamentals/eventStudy.js:14,44–65] [mã: M/events/exDateStudy.js:6–11,41–46] | Engine hiện hữu sử dụng trước −10…−1, quanh 0…+2, sau +3…+60. C4 đề xuất −5…+10 là phép đo mới. Tám là giới hạn lưu chi tiết KQKD. | `M/fundamentals/eventStudyService.js`, `M/events/exDateStudy.js` | **T+D**, giữ cửa sổ hiện có. Phép thử mới cần đăng ký riêng. |
| **c5 — Thiếu.** Pha so với thị trường | Trung bình | [mã: Q/cycle3d/schools/timeCycleCore.ts:98–110] [mã: L/cycleTime.ts:49–50] | Hai chu kỳ có P rất khác nhau sẽ trôi pha cơ học. 151 D/101 W là điều kiện khởi động, không chứng minh đủ mẫu đánh giá dẫn/trễ. Chọn trễ tối ưu trên cùng dữ liệu làm tăng sai lệch lựa chọn. | [mã: V/TaCommandCenterTab.tsx:35–37,72–74] | **T+D**, dùng VN-Index có sẵn. Đây là phép đo hai chuỗi, không thuộc nhóm chỉ cần một mã. |
| **c6 — Đúng hướng, sai cách gọi “nắm giữ thực tế”.** | Cao | [mã: L/structureTime.ts:130–174,199–212] | Đáy và đỉnh chỉ biết sau xác nhận. Khoảng đáy→đỉnh là thời lượng nhịp hồi cứu. Thời gian nắm giữ thực tế còn cần giao dịch hoặc quy tắc vào/ra khả thi. | `L/timeContext.ts:311–318`, `L/structureTime.ts` | **T**, 750 D đủ tính thời gian dưới đỉnh và phục hồi mô tả. |
| **c7 — Đã có phần lớn.** Thiếu hồ sơ biến động và định lượng bất thường bổ sung | Trung bình | [mã: T/TimeCenterPanel.tsx:1044–1074,1114–1116,1263–1272] [mã: V/flowCenter/CycleChart.tsx:31–54] | G đã nhúng `CycleChart`. Có KL từng ô, P10/P50/P90 và đường tích lũy. Chưa thấy phân bố biến động giá theo ô trong phần này. | [mã: M/flowPressureService.js:18–19,103–113,129–136] | **T+D**, cần dữ liệu nội phiên. 750 D không tái tạo được 18 ô. |

### 3.4. Thiếu CÔNG DỤNG thực tế

| Vấn đề | Mức độ | Bằng chứng | Chứng minh và phản chứng | Dữ liệu/nguồn để lấp | Khả thi |
|---|---|---|---|---|---|
| **d1 — Sai phần “không có câu kết luận”.** A thiếu kết luận so sánh | Cao | [mã: L/summary.ts:38–85,103–125] [mã: T/TimeCenterPanel.tsx:255–298] | A đã có câu Stage, tuổi nhịp và số phiên tới mốc. Chưa trả lời nhịp dài đến mức nào so lịch sử, có đủ mẫu không, ngày nào hệ thống mới xác nhận. | `L/summary.ts`, `L/structureTime.ts`, `L/stageTime.ts` | **T**, làm ngay trên 750 D. Không cần chờ F1. |
| **d2 — Đúng, cần giới hạn hành động hợp lệ.** | Cao | [mã: V/TVChartPanel.tsx:1800–1803,1882,1895–1898] | `jumpToDate` chỉ hoạt động nếu ngày tồn tại trong `currentBars`. Lịch tương lai, kỳ không giao dịch và lịch sử ngoài chart sẽ không nhảy được. | [mã: src/lib/events/calendar.ts:59–69] Có sẵn xuất ICS cho sự kiện doanh nghiệp. | **T**, nhảy tới nến quá khứ hợp lệ, xuất lịch. Cảnh báo chủ động cần xác minh hệ thống hỗ trợ ngày sự kiện. |
| **d3 — Chưa chứng minh 3D vô ích.** | Thấp | [mã: T/TimeSpace3D.tsx:64–98,165–215,222–257] | 3D có đường giá chuẩn hóa, dải Stage, dải nhịp và điểm xác nhận. Bảng số không thể hiện toàn bộ quan hệ không gian đó. Chưa có đo thời gian hoặc độ chính xác đọc trước/sau 3D. | `T/TimeSpace3D.tsx` | **T**, thử nghiệm khả dụng trước khi thay toàn bộ biểu đồ. |
| **d4 — Sai phần “không giải thích”, đề xuất định nghĩa `partial` sai.** | Cao | [mã: T/TimeCenterPanel.tsx:72–88,115–136,1499–1508] [mã: L/timeContext.ts:371–415] | Đã có tooltip và chú giải. `partial` còn do thiếu phiên, lịch ước tính, giá replay, chất lượng nguồn hoặc đoạn bị cắt. Gán `partial = n<20` sẽ gây hiểu sai. | `Field.reason`, `context.warnings` | **T**, hiển thị lý do quan trọng trực tiếp, nhất là trên điện thoại. |
| **d5 — Claude bỏ sót.** Chưa trả lời “ngày hàng về có giao với mốc quan trọng nào?” | Cao | [mã: L/calendarTime.ts:90–155,185–218] [mã: T/TimeCenterPanel.tsx:1220–1257] | F và G đều có dữ liệu cần thiết nhưng người dùng phải tự đối chiếu ngày. Một sự kiện có thể nằm giữa ngày mua giả định và ngày thanh toán. | `L/calendarTime.ts`, `L/timeContext.ts` | **T**, so sánh lịch cục bộ, hiển thị ngày và số phiên cách nhau. Không suy diễn khả năng hưởng quyền hay khớp lệnh. |
| **d6 — Claude bỏ sót.** Chưa trả lời “lần này khác lần trước ở đâu?” | Cao | [mã: L/summary.ts:14–27,38–85] [mã: L/stageTime.ts:193–216] | Người mở lại bảng thấy trạng thái hiện tại nhưng không biết từ phiên trước đã đổi Stage, xác nhận pivot, sửa lịch hay chỉ tăng tuổi. | `L/stageTime.ts`, `L/structureTime.ts`, [mã: src/lib/events/calendar.ts:9–10] | **T** với thay đổi kỹ thuật giữa hai tiền tố. **D** với lịch sửa đổi cần snapshot phiên bản cũ. |

---

## 4. Những khuyết điểm kỹ thuật Claude bỏ sót

Các mục này ảnh hưởng trực tiếp đến độ tin cậy của những nâng cấp đề xuất.

| Vấn đề | Mức độ | File:dòng | Đề xuất và phép phản chứng |
|---|---|---|---|
| **X1. Cơ sở giá Elliott và TA có thể khác nhau** | Cao | [mã: M/elliott/history.js:61–72,188–200] [mã: M/adjusted/taSeries.js:16–32,51–83] | Elliott dùng `adOpen/adHigh/adLow/adClose`. TA khôi phục danh nghĩa, điều chỉnh quyền, có thể sửa khoảng trống hoặc rơi về giá chưa điều chỉnh. [suy luận] Cùng ghi “giá điều chỉnh” chưa bảo đảm cùng đơn vị và lợi suất. So phần chồng trước khi ghép. |
| **X2. Lịch sử dài vượt độ phủ lịch nghỉ hiện tại** | Cao | [mã: T/useTimeCenter.ts:230–255] [mã: L/timeContext.ts:375–377,389–413] | Hook chỉ lấy năm hiện tại −4 đến +1. Với lịch sử từ 2013, các năm ngoài khoảng dùng quy tắc ước tính. [suy luận] Có thể phát sinh phiên thiếu giả và lan cờ `partial` sang nhiều trường. |
| **X3. Snapshot sự kiện phụ thuộc đồng thời hai nguồn** | Cao | [mã: T/useTimeCenter.ts:271–290,478–499] | Nếu lịch KQKD lỗi nhưng corp-events tốt, snapshot vẫn null. Chiều ngược lại cũng vậy. [suy luận] Một nguồn lỗi có thể làm biến mất nguồn còn lại. Cho phép hiển thị độc lập từng nguồn với chất lượng riêng, giữ quy tắc replay chặt hơn. |
| **X4. Mốc có ngày mâu thuẫn vẫn có thể lên thẻ gần nhất** | Cao | [mã: L/calendarTime.ts:300–304,373–390,403–409] [mã: T/TimeCenterPanel.tsx:334–340] | Mốc xung đột bị loại khỏi `marks` hội tụ nhưng `nearest` được chọn trước bộ lọc. [suy luận] Thẻ A có thể nhấn mạnh ngày chưa đáng tin. Hiện cảnh báo ngay trên thẻ và dùng trạng thái xung đột có kiểu. |
| **X5. Không có dữ liệu tạm ngừng vẫn có thể hiện “Không”** | Cao | [mã: V/TVChartPanel.tsx:1895–1898] [mã: T/useTimeCenter.ts:367–371] [mã: L/timeContext.ts:213–224] [mã: L/calendarTime.ts:127–155] | Component cha không truyền archive. Danh sách rỗng khiến `isHalted` trả false. [suy luận] Thiếu thông báo và xác nhận không tạm ngừng là hai mức bằng chứng khác nhau. Dùng trạng thái chưa xác minh khi thiếu nguồn. |
| **X6. Mốc gần nhất có thể hiện số phiên âm khi đang trong khoảng dự kiến** | Trung bình | [mã: L/calendarTime.ts:185–191] [mã: L/timeContext.ts:142–164] [mã: T/TimeCenterPanel.tsx:334–340] | `sessions` đo tới đầu khoảng. Nếu đầu khoảng đã qua, giá trị âm trong khi sự kiện chưa kết thúc. Dòng summary đã xử lý `IN_RANGE`, thẻ số chưa xử lý tương ứng. Hiện “Đang trong khoảng, còn x phiên đến cuối”. |
| **X7. Lợi suất tháng chấp nhận phiên cuối quan sát từ ngày 20** | Trung bình | [mã: M/seasonality/config.js:7] [mã: M/seasonality/monthly.js:13–37] | Đây là quy tắc engine hiện hữu. [suy luận] Mã thiếu phần cuối tháng vẫn có thể tạo lợi suất tháng. Đo số ngày lệch phiên cuối thị trường, gắn cảnh báo và không âm thầm thay công thức SEAS. |
| **X8. Lịch sử dùng để hồi phát chưa đủ chứng minh point-in-time** | Cao | [mã: T/useTimeCenter.ts:224–225,322–334,418–422] [mã: L/timeContext.ts:379–381] [mã: V/TVChartPanel.tsx:1895–1898] | Đã chặn nguồn sự kiện hiện tại trong replay nhưng caller chưa cấp archive. Giá điều chỉnh hiện nay có thể chứa điều chỉnh phát sinh sau mốc hồi phát. Tiếp tục hạ nhãn và không sử dụng kết quả đó để xác nhận lợi thế dự báo. |
| **X9. Chi phí tính toán có thể tăng cả khi nến đóng không đổi** | Trung bình | [mã: V/TaCommandCenterTab.tsx:38–54] [mã: T/useTimeCenter.ts:338–353,355–392,130–159] | `analysisLive` cập nhật chuỗi biểu đồ, nên tham chiếu `dailyBars` và job có thể đổi dù phần nến đã đóng không đổi. [suy luận] Worker có thể bị tạo lại không cần thiết. Đếm số lần tạo worker trước khi tăng lịch sử. |

---

## 5. Phân biệt giới hạn dữ liệu và thiếu tính năng

| Dữ liệu cần | Tối thiểu hoặc quy mô hữu ích | Nguồn đã xác nhận trong repo | Kết luận |
|---|---|---|---|
| Giá cổ phiếu D dài | Khoảng 4,3 năm cho MTF3-W. Khoảng 10 năm đủ trung vị từng tháng nếu đầy đủ | [mã: R/market.js:1036–1043] [mã: M/elliott/history.js:21,146,174–185] | **D**. Có route từ 2013, độ phủ thực tế tùy mã. |
| Giá cùng cơ sở TA | Khoảng 5 năm có thể đủ Stage W cho mã giao dịch đều | [mã: M/adjusted/taSeries.js:13,38–42,76–83] | **D**. Nên thử `range=5y&limit=2500` trước khi quyết định dùng Elliott cho Stage W. |
| MTF3-M | 220 tháng đóng, khoảng 18 năm 4 tháng | [mã: L/stageTime.ts:24–25,108–123] | **G** với cổ phiếu chỉ có dữ liệu từ 2013. VN-Index có nguồn sớm hơn. Không thay MA200 bằng phương pháp khác dưới cùng nhãn. |
| Tháng đầy đủ mean, P25/P75, tỷ lệ dương | ≥20 quan sát cho từng tháng, thường cần trên 20 năm cùng cặp cuối tháng | [mã: L/seasonTime.ts:49–90] [mã: L/types.ts:223–246] | **G** với chuỗi 2013–2026. Khoảng 13 năm chỉ mở được median/min/max khi đủ mẫu. |
| Phân vị nhịp và Stage | ≥20 đoạn hợp lệ cùng loại | [mã: L/structureTime.ts:183–191] [mã: L/stageTime.ts:218–235] | **D/G**. Không quy đổi cứng thành số năm. Phải đếm số đoạn hợp lệ từng mã, hướng, khung và phương pháp. |
| Lịch giao dịch lịch sử | Phủ toàn bộ chuỗi tính toán | [mã: M/tradingCalendar/tradingCalendarService.js:1–6,33–40] [mã: M/tradingCalendar/vnHolidays.js:38–66] | **D**. Cần kiểm tra khoảng quan sát thật và tách ngày suy theo quy tắc. |
| Giá danh nghĩa, giá điều chỉnh, sàn, lịch sử giao dịch | Cùng thời kỳ cần đánh giá, tốt nhất có phiên bản theo ngày | [mã: M/store/localStore.js:8,23,65–69,145–147,251–268] [mã: M/store/warehouse.js:20–35,101–106] | Có lớp lưu trữ. [chưa mở] Chưa đo số năm tồn tại trên Railway. `warehouse` là cơ chế lưu/cache, không tự chứng minh có đủ dữ liệu. |
| Lịch KQKD và GDKHQ | 10 sự kiện cùng loại tương ứng khoảng 2,5 năm nếu đủ bốn quý/năm hoặc 10 năm nếu một lần/năm | [mã: M/fundamentals/eventStudyService.js:17,71–84,92–97] [mã: M/events/exDateStudy.js:41–46,65–68] | **D/G**. Sự kiện KQKD của job được lọc từ kỳ 2021-03-31. Điều kiện thật còn phụ thuộc ngày công bố và cửa sổ đầy đủ. |
| Ngành và thành phần chỉ số lịch sử | Từng phiên trong toàn kỳ so sánh | [mã: M/sectors/icbTaxonomy.js:8–14,36] | Có phân ngành. [chưa mở] Chưa chứng minh lịch sử thành viên point-in-time. |
| Nội phiên | Hồ sơ hiện tại cần tối thiểu 10 phiên đủ điều kiện, lấy tối đa 20 phiên trước | [mã: M/flowPressureService.js:18–19,103–113] | **D**, dùng nguồn flow. Không suy nội phiên từ OHLCV ngày. |
| Đáo hạn phái sinh, cơ cấu chỉ số | Khoảng 2 năm cho ≥20 kỳ tháng, 5 năm cho ≥20 kỳ quý, tùy loại thực tế | [chưa mở] Chưa xác nhận bộ lịch phiên bản hóa trong repo | **G**. Cần lịch thực tế, ngày thông báo, ngày hiệu lực và thay đổi ngày. |
| Tết, hiệu ứng năm | 10 năm chỉ đủ mô tả sơ bộ 10 mùa, 20 năm mới có 20 mùa | [mã: M/tradingCalendar/vnHolidays.js:38–66] | **G** về cỡ mẫu độc lập. Năm phiên quanh một kỳ Tết không được tính thành năm mùa Tết. |
| Snapshot nghiên cứu | 2013–2024 theo thiết kế | [mã: G1:580–586,675–678] | [chưa mở] Snapshot ngoài repo chưa được kiểm tra. Cần manifest, phiên bản, checksum và phạm vi nguồn. |

### Kiến trúc dữ liệu khuyến nghị [suy luận]

1. **Lớp hiện tại** giữ chuỗi TA 750 D để biểu đồ, tuổi gần đây và chỉ số hiện hành nhất quán.
2. **Lớp lịch sử cùng cơ sở giá** thử TA 5 năm cho Stage W và thống kê trung hạn.
3. **Lớp lịch sử dài** dùng một yêu cầu Elliott D khi cần, gộp W/M cục bộ, hiển thị rõ nguồn, ngày đầu/cuối, độ phủ và sai khác với TA.
4. **Lớp nghiên cứu** dùng snapshot đã khóa và dữ liệu sự kiện có thời điểm biết. Không chạy nghiên cứu toàn thị trường trong mỗi lần mở bảng.

Nếu dùng hai lớp cho cùng một chỉ số, phải ghi rõ chuỗi nào tạo giá trị hiện tại và chuỗi nào tạo phân bố tham chiếu. Không ghép giá thô qua một mối nối chưa đối chiếu.

---

## 6. Các quy luật thời gian có thể định lượng

### 6.1. Quy ước nghiên cứu

[suy luận] Các ngưỡng mới dưới đây là đề xuất tối thiểu để **mô tả**, chưa phải bằng chứng đủ công suất kiểm định.

- `C_t` là giá đóng cửa điều chỉnh hợp lệ. `r_t = ln(C_t/C_{t−1})`.
- `L_i` là độ dài nhịp hoặc Stage hoàn tất. Tách theo mã, khung, phương pháp, hướng hoặc loại Stage.
- `a` là tuổi tại thời điểm đánh giá. `k_i` là phiên hệ thống biết kết quả.
- Chỉ lấy dữ liệu và sự kiện đã biết tại thời điểm xét. Loại đoạn đầu bị cắt, xử lý riêng đoạn cuối chưa kết thúc.
- Mỗi phép thử mới cần chốt trước nhóm, cửa sổ, biến đích, đối chứng, cỡ mẫu, công suất và seed. Tối thiểu 2.000 hoán vị cho phép thử mới, bootstrap theo cụm phù hợp và điều chỉnh đa kiểm định theo họ. [mã: G1:619–626]
- Phát triển trên 2013–2020 nếu snapshot bắt đầu năm 2013. 2021–2024 chỉ báo cáo độ ổn định. **Không chỉnh tham số bằng dữ liệu 2025+.** Tập khóa chỉ chạy theo đăng ký. [mã: G1:574–586]
- Tất cả tính năng mới sau cờ. Mặc định giữ nhãn **“Mô tả, chưa kiểm định”**. Chỉ chuyển nhãn khi đúng giả thuyết, phiên bản, khung và phép kiểm đã đăng ký đạt.

### 6.2. Quy luật từ một mã và lịch

| Quy luật | Công thức và câu hỏi trả lời | Điều kiện mẫu đề xuất | Chống nhìn trước và placebo | Nhãn |
|---|---|---|---|---|
| **Q1. Độ dài nhịp có lặp lại không?** | `CV = sd(L)/mean(L)`, `MAD/median(L)`, `ρ₁ = Spearman(L_i,L_{i−1})`. Độ dài có tập trung và phụ thuộc nhịp trước không? | ≥10 đoạn cho median, ≥20 cặp hợp lệ cho tương quan mô tả | Chỉ dùng nhịp đã xác nhận. Xáo thứ tự trong cùng nhóm để kiểm `ρ₁`. Với CV, so chuỗi giá giả theo khối chạy lại engine nhận nhịp. | Mô tả, chưa kiểm định |
| **Q2. Tỷ lệ thời gian nhịp điều chỉnh** | `R_i = L_i/L_{i−1}`. Báo cáo median, P25/P75, tỷ lệ `R<1`. | ≥10 cặp cho median, ≥20 cho phân bố đầy đủ | Chỉ tính cặp đã kết thúc, cùng cấp nhịp. Ghép giả các nhịp tăng/giảm trong cùng chế độ. Fibonacci là giả thuyết riêng TC-3. | Mô tả, chưa kiểm định |
| **Q3. Tuổi và thời gian còn lại trong lịch sử** | Với các đoạn đã tồn tại đến tuổi `a`, tính `P(L≤a+h ∣ L>a)` và trung vị `L−a`. Có kiểm duyệt thì dùng `1−S(a+h)/S(a)` với Kaplan–Meier. | Đề xuất ≥20 đoạn còn trong tập rủi ro tại `a`, ≥10 kết thúc quan sát được trong cửa sổ để công bố tỷ lệ mô tả | Định nghĩa kết thúc theo phiên xác nhận nếu dùng cho quyết định. Không coi đoạn đang chạy là đã kết thúc. Placebo xáo tuổi trong cùng Stage/hướng, so tần suất nền. | Chỉ hiện thống kê lịch sử khi đủ mẫu. Dự báo Stage cần TC-2 |
| **Q4. Stage nào thường theo sau?** | `P_ij=N(i→j)/Σ_j N(i→j)` và median thời gian ở Stage `i` trước mỗi loại chuyển đổi | ≥20 lần rời Stage `i` cho tỷ lệ mô tả, hiện `n` từng nhánh | Chuyển trạng thái chỉ tính khi đã xác nhận. Hoán vị trình tự đoạn với ràng buộc chuyển hợp lệ, bảo toàn tần suất và thời lượng biên. | Mô tả, chưa kiểm định |
| **Q5. Độ trễ xác nhận** | `lag_i=confirmedIndex_i−pivotIndex_i`. So median, P75 và `lag_i/L_i` hồi cứu | ≥10 lần xác nhận cho median, ≥20 cho P75 | Dùng chỉ số xác nhận thực. So độ trễ giữa các nhóm bằng hoán vị nhãn nhóm trong cùng chế độ. Không lấy `L_i` tương lai cho nhịp hiện hành. | Mô tả, chưa kiểm định |
| **Q6. Chu kỳ trội có bền không?** | Giữ `P_t` hiện hữu. Đo `abs(log(P_{t+h}/P_t))`, tỷ lệ tái lập trong ±20% và sức mạnh phổ | Khởi động 151 D/101 W. Đề xuất ≥10 cặp đoạn tách biệt cho mô tả tái lập, mỗi đoạn đủ quan sát nhiều vòng P | Chốt P trên tiền tố, đánh giá đoạn sau tách biệt. Hoán vị lợi suất theo khối, dựng lại chuỗi giá và chạy lại toàn bộ phép tìm P. | Mô tả. TC-1 riêng, H-ENS-3 riêng |
| **Q7. Thứ và vị trí phiên trong tháng** | `Δ_g=median(r_t∈g)−median(r_t∉g)` trên cùng thời kỳ. Nhóm thứ, tuần trong tháng, phiên đầu/cuối tháng | ≥20 lần mỗi nhóm, báo thêm số tháng độc lập | Không dùng ngày giao dịch tương lai để xác định “phiên cuối” khi mô phỏng. Placebo đổi nhãn trong cùng tháng hoặc dịch khối tuần hợp lệ. | Mô tả, chưa kiểm định |
| **Q8. Tháng, quý và chuyển năm** | Lợi suất từ hai kỳ đóng liên tiếp. `Δ_g` so các kỳ còn lại, tỷ lệ dương và độ ổn định dấu qua năm | ≥10 quan sát cho median, ≥20 cho bộ thống kê đầy đủ. Cuối quý cần khoảng 5 năm nếu gộp bốn quý, từng quý riêng cần khoảng 20 năm cho 20 mẫu | Loại kỳ đang chạy. Hoán vị vị trí trong năm, bootstrap theo năm. Giữ nguyên ô thiếu dữ liệu. | Mô tả, chưa kiểm định |
| **Q9. Hiệu ứng Tết và ngày nghỉ** | `R_pre=Σr_{−h…−1}`, `R_post=Σr_{1…h}` quanh kỳ nghỉ. So chênh lệch với tuần thông thường cùng mùa | ≥10 kỳ nghỉ độc lập cùng loại cho mô tả sơ bộ. ≥20 kỳ cho phân bố đầy đủ | Chốt `h` trước. So ngày giả cùng thứ, tháng, độ dài nghỉ khả dĩ. Gom cụm theo kỳ nghỉ và năm. | Mô tả, chưa kiểm định |
| **Q10. Thời gian dưới đỉnh và phục hồi** | `DD_t=C_t/max_{s≤t}C_s−1`. `T_rec` là số phiên từ đỉnh tới lần đầu quay lại đỉnh cũ. Hiện thời gian hiện tại dưới đỉnh, mức giảm và median phục hồi lịch sử. | Giá trị hiện tại tính được ngay. ≥10 đợt hoàn tất cho median, kèm số đợt chưa phục hồi | Tính đỉnh lũy kế theo tiền tố. Đợt chưa phục hồi xử lý kiểm duyệt. So chuỗi lợi suất giả theo khối bảo toàn cụm biến động. | Mô tả, chưa kiểm định |
| **Q11. Hiệu ứng quanh sự kiện doanh nghiệp** | Một mã có thể dùng `Σr` quanh ngày công bố/GDKHQ và chênh lệch so các cửa sổ giả. CAR theo mô hình thị trường cần thêm VN-Index. | Đề xuất ≥10 sự kiện cùng loại để mô tả trung vị, còn lại hiện từng sự kiện. Engine CAR cần ≥60 phiên ước lượng hợp lệ trong `[−130,−11]`. | Phân biệt ngày công bố, ngày hiệu lực và ngày hệ thống biết. Loại cửa sổ chồng lấn, ngày dự kiến chưa xảy ra. Placebo cùng thứ và mùa công bố. | Mô tả, chưa kiểm định |
| **Q12. Áp lực quanh T+n** | Với ngày gốc xác định trước, đo lợi suất và KL bất thường tại `t+2`, `t+3` so nền lịch sử cùng mã | ≥20 ngày gốc độc lập cùng định nghĩa. Tách từng quy ước thanh toán | Ngày gốc chỉ dùng thông tin đã biết, tính theo lịch thị trường. So ngày giả cùng thứ, cùng chế độ và KL nền. | Mô tả. Không gọi biến động quan sát được là bán hàng T+ nếu thiếu dữ liệu giao dịch nhà đầu tư |
| **Q13. Nhịp nội phiên** | `RVOL_j=V_j/median(V_{d,j})`, biến động ô `abs(log(C_j/O_j))`, phân vị theo ô cùng sàn | Giữ 10–20 phiên cho hồ sơ hiện hữu. Đề xuất ≥20 phiên hợp lệ cho biến động bổ sung | Chỉ dùng ô đã hoàn tất và phiên trước. Hoán vị theo phiên nguyên vẹn hoặc dịch vị trí ô trong pha giao dịch tương thích. | Mô tả. Dự báo KL cần TC-7 |

Nguồn thực thi Q1–Q6, Q10 gồm [mã: L/structureTime.ts:116–229] [mã: L/stageTime.ts:139–265] [mã: L/cycleTime.ts:75–188]. Q7–Q9 dùng [mã: L/seasonTime.ts:94–203] [mã: M/seasonality/strength.js:24–74]. Q11–Q13 dùng [mã: M/fundamentals/eventStudy.js:14,44–65] [mã: L/calendarTime.ts:90–155] [mã: M/flowPressureService.js:103–136].

### 6.3. Các quy luật cần thêm nguồn

| Quy luật | Định lượng | Điều kiện cần |
|---|---|---|
| Dẫn/trễ so với VN-Index | [suy luận] `ρ(k)=corr(r_mã,t,r_index,t−k)`. Chênh lệch pha dùng `atan2(sin(φ₁−φ₂),cos(φ₁−φ₂))` khi hai P tương thích. | Căn ngày đóng chung, chốt tập trễ trước. Kiểm max tương quan trên toàn tập trễ bằng dịch vòng một chuỗi theo khối. Không chọn trễ tối ưu rồi báo p đơn lẻ. |
| Dẫn/trễ so ngành | [suy luận] Chênh ngày xác nhận Stage và tỷ lệ phiên cùng Stage với chỉ số ngành | Chỉ số ngành đúng thành phần theo ngày. Loại hoặc kiểm soát ảnh hưởng tự đóng góp của chính mã. |
| Ngày đáo hạn và cơ cấu chỉ số | [suy luận] `ΔR`, `ΔKL`, biên độ giá quanh ngày thông báo và ngày hiệu lực, mỗi loại đo riêng | Lịch chính xác, có `knownAt`, ≥20 kỳ độc lập cho phân bố mô tả. So ngày giả cùng thứ và vị trí tháng. [chưa mở] Nguồn lịch. |
| Hội tụ có tạo giá trị tăng thêm? | [suy luận] So kết quả của giao hai họ với nguồn đơn tốt nhất đã chốt trước | TC-6 yêu cầu ≥200 sự kiện không chồng, lift ≥1,15 và cận dưới KTC95% >1. [mã: G1:616] |

### 6.4. Những điều không được gọi là quy luật đã chứng minh

- **[suy luận] Phân vị cao không đồng nghĩa sắp đảo chiều.** Cùng phân vị tuổi có thể tồn tại các phân bố phần đuôi rất khác nhau.
- **[suy luận] Chu kỳ 44 phiên không đồng nghĩa 44 phiên sẽ lặp lại một lần.** Đây là kỳ trội trong miền tìm kiếm của mô hình.
- **[suy luận] Độ ổn định 100% không tương đương 100% khả năng dự báo đúng.** Với 155 W và ngưỡng 101 W, nhiều nhất chỉ có 54 ước lượng P trước thời điểm hiện tại, lại chồng lấn mạnh. [mã: L/cycleTime.ts:120–147]
- **[suy luận] KTC không chứa 0 hoặc q≤0,10 chưa đủ công bố tín hiệu.** TC-4 còn yêu cầu vượt VN-Index sau phí, đúng dấu ít nhất 3/4 năm đánh giá và điều kiện kiểm định đặt trước. [mã: G1:614]
- **[suy luận] TC-2 không tự áp dụng cho ví dụ nhịp giảm 30 phiên, kết thúc sau 10 phiên của C4.** TC-2 trong thiết kế đánh giá kết thúc Stage trong 20 D và yêu cầu ≥500 quan sát độc lập. [mã: G1:612]

Cổng H-ENS-3 hiện hữu phải giữ nguyên `n≥30`, lift ≥1,2 và cận dưới KTC90% >1. Khung D không thuộc phạm vi phép kiểm này. [mã: Q/cycle3d/validate/evaluate.ts:164–166] [mã: L/cycleTime.ts:183–187]

---

## 7. Năm nâng cấp nên làm trước

Xếp hạng [suy luận] dựa trên số câu hỏi người dùng được giải quyết, khả năng tận dụng dữ liệu sẵn có, chi phí bổ sung và rủi ro diễn giải sai. Đây là đánh giá thiết kế, chưa phải kết quả thử nghiệm người dùng.

| Hạng | Nâng cấp | Giá trị và chi phí | Tiêu chí nghiệm thu định lượng |
|---|---|---|---|
| **1** | **A thành phần trả lời nhanh, B/C mở rộng lịch sử và độ trễ** | Rất cao, thấp. Dùng dữ liệu đang có, 0 route mới. Sửa ngay a1, a6, b5, b6, d1, d4. | Hiện đủ n, tuổi từ xác nhận, vị trí lịch sử và lý do thiếu. ≥90% người thử trả lời đúng Stage, tuổi nhịp, mốc gần nhất trong 20 giây theo G1:563. |
| **2** | **Lịch sử dài theo nhu cầu, kiểm soát cơ sở giá** | Rất cao, trung bình. Thử TA 5 năm rồi Elliott D cho thống kê dài. Tối đa một yêu cầu giá bổ sung tại mỗi lần chọn nguồn. | Đo tỷ lệ mã có ≥220 W, số ô tháng đạt 10/20, số nhóm nhịp đạt 20. Không xuất hiện dữ liệu tương lai hoặc thay đổi chart gốc. |
| **3** | **F/G thành lịch sự kiện và lịch thanh toán dùng được** | Cao, thấp. Bổ sung ngày họp có sẵn, loại quyền, trạng thái nguồn độc lập, giao khoảng T+n, nhảy chart và xuất lịch. | 0 route mới cho phần dữ liệu đã có. Một nguồn lỗi không xóa nguồn còn lại. Không hiện ngày xung đột như đã xác nhận. |
| **4** | **Chuẩn hóa độ tin cậy mùa vụ và chu kỳ** | Cao, thấp đến trung bình. Tận dụng Wilson, phân bố P, lý do `KHONG_RO`, phép so nền. | 100% ô có n và trạng thái đủ mẫu. Tất cả tỷ lệ kèm mẫu số. Kiểm 9/10/19/20 mẫu. Không công bố p/q nếu chưa chạy đúng phép kiểm. |
| **5** | **Thời gian dưới đỉnh, phục hồi và so trạng thái với VN-Index** | Cao, trung bình. Tính cục bộ trên 750 D, benchmark đã tải. | Hiện thời gian dưới đỉnh, số đợt hoàn tất/chưa phục hồi, tuổi Stage hai chuỗi theo ngày đồng bộ. 0 yêu cầu VN-Index trùng. |

### Mẫu câu trả lời nên có ở A

Các mẫu dưới đây dùng biến thay thế, không phải số đo HPG.

- **Nhịp hiện tại:** “Nhịp giảm đã qua `{a}` phiên, xác nhận cách đây `{b}` phiên. Phân vị `{p}` trong `{n}` nhịp giảm cùng cấp.”
- **Giai đoạn:** “Stage `{s}` đã kéo dài `{a}` phiên. Trung vị lịch sử `{m}` phiên trên `{n}` giai đoạn hoàn tất.”
- **Độ trễ:** “Cực trị được xác nhận sau `{k}` phiên. Trung vị độ trễ cùng loại `{m}` phiên.”
- **Khung lớn:** “MTF3-W có `{n}/220` tuần đóng. Weinstein MA30 tuần hiện ở `{s}`.”
- **Sự kiện:** “Đang trong khoảng KQKD dự kiến, còn `{n}` phiên đến cuối khoảng. Ngày thanh toán giả định nằm `{trước/trong/sau}` khoảng này.”
- **Thiếu dữ liệu:** “Có `{n}` quan sát tháng, cần 10 để hiện trung vị. Hiện chưa đủ mẫu.”

[suy luận] Mỗi câu chỉ hiện khi đủ điều kiện của trường tương ứng và phải giữ nhãn **“Mô tả, chưa kiểm định”**. Với phân vị giữa hạng hiện hành, nên dùng từ “phân vị” thay cho “dài hơn đúng X%” để tránh sai khi có giá trị đồng hạng. [mã: L/types.ts:235–246]

### Ba nâng cấp nên hoãn

| Hạng | Nâng cấp | Lý do định lượng |
|---|---|---|
| **1** | Dự báo ngày đảo chiều, Fibonacci thời gian và xác suất kết thúc cá nhân | H-ENS-3 chưa mở cổng. TC-3 cần ≥200 sự kiện, TC-2 cần ≥500 quan sát độc lập. Số nến không thay thế được số sự kiện độc lập. [mã: G1:610–613] |
| **2** | Mở rộng hàng loạt hiệu ứng Tết, đáo hạn, cơ cấu và hội tụ thành tín hiệu | 750 D chỉ cho khoảng ba mùa Tết. Nguồn lịch chuyên biệt chưa xác nhận. TC-6 cần ≥200 sự kiện không chồng. [mã: G1:616] |
| **3** | Xây lại toàn bộ 3D hoặc thêm engine tính toán nặng trên Gateway | Chưa có bằng chứng 3D làm giảm khả năng đọc. Nên đo tác động lên thời gian trả lời trước. Ngân sách thiết kế giới hạn tác vụ đồng bộ UI 50 ms, RSS tăng đỉnh 20 MB. [mã: G1:233–242,560–563] |

---

## 8. Điều chưa chắc và phép kiểm Claude cần chạy

### 8.1. Phạm vi chưa xác nhận

| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| Chưa đo lại HPG, FPT, VNM, SHS trên production | Cao | [chưa mở: C4:9–16,20–25] | Kiểm tra phản hồi thực, ảnh chụp, ngày dữ liệu và tổng n tháng. |
| Chưa xác nhận số năm thật trong localStore, warehouse và snapshot ngoài repo | Cao | [mã: M/store/localStore.js:145–147,267–268] [chưa mở: G1:675–677] | Lập manifest theo mã và nguồn. |
| Chưa chứng minh giá Elliott, TA, quyền và lịch sử sàn đúng tại thời điểm hồi phát | Cao | [mã: L/timeContext.ts:375–383] | Đối chiếu snapshot nhiều phiên bản và mã có thay đổi quyền/sàn. |
| Chưa xác nhận nguồn lịch đáo hạn, cơ cấu và lịch sử thành viên ngành | Cao | [chưa mở] Chưa tìm thấy nguồn chuyên biệt trong phạm vi tìm kiếm | Kiểm kê provider, job, schema và `knownAt` trước khi thiết kế route. |
| Chưa đo tỷ lệ H trống, độ phủ phân vị và công suất thống kê từng quy luật | Cao | [chưa mở] Chưa chạy trên tập nhiều mã | Đo theo phương pháp, khung, hướng và thời kỳ. |
| Chưa kiểm tra quy chế chuyển tiếp thanh toán 2022 ngoài mã dự án | Trung bình | [mã: L/calendarTime.ts:108–111] [chưa mở: G1:679] | Kiểm chứng trước khi mô tả là lịch thanh toán thực tế. |
| Chưa chạy test, benchmark worker, RSS hoặc thử nghiệm khả dụng trong lượt rà soát này | Ghi chú | [chưa mở] Kết quả thực thi | Thực hiện các phép kiểm dưới đây. |

### 8.2. Lệnh kiểm tra hồi quy có sẵn

Chạy từ `global-quanta/`.

| Phạm vi | Lệnh |
|---|---|
| Model và giao diện Thời gian | `npx vitest run src/lib/time-center tests/time-center` |
| Kiểm kiểu | `npx tsc --noEmit` |
| Lịch sử dài | `node --test backend/test/elliottHistory.test.js` |
| Mùa vụ | `node --test backend/test/seasonality.test.js backend/test/seasonalityV2.test.js backend/test/seasonalityValidate.test.js` |
| Sự kiện | `node --test backend/test/eventStudy.test.js backend/test/exDateStudy.test.js` |
| Nội phiên và lịch | `node --test backend/test/flowPressureApi.test.js backend/test/flowPressureStore.test.js backend/test/tradingCalendar.test.js` |

[mã: L/cycleTime.test.ts:39–81] [mã: L/stageTime.test.ts:36–83] [mã: tests/time-center/TimeCenterPanel.test.tsx:332–384,544–566]. Các lệnh trên là phép kiểm đề nghị, chưa có kết quả mới.

### 8.3. Ma trận kiểm chứng từng kết luận

| Mã cần xác nhận | Phép đo cụ thể | Tiêu chí chấp nhận hoặc bác bỏ |
|---|---|---|
| **F1, F4, a2** | Trên cùng ngày chốt, gọi `GET /api/market/ta-series?ticker=HPG&range=5y&limit=750`, lặp với `limit=2500`, rồi `GET /api/market/elliott/history?symbol=HPG&tf=D`. Ghi số dòng đầu vào, `nD/nW/nM`, ngày đầu/cuối, `stale`, `gaps`. | Báo riêng số nến nguồn, số nến đã đóng và số bị loại. Kiểm `Σn_tháng = completedMonths`. |
| **F2, F3** | Mở DevTools, thử ma trận Wyckoff Pro bật/tắt × D/W/M × live/replay. Kiểm request history, `historyForTicker`, số phần tử `job.bars` và `model.context.closedDaily`. | Trong mã hiện tại, history không thay độ dài model. Sau nâng cấp, nguồn dài chỉ hoạt động khi được chọn và hợp lệ. |
| **a1, a6, b3, c1–c2** | Trên 30–60 mã gồm mã mới, thanh khoản thấp và mã lâu năm, đếm số nhịp từng hướng/cấp trước `slice(-8)`, số Stage trước `slice(-12)`, số còn trong tập rủi ro ở từng tuổi. | Báo tỷ lệ mã đạt ≥10, ≥20 và số cặp liên tiếp. Bác bỏ khẳng định lịch sử dài luôn đủ mẫu nếu có nhóm không đạt. |
| **X1, F1** | So phần chồng TA–Elliott sau chuẩn hóa đơn vị. Đo median/P95/max sai lệch lợi suất, tỷ lệ ngày khớp, điểm nhảy cơ sở giá và sai khác Stage/pivot. | Các mối nối bất thường phải được giải thích. Dùng `seamCheck` hiện hữu làm đối chiếu ban đầu, không mặc nhiên áp dụng ngưỡng đó cho hai cơ sở giá khác nhau. |
| **X2, a7** | So W/M gộp từ D với W/M history trên 10 mã, cả tuần nghỉ lễ và tháng đổi năm. Đếm ngày thiếu trên lịch Gateway và lịch quy tắc. | Nến khung lớn chỉ dùng từ kỳ sau. Không tạo lợi suất qua kỳ thiếu. Báo phần lịch ngoài phạm vi xác minh. |
| **a3, X3–X6, d5** | Thử corp có dữ liệu/KQKD lỗi, chiều ngược lại, AGM chỉ có `meeting`, `CONFLICT`, lịch ước tính đang diễn ra, thiếu nguồn tạm ngừng, ngày thanh toán trùng sự kiện. | Nguồn tốt vẫn đọc được, không hiện ngày xung đột như chắc chắn, không dùng số âm làm đếm ngược và không xác nhận tạm ngừng khi thiếu nguồn. |
| **a4, c5** | Kiểm Network trước/sau khi mở bảng, căn chuỗi mã và benchmark bằng ngày. Thử một chuỗi thiếu phiên, một chuỗi stale, giá trị P khác xa nhau. | Không có yêu cầu benchmark trùng khi đã có dữ liệu. Không ghép đơn thuần theo vị trí mảng. |
| **a5** | Chạy trên ≥60 mã và ≥12 ngày chốt lịch sử có snapshot hợp lệ. Đếm số mốc theo họ, số bị loại, số khoảng giao, số trường hợp chỉ có một họ. | Có phân mẫu riêng cổ phiếu và chỉ số. Chỉ kết luận H hiếm sau khi có tỷ lệ và mẫu số. |
| **b1, b5–b7, c3** | Dùng mẫu nhân tạo `n=9,10,19,20`, có giá trị bằng nhau, thiếu tháng, tháng chỉ có nến tới ngày 20. Đối chiếu Wilson, min/max, phân vị và nhãn. Chạy hoán vị theo khối trên snapshot nghiên cứu phù hợp. | KTC và khoảng phân bố phải được ghi đúng tên. Không kết luận không có hiệu ứng chỉ vì chưa đủ mẫu. |
| **b2, Q6** | Dùng chuỗi 150/151 D, 100/101 W, 155 W, chuỗi nhiễu và chuỗi có chu kỳ tổng hợp. Ghi P, sức mạnh, `periodHistory.n`, stability và trạng thái. | Xác nhận có thể ổn định cao nhưng sức mạnh thấp. `window` tiếp tục `na` trước khi cổng đạt. |
| **b4, c4** | So `reactions` từ chi tiết KQKD với cache `event-study.json.gz` và `summary.events` GDKHQ. Đếm `DISCLOSURE`, `insufficient`, số phiên sau sự kiện, CAR null và cửa sổ đầy đủ. | Không dùng số hàng trả về làm bằng chứng đủ mẫu. Không cộng gộp ngày ước tính với ngày công bố thật. |
| **c6–c7** | Tạo chuỗi đỉnh mới, giảm, hồi phục, giảm chưa hồi phục. Hồ sơ nội phiên thử 9/10/20 phiên trước, đổi sàn và phiên đối soát lỗi. | Đợt chưa phục hồi được ghi riêng. Hồ sơ không lấy phiên hiện tại vào mẫu và không vẽ dữ liệu thiếu thành 0. |
| **d1–d4, d6** | Thử nghiệm có đối chứng với người dùng. Yêu cầu tìm tuổi đã biết, mức bất thường, Stage W, mốc tiếp theo và ngày thanh toán. So bản hiện tại, bản mở thông tin và bản có/không có 3D. | Đo tỷ lệ đúng, thời gian trung vị/P95, số lần mở mục thu gọn và số lần hiểu nhầm phân vị thành xác suất. Mục tiêu ban đầu theo G1:563. |
| **X8–X9 và hiệu năng** | So tiền tố tại nhiều ngày chốt với cùng snapshot, đổi mã nhanh, bật/tắt dock, thử bố cục classic và workspace. Đếm worker, request, byte, CPU, heap, RSS và thời gian từ mở tới hiển thị với 750/1.250/3.481 D. | Dữ liệu tương lai không thay kết quả tiền tố cùng phiên bản. Không hiển thị kết quả mã cũ. Đối chiếu ngân sách G1:233–242,560–563. |

### 8.4. Thứ tự quyết định sau khi kiểm

1. **Chấp nhận ngay về mặt thiết kế** các cải tiến khai thác trường đã có, làm rõ chất lượng, phân biệt ngày biết, trạng thái nguồn và liên kết lịch.
2. **Chấp nhận có điều kiện** lịch sử dài sau đối chiếu đơn vị, cơ sở giá, độ phủ lịch, tỷ lệ đủ mẫu và chi phí.
3. **Bác bỏ** khẳng định 3.481 D tự giải quyết mọi thiếu hụt, khẳng định bảng chưa có phân bố/lịch sử, định nghĩa `partial` chỉ bằng cỡ mẫu và kết luận mùa vụ không có ý nghĩa khi chưa đo.
4. **Chưa kết luận** về giá trị dự báo của các quy luật mới. Giữ cờ riêng, nhãn mô tả và quy trình kiểm định đã khóa.

**Kết luận cuối [suy luận]:** Giá trị có thể cải thiện ngay trên 750 D là giúp người dùng biết trạng thái hiện tại đã kéo dài bao lâu, hệ thống biết từ khi nào, khác lịch sử ra sao, dữ liệu đáng tin đến mức nào và mốc nào cần theo dõi tiếp. Lịch sử dài mở rộng khả năng trả lời các câu hỏi đó. Kiểm định riêng mới quyết định liệu một đặc điểm thời gian có đủ bằng chứng để được gọi là quy luật dự báo.
