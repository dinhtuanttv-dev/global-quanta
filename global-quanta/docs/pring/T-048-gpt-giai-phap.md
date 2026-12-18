<!-- T-048 · GPT (Codex CLI) · 2026-12-18 12:51 UTC -->

# T-048 — Bẫy tăng giá Pring và liên kết chuỗi mô hình

Ngày 18/12/2026 · Cố vấn GPT · Phân tích chỉ đọc

**Trạng thái: Mô tả, chưa kiểm định.** Ba giải pháp dưới đây là đề xuất nghiên cứu. Chưa có kết quả kiểm định lợi nhuận của bẫy tăng giá.

## 1. Kết luận và thứ tự ưu tiên

Tôi đề xuất phát triển Pring thành công cụ nhận diện **rủi ro sau phá vỡ**, có thể phục vụ cả những người mua cổ phiếu từ bộ lọc khác.

| Hạng | Giải pháp | Người hưởng lợi | Quyết định đề xuất |
|---|---|---|---|
| **1** | **BTG-1 — Cảnh báo phá vỡ thất bại và thoát sớm** | Người đang giữ cổ phiếu, người chuẩn bị mua | Làm đầu tiên. Giá trị sử dụng rộng nhất, có thể triển khai phần mô tả độc lập với kết quả lợi nhuận |
| **2** | **BTG-2 — Tạm loại tín hiệu mua sau bẫy tăng** | Người tìm cơ hội mua mới | Kiểm định song song với BTG-1, trước hết trên Pring, sau đó mở rộng từng bộ lọc |
| **3** | **BTG-3 — Chuỗi đảo chiều và bẫy hai chiều** | Người theo dõi diễn biến mô hình, quản trị vị thế và cơ hội vào lại | Ghi sự kiện ngay từ đầu, ưu tiên nghiên cứu sau vì mẫu nhỏ và dễ quá khớp |

Điểm quan trọng nhất là **một tín hiệu mua thất bại chưa chứng minh rằng bán sau khi thất bại sẽ có lợi**. Giá có thể đã giảm hết phần đáng kể trước khi đóng cửa dưới `failLevel`. Vì vậy, BTG-1 phải đo phần lỗ còn tránh được sau lúc phát hiện. BTG-2 phải đo cả lợi nhuận bị bỏ lỡ. BTG-3 phải chứng minh xác nhận đảo chiều bổ sung thông tin so với một nhịp giảm thông thường.

### 1.1. Bằng chứng hiện có

| Kết quả đã đo | Ý nghĩa đối với T-048 | Nguồn |
|---|---|---|
| P3 ngoài mẫu, 354 lệnh, PF 0,41, trung bình −3,03%/lệnh | Không có cơ sở để ưu tiên tối ưu thêm tín hiệu mua Pring nguyên bản | `backend/src/market/strategies/pring/validation.js:194-206` |
| 2022–2024, 2.211 tín hiệu mua, vượt trội trước phí +0,06%, sau phí −0,54%, PF mô phỏng 0,86 | Cần kiểm giá trị quản trị rủi ro riêng | `docs/pring/nang-cap-pring.md:7-15` |
| Bẫy giảm trễ 1–5 phiên, n = 193, PF 1,08, hơn giả dược cùng độ trễ +1,59 điểm %, KTC [0,05; 3,11] | Có lý do nghiên cứu chiều đối xứng, nhưng đây là kết quả chọn hậu nghiệm | `docs/pring/t047/dev-out.md:61-65` |
| Tín hiệu mua có mô hình mua trước đã thủng `failLevel` trong cửa sổ 120 phiên, n = 943, x = −0,26%, PF 0,84 | Có đủ lý do kiểm cửa sổ gần hơn. Hiện chưa thấy bằng chứng rằng cứ thất bại trước đó là phải loại mua | `docs/pring/t047/dev-out.md:96-99` |
| Độ rộng thay đổi 10 phiên ≤ 0, n = 791, x = −1,56%, PF 0,75 | Là đối chứng cần thiết để tách hiệu ứng bẫy khỏi thị trường xấu | `docs/pring/t047/dev-out.md:67-73` |
| Hợp lưu Nền phá vỡ n = 861, IHS n = 211, Cốc tay cầm n = 12 | Nền phá vỡ phù hợp nhất để thử nghiệm liên kết đầu tiên về quy mô mẫu | `docs/pring/t047/dev-out.md:114-123` |

Các đường dẫn trong báo cáo tính từ `global-quanta/`, trừ `AGENTS.md` và `CLAUDE.md` ở gốc git.

## 2. Định nghĩa sự kiện chung cho cả ba giải pháp

### 2.1. Những gì engine hiện tại thực sự làm

| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| `FAILED` có thể xảy ra trước cả phá vỡ, do không giữ đủ hai thanh, do quay lại thân mô hình hoặc do vượt mức vô hiệu | Cao | `backend/src/market/strategies/pring/lifecycle.js:23-52` | Tách nguyên nhân bằng mã sự kiện riêng. Không dùng duy nhất `state === "FAILED"` |
| `failLevel` được tính từ hai biên tại phiên phá vỡ, không dịch chuyển theo đường xu hướng những phiên sau | Cao | `backend/src/market/strategies/pring/lifecycle.js:35-51` | Đóng băng mức này ngay khi nhận diện |
| `confirmIdx` được gán trước khi kiểm tra mục tiêu và thất bại | Cao | `backend/src/market/strategies/pring/lifecycle.js:45-65` | Chỉ nhận lần đầu thực sự quan sát được trạng thái `CONFIRMED` |
| Engine vẫn có thể trả `FAILED` sau khi đã đạt T1 | Cao | `backend/src/market/strategies/pring/lifecycle.js:50-65` | Tách thất bại trước T1 khỏi đảo chiều sau khi đã đạt mục tiêu |
| Hàm kiểm định và hàm vòng đời có thứ tự xét T1 và thất bại khác nhau | Cao | `backend/src/market/strategies/pring/validate.js:187-195`, `backend/src/market/strategies/pring/lifecycle.js:50-55` | Khoá quy tắc riêng cho nến vừa chạm T1 vừa đóng dưới `failLevel` |
| `events` có BREAKOUT, TARGET và PULLBACK nhưng không ghi đầy đủ sự kiện xác nhận và thất bại | Cao | `backend/src/market/strategies/pring/lifecycle.js:35-69` | Sổ nghiên cứu tự phát sinh sự kiện từ chuyển trạng thái |
| Mô hình thất bại bị hạ hạng, chỉ còn tươi 5 thanh và có thể bị cắt khỏi ba kết quả | Cao | `backend/src/market/strategies/pring/index.js:19-22,78-102` | Theo dõi các mô hình đã đóng băng độc lập với danh sách đang hiển thị |
| Sổ `SCR_PAT` bỏ `FAILED` | Cao | `backend/src/market/strategies/signalTracking.js:85-104` | Không dùng `SCR_PAT` làm nguồn duy nhất cho bẫy tăng |
| `extractEvents()` yêu cầu `confirmDate === ngày quét` | Cao | `backend/src/market/strategies/pring/validate.js:63-80` | Dùng ngày phát hiện thực tế `tDetect`, tránh ghi lùi khi pivot được xác nhận muộn |
| `meanVol()` trong một số kiểm tra có thể đọc quá ngày đánh giá | Trung bình | `backend/src/market/strategies/pring/patterns.js:13,48,76` | Luồng nghiên cứu dùng chuỗi cắt tại t hoặc giới hạn chỉ số đọc nếu thực hiện PR-0 |

### 2.2. Quy ước point-in-time đề xuất

Dùng khung Ngày, lịch phiên giao dịch chung, chỉ sử dụng dữ liệu đã chốt đến hết phiên đánh giá.

Ký hiệu:

- `b` là phiên phá vỡ được engine xác định.
- `c` là phiên đầu tiên quan sát được mô hình tăng ở trạng thái `CONFIRMED`.
- `U = g.level(b)` là biên phá vỡ.
- `L = g.opposite(b)` là biên đối diện.
- `F = U + 0,5 × (L − U)` là `failLevel`.
- `T1` là mục tiêu thứ nhất đóng băng tại `c`.
- `f` là phiên đầu tiên phát hiện thất bại đủ điều kiện.
- `C[i]`, `H[i]`, `L[i]` lần lượt là giá đóng cửa, cao nhất và thấp nhất phiên i. Khi viết riêng `L` không có chỉ số, đó là biên đối diện.

Ngưỡng 50%, xác nhận hai thanh và phá vỡ tối thiểu `max(1%, 0,5 ATR)` lấy từ `backend/src/market/strategies/pring/config.js:16-25` và `backend/src/market/strategies/pring/lifecycle.js:14-19,29-49`.

**Bẫy tăng chính thức dùng để kiểm định** khi đồng thời thoả mãn:

1. Mô hình tăng đã được quan sát thật tại `c`, còn hiệu lực, chưa đạt T1, có `U > F > L > 0`.
2. `f` là phiên đầu tiên trong `[c+1, c+20]` có `C[f] < F`.
3. Chưa có phiên đạt T1 kể từ sau phá vỡ đến hết `f`.
4. Chưa có sự kiện vô hiệu độc lập làm kết thúc mô hình trước `f`.
5. Hình học, mức giá và ngày phát hiện đều lấy từ bản ghi tại `c`.
6. Có dữ liệu giá hợp lệ, cùng cơ sở điều chỉnh và cùng mã chứng khoán trong suốt thời gian theo dõi.

Cửa sổ 20 phiên là **đề xuất ghi trước**, lấy theo kỳ hạn chính của P3 và cửa sổ sự kiện T-047. Không dò đồng thời các cửa sổ 3, 5, 10, 15, 20 và 60 phiên để chọn kết quả tốt nhất.

### 2.3. Phân loại để tránh nhầm lẫn

| Trạng thái đề xuất | Điều kiện | Xử lý |
|---|---|---|
| `BREAKOUT_PENDING` | Đã phá vỡ, chưa đủ hai thanh | Theo dõi |
| `BREAKOUT_REJECTED` | Đã phá vỡ nhưng không giữ đủ hai thanh | Cảnh báo sớm riêng, không gộp vào mẫu chính |
| `REENTRY` | Đã xác nhận, giá đóng trở lại dưới biên phá vỡ nhưng chưa thủng F | Cảnh báo theo dõi |
| `BULL_TRAP` | Thoả định nghĩa tại mục 2.2 | Sự kiện chính |
| `INVALIDATED_ONLY` | Vượt mức vô hiệu trước khi thủng F | Ghi riêng, không tính trùng |
| `POST_TARGET_REVERSAL` | Đã đạt T1 rồi mới giảm dưới F | Đảo chiều sau mục tiêu |
| `AMBIGUOUS_TARGET_FAIL` | Cùng nến có `H ≥ T1` và `C < F` | Loại khỏi mẫu chính, báo cáo độ nhạy |
| `RECOVERED` | Sau bẫy, lần đầu đóng lại trên U | Bối cảnh cho mô hình sau, không xoá lịch sử bẫy |

