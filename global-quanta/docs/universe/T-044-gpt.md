<!-- T-044 · GPT (Codex CLI) · 2026-12-18 08:35 UTC -->

## T-044 — Kết quả rà soát tập mã phân tích

**Xác nhận số 264 là phù hợp với logic mã nguồn và số liệu production ngày 18/12/2026 do Claude cung cấp.** Có một điểm quan trọng cần đính chính trong mô tả nhiệm vụ T-044. Siêu Quét yêu cầu tối thiểu **50 nến**, còn 260 là độ dài cửa sổ lịch sử được tải.

| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| **Xác nhận phép tính 264 mã.** 266 mã đạt thanh khoản, cộng 1 mã chỉ nhờ ghim thành 267 mã. HGI (28), DVV (32), AMY (18) đều dưới 50 nến. Còn 264 mã. API trả nguyên số phần tử đã quét. | Ghi chú | `global-quanta/backend/src/market/scanner/scannerJobs.js:328-339,371-390`<br>`global-quanta/backend/src/market/scanner/scanEngine.js:62-67,143-145`<br>`global-quanta/backend/src/routes/market.js:281-289` | Sửa mô tả T-044 từ “loại mã dưới 260 nến” thành “đọc tối đa 260 phiên, loại mã dưới 50 nến”. |
| **Top 300 là cận trên.** Vòng chọn dừng ngay khi gặp GTGD bình quân dưới 1 tỷ hoặc đủ 300 mã. Sau đó mới hợp với tập ghim. | Ghi chú | `global-quanta/backend/src/market/scanner/universe.js:16-20,45-56` | Với dữ liệu đã đo, ngưỡng 1 tỷ đang quyết định số lượng. Chỉ tăng trần lên 500–600 sẽ không thêm mã. |
| **Trường `cutoff` có thể gây hiểu nhầm.** Job trả GTGD của mã hạng 300 hoặc mã cuối bảng xếp hạng, kể cả khi mã đó không đạt ngưỡng. | Trung bình | `global-quanta/backend/src/market/scanner/scannerJobs.js:279-284` | Tách `rankCutoff`, `effectiveCutoff`, `eligibleBeforeCap`, `excludedByCap`. Giá trị chính xác của mã cuối được chọn hiện chưa chắc vì thiếu bảng xếp hạng gốc. |
| **Thống kê `byLiquidity` và `pinnedOnly` có thể sai khi trần bắt đầu ràng buộc.** Mã ghim ngoài top N nhưng đạt ngưỡng vẫn được tính vào `byLiquidity`. Ngoài ra, thống kê dùng giá trị đã làm tròn. | Trung bình | `global-quanta/backend/src/market/scanner/universe.js:47-61`<br>`global-quanta/backend/src/market/scanner/scannerJobs.js:280-283` | Lưu lý do chọn từng mã ngay trong bước lựa chọn. Phân biệt đạt top N, đạt ngưỡng ngoài top N và chỉ được ghim. |
| **Phiên không giao dịch được tính bằng 0 khi xây tập mã.** Tổng GTGD từng mã chia cho 20 ngày chung có trong kho, kể cả ngày mã không có dòng dữ liệu. | Trung bình | `global-quanta/backend/src/market/scanner/universe.js:23-39`<br>`global-quanta/backend/src/market/scanner/scannerJobs.js:257-262` | Giữ mẫu số chung để đo khả năng giao dịch thực tế. Bổ sung số phiên có khớp, số phiên thiếu dữ liệu và ngày giao dịch đầu tiên để phân biệt nguyên nhân. |
| **Thanh khoản khi chọn mã và khi chấm điểm có thể khác nhau.** Engine dùng 20 nến gần nhất của riêng mã, có dự phòng `close × volume`. Bộ chọn dùng 20 ngày chung và `value` hoặc 0. | Cao | `global-quanta/backend/src/market/scanner/universe.js:28-39`<br>`global-quanta/backend/src/market/scanner/scanEngine.js:157-159` | Chuẩn hóa cách tính hoặc hiển thị rõ hai chỉ tiêu. Đặc biệt kiểm tra mã giao dịch gián đoạn vì điểm thanh khoản có thể cao hơn mức dùng để xét vào tập. |
| **Ghim 101 mã có thiên lệch lựa chọn.** Nguồn ghim gồm 17 mã cổ tức và danh sách Project A, có dự phòng danh sách ghim trước nếu nguồn Project A trả rỗng. Trong lần đo này chỉ một mã được thêm nhờ ghim. | Trung bình | `global-quanta/backend/src/market/scanner/universe.js:8-14,52-56,103-112`<br>`global-quanta/backend/src/market/scanner/scannerJobs.js:264-278` | 100 mã ghim còn lại đã thuộc nhóm thanh khoản. Mức tác động hiện tại đến số lượng nhỏ. Nên tách tập tham chiếu thống kê khỏi tập bắt buộc hiển thị và đo ảnh hưởng qua nhiều kỳ. |
| **Danh sách chỉ xây lại định kỳ hằng tuần.** Lịch thực thi là Chủ nhật 20 giờ, quét ngày giao dịch lúc 15 giờ 40. `refreshTaxonomy` chỉ đổi phân ngành. Có đường chạy thủ công và bootstrap có điều kiện khi chưa có hoặc tập cũ quá 8 ngày. | Trung bình | `global-quanta/backend/src/market/scanner/scannerJobs.js:219-227,404-412`<br>`global-quanta/backend/src/market/store/localBootstrap.js:39-44,77-80`<br>`global-quanta/backend/src/routes/market.js:1241-1247` | Mốc xây 13/12 phù hợp lịch. Theo lịch, lần tiếp theo là 20/12. Theo dõi tuổi tập mã và cảnh báo nếu bỏ lỡ kỳ xây. Bootstrap không bảo đảm tự sửa mọi trường hợp quá hạn. |
| **`/api/market/universe` là tập khác.** Mặc định hợp VN30, VN100 và mã cấu hình thêm. `getEodUniverse()` bổ sung mã đang theo dõi realtime. `syncEod` còn sử dụng checkpoint và chỉ số. | Ghi chú | `global-quanta/backend/src/market/config.js:52-57`<br>`global-quanta/backend/src/market/marketDataService.js:458-494`<br>`global-quanta/backend/src/market/jobs.js:23-27,57-75` | Không dùng số 100 của API này để suy ra giới hạn Siêu Quét. Không cần mở rộng EOD đại trà chỉ để tăng số mã scanner. |
| **Dữ liệu ngày scanner đã lấy cả ba sàn.** SSI `DailyStockPrice` phân trang theo sàn. Lọc mã đúng định dạng ba ký tự, ngày và các mức giá hợp lệ. Không giới hạn theo VN100. | Ghi chú | `global-quanta/backend/src/market/scanner/marketDaily.js:10-32,43-75`<br>`global-quanta/backend/src/market/scanner/scannerJobs.js:89-97,332-354` | Có thể thử các ngưỡng thanh khoản mới ngay trên dữ liệu ngày đang lưu. Kiểm tra thêm độ phủ, dòng bị loại và phiên thiếu theo sàn. |
| **260 nến thực sự là điều kiện tại một số bộ lọc khác.** Bộ lọc kỹ thuật mặc định yêu cầu 260 nến, giá từ 5.000 đồng, GTGD từ 5 tỷ và đúng phiên chung. Cấu trúc thị trường cũng bỏ mã dưới 260 nến. | Cao | `global-quanta/backend/src/market/strategies/technicalFilters.js:28,37-44,150-157`<br>`global-quanta/backend/src/market/structure/structureService.js:140-151` | Báo cáo riêng số mã có điểm Siêu Quét, đủ điều kiện TA, đủ điều kiện cấu trúc và có thể giao dịch. Hạ ngưỡng scanner chưa chắc tăng số mã có tín hiệu chiến lược. |
| **Mã ít lịch sử vẫn có thể làm lệch điểm.** Từ 50–64 nến, lợi suất 64 phiên được trả bằng 0. Dưới 200 nến, MA200 và phân loại xu hướng tương ứng là `null`. | Cao | `global-quanta/backend/src/market/scanner/scanEngine.js:143-171,185-191`<br>`global-quanta/backend/src/market/scanner/formulas.js:268-279` | Đánh dấu thiếu lịch sử RS, loại giá trị chưa đủ dữ liệu khỏi phân phối RS. Phân biệt lợi suất thực bằng 0 với lợi suất chưa tính được. |
| **BCTC định kỳ chỉ nạp cho tập scanner.** Mặc định tối đa 400 mã đến hạn mỗi lượt, hai mã song song, hai truy vấn VCI mỗi mã, lưu tối đa 20 quý. Lịch thứ Bảy 09 giờ chạy trước kỳ xây tập Chủ nhật. | Cao | `global-quanta/backend/src/market/scanner/scannerJobs.js:288-309,409-410`<br>`global-quanta/backend/src/market/scanner/vciFinancials.js:34-37,61-84` | Mã mới có thể phải chờ gần một tuần mới được nạp theo lịch. Nên nạp phần tăng thêm ngay sau khi xây tập, có hàng đợi và ưu tiên mã thiếu hoàn toàn. |
| **`remaining` của job BCTC có thể âm.** Công thức lấy số mã chưa có bản ghi trừ toàn bộ bản ghi cập nhật thành công, bao gồm cả mã đã có nhưng quá hạn. | Trung bình | `global-quanta/backend/src/market/scanner/scannerJobs.js:291-309` | Tách `missingBefore`, `refreshed`, `newlyLoaded`, `failed`, `pendingAfter`. Tránh dùng `remaining` hiện tại để đánh giá khả năng mở rộng. |
| **Thiếu BCTC không loại mã khỏi Siêu Quét.** FA có thể là `null`, Smart Score chia lại trọng số. Danh mục tự chọn còn có thể nạp BCTC ngoài tập scanner, tối đa 60 mã mỗi yêu cầu. | Trung bình | `global-quanta/backend/src/market/scanner/formulasV2.js:34-60`<br>`global-quanta/backend/src/market/scanner/customScan.js:13-23,70-94` | Theo dõi tỷ lệ FA thực sự tính được, độ mới và số quý. `fundamentalsCoverage` chỉ đếm bản ghi đã lấy, chưa bảo đảm chất lượng FA. |
| **Lịch sử điều chỉnh dài hạn có giới hạn riêng.** Scanner dùng dữ liệu ngày và sự kiện quyền, có dự phòng giá SSI. Cycle và Top 20 yêu cầu chuỗi điều chỉnh cộng dồn. Job bổ sung lịch sử bộ lọc mặc định tối đa 60 mã mỗi đêm. | Cao | `global-quanta/backend/src/market/scanner/scannerJobs.js:340-355`<br>`global-quanta/backend/src/market/universeSeries.js:13-35`<br>`global-quanta/backend/src/market/strategies/strategyJobs.js:83-116,121-124` | Đo tỷ lệ `ADJUSTED_CUMULATIVE`, tỷ lệ phải gọi `ta-series` và tồn đọng lịch sử theo từng nhóm mã mới. |
| **Mở rộng tập có thể đổi điểm của chính 264 mã hiện tại.** Breadth, RS, phân vị FA, thanh khoản và trạng thái thị trường được tính lại theo tập chấm điểm. Nhóm ngành đủ 8 mã còn có thể chuyển sang phân vị ngành. | Cao | `global-quanta/backend/src/market/scanner/scanEngine.js:79-119,183-197`<br>`global-quanta/backend/src/market/scanner/formulasV2.js:8,34-49` | Giữ cố định tập chuẩn trong giai đoạn thử nghiệm. So sánh thứ hạng, Top 20, trạng thái thị trường và tín hiệu của mã cũ trước khi đổi tập chuẩn. |
| **Nhiều chức năng cùng phụ thuộc `scanner:universe`.** Gồm nghiên cứu, TA, cấu trúc, Cổng 0, Cycle3D, Alpha, cổ tức, Elliott, Elite và Trading Matrix. Một số đọc cả tập, một số chỉ cần sàn hoặc giới hạn số mã. | Cao | `global-quanta/backend/src/market/research/researchJobs.js:85-88,208-216`<br>`global-quanta/backend/src/market/cong0/cong0Service.js:166-171`<br>`global-quanta/backend/src/market/cycle3d/cycle3dService.js:144-152`<br>`global-quanta/backend/src/market/alpha/alphaService.js:155`<br>`global-quanta/backend/src/market/events/dividendScreener.js:107-113`<br>`global-quanta/backend/src/market/elliott/scenarioLedger.js:29-38`<br>`global-quanta/backend/src/market/elliott/v4Ledger.js:13-21`<br>`global-quanta/backend/src/market/tradingMatrix/matrixService.js:272-278` | Tách tập theo mục đích trước khi mở rộng mạnh. Elliott v4 mặc định giới hạn 30 phần tử gồm VNINDEX, trong khi Elliott v3 đọc toàn bộ tập. |
| **Nến phút có thể là chi phí SSI lớn nhất khi mở rộng.** Nghiên cứu dùng tới 250 phiên, ưu tiên mã theo thanh khoản. Mặc định nạp tối đa 20 mã mới buổi chiều và 90 mã mới buổi tối. | Cao | `global-quanta/backend/src/market/research/researchJobs.js:1-5,42-44,112-150,539-545` | Tách tập nghiên cứu nến phút khỏi tập theo dõi ngày. Đặt ngân sách nạp lịch sử và theo dõi số mã còn chờ. |
| **Stream có giới hạn độc lập.** Mặc định 500 mã duy nhất toàn hub, tối đa 50 mã mỗi shard. Ghi tick nền mặc định 0 mã, nếu bật thì chọn top theo thanh khoản. | Trung bình | `global-quanta/backend/src/market/config.js:52-54`<br>`global-quanta/backend/src/market/stream/streamHub.js:149-162,355-359`<br>`global-quanta/backend/src/market/scanner/tickFlowService.js:57,87-95` | Việc tăng tập scanner không tự đăng ký stream cho toàn bộ mã. Mức cấu hình stream thực tế trên Railway chưa chắc. Cần giữ dung lượng cho người dùng đang theo dõi realtime. |
| **Thiên lệch sống sót trong backtest.** SQ dùng VN100 hiện tại. CF3 dùng tập scanner 280 mã và tự ghi nhận thiên lệch. Pring công bố kết quả trên 269 mã. Quy tắc đủ điều kiện tại ngày d không tự khắc phục việc chọn danh sách ban đầu theo hiện tại. | Cao | `global-quanta/backend/src/market/scanner/SQ-prereg.md:15-25,70-71`<br>`global-quanta/backend/src/market/cycles/CF3-prereg.md:6,54`<br>`global-quanta/backend/src/market/strategies/pring/P3-prereg.md:4-10`<br>`global-quanta/backend/src/market/strategies/pring/validation.js:1-2` | Không coi kết quả trên 100, 269 hoặc 280 mã là bằng chứng trực tiếp cho tập mới. Nguồn thành phần lịch sử đầy đủ của Pring chưa chắc. Cần kiểm định lại với danh sách đúng từng thời điểm. |
| **Nghiên cứu có thể thay đổi lại lịch sử khi đổi tập hiện tại.** `researchSignals` lấy danh sách hiện tại, dựng lại breadth và regime tối đa 330 phiên. `baselineStats` cũng dùng danh sách hiện tại cho dữ liệu quá khứ. | Cao | `global-quanta/backend/src/market/research/researchJobs.js:208-220,505-519` | Lưu phiên bản thành phần theo ngày hiệu lực. Khi tái tính dữ liệu quá khứ, sử dụng tập có hiệu lực tại từng ngày thay vì áp dụng danh sách mới cho toàn bộ lịch sử. |
| **Chuyển sàn HNX → HOSE.** Mã nguồn có cửa sổ miễn kiểm thiếu dữ liệu sàn nguồn từ 24/12/2026 đến 15/01/2027. Xếp hạng lấy sàn theo ngày gần nhất nhưng KV chỉ xây theo tuần. | Cao | `global-quanta/backend/src/market/scanner/scannerJobs.js:38-61,111-124`<br>`global-quanta/backend/src/market/scanner/universe.js:31-35`<br>`global-quanta/backend/test/exchangeTransition.test.js:50-66` | Kỳ xây Chủ nhật 27/12 có thể vẫn ghi HNX cho mã chuyển ngày 28/12. Cập nhật ánh xạ sàn sau phiên chuyển giao, kiểm tra riêng số mã dự kiến chuyển thành công. |
| **Mã tạm ngừng vẫn có thể được chấm điểm.** Scanner kiểm số nến nhưng không yêu cầu nến cuối trùng ngày quét. Dòng có khối lượng 0 vẫn có thể hợp lệ trong ngày giao dịch. | Cao | `global-quanta/backend/src/market/scanner/scanEngine.js:143-145,161-171,216`<br>`global-quanta/backend/src/market/scanner/marketDaily.js:18-32`<br>`global-quanta/backend/src/market/calendar.js:58-61` | Tách trạng thái có dữ liệu lịch sử, có giao dịch phiên hiện tại và có thể thực thi lệnh. Không phát tín hiệu giao dịch mới cho giá cũ. |
| **Chưa thấy bộ lọc trạng thái cảnh báo, kiểm soát hay đình chỉ trong luồng xây tập và chấm điểm scanner.** | Cao | `global-quanta/backend/src/market/scanner/universe.js:45-66`<br>`global-quanta/backend/src/market/scanner/marketDaily.js:14-40`<br>`global-quanta/backend/src/market/scanner/scanEngine.js:143-171` | Nguồn trạng thái pháp lý đầy đủ hiện chưa chắc. Bổ sung trạng thái theo ngày hiệu lực, tách quyền theo dõi khỏi quyền phát tín hiệu giao dịch. |
| **Trùng mã và trùng ngày.** SSI giữ dòng hợp lệ đầu tiên theo thứ tự HOSE, HNX, UPCOM. Kho local ghi đè theo mã và ngày. `rankByLiquidity` vẫn cộng mọi dòng đầu vào nếu có trùng. | Trung bình | `global-quanta/backend/src/market/scanner/marketDaily.js:10,45-70`<br>`global-quanta/backend/src/market/store/localStore.js:134-141`<br>`global-quanta/backend/src/market/scanner/universe.js:28-39` | Kiểm tra duy nhất theo mã và ngày trước xếp hạng, ghi nhận xung đột sàn và giá. Với mã tái sử dụng sau hủy niêm yết, cần định danh doanh nghiệp hoặc đợt niêm yết nếu có nguồn. |

## Giả định H1–H6

### Cơ sở ước tính chi phí

Các số dưới đây là **ước tính từ mã nguồn**, chưa phải benchmark RAM, CPU hay lưu lượng thực tế trên Railway.

- **Dữ liệu ngày toàn thị trường:** Chi phí SSI tăng thêm gần 0 request/mã khi chỉ mở rộng scanner. `fetchMarketDay` đã phân trang theo sàn, 1.000 dòng/trang, tối đa 10 trang/sàn. Chú thích mã nguồn ước tính khoảng 9 request cho một lượt lấy toàn thị trường. Job có thể lấy cả phiên trước để kiểm tra điều chỉnh.
- **Bộ nhớ scanner:** Mỗi mã thêm tối đa 260 dòng trong cửa sổ quét. Với 17 trường số và giả định 8 byte/trường, phần dữ liệu số tương đương khoảng 34,5 KiB/mã, tức 3,37 MiB/100 mã. RAM thực tế còn có object JavaScript, chuỗi, Map, nến điều chỉnh và kết quả trung gian.
- **Bộ nhớ dài hạn:** `screenerSeries.js:22-29,133-149` lưu bộ nhớ đệm dùng chung đến 1.826 ngày lịch. Mỗi 100 mã đủ lịch sử có thể thêm khoảng 125.000 nến nếu giả định 250 phiên/năm.
- **CPU:** Tính chỉ báo mỗi mã gần tuyến tính theo số nến. RS và phân vị FA hiện duyệt lại tập cho từng mã, nên phần này có độ phức tạp gần O(N²). Từ 264 lên 400 mã có thể tăng khoảng 2,30 lần lượng so sánh, lên 500 mã khoảng 3,59 lần. Đây không phải hệ số tăng của toàn bộ thời gian quét.
- **BCTC:** Khoảng 2 request VCI/mã đến hạn. Thêm 100 mã chưa có dữ liệu tương ứng khoảng 200 request. Job chạy hai mã song song, nghỉ mặc định 300 ms sau mỗi mã.
- **SSI lịch sử ngày:** Nếu dùng FC v2 với cửa sổ mặc định 30 ngày và mỗi cửa sổ một trang, tải mới ba năm khoảng 37 request/mã. Lịch sử giá danh nghĩa năm năm khoảng 61 request/mã, có giới hạn mặc định 40 lượt tải đầy đủ mỗi giờ. Hai đường tải này không nhất thiết cùng phát sinh cho mọi mã.
- **SSI nến phút:** Mã đã có lịch sử thường cần khoảng một request cho phiên mới. Mã mới cần tải nhiều trang cho 250 phiên. Chú thích `researchJobs.js:4` ước tính khoảng 100 giây/mã khi nạp một năm.
- **Stream:** Không phát sinh kết nối mới nếu chỉ mở rộng quét ngày và giữ nguyên đăng ký realtime. Nếu thực sự đăng ký thêm 100 mã, cần dung lượng tương đương hai shard đầy với kích thước mặc định.