`REENTRY` dùng đường phá vỡ đã đóng băng tại ngày phát hiện và chiếu tới phiên đánh giá nếu hình học cho phép. Thất bại chính thức luôn dùng F cố định.

Giá đóng cửa thấp hơn cả biên đối diện vẫn ghi nhận bẫy, kèm thuộc tính `throughOpposite = true`. Tránh vô tình loại các cú phá vỡ thất bại nghiêm trọng nhất.

### 2.4. Kiểm chứng trực tiếp trên mã hiện tại

Tôi đã chạy `lifecycle()` bằng bảy chuỗi giá giả lập trong bộ nhớ, với biên trên 100, biên dưới 90, `failLevel = 95`, T1 = 110.

| Chuỗi đóng cửa sau mô hình | Kết quả engine thực tế | Ý nghĩa |
|---|---|---|
| 103 | BREAKOUT | Chưa có `failLevel` trong kết quả |
| 103 → 100 | FAILED | Không giữ được hai thanh, chưa từng xác nhận |
| 103 → 102 | CONFIRMED | Có thể bắt đầu theo dõi bẫy |
| 103 → 102 → 95 | PULLBACK | Bằng F chưa thất bại |
| 103 → 102 → 94 | FAILED | Bẫy tăng đủ điều kiện |
| 103 → 102 → 111 → 94 | FAILED, đã đạt T1 | Cần loại khỏi mẫu chính |
| 103 → 102 → 94 → 105 | FAILED | Mô hình gốc không tự phục hồi trạng thái |

Đây là kết quả kiểm tra hành vi mã bằng dữ liệu nhân tạo, không phải số liệu hiệu quả giao dịch.

## 3. Hạ tầng kiểm định dùng chung

### 3.1. Dữ liệu và các chặng kiểm

| Bộ dữ liệu | Cách sử dụng |
|---|---|
| 2013 | Làm nóng chỉ báo, tối thiểu 260 nến |
| 2014–2017 | Chặng 1, sàng lọc, bán mù, loại toàn bộ họ `hs` |
| 2018–2021 | Chặng 2, kiểm tra độc lập theo thời gian, loại toàn bộ họ `hs` |
| 2022–2024 | Đã nhìn. Chỉ dùng kết quả có sẵn để chẩn đoán và ước tính quy mô |
| 2025 trở đi thuộc bộ lịch sử khoá | Không chạy mới, không điều chỉnh tham số, không dùng để tính lực |
| Sổ ghi tiến mới | Chỉ nhận sự kiện phát sinh sau thời điểm đăng ký và bật ghi thật. Là nơi xác nhận cuối cùng |

Nguồn: `CLAUDE.md:121-124`, `docs/pring/nang-cap-pring.md:22-35,123-138`, `docs/pring/tu-nang-cap-pring.md:171-184`.

Dùng snapshot `snap-2026-12-15-v2` gồm 267 mã theo hồ sơ T-046 cho hai chặng lịch sử. Đây vẫn là tập mã có thiên lệch sống sót. Không coi kết quả của nó là bằng chứng ngoài mẫu hoàn toàn sạch.

Không dùng nguyên xi `docs/pring/t046/extract.mjs:9-16`, vì `feedTo` hiện tới 31/03/2025. Bộ chạy T-048 phải chặn dữ liệu theo từng chặng, kể cả phần tính nhãn tương lai.

Bỏ mọi nhãn có thời điểm đáo hạn vượt biên chặng. Không dùng một phần kết quả của 2018 để hoàn tất lệnh thuộc 2017, hoặc dữ liệu 2022 để chấm lệnh cuối 2021.

Các hướng cần IHS, dữ liệu cơ bản theo ngày công bố, vị thế thật hay dữ liệu intraday chưa có lịch sử point-in-time đầy đủ chỉ được chấm trên sổ ghi tiến.

### 3.2. Quy tắc tạo sự kiện

- Chốt tập đủ điều kiện theo từng ngày, tối thiểu 260 nến, giá danh nghĩa ≥ 5.000 đồng, GTGD bình quân 20 phiên ≥ 5 tỷ đồng.
- Giá điều chỉnh dùng cho hình học và tính lợi suất. Giá danh nghĩa dùng cho ngưỡng giá, bước giá, lô và giới hạn giao dịch.
- Khi phát sinh sự kiện doanh nghiệp, quy đổi các mức đóng băng sang cùng cơ sở giá. Thiếu hệ số thì tạm ngừng kết luận.
- Định danh sự kiện bằng mã, khung, phiên bản engine, hướng, loại, ngày bắt đầu, ngày kết thúc mô hình và ngày phát hiện. Không dùng chỉ số mảng làm định danh lâu dài.
- Ghi một lần mỗi chuyển trạng thái. Với thống kê chính, chỉ lấy sự kiện đầu tiên cùng mã, cùng loại trong 20 phiên, xét từ quá khứ tới hiện tại.
- Vẫn lưu toàn bộ sự kiện thô trước khử trùng để dựng chuỗi. Khử trùng hướng mua không được xoá sự kiện bán cần cho BTG-3.
- Theo dõi tiếp mô hình đã ghi kể cả khi cổ phiếu rơi khỏi cổng thanh khoản sau khi mua. Nếu mất nến, ghi thiếu dữ liệu hoặc tạm ngừng giao dịch, không tự coi là không có bẫy.

Mốc kỹ thuật cần đối chiếu: `backend/src/market/strategies/pring/validate.js:11-33,63-96`, `backend/src/market/strategies/technicalFilters.js:148-158`, `backend/src/market/strategies/pring/core.js:28-63`.

### 3.3. Mô phỏng giao dịch

Áp dụng PR-0 của T-046 trước khi kết luận về lợi ích kinh tế:

- Không giả định bán được ngay tại giá đóng cửa vừa dùng để phát hiện.
- Lệnh thoát sau cảnh báo được thực hiện ở thời điểm hợp lệ đầu tiên từ phiên kế tiếp, xét ngày hàng về của từng lô.
- Theo quy ước nghiên cứu đã chọn ở T-046, dùng `e+3` cho giai đoạn lịch sử trước thay đổi thanh toán năm 2022, kiểm độ nhạy `e+4` cho 2014–2015. Giai đoạn sau chuyển đổi dùng phiên chiều `e+2`, xác định theo ngày thanh toán.
- Không giả định khớp khi bị khoá sàn. Lệnh đã phát sinh phải tiếp tục chờ cho đến khi có thể khớp.
- Áp dụng sàn giao dịch, biên độ, bước giá, lô và lịch phiên theo thời điểm.
- Mặc định nghiên cứu dùng tổng chi phí mua 0,25%, bán 0,35%, tính đúng một lần. Kiểm thêm giả định phí bất lợi đã ghi trước.
- Tách chi phí và lợi suất quá khứ trước khi xuất hiện cảnh báo khỏi phần lợi ích tăng thêm của cảnh báo.

Đây là quy ước mô phỏng theo tài liệu dự án. Các mốc pháp lý lịch sử còn ghi chú cần xác minh tại `docs/pring/nang-cap-pring.md:324-334` phải được đối chiếu trước khi dùng cho kết luận chính thức.

`backend/src/market/strategies/vnBacktest.js:31-50` hiện còn hai trường hợp cần bảo vệ. Nhánh thoát hết thời gian có thể khớp giả ở phiên khoá sàn kế tiếp. Trạng thái đã thủng dừng lỗ cũng có thể mất khi phiên đầu được bán bị khoá sàn.

Chỉ sửa trong đường chạy nghiên cứu có tuỳ chọn riêng, giữ nguyên hành vi mặc định cho `canSlimV2.js:283`, `baseBreakoutV2.js:138` và `convergenceV2.js:79`.

### 3.4. Thống kê và giả dược

Mỗi giải pháp có **đúng một p chính**, một phía. Đăng ký trước ba giả thuyết, thứ tự, hướng dấu và cách ghép đối chứng.

- Chặng 1 chỉ sàng lọc theo dấu và khả năng thực hiện.
- Chặng 2 dùng Holm trên ba p chính, ngưỡng tuần tự 0,0167 / 0,025 / 0,05 nếu T-048 được phân bổ một họ kiểm định mức 5%.
- Giải pháp dừng sớm vẫn giữ vị trí trong họ kiểm định, quy p = 1.
- Không tự cấp thêm ngân sách 5% độc lập nếu T-046, T-047 và T-048 được xét chung. Phải giải quyết ngân sách toàn dòng Pring trước khi chạy chính thức.
- Bootstrap ghép theo các khối tháng liên tiếp, độ dài chính đề xuất ba tháng. Dùng sáu tháng làm kiểm tra độ nhạy. Tất cả nhánh dùng cùng khối được lấy mẫu lại.
- Với danh mục, lấy lợi suất tháng chênh lệch trên cùng lịch, cùng vốn, kể cả tháng cầm tiền. Báo cáo thêm t Newey–West độ trễ ba tháng.
- Với giả dược, chỉ ghép theo thông tin sẵn có ở ngày ra quyết định. Không dùng điều kiện “không có sự kiện trong 20 phiên tiếp theo”.
- Ghi số mã, số ngày, số tháng, số cụm độc lập, tỷ lệ ghép thành công, tỷ lệ vị thế bị kẹt và tỷ lệ tín hiệu thực sự làm thay đổi quyết định.

Không dùng lại máy móc giả dược P3 tại `backend/src/market/strategies/pring/validate.js:161-183`. T-046 đã chỉ ra phép lấy ngày ngẫu nhiên trong cùng tháng có thể lấy ngày trước tín hiệu. T-047 đã cho thấy giả dược cần khớp chính xác độ trễ và bootstrap ghép.

Nguồn: `docs/pring/T-046-gpt-phan-bien.md:33-45`, `docs/pring/T-047-gpt-phan-bien.md:5-7,13,20-23`, `docs/pring/tu-nang-cap-pring.md:186-212`.

---

## 4. Giải pháp 1 — BTG-1: Cảnh báo thất bại và thoát sớm cho vị thế đang giữ

**Xếp hạng 1.**

### 4.1. Mục tiêu và cơ chế kinh tế