Cơ sở bổ sung nằm tại `global-quanta/backend/src/market/providers/ssiFcV2Provider.js:13-19,40-65,111-112,154-161`, `global-quanta/backend/src/market/adjusted/adjustedHistory.js:14,94-119,148-179` và `global-quanta/backend/src/market/scanner/formulas.js:268-278`.

### H1 — Hạ ngưỡng từ 1 tỷ xuống 0,5 tỷ, giữ top 300

**Ưu tiên thử nghiệm cao.**

- **Lợi ích:** Mở rộng nhóm cổ phiếu thanh khoản trung bình với thay đổi cấu hình nhỏ.
- **Số mã:** Có thể bổ sung tối đa 34 vị trí thanh khoản theo ảnh chụp hiện tại. Tập sau ghim có thể vượt 300. Số mã thực tế chưa chắc vì chưa có phân phối GTGD dưới 1 tỷ.
- **Rủi ro:** Tăng cổ phiếu ít giao dịch, biến động giá do lệnh nhỏ, tín hiệu phá vỡ giả và trượt giá.
- **Chi phí:** Tối đa khoảng 8.840 dòng ngày bổ sung, 1,15 MiB dữ liệu số thô và 68 request VCI nếu cả 34 mã đều thiếu BCTC. Phần so sánh phân vị tăng khoảng 27% nếu từ 264 lên 298 mã. SSI ngày gần 0 tăng thêm, còn nến phút và lịch sử dài chịu chi phí theo mã.
- **Kiểm định:** E1, E2, E3 và E4 bên dưới.

### H2 — Hạ ngưỡng xuống 0,3 tỷ, giữ top 300

- **Lợi ích:** Tăng khả năng lấp đầy 300 vị trí khi thanh khoản thị trường giảm.
- **Rủi ro:** Nếu H1 đã có đủ 300 mã đạt 0,5 tỷ thì H2 giữ nguyên danh sách. Nếu H2 thêm mã, những mã cuối bảng có nguy cơ thanh khoản thấp hơn đáng kể.
- **Chi phí:** Cùng cận trên số mã như H1 tại ảnh chụp hiện tại. Chênh lệch chi phí H2 so với H1 phụ thuộc số vị trí H1 còn trống.
- **Kiểm định:** E1 và E2, đánh giá riêng nhóm 0,3–0,5 tỷ. Không chấp nhận chỉ vì đạt đủ số lượng.

### H3 — Tăng trần lên 400, 500 hoặc bỏ trần

- **Lợi ích:** Cho phép mở rộng khi số mã đạt tiêu chuẩn vượt 300.
- **Rủi ro:** Với ngưỡng hiện tại 1 tỷ, giả định này không tạo thêm mã tại lần đo. Khi kết hợp hạ ngưỡng, chi phí và ảnh hưởng đến thứ hạng tăng nhanh.
- **Chi phí:** Kịch bản từ 267 lên 500 mã tương ứng thêm 233 mã, tối đa 60.580 dòng ngày, khoảng 7,86 MiB dữ liệu số thô, 466 request VCI khi toàn bộ mã mới thiếu BCTC. Với giới hạn 60 mã mỗi đêm, riêng hàng đợi lịch sử bộ lọc cần ít nhất bốn lượt nếu tất cả đều thiếu. Số này chưa tính các mã cũ đang chờ.
- **Lưu ý:** `SCANNER_UNIVERSE_SIZE=0` sẽ quay về 300 do dùng `Number(...) || 300`. Tương tự, đặt ngưỡng thanh khoản bằng 0 sẽ quay về 1 tỷ.
- **Kiểm định:** E1, E3, E4. Thử mức hữu hạn trước khi xem xét bỏ trần hoàn toàn.