Giả thuyết kinh tế là khi giá đã phá vỡ lên, thu hút người mua rồi đóng cửa sâu trở lại thân mô hình, một phần người mua mới bị kẹt. Áp lực bán có thể tiếp diễn khi họ cắt lỗ hoặc bán lúc giá hồi.

Giá trị tiềm năng gồm hai phần:

- Người chưa mua nhận ra phá vỡ đã mất hiệu lực.
- Người đã mua từ bất kỳ phương pháp nào có thêm một mốc xem xét giảm rủi ro, đặc biệt khi ngưỡng thoát gốc còn xa.

Tình huống quan trọng cần kiểm là **Pring phát hiện rủi ro trước bộ lọc đã tạo vị thế bao nhiêu phiên và còn tránh được bao nhiêu lỗ sau mốc đó**.

### 4.2. Định nghĩa point-in-time

Tại cuối phiên `f`, khi sự kiện `BULL_TRAP` được ghi:

1. Tìm các vị thế cùng mã đã khớp và còn mở sau khi xử lý quy tắc thoát gốc đến hết `f`.
2. Ghi nguồn vị thế, ngày mua, số lượng có thể bán, mức dừng gốc và ngày dự kiến hàng về.
3. Nếu chưa có tín hiệu thoát gốc, tạo một yêu cầu thoát thử nghiệm cho thời điểm giao dịch hợp lệ kế tiếp.
4. Nếu quy tắc gốc đã yêu cầu thoát, chỉ ghi “trùng cảnh báo”. Không tính thêm lợi ích do Pring.
5. Nếu không có vị thế, hiển thị cảnh báo tránh mua đuổi và nguyên nhân.
6. Không bán khống, không tự đảo vị thế và không tự gửi lệnh.

Đề xuất hai mức hiển thị độc lập:

| Mức | Điều kiện | Nội dung |
|---|---|---|
| Theo dõi | Đã xác nhận, giá trở vào thân nhưng chưa thủng F | “Phá vỡ đang bị kiểm tra lại” |
| Thất bại | `C[f] < F`, thoả điều kiện bẫy chính | “Phá vỡ tăng đã thất bại — giá đóng cửa dưới mức thất bại” |

Có thể thêm nhãn trong phiên “Tạm thủng mức”, nhưng nhãn này tuyệt đối không được tính là `BULL_TRAP` chính thức.

### 4.3. Giả thuyết bác bỏ được

**BTG-1:** Áp dụng quy tắc thoát sớm sau bẫy tăng cho danh mục Nền phá vỡ v2 làm tăng lợi suất ròng theo lịch so với danh mục cùng chiến lược giữ nguyên quy tắc thoát.

Chọn Nền phá vỡ v2 làm nguồn vị thế chính trước khi thử nghiệm vì có kế hoạch giao dịch và hàm backtest rõ ràng, có thể dựng lại trên dữ liệu OHLCV.

- `P0`: danh mục Nền phá vỡ nguyên bản, dùng bộ mô phỏng nghiên cứu chung.
- `P1`: cùng tín hiệu vào, cùng kích thước vị thế và kế hoạch gốc, bổ sung thoát khi BTG-1 xuất hiện.
- Mỗi vị thế được cho phép thoát sớm tối đa một lần.
- Vốn giải phóng sớm giữ tiền đến thời điểm vị thế đối chứng kết thúc trong phép thử chính. Cách này cô lập lợi ích của quyết định thoát. Tái đầu tư ngay là phép đo phụ.

**p chính duy nhất:** kiểm định một phía `H0: E[R_tháng(P1) − R_tháng(P0)] ≤ 0` bằng bootstrap ghép khối tháng, phân phối dưới giả thuyết không được đưa về tâm 0.

Không dùng tỷ lệ giá giảm sau ngày cảnh báo làm p chính.

### 4.4. Giả dược khớp

Tạo cảnh báo giả trên các vị thế Nền phá vỡ còn mở, tại chính ngày đánh giá hoặc tập ngày cùng chế độ đã định trước:

- Cùng tuổi vị thế.
- Cùng sàn, bậc thanh khoản và mức biến động.
- Cùng khoảng lãi/lỗ chưa thực hiện.
- Cùng khoảng cách tới dừng lỗ gốc.
- Cùng mức giảm gần đây và trạng thái độ rộng.
- Có mô hình Pring tăng đang theo dõi nhưng chưa ghi nhận bẫy tại thời điểm đánh giá.

Dùng cùng quy tắc thoát và cùng số cảnh báo giả. Khoá trước thứ tự ưu tiên ghép, khoảng dung sai và quy tắc bỏ trường hợp không ghép được.

Mục đích là kiểm tra liệu lợi ích đến từ thông tin hình học Pring hay chỉ từ việc cắt các vị thế đang giảm. Đây là phép đối chứng cơ chế và cổng độ vững, không phát sinh p chính thứ hai.

### 4.5. Dữ liệu và cỡ mẫu

- Chặng 1 và 2 dùng OHLCV, VN-Index, sàn lịch sử và Nền phá vỡ v2, loại `hs`.
- Dựng lại vị thế từng phiên. Không suy diễn một cổ phiếu được phát hiện trong bộ lọc đồng nghĩa người dùng đã mua.
- Sổ ghi tiến bổ sung SEPA, CANSLIM, Cốc tay cầm, IHS, Hợp lưu, các vị thế người dùng thực sự ghi trong Nhật ký nếu được phép sử dụng.
- Wyckoff, Elliott, Price Action và Smart Note được ghi nhận là nguồn bối cảnh hoặc nguồn do người dùng khai báo nếu không có lệnh vào có thể tái lập.

**Ước tính quy mô:** T-047 có 861 tín hiệu mua Pring đi cùng Nền phá vỡ trong cửa sổ 20 phiên trên ba năm. Nếu giả định 15–35% các trường hợp hợp lưu còn vị thế mở khi Pring thất bại, quy mô khoảng **129–301 trường hợp trong ba năm**, tương đương khoảng 43–100/năm.

Đây là kịch bản ước tính để lập kế hoạch. Con số 861 không phải số vị thế còn mở và chưa đo tỷ lệ 15–35%. Sau khử trùng, loại `hs`, kiểm tra khả năng khớp và loại cảnh báo trùng, mẫu có thể nhỏ hơn đáng kể.

### 4.6. Tệp cần chạm và bảo vệ tab khác

| Tệp hiện có | Vai trò dự kiến |
|---|---|
| `backend/src/market/strategies/pring/index.js:57-102` | Tái sử dụng luồng nhận diện trước giới hạn hiển thị |
| `backend/src/market/strategies/pring/lifecycle.js:35-69` | Nguồn quy tắc hình học, giữ nguyên hành vi cũ |
| `backend/src/market/strategies/baseBreakoutV2.js:127-145` | Dựng đối chứng kế hoạch thoát gốc trong bộ chạy nghiên cứu |
| `backend/src/market/strategies/vnBacktest.js:24-52` | Tuỳ chọn mô phỏng nghiên cứu hoặc bộ mô phỏng riêng |
| `backend/src/market/strategies/strategyJobs.js:26-36` | Gọi luồng ghi sự kiện sau khi hoàn thành quét, dưới cờ |
| `backend/src/market/strategies/patternNotes.js:39-62,298-308` | Điểm tham chiếu để hiển thị cảnh báo theo mã |
| `src/components/MainTabs/TaVnIndex/TVChartPanel.tsx:1693-1697` | Gắn phần cảnh báo bên cạnh các phần IHS và Cốc |
| `src/components/MainTabs/TaVnIndex/smartnote/PatternNotesBlock.tsx:104` | Hiển thị trạng thái, mức thất bại, ngày phát hiện |
| `src/lib/quant-core/journal/fifo.ts:43` | Đọc thông tin vòng giao dịch đang mở nếu có tích hợp Nhật ký |
| `src/components/elite10/journal/JournalRisk.tsx:10-21` | Tham chiếu cách tổng hợp vị thế đang mở, chưa cần sửa tab Nhật ký |

Tệp mới đề xuất: `backend/src/market/strategies/pring/trapEvents.js`, `trapExit.js`, `backend/scripts/pring-r2/btg1.mjs`.

**Hàng rào:** cờ `FEATURE_PRING_TRAP_ALERTS` mặc định tắt. Cảnh báo nằm trong phạm vi Pring và Smart Note. Không sửa mức dừng hay trạng thái gốc của SEPA, CANSLIM, Nền phá vỡ, IHS và Elite HL. Không tự đọc dữ liệu Nhật ký khi người dùng chưa mở khoá hoặc chưa cho phép liên kết.

### 4.7. Ưu, nhược điểm và điều kiện dừng

**Ưu điểm**

- Phục vụ được cả người mua ngoài hệ thống Pring.
- Mức cảnh báo giải thích được trực tiếp trên biểu đồ.
- Có thể kiểm chứng bằng hai nhánh trên cùng một vị thế.
- Phần mô tả vẫn hữu ích khi chưa chứng minh được lợi thế lợi nhuận.

**Nhược điểm**

- Ngưỡng 50% thân mô hình đôi khi quá sâu, cảnh báo đến muộn.
- Dừng lỗ gốc có thể đã xử lý phần lớn trường hợp.
- Khoá sàn và T+ có thể làm mất khả năng hành động.
- Thị trường hồi phục mạnh có thể khiến việc thoát sớm gây thiệt hại.

**Dừng nghiên cứu hiệu quả giao dịch** nếu chặng 1 có chênh lệch danh mục không dương, hoặc phần lớn cảnh báo không làm thay đổi quyết định thoát và mẫu còn lại không đủ lực theo mô phỏng ghi trước.

Vẫn có thể giữ chức năng giải thích thất bại với nhãn mô tả.

---

## 5. Giải pháp 2 — BTG-2: Tạm loại tín hiệu mua sau bẫy tăng

**Xếp hạng 2.**

### 5.1. Cơ chế kinh tế

Sau một phá vỡ thất bại, lượng cổ phiếu mua ở vùng cao có thể trở thành nguồn cung khi giá hồi. Các mô hình mua tiếp theo xuất hiện quá gần có thể chỉ là nhịp hồi trong một cấu trúc suy yếu.

Nếu cơ chế này đúng, loại các tín hiệu mua mới của mã vừa có bẫy tăng có thể cải thiện khả năng chọn cổ phiếu mà không cần mở vị thế bán.

### 5.2. Định nghĩa point-in-time

Tại cuối phiên `t`, khi có một tín hiệu mua mới:

`recentBullTrap20(symbol,t) = tồn tại BULL_TRAP cùng mã tại f, với 1 ≤ t − f ≤ 20`.

Quy tắc đề xuất:

- Phải là sự kiện đã biết trước phiên tín hiệu mua mới.
- Không dùng thất bại của chính tín hiệu đang đánh giá.
- Cùng phiên vừa mua vừa thất bại của mô hình khác ghi trạng thái xung đột riêng, không tính vào mẫu chính.
- Nếu có nhiều bẫy, chọn bẫy gần nhất để tính tuổi.
- Hết phiên thứ 20, mã tự trở lại trạng thái bình thường.
- Trong phiên bản kiểm định thứ nhất, không xoá hạn chế sớm khi giá hồi hoặc xuất hiện bẫy giảm. Việc gỡ hạn chế sớm thuộc giả thuyết khác.

Trên giao diện, đề xuất bộ lọc tuỳ chọn “Ẩn mã vừa có bẫy tăng trong 20 phiên”, kèm số mã bị ẩn và số phiên còn lại.

Đây là lớp lọc sau khi engine nguồn đã trả kết quả. Điểm, hạng, kế hoạch và trạng thái gốc được giữ nguyên.

### 5.3. Giả thuyết bác bỏ được

**BTG-2:** Loại tín hiệu Pring mua mới khi mã có bẫy tăng trong 20 phiên trước cải thiện lợi suất danh mục ròng so với một chính sách loại ngẫu nhiên có cùng mức độ giảm giao dịch.

Chọn Pring làm nguồn tín hiệu chính để kiểm tác dụng của thông tin lịch sử mô hình trong cùng engine. Không dùng đồng thời mọi bộ lọc để chọn bộ nào cho kết quả đẹp.

Ba nhánh:

- `P0`: nhận tín hiệu mua Pring đủ điều kiện theo quy tắc chuẩn.
- `P1`: cùng quy tắc, bỏ tín hiệu có `recentBullTrap20`.
- `PP`: loại cùng số cơ hội mua theo giả dược khớp.

Giữ tối đa 10 vị thế, cùng vốn, cùng phí, cùng quy tắc giải phóng vốn. Khi vượt giới hạn, dùng thứ tự tất định đã đăng ký, tránh dùng điểm Pring làm thứ tự ưu tiên vì P3 không xác nhận khả năng xếp hạng.

**p chính duy nhất:** `H0: E[R_tháng(P1) − R_tháng(PP)] ≤ 0`.

Dùng bootstrap ghép theo tháng, giữ nguyên kết cấu các danh mục và lấy trung bình các lần tạo giả dược theo hạt giống đã khoá.

Cổng kinh tế bổ sung bắt buộc là `P1` phải tốt hơn `P0` sau chi phí. Nếu P1 chỉ thắng giả dược nhưng vẫn kém P0 thì không triển khai chức năng tự loại.

### 5.4. Giả dược khớp

Tại ngày t, ghép mỗi tín hiệu bị loại với một tín hiệu mua khác:

- Cùng ngày và cùng nguồn engine.
- Cùng sàn hoặc cùng nhóm sàn đã đăng ký.
- Cùng bậc thanh khoản, RS và lợi suất 20 phiên.
- Cùng bậc ATR và mức giảm từ đỉnh gần nhất.
- Có lịch sử mô hình mua trước tương đương về tuổi nhưng chưa thất bại tại t.
- Không có bẫy tăng trong `[t−20,t−1]`.

Sau đó bỏ tín hiệu đối chứng thay cho tín hiệu thật, giữ nguyên ngân sách và quy tắc khớp.

Nếu một ngày không có đủ đối chứng, ghi rõ số lượng không ghép được. Chỉ chấm p chính trên phần có thể ghép theo quy tắc đã định. Báo cáo riêng toàn danh mục thực thi để phát hiện thiên lệch do ghép.

Giả dược này nhằm loại trừ ba cách giải thích đơn giản:

1. Bớt giao dịch nên bớt mất phí.
2. Bỏ cổ phiếu đang có động lượng yếu luôn giúp ích dù không cần Pring.
3. Bỏ đúng những ngày thị trường đang xấu.

### 5.5. Quan hệ với bộ lọc độ rộng

Tính theo `docs/pring/t047/dev.mjs:15-19`:

`breadth(t) = số mã đủ điều kiện có C > MA50 / số mã đủ điều kiện`.

`breadthChg10(t) = breadth(t) − breadth(t−10)`.

Giữ ngưỡng tự nhiên 0 của T-047. Bước đầu dùng độ rộng làm biến ghép và phân tích độ vững.

| Bẫy tăng gần đây | Độ rộng | Cách diễn giải |
|---|---|---|
| Không | Tăng | Nhóm tham chiếu |
| Có | Tăng | Kiểm rủi ro riêng của mã khi thị trường thuận |
| Không | Không tăng | Kiểm ảnh hưởng của thị trường |
| Có | Không tăng | Kiểm khả năng hai nguồn rủi ro cùng xuất hiện |

Không chọn một trong bốn ô sau khi xem kết quả để tuyên bố đạt. Nếu BTG-2 chỉ có tác dụng khi độ rộng không tăng, phải so trực tiếp với BR-1. Khi không có lợi ích tăng thêm, ưu tiên BR-1 vì đơn giản hơn.

Không sửa `marketContextM()` tại `backend/src/market/strategies/marketGate.js:6-40`. Yếu tố M đang dùng EMA21, số phiên phân phối và trạng thái các đường trung bình. Độ rộng là biến nghiên cứu riêng.

### 5.6. Dữ liệu và cỡ mẫu

Chặng 1 và 2 dùng Pring khung Ngày, loại `hs` ở cả mô hình gây bẫy, mô hình nhận tín hiệu và nhóm giả dược.

T-047 đã ghi 943 trường hợp tín hiệu mua đến sau một mô hình mua trước thất bại trong cửa sổ 120 phiên. Tuy nhiên, `docs/pring/t047/dev.mjs:101-106` chọn mô hình mua trước gần nhất và xét diễn biến đến hiện tại. Kết quả này chưa đếm đúng điều kiện `f` nằm trong 20 phiên vừa qua.

**Ước tính:** nếu 15–35% trong 943 trường hợp có ngày thất bại thuộc cửa sổ 20 phiên đề xuất, có khoảng **141–330 tín hiệu bị loại trong ba năm**, tương đương 47–110/năm trước ghép.

Đây là giả định phục vụ tính lực. Số thực tế có thể khác cả hai phía vì định nghĩa sự kiện mới và cách khử trùng khác T-047.

Cần đếm trực tiếp trên tập phát triển trước khi xem lợi suất. Đặc biệt kiểm tra xung đột giữa quy tắc khử trùng mua 20 phiên và cửa sổ loại 20 phiên. Nếu chỉ lưu sự kiện đã khử trùng, một phần lớn chuỗi cần đánh giá sẽ biến mất.

### 5.7. Tệp cần chạm và bảo vệ tab khác

| Tệp hiện có | Vai trò dự kiến |
|---|---|
| `backend/src/market/strategies/pring/validate.js:63-96` | Tham chiếu quy tắc sự kiện và khử trùng |
| `backend/src/market/strategies/patternScan.js:76-100` | Đọc kết quả quét, giữ nguyên danh sách và `primary` |
| `backend/src/market/strategies/technicalFilters.js:148-158,180-195,201-216` | Điểm tham chiếu lấy tập đủ điều kiện và đầu ra từng engine |
| `backend/src/market/strategies/marketGate.js:34-39` | Đọc bối cảnh thị trường sẵn có |
| `src/components/MainTabs/TaVnIndex/PatternScannerPanel.tsx:82-104,199-211` | Thêm bộ lọc hiển thị và nhãn theo mã |
| `backend/src/routes/market.js:356-365,395-409` | Điểm tích hợp dữ liệu bổ sung qua route riêng |
| `src/hooks/useMarketFeatures.ts:13-24` | Đọc cờ giao diện mới, mặc định false |

Tệp mới đề xuất: `backend/src/market/strategies/pring/trapContext.js`, `backend/scripts/pring-r2/btg2.mjs`, hook riêng đọc bối cảnh bẫy theo danh sách mã.

**Hàng rào:** `FEATURE_PRING_TRAP_FILTER` mặc định tắt. Khi bật, bộ lọc vẫn mặc định ở trạng thái không ẩn mã cho đến khi người dùng chủ động chọn.

Không thay đổi `strategies:*`, `SCR_*`, điểm Hợp lưu, điểm Elite, AI Chart Vision hay dữ liệu dùng để huấn luyện và đánh giá các bộ lọc khác.

### 5.8. Ưu, nhược điểm và điều kiện dừng

**Ưu điểm**

- Không yêu cầu biết giá vốn hay quyền truy cập danh mục thật.
- Dùng được cho nhiều giao diện thông qua một bản ghi bối cảnh theo mã.
- Dễ giải thích, dễ bật tắt và dễ đối chiếu số cơ hội bị bỏ qua.

**Nhược điểm**

- Có thể loại nhầm chính các cơ hội phục hồi mạnh.
- Giảm giao dịch trong một chiến lược vốn đã thua có thể tạo cải thiện giả.
- Giá trị tăng thêm có thể trùng với độ rộng, RS hoặc bộ lọc xu hướng.
- Ghép quá nhiều điều kiện dễ làm mẫu quá nhỏ.

**Dừng** nếu chặng 1 không hơn chính sách bỏ ngẫu nhiên khớp hoặc việc loại làm xấu danh mục so với giữ nguyên. Nếu kết quả chỉ đến từ giảm phí, ghi nhận là tác dụng giảm vòng quay, không công nhận năng lực dự báo bẫy tăng.

---

## 6. Giải pháp 3 — BTG-3: Liên kết bẫy tăng, bẫy giảm và chuỗi đảo chiều

**Xếp hạng 3.**

### 6.1. Cơ chế kinh tế

Một phá vỡ tăng thất bại mới chỉ cho biết người mua mất quyền kiểm soát vùng giá. Nếu ngay sau đó một mô hình giảm khác cũng được xác nhận, có thể xuất hiện thêm áp lực bán.

Theo chiều đối xứng, phá vỡ giảm thất bại rồi xuất hiện xác nhận tăng có thể phản ánh nguồn cung đã suy yếu.

Hai cơ chế này cần kiểm riêng. Tại thị trường cổ phiếu Việt Nam, kết quả phía giảm chỉ phục vụ quản trị vị thế và tránh mua. Không mô phỏng thu nhập từ bán khống.

### 6.2. Phân biệt hai loại chuỗi

Đặt:

- `M` = lần đầu quan sát `bull CONFIRMED`.
- `B` = lần đầu quan sát `bear CONFIRMED`.
- `FM` = thất bại chính thức của mô hình M, theo mục 2.
- `FB` = thất bại đối xứng của mô hình B, đóng cửa trên `failLevel` giảm trước khi đạt mục tiêu giảm.

| Chuỗi | Ý nghĩa | Hành động nghiên cứu |
|---|---|---|
| `B → M` trong 1–5 phiên | Bẫy giảm theo BT-2 của T-047 | Giữ nguyên định nghĩa đã có |
| `M → B` trong 1–5 phiên | Đảo chiều giảm nhanh | Cảnh báo đảo chiều, chưa mặc nhiên là bẫy tăng chính thức |
| `M → FM → B` | Phá vỡ tăng thất bại rồi có xác nhận giảm | **Giả thuyết chính BTG-3** |
| `B → FB → M` | Phá vỡ giảm thất bại rồi có xác nhận tăng | Đối xứng mô tả, kiểm riêng trên sổ tiến |
| `B → M → FM` | Tín hiệu mua sau bẫy giảm cũng thất bại | Cảnh báo huỷ luận điểm phục hồi |
| `M → B → FB` | Tín hiệu giảm sau đảo chiều cũng thất bại | Ghi nhận rủi ro giảm đã thay đổi, chưa tự phát sinh lệnh mua |

Điểm cần giữ nguyên là định nghĩa BT-2 của T-047 chỉ cần B rồi M. Không bắt buộc B phải thất bại chính thức trước đó.

`docs/pring/t047/bay-giam-do-rong-chuoi-mo-hinh.md:48-58` cho thấy nhóm tín hiệu bán đã thất bại và chưa thất bại có kết quả mô tả gần như nhau. Áp thêm điều kiện FB sẽ tạo giả thuyết mới và làm giảm mẫu.

### 6.3. Định nghĩa point-in-time của BTG-3

Tại cuối phiên `t` phát hiện B:

1. Lấy M gần nhất cùng mã trước t.
2. Yêu cầu `1 ≤ t − c_M ≤ 5`.
3. M đã phát sinh `FM` trong `[c_M+1,t]`.
4. M chưa đạt T1 trước FM.
5. B là xác nhận giảm thực sự quan sát được tại t, thuộc mô hình có định danh khác M.
6. Không lấy trường hợp có M và B cùng phiên.
7. Nếu FM và B cùng phiên t, ghi đồng thời. Không suy diễn trong ngày sự kiện nào xảy ra trước.
8. Chỉ nhận lần đầu B đủ điều kiện cho mỗi M.

Thời điểm hành động là sau đóng cửa t. Tuyệt đối không lấy lợi suất từ ngày c hoặc ngày f nếu B chưa được biết ở những ngày đó.

### 6.4. Giả thuyết bác bỏ được

**BTG-3:** Sau một bẫy tăng đã xảy ra, sự xuất hiện của xác nhận giảm trong 1–5 phiên kể từ M dự báo phần lợi suất tương lai kém hơn so với những bẫy tăng cùng tuổi chưa có xác nhận giảm.

Đặt `x20(t)` là lợi suất từ mở cửa t+1 đến đóng cửa t+20 trừ lợi suất tập đủ điều kiện cùng ngày, theo cách tính nhất quán giữa hai nhóm.

`D = x20(giả dược) − x20(chuỗi thật)`.

**p chính duy nhất:** kiểm định một phía `H0: E[D] ≤ 0`, bootstrap ghép khối tháng.

Đây là phép kiểm thông tin tăng thêm của B sau FM. Cả hai nhóm đều đã có phá vỡ tăng thất bại.

Nếu vượt cổng thống kê, phải kiểm riêng khả năng tránh lỗ thực hiện được khi thoát ở thời điểm hợp lệ. Không chuyển lợi suất âm của cổ phiếu thành lợi nhuận bán khống giả định.

### 6.5. Giả dược khớp

Với mỗi chuỗi thật, chọn trường hợp đối chứng có:

- M đã xác nhận.
- FM đã xuất hiện đến ngày đánh giá.
- Cùng độ trễ chính xác từ M tới ngày đánh giá, trong 1–5 phiên.
- Cùng tuổi của FM nếu đủ mẫu.
- Chưa xuất hiện B kể từ M đến ngày đánh giá.
- Cùng bậc lợi suất gần đây, thanh khoản, ATR, độ rộng và mức giảm dưới F.

Một đối chứng được phép phát sinh B sau ngày đánh giá. Cấm loại nó dựa trên việc đó.

Nếu không đủ đối chứng cùng ngày, sử dụng tập đối chứng lịch sử đã quan sát trong cùng chặng với quy tắc ghép theo thời gian và chế độ đã khoá. Tính trọng số theo phân bố độ trễ của nhóm thật, công bố mức phủ từng độ trễ.

Không dùng `pring:ev` với đối chứng mặc định “không có bất kỳ Pring nào trong 20 phiên”, vì chính giả dược này bắt buộc đã có M và FM.

### 6.6. Dữ liệu và cỡ mẫu

- Chặng lịch sử áp dụng 2014–2017 và 2018–2021 cho chuỗi thuần Pring, loại `hs` ở cả hai hướng, cả trường hợp thật lẫn giả dược.
- Các chuỗi có IHS hoặc engine chưa thể dựng lại point-in-time chỉ ghi tiến.
- Ghi tất cả sáu loại chuỗi từ đầu nhưng không dùng chúng như sáu phép kiểm chính.

**Ước tính:** chiều B → M đã có 193 trường hợp trong ba năm trên định nghĩa T-047. Nếu chiều M → B có tần suất cùng bậc và khoảng 20–50% đã thủng F trước hoặc đúng lúc B xuất hiện, BTG-3 có thể chỉ đạt **39–97 trường hợp trong ba năm**, khoảng 13–32/năm trước ghép.

Đây là ước tính theo kịch bản đối xứng. Chưa có số đo trực tiếp chứng minh hai chiều có tần suất tương đương.

Các chuỗi ba bước như `B → M → FM` có thể còn ít hơn, không nên cam kết thời gian đủ mẫu trước khi đếm.

### 6.7. Tệp cần chạm và bảo vệ tab khác

| Tệp hiện có | Vai trò dự kiến |
|---|---|
| `backend/src/market/strategies/pring/lifecycle.js:45-69` | Xác định thất bại theo hướng và trạng thái mục tiêu |
| `backend/src/market/strategies/pring/index.js:25-49,67-102` | Định danh, đóng băng hình học và lấy ứng viên hai hướng |
| `backend/src/market/strategies/pring/validate.js:63-96` | Tham chiếu cách khử trùng theo loại và hướng |
| `docs/pring/t047/dev.mjs:21-25,45-59,75-87` | Tham chiếu liên kết độ trễ và giả dược A8 |
| `docs/pring/t047/dev.mjs:101-125` | Tham chiếu trạng thái mô hình trước và hợp lưu chéo engine |
| `src/components/MainTabs/TaVnIndex/PatternScannerPanel.tsx:95-104` | Điểm gắn bộ lọc chuỗi sau khi được duyệt |
| `src/components/MainTabs/TaVnIndex/smartnote/PatternNotesBlock.tsx:104` | Hiển thị dòng thời gian theo mã |

Tệp mới đề xuất: `backend/src/market/strategies/pring/trapChains.js`, `backend/scripts/pring-r2/btg3.mjs`.

**Hàng rào:** `FEATURE_PRING_TRAP_CHAINS` mặc định tắt. Bộ dựng chuỗi chỉ đọc sự kiện. Không sửa trạng thái lịch sử khi một mô hình khác xuất hiện, không tự nâng điểm mua/bán, không thay đổi định nghĩa BT-1 hay BT-2.

### 6.8. Ưu, nhược điểm và điều kiện dừng

**Ưu điểm**

- Liên kết trực tiếp với phát hiện có triển vọng nhất của T-047.
- Dùng chung sổ sự kiện hai hướng.
- Giải thích được vì sao một mô hình vừa có tín hiệu mua lại trở nên rủi ro.
- Có thể phát hiện trường hợp cả hai phía liên tục thất bại trong thị trường nhiễu.

**Nhược điểm**

- Mẫu giảm rất nhanh khi yêu cầu cả xác nhận, thất bại và đảo chiều.
- Hai mô hình có thể chỉ là hai cách mô tả cùng một nhịp giá.
- Xác nhận giảm thường đến sau một phần đáng kể của đợt giảm.
- Dễ phát sinh hàng chục biến thể theo họ, khoảng trễ, thứ tự và mức độ thất bại.

**Dừng** nếu xác nhận B không mang thêm thông tin sau khi khớp độ trễ và mức giảm, hoặc nếu không đủ lực thống kê. Không chuyển sang dò từng cặp họ mô hình để cứu kết quả.

---

## 7. So sánh ba giải pháp

| Tiêu chí | BTG-1 — Cảnh báo và thoát | BTG-2 — Loại mua gần đây | BTG-3 — Chuỗi đảo chiều |
|---|---|---|---|
| Giá trị chính | Tránh phần lỗ còn lại | Giảm cơ hội mua rủi ro | Nhận diện thay đổi cấu trúc |
| Thời điểm phát hiện | Đóng cửa f | Khi có tín hiệu mua mới t | Khi có xác nhận giảm t |
| Người dùng | Đang giữ hoặc chuẩn bị mua | Tìm điểm mua | Theo dõi diễn biến đa mô hình |
| Đối tượng chính | Vị thế Nền phá vỡ v2 | Tín hiệu mua Pring | M → FM → B |
| p chính | Chênh lợi suất danh mục có và không thoát sớm | Chênh lợi suất so với bỏ mua giả dược | Chênh lợi suất tương lai giữa bẫy có và chưa có B |
| Giả dược | Vị thế cùng tuổi, cùng mức suy yếu | Loại cùng số tín hiệu tương đồng | FM cùng tuổi, khớp độ trễ, chưa có B |
| Cỡ mẫu ước tính/3 năm | 129–301 | 141–330 | 39–97 |
| Rủi ro thiếu mẫu | Trung bình–cao | Trung bình–cao | Rất cao |
| Phụ thuộc T+ và khoá sàn | Cao | Trung bình | Cao nếu dùng để thoát |
| Khả năng dùng chéo engine | Rất cao | Cao | Trung bình |
| Độ phức tạp tích hợp | Trung bình–cao | Thấp–trung bình | Cao |
| Nguy cơ quá khớp | Trung bình | Trung bình | Cao |
| Có ích khi mới ở mức mô tả | Cao | Có, nếu người dùng tự lựa chọn | Có, dưới dạng lịch sử |
| **Xếp hạng** | **1** | **2** | **3** |