### H4 — Tách lớp phân tích đầy đủ và theo dõi nhẹ

**Phương án kiến trúc được ưu tiên.**

- **Lớp phân tích đầy đủ:** Giữ tập chuẩn hiện tại cho RS, FA, Breadth, chiến lược, nghiên cứu và dữ liệu phút.
- **Lớp theo dõi nhẹ:** Mở rộng từ dữ liệu ngày toàn thị trường. Hiển thị giá, thanh khoản, mức biến động, độ mới dữ liệu và những chỉ báo đủ lịch sử. Có thể sử dụng bối cảnh chấm điểm đã lưu tương tự `customScan.js:42-94`.
- **Lợi ích:** Tăng độ phủ mà vẫn bảo toàn khả năng so sánh với điểm cũ.
- **Rủi ro:** Người dùng có thể hiểu sai mức độ đầy đủ của dữ liệu. Cần nhãn rõ cho từng lớp và từng chỉ báo thiếu.
- **Chi phí:** Nếu lớp nhẹ chỉ dùng 60 nến, thêm 500 mã tương ứng tối đa 30.000 dòng, khoảng 3,89 MiB dữ liệu số thô. Theo thiết kế đề xuất, không tự động nạp BCTC, lịch sử SSI dài hạn hay nến phút cho toàn bộ lớp này.
- **Kiểm định:** E3, E4 và E5. Yêu cầu điểm và trạng thái của tập chuẩn giữ nguyên khi đầu vào không đổi.

### H5 — Chế độ rút gọn cho cổ phiếu mới niêm yết

- **Lợi ích:** Có thể đưa HGI, DVV và AMY vào danh sách theo dõi ngay nếu các dữ liệu còn lại hợp lệ.
- **Phân lớp đề xuất:**
  - 1–19 nến chỉ hiển thị thông tin giao dịch cơ bản.
  - 20–49 nến cho phép chỉ báo ngắn hạn đủ dữ liệu.
  - 50–64 nến có thể tính phần lớn chỉ báo scanner nhưng chưa xếp hạng RS64.
  - 65–199 nến có RS64, chưa có MA200.
  - 200–259 nến có MA200, vẫn phải kiểm điều kiện riêng của từng chiến lược.
  - Từ 260 nến xét các bộ lọc yêu cầu lịch sử dài.
- **Rủi ro:** Giá thời kỳ đầu niêm yết, lịch sử quá ngắn, thiếu BCTC, sai phân vị do gán lợi suất thiếu bằng 0.
- **Chi phí:** Ba mã đang bị bỏ chỉ có tổng cộng 78 nến và đã thuộc tập KV. Chi phí tải ngày bổ sung gần bằng 0. Chi phí chính là tính chỉ báo hợp lệ và phân loại kết quả.
- **Kiểm định:** E5 và E6. Không đưa mã dưới 50 nến vào bảng xếp hạng chuẩn trước khi có bằng chứng riêng.

### H6 — Theo dõi toàn bộ HOSE

- **Lợi ích:** Bao phủ cổ phiếu thanh khoản thấp, mã mới và các mã chuyển từ HNX sang HOSE theo lịch trong mã nguồn.
- **Rủi ro:** Thay đổi mạnh thành phần sau chuyển sàn, tăng số mã không có giao dịch, mất tính so sánh nếu thay hẳn tập ba sàn bằng HOSE.
- **Chi phí:** Gọi ΔN là số mã HOSE duy nhất chưa thuộc tập cũ. Mỗi 100 mã thêm vào lớp đầy đủ tương ứng tối đa 26.000 dòng ngày, khoảng 3,37 MiB dữ liệu số thô, 200 request VCI và chi phí lịch sử dài hạn tương ứng. Số ΔN thực tế chưa chắc. Không thể lấy 191 mã HOSE hiện tại làm tổng số mã niêm yết HOSE.
- **Kiểm định:** E1, E4, E6. Ưu tiên triển khai dưới dạng lớp nhẹ của H4.

## Thí nghiệm kiểm định

Các tiêu chí dưới đây là **ngưỡng đề xuất đăng ký trước khi chạy**, chưa phải kết quả đã đo.

### E1 — Đo đường phân phối thanh khoản và số mã thực tăng

Dùng dữ liệu `market_daily` đã lưu, tái dựng tập mã cho từng Chủ nhật trong lịch sử khả dụng.

Thử tổ hợp sau:

- Ngưỡng GTGD bình quân 1 tỷ, 0,75 tỷ, 0,5 tỷ và 0,3 tỷ.
- Trần 300, 400, 500 và không giới hạn.
- Có ghim và không ghim.
- Cửa sổ 20 phiên chung giữ nguyên.

Ghi nhận từng kỳ số mã đạt ngưỡng, bị trần loại, chỉ nhờ ghim, đủ 50/65/200/260 nến, có BCTC, đủ điều kiện TA, phân bố theo sàn và tỷ lệ thay thành phần.

**Đạt** nếu phương án tăng ít nhất 20 mã có thể chấm điểm trong trung vị các kỳ thử, đồng thời ít nhất 90% mã bổ sung có dữ liệu giao dịch đủ mới.