### Nhận xét về lực thống kê

T-046 đo độ lệch chuẩn x T+20 khoảng 10,2% cho toàn bộ tập Pring, theo `docs/pring/nang-cap-pring.md:69`. Không được áp trực tiếp MDE 0,64 điểm % của 2.211 sự kiện cho ba nhóm nhỏ ở trên.

Ví dụ tính lực sơ bộ, giả định độ lệch chuẩn hiệu ứng ghép cặp là 10 điểm %, các cặp độc lập, kiểm định một phía ở ngưỡng Holm đầu tiên 0,0167 và lực 80%.

| Hiệu ứng cần phát hiện | Số cặp độc lập ước tính |
|---|---:|
| 1 điểm % | 882 |
| 1,5 điểm % | 392 |
| 2 điểm % | 221 |
| 3 điểm % | 98 |

Công thức xấp xỉ `n = [(2,13 + 0,84) × σ / δ]²`.

Bảng này chỉ minh hoạ độ khó. Tương quan theo tháng, theo mã, chồng lấn kỳ hạn, lệnh không khớp và việc chọn đối chứng làm thay đổi lực thực tế. BTG-1 và BTG-2 cần mô phỏng trên chuỗi danh mục tháng, không thay thế bằng số sự kiện.

Tôi đề xuất đếm trước số sự kiện và tỷ lệ ghép, rồi mô phỏng lực theo đúng quy tắc danh mục đã khoá. Nếu lực không đủ, chuyển giả thuyết sang ghi tiến hoặc giữ mức mô tả. Không hạ cổng sau khi xem kết quả.

---

## 8. Hướng liên kết mô hình

### 8.1. Nguyên tắc kiến trúc

Hướng khả thi nhất là **mô hình trước làm bối cảnh cho mô hình đang được đánh giá**.

Mỗi engine tiếp tục thực hiện nhiệm vụ của mình. Một lớp liên kết độc lập đọc sự kiện đã phát sinh, trả lời các câu hỏi:

- Cổ phiếu từng phá vỡ tăng thất bại gần đây chưa?
- Mô hình trước đã đạt mục tiêu, thất bại hay còn hiệu lực?
- Tín hiệu hiện tại xuất hiện sau bao nhiêu phiên?
- Có vùng giá hoặc mức vô hiệu nào trùng nhau?
- Tín hiệu hiện tại củng cố hay phủ nhận luận điểm trước?
- Người đang giữ có bao nhiêu cổ phiếu thực sự có thể bán?

Không áp dụng quy tắc cộng điểm ngay khi có nhiều engine cùng nhận ra một đặc điểm giá.

### 8.2. Ma trận liên kết

| Engine / bộ lọc | Hướng liên kết đề xuất | Khả thi | Hạn chế và việc cần làm |
|---|---|---|---|
| **Pring** | Mô hình trước thất bại → mô hình mới xác nhận. Theo dõi M, B, FM, FB | Rất cao | Cần sổ sự kiện trước giới hạn ba mô hình, đóng băng hình học. `backend/src/market/strategies/pring/index.js:57-102` |
| **Nền phá vỡ v2** | Mua từ Nền phá vỡ → Pring FM → so với stop, trailing và mục tiêu gốc | Rất cao | Ưu tiên thử đầu tiên. Có `prepareV2`, `evaluateV2` và backtest không chồng lệnh. `backend/src/market/strategies/baseBreakoutV2.js:56-78,102-115,127-145` |
| **SEPA** | SEPA S2 → Pring FM. Đối chiếu với SQUAT, FAILED và cảnh báo sau phá vỡ | Cao | SEPA đã có cơ chế kiểm tra thất bại riêng. Phải đo lợi ích tăng thêm. `backend/src/market/strategies/sepa/screener.js:51-60,100-110`, `backend/src/market/strategies/sepa/patterns/common.js:80-93`, `backend/src/market/strategies/sepa/patterns/monitor.js:8-40` |
| **CANSLIM** | Tín hiệu mua hợp lệ → Pring FM hoặc kiểm tra bẫy trước tín hiệu mua | Cao khi có dữ liệu đúng thời điểm | Dữ liệu cơ bản, ngày công bố, RS và tình trạng thị trường phải có tại ngày đánh giá. `backend/src/market/strategies/canSlimV2.js:97-107,137-170,189-203,274-283` |
| **Cốc tay cầm** | Phá pivot → Pring FM → đối chiếu đáy tay cầm và vùng mua | Cao về kỹ thuật, thấp về mẫu | Không gộp bậc Mở rộng thành tín hiệu chính. CANSLIM và Cốc dùng chung bộ nhận diện nên không tính hai phiếu độc lập. `backend/src/market/strategies/cupHandleV2.js:26-42,248`, `backend/src/market/strategies/canSlimV2.js:89-90` |
| **IHS** | Phá cổ → Pring FM → đối chiếu mức LAST FULL DAY, vai phải, cổ và mục tiêu | Cao về kỹ thuật | Họ `hs` đã dùng trên dữ liệu phát triển. Chỉ kiểm hiệu quả hợp lưu bằng sổ tiến. Giữ IHS sau cờ riêng. `backend/src/market/strategies/ihsV1.js:41,283,355-370`, `docs/ihs/06_KET_QUA_IHS-r1.md:71-76` |
| **Wyckoff** | Phá vỡ tăng thất bại gần biên trên của range → kiểm tra UT/UTAD đã xác nhận. Bẫy giảm → kiểm tra Spring | Cao cho mô tả | Không đồng nhất mọi bẫy tăng với UTAD. Dùng biên đã biết tại thời điểm đó, chỉ tuần đóng. `docs/wyckoff-pro/03_ENGINE.md:29-35,51`, `src/lib/quant-core/wyckoffPro/screen.ts:91-106` |
| **Elliott** | Pring FM sau một kịch bản tăng → xem đã chạm mức vô hiệu của kịch bản chưa | Trung bình | Kịch bản có thể đổi cách đếm. Phải lưu ảnh chụp cách đếm tại thời điểm phát hiện. EW-r1 không đạt G3 và G5. `docs/elliott-pro-v4/09_EWR1_KET_QUA.md:10-17` |
| **Price Action** | Setup mua đã kích hoạt → Pring FM → đối chiếu mức vô hiệu và nến từ chối | Cao | Tách điều kiện đóng cửa với chạm trong phiên. Không tự thêm điều kiện khối lượng. `src/lib/price-action/alerts.ts:13-29`, `docs/price-action-dock/00_DAC_TA.md:161-183` |
| **OBP / Order Block** | Pring FM → giá còn trong vùng cầu, đã thủng OB hay chỉ quay lại kiểm tra | Trung bình cho mô tả | OBP-r1 không đạt, không dùng xác suất giữ vùng làm trọng số. `docs/smc-ob-probability/01_PREREG_OBP-r1.md:169-178,193-195` |
| **Hợp lưu v2** | Vị thế phía mua hoặc đang vào vùng → hiển thị bẫy Pring theo mã | Cao | Giữ nguyên điểm và kế hoạch. `backend/src/market/strategies/convergenceV2.js:30-48,68-79`, `docs/wyckoff-pro/30_MAU_WYCKOFF_HOP_LUU.md:5-17` |
| **Smart Note** | Tổng hợp bẫy, mức giá, ngày phát hiện và mốc của bộ lọc nguồn | Rất cao | Smart Note là lớp trình bày. Không tính nó thành một tín hiệu độc lập. `backend/src/market/strategies/patternNotes.js:12-20,288-308` |
| **Elite HL** | Đối chiếu bẫy với khoảng cách tới ngưỡng bán LS-v1 và mức duy trì mô hình TA | Cao cho cảnh báo độc lập | Không thay ngưỡng LS, TA, RRG hay quyết định danh mục. `backend/src/market/elite/eliteHl.js:18-24,93-108` |

### 8.3. Liên kết theo thời gian nên làm trước

| Quan hệ | Giá trị cần kiểm | Ưu điểm | Nhược điểm |
|---|---|---|---|
| Mô hình mua → thất bại | Rủi ro sau phá vỡ | Định nghĩa rõ và dễ tái hiện | Có thể báo muộn |
| Thất bại → tín hiệu mua mới | Nguồn cung treo trên đầu | Dùng được chéo engine | Có thể bỏ lỡ phục hồi |
| Thất bại → xác nhận ngược hướng | Thông tin tăng thêm của cấu trúc mới | Có đối chứng cùng tuổi | Mẫu nhỏ |
| Mô hình trước → đạt T1 → phá vỡ mới | Tiếp diễn | Dễ giải thích | T-047 đã cho PF 0,86, hạ ưu tiên |
| Mô hình Ngày → bối cảnh Tuần đã đóng | Rủi ro ngược xu hướng lớn | Ít nhiễu hơn | Phải xử lý tuần chưa hoàn tất |
| Nhiều engine cùng nhận một vùng | Xung đột hoặc đồng thuận hình học | Hiển thị trực quan | Dễ đếm trùng cùng một thông tin |

### 8.4. Hướng chưa khả thi hoặc không nên triển khai

| Hướng | Đánh giá | Lý do |
|---|---|---|
| Dự báo chính xác mô hình kế tiếp | Không ưu tiên | T-047 cho xác suất kế tiếp cùng hướng 32–55%, gần tỷ lệ nền. `docs/pring/t047/bay-giam-do-rong-chuoi-mo-hinh.md:73-78` |
| Cộng điểm khi nhiều engine đồng thuận | Chưa đủ bằng chứng | Nhiều engine dùng cùng OHLCV, pivot, volume và xu hướng. Không độc lập |
| Bất kỳ bẫy tăng nào cũng tự động bán hết danh mục | Không triển khai | Không xét nguồn vị thế, T+, khả năng khớp, mức dừng gốc và phần lợi ích còn lại |
| Tự hạ điểm hoặc loại cổ phiếu khỏi Elite HL | Không triển khai | Vi phạm giới hạn thay đổi công thức hiện có. `docs/hl-state-cycle/00_RA_SOAT_HIEN_TRANG.md:16,42` |
| Dùng xác suất OBP để xác nhận hoặc phủ nhận bẫy | Chưa đủ bằng chứng | OBP-r1 không đạt Brier skill và hiệu chuẩn |
| Dùng cách đếm Elliott hiện tại để gán lại lịch sử | Không hợp lệ | Có thể đưa thông tin hình thành sau t vào quá khứ |
| Tái dựng tín hiệu trong phiên từ nến Ngày | Không hợp lệ | Không biết thứ tự chạm ngưỡng, hồi phục và khả năng khớp |
| Tự huấn luyện mô hình trên mọi tổ hợp chuỗi | Chưa nên làm | Quá nhiều tổ hợp, mẫu hiệu dụng nhỏ, dễ chọn kết quả may rủi |