**Không đạt** nếu chỉ tăng danh sách danh nghĩa hoặc phần lớn mã mới không qua được bước chấm điểm.

### E2 — Kiểm định tín hiệu sau phí và trượt giá

Chia mã theo GTGD bình quân tại thời điểm phát tín hiệu:

- 0,3–0,5 tỷ.
- 0,5–1 tỷ.
- 1–5 tỷ.
- Từ 5 tỷ trở lên.

Dùng tín hiệu cuối phiên t, giả định vào lệnh từ mở cửa t+1, đánh giá sau 5, 10 và 20 phiên. So sánh lợi suất vượt trội với nhóm cùng ngày.

Thử ba kịch bản chi phí khứ hồi 0,6%, 1,0% và 1,5%. Mức 0,6% lấy từ quy ước kiểm định Pring và MTF trong repo. Hai mức còn lại là giả định kiểm tra sức chịu đựng, chưa phải phí giao dịch thực đo.

Ví dụ với lệnh 10 triệu đồng:

| GTGD bình quân/ngày | Tỷ lệ lệnh trên GTGD |
|---|---:|
| 1 tỷ | 1% |
| 0,5 tỷ | 2% |
| 0,3 tỷ | 3,33% |

Đây là tỷ lệ tham gia giả định, chưa phản ánh độ sâu sổ lệnh hay mức trượt giá thực tế.

**Đạt** khi nhóm bổ sung có lợi suất vượt trội sau chi phí cơ sở dương ngoài mẫu, cận dưới khoảng tin cậy 95% theo bootstrap khối ngày lớn hơn 0, và vẫn có kết quả trung bình dương ở kịch bản 1%.

**Không đạt** nếu lợi thế biến mất sau phí, không đủ mẫu hoặc kết quả phụ thuộc giả định khớp lệnh không khả thi.

### E3 — Kiểm tra ảnh hưởng lên tập 264 mã hiện tại

Chạy song song trên cùng dữ liệu:

- A giữ nguyên tập chuẩn.
- B mở rộng và tính lại toàn bộ phân vị.
- C mở rộng lớp theo dõi nhưng giữ phân phối tham chiếu của A.

Đo tương quan thứ hạng Spearman, chênh lệch Smart Score, tỷ lệ trùng Top 20, số lần đổi trạng thái VN-Index, Breadth và tín hiệu mua bán.

**Đề xuất tiêu chí đạt cho B:**

- Tương quan thứ hạng mã cũ ≥ 0,95.
- Trung vị số mã trùng Top 20 ≥ 16/20.
- Không làm suy giảm lợi suất ngoài mẫu sau phí của nhóm cũ quá 0,2 điểm phần trăm mỗi kỳ đánh giá đã chọn trước.

**Tiêu chí đạt cho C:** 100% điểm của mã cũ và trạng thái thị trường giữ nguyên khi đầu vào và thời điểm tính giống nhau.

### E4 — Kiểm thử tải và ngân sách SSI

Dùng dữ liệu phát lại cục bộ và provider giả lập để chạy các mức 267, 300, 400, 500 và 800 mã. Kiểm thử riêng trường hợp bộ nhớ đệm trống và đã có dữ liệu.

Theo dõi:

- Thời gian p50/p95 của từng job.
- `heapUsed`, RSS đỉnh, thời gian GC và độ trễ vòng lặp sự kiện.
- Số request theo từng provider, số lần thử lại, tỷ lệ lỗi.
- Tồn đọng BCTC, lịch sử ngày và nến phút.
- Số mã stream, shard, độ trễ báo giá và yêu cầu bị từ chối.
- Thời điểm hoàn tất chuỗi job sau đóng cửa.

**Đề xuất tiêu chí đạt:**

- Heap đỉnh dưới 75% giới hạn heap thực tế, RSS dưới 80% giới hạn container.
- Thời gian p95 của `scanUniverse` dưới 5 phút để tránh chồng lịch bộ lọc 15 giờ 45.
- Không có OOM, lỗi giới hạn stream hoặc job quá hạn.
- Tồn đọng tải mới được xử lý trong tối đa năm ngày.
- Tỷ lệ FA hợp lệ của nhóm đủ điều kiện đạt ít nhất 95% sau giai đoạn nạp.
- Lớp nhẹ không tự phát sinh tải SSI lịch sử theo mã.

Giới hạn RAM, quota SSI và hiệu năng thực tế của Railway hiện **chưa chắc**. Cần đo trước khi bật rộng.

### E5 — Kiểm tra point-in-time và thiên lệch sống sót

Tại mỗi ngày đánh giá d:

1. Chỉ sử dụng những thành phần đã có hiệu lực tại d, đủ điều kiện theo kỳ xây tập gần nhất.
2. Chỉ tính thanh khoản từ dữ liệu đến d.
3. Giữ lại mã sau này hủy niêm yết, chuyển sàn hoặc bị loại khỏi tập.
4. Chỉ sử dụng BCTC đã công bố tại d. Nếu dùng quy tắc trễ 45 ngày như SQ-prereg thì phải ghi rõ đây là giả định.
5. Lưu danh sách, tiêu chí, ngày hiệu lực và mã băm của từng phiên bản.
6. So sánh kết quả khi dùng tập lịch sử thực với kết quả dùng tập hiện tại hồi tố.

**Đạt** nếu không phát hiện dữ liệu tương lai trong thành phần, chỉ báo hay BCTC, kết quả có thể tái lập từ phiên bản đã lưu và hiệu quả ngoài mẫu vẫn vượt tiêu chí E2.

Nếu kho hiện có không chứa đủ dữ liệu mã đã hủy niêm yết hoặc lịch sử ghim, phải ghi rõ giới hạn đó. Không thể kết luận đã loại bỏ thiên lệch sống sót hoàn toàn.

### E6 — Kiểm thử edge case bắt buộc

| Tình huống | Dữ liệu thử | Kết quả mong đợi |
|---|---|---|
| Chuyển HNX → HOSE | Ngày 23, 24, 25, 28/12/2026 và sau 15/01/2027 | Không nhân đôi mã, giữ lịch sử liên tục, nhận đúng sàn mới, miễn kiểm đúng cửa sổ sàn nguồn. |
| Thiếu dữ liệu sàn đích | Một phần mã HNX không xuất hiện tại HOSE ngày 28/12 | Phát hiện chênh lệch danh sách dự kiến chuyển, kể cả khi tổng số dòng HOSE vẫn vượt ngưỡng 80%. |
| Tạm ngừng giao dịch | Có 260 nến cũ nhưng thiếu 1, 5 hoặc 20 phiên gần nhất | Đánh dấu dữ liệu cũ, không phát tín hiệu có thể giao dịch. |
| Không khớp lệnh | Có giá tham chiếu và giá đóng cửa nhưng volume/value bằng 0 | Không nhận nhầm thành phiên có thanh khoản. |
| Cảnh báo, kiểm soát, đình chỉ | Thay đổi trạng thái giữa hai kỳ xây tập | Áp dụng trạng thái đúng ngày hiệu lực, không chờ đến Chủ nhật. |
| Ngày giao dịch đầu tiên | Mã chỉ có 1 phiên GTGD 20 tỷ | GTGD bình quân theo bộ chọn hiện tại bằng 1 tỷ, có thể vào tập nhưng không được chấm điểm đầy đủ. |
| Biên số nến | 19, 20, 49, 50, 64, 65, 199, 200, 259, 260 | Mỗi chỉ báo chỉ xuất hiện khi đủ dữ liệu, không dùng lợi suất 0 thay cho lịch sử chưa đủ. |
| Trùng mã cùng ngày | Cùng mã xuất hiện ở hai sàn, đảo thứ tự dòng | Chỉ có một bản ghi hợp lệ, không cộng đôi GTGD, ghi nhận xung đột. |
| Mã ghim ngoài top N | Đạt ngưỡng nhưng hạng 301, hoặc dưới ngưỡng, hoặc không có lịch sử | Phân loại đúng lý do ghim, không làm sai thống kê thanh khoản. |
| Nguồn Project A lỗi một phần | API scanner thành công, API universe lỗi hoặc trả danh sách thiếu | Kiểm tra tính toàn vẹn danh sách ghim, cảnh báo nếu mất bất thường. |
| BCTC vượt giới hạn | Hơn 400 mã cùng đến hạn, một số mã liên tục thiếu 12 quý | Không để nhóm cuối danh sách bị trì hoãn vô hạn, thống kê tồn đọng không âm. |

## Kết luận đề xuất cho Claude

1. **Trước mắt thử H1** trên dữ liệu ngày đã lưu, giữ trần 300 và đo số mã thực tăng. Chưa có cơ sở để khẳng định ngưỡng 0,5 tỷ sẽ đạt đủ 300 mã.
2. **Ưu tiên H4 và H5** để mở rộng độ phủ mà tránh làm thay đổi phân phối tham chiếu và chi phí nến phút của tập hiện tại.
3. **Chưa tăng đồng loạt lên 500 mã** trước khi kiểm định tải, thanh khoản và kết quả ngoài mẫu.
4. **Xử lý chuyển sàn trước ngày 28/12 theo lịch trong mã nguồn**, đặc biệt khoảng trễ giữa kỳ xây 27/12 và phiên chuyển giao.
5. **Lưu lịch sử thành phần ngay từ kỳ xây kế tiếp** để các nghiên cứu sau có thể kiểm định đúng thời điểm.

**Phạm vi kiểm chứng:** Đã đọc mã nguồn, tìm các tham chiếu trực tiếp và qua `KV.universe`, kiểm tra các test hiện có và thử riêng logic chọn mã cùng điều kiện số nến bằng dữ liệu giả trong bộ nhớ. Kết quả thử xác nhận nâng trần 300 lên 600 vẫn cho 267 mã trong kịch bản đã mô tả, và ngưỡng loại là dưới 50 nến.

Không gọi mạng, không chạy job production, không sửa, tạo hoặc xóa tệp. Các con số production sử dụng đúng dữ liệu Claude cung cấp.