### 8.5. Vì sao phải kiểm thông tin tăng thêm

T-047 đã thử hợp lưu nhiều engine. Kết quả IHS +0,33% có KTC chứa 0, Nền phá vỡ có PF 1,04 nhưng x −0,53%, Cốc chỉ có 12 trường hợp.

Tài liệu `docs/price-action-volume/03_PA-SMC-r1_RESULT.md:6-20` cũng cho thấy việc kết hợp trạng thái cấu trúc, Price Action, Dow và khối lượng không tự tạo ra lợi thế ngoài mẫu.

Đối với mỗi liên kết mới, cần so ba nhánh:

1. Engine nguồn nguyên bản.
2. Engine nguồn cộng bối cảnh Pring.
3. Engine nguồn cộng một quy tắc giá đơn giản có cùng tỷ lệ can thiệp.

Nếu nhánh 2 không vượt nhánh 3, chọn quy tắc đơn giản hơn hoặc chỉ giữ Pring để giải thích trực quan.

---

## 9. Thiết kế tích hợp đề xuất

### 9.1. Sổ sự kiện dùng chung

Mở rộng thiết kế PRL-v1 tại `docs/pring/tu-nang-cap-pring.md:61-88,198-200`.

Không coi PRL-v1 là hạ tầng đã có sẵn trong bản mã hiện tại.

| Trường | Nội dung |
|---|---|
| `eventId`, `parentId` | Định danh bất biến và mô hình cha |
| `symbol`, `exchange`, `timeframe` | Mã, sàn theo thời điểm, khung |
| `engine`, `engineVersion`, `configHash` | Nguồn và phiên bản |
| `occurredAt` | Ngày sự kiện hình học xảy ra |
| `detectedAt` | Ngày đầu thực sự biết sự kiện |
| `availableAt` | Thời điểm có thể sử dụng sau khi dữ liệu hoàn tất |
| `kind`, `direction`, `reasonCode` | Loại, hướng, nguyên nhân |
| `breakoutLevel`, `opposite`, `failLevel`, `invalidation`, `target1` | Mức giá đóng băng |
| `targetHitBeforeFail` | Đã đạt mục tiêu trước thất bại hay chưa |
| `priceBasis`, `adjustmentFactor` | Cơ sở giá và hệ số điều chỉnh |
| `eligibleAtDetect`, `breadthChg10`, `r20`, `atrPct`, `avgValue20` | Bối cảnh tại thời điểm đánh giá |
| `sourceEventIds` | Các sự kiện trước liên quan |
| `qualityFlags` | Thiếu nến, dữ liệu cũ, ngày đặc biệt, không đủ điều kiện |
| `matchedControls` | Đối chứng đã chọn theo từng giả thuyết |

Kết quả T+20, lệnh thoát, phí, khả năng khớp và lợi ích thực hiện được lưu ở sổ kết quả riêng sau khi đáo hạn.

Không lưu giá vốn hoặc giao dịch cá nhân trong sổ thị trường dùng chung. Việc ghép vị thế cá nhân thực hiện trong phạm vi người dùng đã xác thực, ưu tiên trên trình duyệt khi có đủ dữ liệu.

### 9.2. Hợp đồng liên kết mô hình

Với mỗi tín hiệu hiện tại của engine X tại t, lớp bối cảnh chỉ đọc các sự kiện có `availableAt ≤ thời điểm đánh giá`.

Đầu ra đề xuất:

| Thuộc tính | Ý nghĩa |
|---|---|
| `lastBullTrap` | Bẫy tăng gần nhất, ngày và tuổi |
| `lastBearTrap` | Bẫy giảm gần nhất theo định nghĩa đã chọn |
| `recentBullTrap20` | Có bẫy trong 20 phiên trước |
| `priorPatternState` | Mô hình trước còn mở, đạt mục tiêu, thất bại hoặc hết hạn |
| `chain` | Chuỗi đã xảy ra được nhận diện |
| `sourceConflict` | Bẫy có xung đột với tín hiệu hiện tại không |
| `distanceToFailPct` | Khoảng cách giá hiện tại tới F |
| `distanceToNativeStopPct` | Khoảng cách tới dừng lỗ của engine nguồn nếu có |
| `asOf`, `coverage` | Mốc dữ liệu và mức đầy đủ |

Thiếu dữ liệu phải trả trạng thái chưa biết. Không mặc định “không có bẫy”.

### 9.3. Luồng xử lý và điểm gắn cờ

| Hạng mục | File:dòng | Hàng rào |
|---|---|---|
| Khai báo cờ Gateway | `backend/src/market/featureFlags.js:26-36` | Tất cả cờ mới mặc định tắt |
| Nguồn sự kiện đầy đủ | `backend/src/market/strategies/technicalFilters.js:148-158` | Đọc tập đủ điều kiện trước khi bỏ mã không có mô hình |
| Ghi sổ sau quét | `backend/src/market/strategies/strategyJobs.js:26-36` | Lỗi nghiên cứu không làm hỏng việc cập nhật bộ lọc |
| Sổ tín hiệu hiện hữu | `backend/src/market/strategies/signalTracking.js:35-43,85-107` | Giữ nguyên mọi `SCR_*` |
| Sao lưu | `backend/src/market/ledgerBackup.js:8,26` | Tiền tố riêng, sao lưu tăng dần khi bật |
| Theo dõi sức khoẻ | `backend/src/market/ledgerHealth.js:53-55,95-103` | Chỉ thêm cấu hình khi bật, xử lý đúng tiền tố Pring |
| API | `backend/src/routes/market.js:356-365,395-409,571-575` | Route riêng, không thay hợp đồng trả về cũ khi tắt |
| Giao diện | `src/hooks/useMarketFeatures.ts:13-24` | Không gọi API mới nếu cờ tắt hoặc Gateway cũ |
| Smart Note | `src/components/MainTabs/TaVnIndex/TVChartPanel.tsx:1693-1697` | Thành phần bổ sung độc lập, không đổi thứ tự thẻ gốc |

Khi cần dữ liệu từ quá trình quét, ưu tiên truyền bản chụp rút gọn của phiên đó sang worker. Hạn chế quét lại toàn bộ thị trường trong request của Smart Note.

Giữ giới hạn tài liệu ngày và thời gian chạy theo thiết kế T-047. Phải đo lại CPU, heap, dung lượng KV và thời gian quét khi thêm hai hướng sự kiện. Chưa có số đo thực tế cho T-048.

### 9.4. Cảnh báo trong phiên và sau phiên

Hạ tầng IA2 đã có `cross_down` và trạng thái `BREAKDOWN` tại `backend/src/market/strategies/intraday/triggers.js:54-62,87-103`. Tuy nhiên, danh sách nguồn hiện tại tại dòng 17 chỉ có SEPA, CANSLIM và Nền phá vỡ.

Có thể tái sử dụng cơ chế kiểm tra quote, phiên giao dịch, điều chỉnh ngày GDKHQ và chống báo trùng trong `backend/src/market/strategies/intraday/engine.js:44-64`, theo `docs/intraday-alerts/02_IA2_ENGINE_TRIGGER.md:45-53`.

Một khác biệt quan trọng đã xác minh:

- Pring thất bại khi `C < F`.
- Cảnh báo mức giá dùng chung tại `backend/src/market/watchlists/userElliottAlerts.js:163-175` dùng `price ≤ mức`.
- `close: true` chỉ định thời điểm kiểm tra sau phiên, không làm phép so sánh trở thành nghiêm ngặt.
- `confirm: true` còn thêm điều kiện khối lượng, khác với định nghĩa bẫy tăng.

Nguồn: `backend/src/market/watchlists/userElliottAlerts.js:311-329`, `backend/src/market/watchlists/taAlerts.js:15-26`, `docs/price-action-dock/00_DAC_TA.md:168-184`.

**Đề xuất:** cảnh báo chính thức lấy trực tiếp từ sự kiện Pring đã tính sau phiên. Cảnh báo mức giá thông thường chỉ có vai trò nhắc theo dõi. Không thay dấu so sánh chung vì sẽ làm đổi các cảnh báo đang tồn tại.

Trong một phiên, nếu giá thủng F rồi hồi đóng cửa trên F, giữ bản ghi cảnh báo tạm trong sổ intraday nhưng không sinh `BULL_TRAP`.

### 9.5. Giao diện đề xuất

Ví dụ minh hoạ bằng dữ liệu giả định:

> **Bẫy tăng · Đã xác nhận sau phiên**  
> Mô hình chữ nhật tăng xác nhận cách đây 4 phiên.  
> Biên phá vỡ 100 · Mức thất bại 95 · Đóng cửa 94.  
> Chưa đạt mục tiêu 110.  
> Nền phá vỡ vẫn còn hiệu lực theo quy tắc gốc.  
> Còn 20 phiên theo dõi sau thất bại.  
> *Mô tả, chưa kiểm định.*

Ba vị trí phù hợp:

1. **Pattern Scanner** — bộ lọc bẫy tăng, tuổi bẫy và lịch sử mô hình.
2. **Smart Note** — mức giá, lý do thất bại, mô hình trước và xung đột với bộ lọc đang xem.
3. **Biểu đồ** — vạch F, đánh dấu ngày xác nhận và ngày thất bại. Khi xem lại lịch sử, không vẽ sự kiện vào ngày trước lúc có thể biết.

Chưa đề xuất thay giao diện quyết định Elite HL hay trang Nhật ký trong đợt đầu. Người dùng có vị thế từ các nguồn đó vẫn tra cứu được cảnh báo theo mã.

---

## 10. Tự phản biện và điều kiện bác bỏ

| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| Giá đã giảm sâu trước khi phát hiện, bán sau f có thể gây thiệt hơn | Cao | `backend/src/market/strategies/pring/lifecycle.js:47-52` | Chỉ đo lợi ích sau thời điểm có thể hành động |
| `failLevel` của Pring cũng là stop của kế hoạch Pring, nên BTG-1 có thể trùng hoàn toàn với stop gốc | Cao | `backend/src/market/strategies/pring/lifecycle.js:122-135`, `backend/src/market/strategies/pring/validate.js:259-264` | Chọn Nền phá vỡ làm đối tượng chính, thống kê số cảnh báo thực sự thay đổi quyết định |
| Lọc một chiến lược đang thua thường cải thiện danh mục do giảm giao dịch | Cao | `docs/pring/nang-cap-pring.md:7-15` | BTG-2 phải thắng cả giả dược bỏ cùng số tín hiệu lẫn danh mục gốc |
| Bẫy giảm có tín hiệu hậu nghiệm không bảo đảm tồn tại bẫy tăng đối xứng | Cao | `docs/pring/t047/bay-giam-do-rong-chuoi-mo-hinh.md:24-31,48-58` | Đăng ký BTG-3 độc lập và không chuyển trực tiếp dấu lợi suất |
| Ngưỡng 1–5 của T-047 đã được chọn sau khi xem dữ liệu | Cao | `docs/pring/tu-nang-cap-pring.md:192-209` | Ghi rõ nguồn hình thành giả thuyết, kiểm trên chặng chưa dùng |
| Gộp `FAILED` sau đạt T1 làm sai nghĩa phá vỡ thất bại | Cao | `backend/src/market/strategies/pring/lifecycle.js:50-65` | Ghi riêng `POST_TARGET_REVERSAL` |
| Giả dược lấy từ mã không có Pring sẽ không trả lời đúng câu hỏi về chuỗi | Cao | `docs/pring/T-047-gpt-phan-bien.md:5-7` | Mỗi BTG có tập đối chứng riêng |
| Cửa sổ liên kết lấy theo số nến từng mã có thể sai khi mã tạm ngừng giao dịch | Cao | `docs/pring/t047/dev.mjs:47-50,76-80` | Dùng lịch phiên chung, không nén các ngày thiếu nến thành một phiên |
| Hợp lưu nhiều engine có thể đếm trùng một phá vỡ | Cao | `backend/src/market/strategies/canSlimV2.js:89-90`, `backend/src/market/strategies/patternNotes.js:288-308` | Ghi quan hệ nguồn, không cộng phiếu giữa CANSLIM, Cốc và Smart Note |
| SEPA đã có cảnh báo sau phá vỡ | Trung bình | `backend/src/market/strategies/sepa/patterns/monitor.js:8-40` | Đo phần thông tin tăng thêm so với monitor gốc |
| Tính năng mới làm thay đổi tab khác dù người dùng không bật | Cao | `CLAUDE.md:121-124`, `backend/src/market/strategies/strategyJobs.js:20-31` | Kiểm tra đầu ra và tác dụng phụ khi cờ tắt bằng snapshot |
| Sổ ghi tiến có thể bắt đầu muộn hơn ngày ghi trong tài liệu | Cao | `docs/pring/tu-nang-cap-pring.md:84-88,171-181` | Chỉ tính từ bản ghi thật đầu tiên sau đăng ký, không hồi tố |
| Chuỗi hiếm không đủ kiểm định trong 36 tháng | Cao | `docs/pring/tu-nang-cap-pring.md:143-157` | Mô phỏng lực từng giả thuyết và giữ trạng thái chưa đủ bằng chứng |
| Trộn p cố định với e-process làm tăng sai lầm toàn dòng nghiên cứu | Cao | `docs/pring/tu-nang-cap-pring.md:167-174,203-205` | Đăng ký một ngân sách thống kê chung, không chạy hai cơ chế độc lập rồi chọn kết quả đạt |

### 10.1. Phản biện quyết định xếp hạng

BTG-1 không nhất thiết có xác suất tìm thấy lợi thế cao nhất. Tôi xếp thứ nhất vì nó phục vụ nhiều nguồn vị thế, cung cấp thông tin dễ kiểm tra và xây dựng được hạ tầng cần thiết cho hai giải pháp còn lại.

BTG-2 có thể là giải pháp rẻ nhất về giao diện. Tuy nhiên, kết quả hiện có của nhóm từng thất bại chưa chứng minh rằng loại nhóm này tốt hơn. Bắt buộc phải có giả dược bỏ cùng số cơ hội.

BTG-3 có cơ sở nghiên cứu từ T-047 nhưng chịu rủi ro hậu nghiệm và thiếu mẫu lớn nhất. Giá trị ban đầu phù hợp nhất là giải thích diễn biến mô hình theo thời gian.

## 11. Lộ trình triển khai đề xuất

| Bước | Nội dung | Điều kiện hoàn thành |
|---|---|---|
| **PR-0** | Hoàn thiện hạ tầng đo T-046, đóng băng hình học, giá danh nghĩa, T+, khoá sàn | Test không nhìn trước, không đổi hành vi mặc định |
| **BTG-0** | Bộ nhận diện sự kiện tăng và giảm, lưu chuyển trạng thái | Kiểm đủ tình huống biên ở mục 12 |
| **BTG-L** | Mở rộng PRL-v1, ghi tiến hai hướng và bối cảnh engine | Ghi một lần, phục hồi được, cờ tắt không ghi |
| **BTG-R** | Đếm mẫu, ghép thử, mô phỏng lực, khoá ba giả thuyết | Chưa xem lợi suất của chặng kiểm |
| **BTG-1** | Chấm cảnh báo thoát sớm trên Nền phá vỡ | Qua cổng thống kê và lợi ích kinh tế |
| **BTG-2** | Chấm bộ lọc loại mua và đối chứng giảm giao dịch | Chứng minh giá trị tăng thêm |
| **BTG-3** | Chấm chuỗi đảo chiều đối xứng | Đủ mẫu và có thông tin sau khi khớp độ trễ |
| **BTG-UI** | Pattern Scanner, Smart Note, lớp vẽ theo mã | Duyệt riêng, nhãn bằng chứng đúng trạng thái |
| **BTG-X** | Mở rộng từng engine còn lại | Mỗi liên kết có đối chứng gốc, cờ độc lập và đánh giá riêng |

Không giao quyền tự động thăng hạng cho bất kỳ giải pháp nào. Việc bật production, thay đổi chính sách quyết định hoặc công nhận lợi thế cần người dùng duyệt theo quy định dự án.

## 12. Bộ kiểm thử tối thiểu cần viết

### 12.1. Nhận diện mô hình

1. Vô hiệu trước phá vỡ không sinh bẫy.
2. Phá vỡ một thanh rồi quay lại không sinh bẫy chính thức.
3. Đủ hai thanh mới tạo sự kiện xác nhận.
4. `C = F` không sinh bẫy.
5. `L < F` nhưng `C ≥ F` không sinh bẫy.
6. `C < F` sinh đúng một sự kiện.
7. Giá nằm dưới cả biên đối diện vẫn ghi nhận thất bại.
8. Đạt T1 rồi thủng F ghi đảo chiều sau mục tiêu.
9. Cùng thanh đạt T1 và thủng F ghi trường hợp mơ hồ.
10. Mô hình mất khỏi ba kết quả hiển thị vẫn được theo dõi.
11. Pivot xác nhận muộn không sinh sự kiện ghi lùi.
12. Chuỗi cắt đến t và chuỗi đầy đủ đánh giá tại t cho cùng kết quả.
13. Nhân giá ×1.000 không thay trạng thái và ngày phát hiện.
14. Điều chỉnh doanh nghiệp không tạo bẫy giả.

### 12.2. Giao dịch và liên kết

15. Không cho thoát trước khi hàng về.
16. Thủng dừng trước T+, phiên đầu được bán khoá sàn, lệnh vẫn còn hiệu lực.
17. Thoát hết thời gian gặp khoá sàn không khớp giả.
18. Dừng gốc đã kích hoạt thì không tính thêm lợi ích của Pring.
19. BTG-2 loại đúng phiên 1 và 20, hết hiệu lực từ phiên 21.
20. Đối chứng hôm nay được phép có bẫy ngày mai.
21. M và B cùng phiên không được gán thứ tự giả.
22. Bẫy giảm BT-2 không tự động yêu cầu FB.
23. Cùng mã được CANSLIM và Cốc phát hiện không tính hai vị thế độc lập.
24. Tuần dở dang không tạo xác nhận khung Tuần.
25. Khởi động lại Gateway không cảnh báo trùng.
26. Mất KV `seen` có thể phục hồi từ sổ, không tạo lại tín hiệu quá khứ.
27. Không dùng dữ liệu `hs` ở bất kỳ nhánh lịch sử nào.
28. Cờ tắt cho cùng danh sách, thứ tự, điểm, kế hoạch, KV, `ledgerRows` và số lời gọi API như main.

### 12.3. Kiểm chứng đã thực hiện trong T-048

Đã chạy:

`node --test backend/test/pringPatterns.test.js backend/test/patternScan.test.js backend/test/patternNotes.test.js backend/test/paCloseAlerts.test.js`

Kết quả **26 kiểm thử đạt, 0 lỗi, 0 huỷ, 0 bỏ qua**.

Đã kiểm tra thêm bảy tình huống giả lập `lifecycle()` tại mục 2.4.

Chưa chạy backtest mới trên dữ liệu thị trường, chưa mở bộ lịch sử khoá, chưa đo cỡ mẫu BTG thật, chưa đo tải Gateway và chưa kiểm tra dữ liệu production.

Không tạo hoặc sửa tệp trong nhiệm vụ này.

---

## 13. Kiến nghị cuối cùng

**Nên đầu tư có giới hạn vào bẫy tăng giá, bắt đầu từ khả năng ghi nhận đúng sự kiện và cảnh báo rủi ro sau phá vỡ.**

Thứ tự thực hiện đề xuất:

1. Hoàn thiện PR-0 và sổ ghi tiến hai hướng.
2. Kiểm BTG-1 trên vị thế Nền phá vỡ v2.
3. Kiểm BTG-2 với giả dược loại cùng số tín hiệu và đối chiếu BR-1.
4. Ghi nhận BTG-3 ngay từ đầu, chỉ kiểm chính thức khi đủ mẫu.
5. Mở rộng theo từng engine, ưu tiên SEPA và CANSLIM, giữ IHS trên sổ tiến.
6. Giữ Wyckoff, Elliott, Price Action, OBP, Smart Note và Elite HL ở vai trò bối cảnh hoặc trình bày cho đến khi từng liên kết chứng minh được giá trị tăng thêm.

Nếu cả ba giải pháp đều không đạt, kết quả hữu ích còn lại là một hệ thống cho biết **mô hình nào đã thất bại, thất bại khi nào, mức giá nào đã bị phá và luận điểm nào trước đó cần được xem xét lại**. Giá trị mô tả này có thể phục vụ toàn bộ hệ thống phân tích kỹ thuật mà vẫn giữ nguyên công thức của các bộ lọc đang hoạt động.
