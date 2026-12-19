# T-066 (lúc đầu đánh số T-065, đổi vì trùng mã với việc Dòng tiền) · Pring Insight thành bản đồ mức giá: GPT rà soát, ba giải pháp độc lập, phản biện chéo, phương án hợp nhất

19/12/2026 · main `eed224ac` · chỉ đọc mã, không sửa mã nguồn, không commit, không mở PR, không đổi cờ, không deploy.

**Ký hiệu.** `[mã]` là điều đã thấy trong mã (kèm tệp:dòng, Claude đã tự mở lại các dòng ghi "Claude kiểm"). `[đo]` là số đo Claude chạy ở lượt này. `[suy luận]` là ước lượng hoặc suy ra. Đường dẫn tính từ `global-quanta/`.

## 0. Quy trình và giới hạn (đọc trước)

| Việc | Ai làm | Kết quả |
|---|---|---|
| Rà soát độc lập (tác nhân R) | GPT | Xong, 138 khẳng định đối chiếu: `insight-ban-do/gpt-1-ra-soat.md` |
| Ba giải pháp khác hướng G1, G2, G3 | GPT, ba lượt riêng, mỗi lượt không đọc bài của lượt khác | Xong: `gpt-2-giai-phap-1.md` (kiểm chứng là sản phẩm), `-2.md` (máy trạng thái tăng dần trên Gateway), `-3.md` (engine tự vẽ trên chuỗi của chart) |
| Phản biện chéo | **Claude tự làm.** Lượt GPT thứ 5 hết hạn mức (prompt 169 KB). | Mục 4. Dựa trên bốn bản của GPT, mã, và hai phép đo ở mục 5. Đây là điểm yếu: Claude phản biện bài của GPT, kém độc lập hơn nếu GPT làm. |
| Kiểm lại | Claude | Đã mở lại mã cho các khẳng định ảnh hưởng thiết kế (đánh dấu "Claude kiểm"). **Chưa** kiểm hết 138 dòng của R và các trích dẫn trong G1–G3. |

Lần chạy đầu (14:44, bốn lượt song song) hết hạn mức sau khoảng 4 phút, không ra kết quả. Lần hai (19:45, chạy lần lượt) ra bốn bản đầu. Chưa lượt nào chạy test, đo tải hay chạm Railway; mọi con số hiệu năng của GPT là dự toán, trừ các số Claude ghi `[đo]`.

## 1. Tóm tắt

**GPT xác nhận phần lớn đề xuất của Claude, bác bốn điểm, và nêu thêm 14 phát hiện Claude bỏ sót.**

Trong 138 khẳng định R đối chiếu: 91 đúng, 26 một phần, 15 sai, 6 không kiểm được.

**Bốn điểm GPT bác mà Claude công nhận (ba điểm đầu đã mở lại mã; điểm 4 là ước lượng, không có số đo):**
1. **Không có "ba cửa sổ chuỗi".** Route Insight dùng mặc định 1.096 ngày, bằng Bộ lọc. Con số 1.826 chỉ dành cho nạp universe từ 50 mã trở lên rồi cắt lại. Claude kiểm: `routes/market.js:441-442`, `screenerSeries.js:24,51,129,155-158`. Còn hai cửa sổ: 3 năm (Bộ lọc, Insight) và 750 nến (chart).
2. **Hợp đồng cửa sổ chuỗi (PR2 của Claude) đặt trên tiền đề sai.** Phép đo M1 ở mục 5 cho thấy cắt hay thêm 10–150 nến ở đầu chuỗi không đổi mô hình nào: 0/408 xác nhận, 0/62 đang hình thành trong 153 chuỗi.
3. **Kịch bản trên thẻ không phải mức kích hoạt của engine.** Thẻ dùng `levelNow` (`insightGeometry.js:18-22`), còn engine đòi vượt `max(1%, 0,5 ATR)` và giữ 2 nến (`lifecycle.js:14,29,37-45`).
4. **Ước lượng công của Claude thấp.** GPT dự toán 47–75 ngày kỹ thuật cho toàn dự án, 32–45 ngày cho sáu nguồn đầu.

**Điểm chung của cả bốn (Claude, G1, G2, G3):** không sửa định nghĩa engine; mở theo từng họ mô hình, họ nào chưa qua đối chiếu thì ẩn; bộ kiểm gồm phát lại tiền tố, chuỗi giả lập có đáp án, nhãn tay mù; làm thí điểm nhỏ rồi mới quyết định đi tiếp; tái dùng bộ vẽ đã có; cờ mặc định tắt; luật VN chỉ áp lên hiển thị và bộ kiểm, không đổi cách nhận dạng.

**Khác biệt lớn nhất:** nơi tính và lưu mô hình. Claude: kho sự kiện hợp nhất lúc 15:45. G1: không thêm gì ở runtime, chỉ có bộ kiểm quyết định cái gì được vẽ. G2: máy trạng thái tăng dần trong một worker mới. G3: mỗi engine tự vẽ trên đúng chuỗi của chart, thêm endpoint mới.

**Phương án hợp nhất (mục 7):** bốn giai đoạn, giai đoạn 0 là thí điểm cổng quyết định (khoảng 11 ngày kỹ thuật cộng 1–2 ngày nhãn). Bỏ ba thứ: định nghĩa chung kiểu A, máy trạng thái tăng dần, hợp đồng cửa sổ chuỗi kiểu G3. Toàn bộ khoảng **40–55 ngày kỹ thuật cộng 12–20 ngày nhãn tay** `[suy luận]`; chỉ cam kết giai đoạn 0.

## 2. GPT xác nhận hay bác điểm của Claude

| Luận điểm của Claude | GPT (R) | Claude kiểm | Chốt |
|---|---|---|---|
| Zigzag Pring bắt đầu từ nến đầu chuỗi (`core.js:36`) | Đúng | Đúng `[mã]` | Đứng, nhưng **không ảnh hưởng thực tế** `[đo]` M1 |
| Bộ lọc / Insight / chart dùng ba cửa sổ 3 năm, 1.826 ngày, 750 nến | **Sai** (#29, #30, #33) | GPT đúng `[mã]` | **Bị bác**, còn hai cửa sổ |
| Mô hình hai chiều chưa phá vỡ luôn mang nhãn "tiếp diễn" | Đúng (#9) | `index.js:75`, `patterns.js:188` `[mã]` | Đứng |
| Tiếp diễn bỏ qua điều kiện xu hướng trước (`priorOk` luôn đúng) | Một phần (#11): vẫn qua điều kiện cột cờ, VĐV tiếp diễn có điều kiện riêng | `patterns.js:192` `[mã]` | Đứng một phần, ghi lại cho đúng |
| Hai định nghĩa xu hướng có thể ngược nhau | Đúng, nhưng **không phải lỗi**: là hai biến hợp lệ khác nhau | — | Đứng; GPT bác việc "hợp nhất" hai định nghĩa vì đổi công thức đã kiểm định |
| Ô khối lượng nhìn trước 3 nến (`patterns.js:13,48`) | Một phần (#14, #15): không thấy ô này tham gia tính điểm | `meanVol` không kẹp `t` `[mã]` | Đứng một phần; **chưa chứng minh có rò rỉ** vào kết quả |
| PRL-v1 chỉ lưu mức và ngày, không có điểm và đường | Một phần (#117): còn loại, họ, điểm số… nhưng đúng là thiếu hình | `events.js:57-63` `[mã]` | Đứng |
| OBP-r1 băm cả `quantCore.mjs` | Đúng (#119) | `obpR1.js:16-17` `[mã]` | Đứng |
| KV SEPA, Hợp lưu mất hình (`sepaScan.js:19`, `convergence.ts:172-176`) | Đúng (#88, #93), Hợp lưu còn `knownDate` và range | — | Đứng một phần |
| Insight chạy khoảng 112 lần quét mỗi mã | Đúng, chính xác là tối đa 81 + 31 | — | Đứng |
| 231 ms so với 12 ms (khoảng 20 lần) | Không kiểm được | G2 đo độc lập: 190–227 ms so với 2–5 ms `[đo của GPT, chưa tái lập]` | Đứng (hai máy cho số gần nhau) |
| Gateway hết bộ nhớ không phải do route này | Không kiểm được | Sau deploy #635 Claude đo heap 98–154 MB, log sạch (cuối phiên trước) | Đứng, vẫn là suy luận |
| Bốn định nghĩa cốc tay cầm | Đúng, **thiếu CAN SLIM v1** (#V1) | `canSlimV2.js:38,269` `[mã]` | Đứng, sửa thành năm |
| Cốc 12–33% ở `patternNotes.js:83` không khớp engine nào | R: là nhánh tương thích, `fromCupV2` thay thế khi có `cup` | — | Một phần |
| Chưa ai bấm thử v2 trên web | **Sai** (#72) vì đã có `KET_QUA.md` | Một phần: ảnh chụp từ **bản dựng cục bộ** với dữ liệu Gateway production, chưa bấm trên dinhtuan-ck. GPT nói quá. | Một phần |
| Chỉ có 5 lỗi nhỏ | R: đánh giá thấp (mục 3.1–3.4 của R) | Mục 3 dưới đây | **Bị bác** |
| `hoseTick` áp HOSE cho mọi mã | Một phần (#111) | `cupHandleV2.js:254` dùng trực tiếp `[mã]` | Đứng một phần |
| `vnBacktest` đủ mô phỏng T+2 | Sai (#113): cố định `settleBars: 2`, ngưỡng khóa 6,5% | `vnBacktest.js:9-16` (R) | Claude **không** nói thế; chỉ nói "T+2 (vnBacktest.js)". Ghi nhận, không dùng nó làm chuẩn biên độ |
| Wyckoff v2 ghi đè nằm ngoài phép phát lại | Đúng (#91, #92) | — | Đứng |

## 3. Phát hiện mới của GPT, Claude kiểm

Chỉ liệt kê các mục Claude đã mở lại mã.

| # | Phát hiện | Mức | Bằng chứng | Chốt |
|---|---|---|---|---|
| N1 | **Ba nơi xét kết cục theo ba thứ tự khác nhau.** `insight.js` xét T1 (High) **trước** thất bại (Close); `lifecycle.js` và `targetsHitAfter` (mã Claude viết ở PR #635) xét thất bại **trước**. Cùng một nến có thể ra hai kết cục. | Cao về nguyên tắc | `insight.js:83-85`, `insightGeometry.js:47-49`, `lifecycle.js:50-54` `[mã]` | Đứng. Nhưng **0 ca trong 156 mô hình đã có kết cục** `[đo]` M2, nên ưu tiên thấp. Cần fixture, không cần sửa ngay. |
| N2 | **Chỉ có nền tuần trên khung D vẫn ẩn lớp Pattern Scanner.** `insightPatternScene` trả nền khi không có mô hình chi tiết; `drawingInsight` coi mọi mục không phải `text` (gồm `segment` của nền) là đang vẽ. | Cao | `pringInsightFocus.ts:86-90`, `TVChartPanel.tsx:1015-1019` `[mã]` | Đứng. Lỗi của PR #635. Sửa nhỏ. |
| N3 | Câu "20 phiên sau xác nhận" dùng cả ở khung tuần, đáng lẽ "20 tuần". | Trung bình | `PringInsightBlock.tsx:100` `[mã]` (hằng chuỗi cứng) | Đứng. Sửa nhỏ. |
| N4 | Nút "Chuỗi" vẫn bấm được ở khung W dù marker chỉ có trên D. | Trung bình | `PringInsightBlock.tsx:217-228`, `TVChartPanel.tsx:585-586` (R) | Chưa mở lại. Chấp nhận có điều kiện. |
| N5 | Nội suy khi cắt biên trái dùng thời gian lịch, còn engine đặt đường theo chỉ số nến. | Trung bình | `pringInsightDetail.ts` (mã Claude, ~dòng 74-80) | Đứng, độ lệch nhỏ (chỉ phần cắt). Cần chỉ số nến từ Gateway để sửa đúng, chưa làm. |
| N6 | `isPartialWeek` chỉ so với thứ Sáu, tuần có thứ Sáu nghỉ lễ bị coi là tuần dở. | Trung bình | `patternScan.js:28-29` `[mã]` | Đứng. Gateway ghi `S.date[w.end]` (phiên cuối thực tế), nhưng hàm kiểm tuần dở vẫn dựa thứ Sáu. Đổi hàm này đổi cả Bộ lọc, **cần cờ**. |
| N7 | Mức "Phá vỡ" trên chart kéo 6 nến từ **cuối chart**, không từ `dataAsOf` của Gateway; dữ liệu cũ vẫn vẽ như mới. | Trung bình | `pringInsightDetail.ts:117-124` (R) | Chưa mở lại, chấp nhận có điều kiện. |
| N8 | `LABEL_SPAN_BARS = 12` là ước lượng số nến, không biết thu phóng. | Cao (R), thực tế thấp | `pringInsightDetail.ts:153-169` (R); chính `KET_QUA.md` đã ghi | Đứng một phần: biết trước, đã ghi. Hướng đúng là kiểm va chạm theo pixel ở Renderer. |
| N9 | KV các chiến lược ghi lần lượt, một lần đọc có thể gặp kết quả của hai lần quét. | Cao (R) | `strategyJobs.js:92-93` (R) | Chưa mở lại. Cần `runId` nếu làm lịch sử tại ngày t. |
| N10 | `OBP-r1` dùng chuỗi 1.500 ngày, Insight 1.096 ngày. | Trung bình | `obpR1.js:12` (R) | Chưa mở lại. |
| N11 | Chữ OB báo "không đạt" khi chưa có tài liệu. | Nhẹ | `PringInsightBlock.tsx:317` | Đã nằm trong bản rà soát đầu của Claude. |
| N12 | Nhãn "mô phỏng chính xác" cần tách bốn cấp: đúng nguồn, đúng thời điểm, đúng hình, đúng diễn giải. | Phương pháp | R §8 | **Chấp nhận.** Dùng làm cấu trúc nghiệm thu ở mục 7. |

## 4. Ba giải pháp GPT và phản biện chéo

### 4.1. So sánh nhanh

| | G1 kiểm chứng là sản phẩm | G2 máy trạng thái tăng dần | G3 chart là nguồn sự thật |
|---|---|---|---|
| Ý chính | Bộ đối chiếu quyết định họ nào được vẽ (khóa `engine, version, family, subtype, timeframe, capability`) | Mỗi mã có trạng thái nhận dạng cập nhật theo từng nến trong worker riêng | Mỗi engine tự xuất hình và tự vẽ trên đúng chuỗi chart; sổ đăng ký mỏng |
| Thêm vào runtime | Gần như không (danh sách quyền tĩnh) | Worker mới + checkpoint | Endpoint `chart-layers/:symbol/:engine` + cache mới |
| Gateway | Không đổi | Trạng thái nóng 12 MiB, worker 32 MiB, checkpoint đĩa 256 MiB | Cache ≤ 4 MiB, RSS +35 MiB ổn định, +55 MiB đỉnh |
| Công (kỹ thuật) | 33 ngày; thêm 8–10 ngày nhãn Pring + 6–10 ngày các engine khác | 47 ngày (37–65); thêm 5–8 ngày nhãn | 30,5 ngày (±30%); thêm 6–9 ngày nhãn |
| Thí điểm đề xuất | PR1–5, 9 ngày | PR1–2, 7 ngày | PR1–4, khoảng 10 ngày |
| Điểm dừng | Oracle không bắt đột biến, hoặc RSS vượt ngân sách | Dựng lại > 20% lượt hoặc không nhanh hơn 3 lần | > 5% cửa sổ không giải thích được lệch |

### 4.2. Phản biện chéo (Claude làm, có dẫn chứng)

| Giải pháp | Luận điểm | Phản biện và dẫn chứng | Chốt |
|---|---|---|---|
| G1 | Quyền hiển thị theo họ × khung × khả năng (`shape`, `levels`, `confirmation`, `outcome`) | Trùng với yêu cầu "họ nào không đạt thì ẩn" của Claude, nhưng chi tiết hơn: cho phép vẽ hình mà khóa riêng phần kết cục. Đây là cách xử lý trực tiếp N1. | **Đứng vững** |
| G1 | Mutation test: đảo `>` thành `≥`, bỏ kiểm `ci`, dịch ngày; bắt 100% đột biến nhìn trước, ≥ 95% còn lại | Bộ kiểm hiện có (`pringInsight.test.js:77`, `pringInsightV2.test.js:60`) chỉ chứng minh từng ca; không có phép đột biến. Có giá trị thật. | **Đứng vững** |
| G1 | Oracle sinh đáp án độc lập cho 26 loại Pring, 5.200 ca | Phải viết "bộ sinh" cho 26 họ từ điểm neo, gần như viết lại detector theo chiều ngược. Mỗi họ có ngưỡng riêng (`config.js:29-49`). PR6 "bảy họ còn lại" tính 4 ngày là thấp. | **Đứng một phần** |
| G1 | κ ≥ 0,75, precision ≥ 0,9, 1,5 phút mỗi biểu đồ | Tự mâu thuẫn trong bộ GPT: R nói 2,4 phút/lượt đã thấp, G1 dùng 1,5 phút. Ngưỡng cao hơn Claude (κ 0,6, precision 0,8) chưa có cơ sở thực nghiệm. | **Bị bác** (ước lượng nhãn) |
| G1 | Khẳng định "không có thứ gì mới ở runtime" | Đúng cho hiển thị họ đã chứng nhận, nhưng người dùng vẫn cần mô hình của SEPA/Hợp lưu mà KV đã mất hình (`sepaScan.js:19`, `convergence.ts:172-176`). G1 tự thừa nhận "không cam kết tái hiện đầy đủ" (mục 6). | **Đứng một phần** |
| G2 | Insight tốn 190–227 ms/lượt trong khi một lần quét 2–5 ms | Số đo của GPT gần số của Claude (231 ms). Dư địa có thật: Insight quét lặp 112 lần (`insight.js:59-61`). | **Đứng vững** |
| G2 | Cần máy trạng thái tăng dần vì chi phí này | Chưa có bằng chứng CPU là điểm nghẽn: heap 98–154 MB, log sạch sau #635, kết quả đệm 10 phút/mã (`routes/market.js:440`). Giải pháp thừa cho vấn đề chưa thấy. | **Bị bác** về ưu tiên |
| G2 | Cờ, đảo, đường cong vẫn phải đánh giá mỗi nến | G2 tự nêu (`patterns.js:202-216,258-264,331-342`). Vậy tăng dần chỉ tiết kiệm phần quét lặp, không phải O(1). Cùng kết quả đạt được rẻ hơn bằng cache tiền tố theo ngày (KV `pring:ev:<ngày>` đã có, `ledger2.js:1-5`). | **Đứng một phần** |
| G2 | Rủi ro dừng sớm: dịch cửa sổ làm mất lợi ích | Phép đo M1: dịch đầu chuỗi 10–150 nến không đổi mô hình nào, nên rủi ro này **thấp** với Pring. Điều kiện dừng của G2 gần như chắc chắn đạt. | **Bị bác** (rủi ro này) |
| G2 | Worker mới 32 MiB old-gen, không fallback luồng chính | Gateway đã hết bộ nhớ 11 lần ngày 23/10; thêm một worker là rủi ro vận hành lớn nhất của cả ba. 47 ngày công là đắt nhất. | **Bị bác** ở mức đề xuất đầu tiên; giữ ý "PR1–2 7 ngày để đo" |
| G3 | Chart 750 nến và Insight 1.096 ngày khác nhau, cần `ChartWindow` + hash + 409 | Tiền đề phóng đại: 1.096 ngày ≈ 755 nến, và M1 cho 0 lệch. 409 và hash chặn một lỗi chưa đo thấy. Nhưng một dấu vân tay nhẹ (`seriesFrom`, `seriesLen`, hash OHLCV) ghi vào hợp đồng là rẻ. | **Đứng một phần** |
| G3 | Sổ đăng ký mỏng tái dùng bộ vẽ từng engine | Bộ vẽ đã có ở `TVChartPanel.tsx:958-982`, `1021-1058`; G1 cũng đề xuất đúng thế. Ít công nhất cho nhiều engine. | **Đứng vững** |
| G3 | Endpoint mới `chart-layers/:symbol/:engine`, tính theo yêu cầu | Thêm CPU theo yêu cầu cạnh `patternDetail` + Insight (đã tốn 112 lần quét + 20 lần chi phí `patternDetail`). Hàng chờ ≤ 2, từ chối `503` là hợp lý nhưng chưa trả lời cách phục vụ khi nhiều người dùng. | **Đứng một phần** |
| G3 | Tách danh sách đầy đủ của engine khỏi danh sách tóm tắt Insight (3 + 3 hình) | Đúng: `GEOMETRY {confirmedMax: 3, formingMax: 3}` (`insightGeometry.js:11`) có nghĩa mô hình thứ tư không bao giờ lên chart. Đây là điều R cũng nêu ("danh sách tóm tắt không phải đáp án đầy đủ"). | **Đứng vững** |
| R | Hợp đồng PR1 thiếu: định danh cấu trúc, thời điểm biết từng neo, vòng đời, lý do thiếu dữ liệu | Đúng. `MapItemV1` của Claude chỉ có `knownAt`. R đề nghị tách `anchorAt`, `confirmedAt`, `knownAt`, `projectedAt` (đỉnh tam giác dự phóng hợp lệ ở tương lai). | **Chấp nhận** |
| R | Khung kiểm (fixture, replay) đưa lên PR1–2 thay vì PR8 | Đúng thứ tự: kiểm sau cùng làm rò lỗi vào adapter. | **Chấp nhận** |
| R | Ép 100% mức hiển thị lên lưới bước giá | Sai cho đường xu hướng liên tục và giá điều chỉnh. Chỉ ép cho mức có ý nghĩa giao dịch. | **Chấp nhận**, sửa tiêu chí của Claude |
| R | Không cần T+2, lô 100 trong bản đồ; chỉ trong lớp mô phỏng giao dịch | Đúng: nhận dạng hình không phụ thuộc T+2. Trước 29/08/2022 T+3 chỉ vào bộ kiểm giao dịch (`docs/pring/t046/analyze.mjs:94,117`). | **Chấp nhận** |
| R | Đề nghị Claude không đổi hai định nghĩa xu hướng | Chạm "không đổi công thức bộ lọc có sẵn" trong CLAUDE.md. Thay bằng nhãn "chưa rõ hướng" và ghi cả hai chỉ số xu hướng. | **Chấp nhận** |

## 5. Hai phép đo phân xử (Claude chạy)

Công cụ: `docs/pring/insight-ban-do/kiem-do.mjs`. Dữ liệu snapshot 2026-12-15 cắt 2024-12-31, 60 mã đầu × 3 mốc cuối (153 chuỗi hợp lệ). **Mô tả, không kiểm định.** Mẫu nhỏ, chỉ đến 2024.

**M1. Độ nhạy với nến đầu chuỗi.** So tập mô hình (khóa `type|start|end|dir`) của chuỗi 750 nến với chuỗi thêm 10 nến, bớt 50, bớt 150 ở đầu.

| Biến thể | Mô hình xác nhận có ở chuỗi gốc | Mất | Mô hình đang hình thành | Mất | Chuỗi có khác biệt |
|---|---:|---:|---:|---:|---:|
| +10 nến đầu (760) | 408 | 0 | 62 | 0 | 0/153 |
| −50 nến (700) | 408 | 0 | 62 | 0 | 0/153 |
| −150 nến (600) | 408 | 0 | 62 | 0 | 0/153 |

Hệ quả `[suy luận]`: với chuỗi từ 600 nến, đầu chuỗi không ảnh hưởng mô hình trong 80 phiên gần nhất. Hợp đồng cửa sổ kiểu G3 và PR2 của Claude không cần thiết cho Pring ở khung ngày. **Giới hạn:** chưa thử khung tuần (150 nến tuần < 222 nến cần cho MA200 của `core.js:121-123`), chưa thử dưới 600 nến, chưa thử các engine khác.

**M2. Nến mơ hồ (cùng nến vừa chạm T1 vừa đóng dưới mức thất bại).** Trong 407 mô hình xác nhận, 156 có nến kết cục trong 20 phiên. **0/156** là nến mơ hồ. Thứ tự khác nhau của N1 tồn tại trong mã nhưng chưa thấy thực tế trong mẫu này (cận trên 95% khoảng 1,9%).

## 6. Điểm chung và khác biệt

**Điểm chung của cả bốn:**
1. Không sửa định nghĩa engine, không đụng sổ PRL-v1 hay tệp OBP-r1 băm.
2. Cờ mới mặc định tắt, tắt = y như main.
3. Họ nào chưa đạt thì ẩn hoặc khóa riêng từng khả năng (hình, mức, xác nhận, kết cục).
4. Ba loại bộ kiểm: phát lại tiền tố, chuỗi giả lập có đáp án (gồm ca suýt đạt), nhãn tay mù hai người.
5. Thí điểm nhỏ có cổng quyết định rồi mới mở rộng.
6. Tái dùng bộ vẽ hiện có; một hàm đổi ngày tuần → thứ Hai cho mọi trường ngày.
7. Luật VN áp lên hiển thị và bộ kiểm, không áp lên nhận dạng.

**Khác biệt lớn nhất:** nơi tính và lưu mô hình (mục 1). Cả G2 và G3 giả định có điểm nghẽn hoặc lệch dữ liệu chưa được đo; M1 và số đo Gateway sau #635 không ủng hộ cả hai giả định.

**Điều chỉnh bộ tiêu chí nghiệm thu của Claude** `[suy luận]`: bỏ "100% mức trên lưới bước giá" (chỉ mức giao dịch); bỏ "Insight trùng `patternDetail` 100%" (hai đầu ra khác mục đích: `insightGeometry.js:65-78`, `patternScan.js:118-128`); "0 khác biệt" phải định nghĩa theo khóa định danh, trạng thái, thời điểm biết; nhãn tay đo trên biểu đồ **không** có mô hình lẫn có (cả engine bỏ sót), không chỉ biểu đồ đã phát hiện.

## 7. Phương án hợp nhất

Nguyên tắc: bốn cấp nghiệm thu của R (đúng nguồn, đúng thời điểm, đúng hình, đúng diễn giải), không gộp thành một điểm. Mọi PR sau cờ `FEATURE_INSIGHT_MAP*` mặc định tắt.

### Giai đoạn 0. Sửa chắc cái đã thấy và dựng cổng quyết định (cam kết)

| PR | Nội dung | Nghiệm thu đo được | Công |
|---|---|---|---:|
| 0 | Đo nền Gateway (RSS, heap, p50/p95/p99, CPU worker, số lần fallback) lúc giờ cao điểm và lúc 15:45; lưu `kiem-do.mjs` | Có số đo thật làm mốc. Không đổi hành vi. | 1 |
| 1 | Sửa nhỏ trên Insight: N2 (nền tuần không ẩn Scanner), N3 (20 tuần), N4, chữ OB, nêu điều kiện 260 phiên, ngày dd/mm/yyyy, cảnh báo `priceBasis`, làm tròn bước giá cho **mức giao dịch** | Test cho từng lỗi **lỗi trên mã cũ**, đạt trên bản sửa; ảnh VIC/HPG D/W đạt | 2 |
| 2 | Hợp đồng `MapItemV1`: `anchorAt`/`confirmedAt`/`knownAt`/`projectedAt`, trạng thái (xác nhận, tạm, hồi tố, chưa đủ dữ liệu), nguồn + phiên bản, dấu vân tay chuỗi (`seriesFrom`, `seriesLen`, hash OHLCV), `validatePIT` | Bắt 100% mẫu vi phạm cài sẵn và các phép biến đổi hậu tố cực đoan | 2 |
| 3 | Bộ kiểm: chuỗi giả lập có đáp án cho **hai họ thí điểm** (đỉnh/đáy đôi, chữ nhật) kèm ca suýt đạt; phát lại tiền tố 30 mã × 260 phiên; mutation test; fixture N1 (nến mơ hồ) | 200+ ca; 0 khác biệt tiền tố; bắt 100% đột biến liên quan nhìn trước, ≥ 95% còn lại | 6 |
| 3b | Gắn nhãn mù thí điểm: 120 biểu đồ, hai người, khóa quy tắc trước (**không** xem kết quả trước khi khóa) | Báo n, κ, precision, recall, KTC, mức lệch neo **theo họ** | 1–2 nhãn |

**Cổng 0 (quyết định đi tiếp):** 0 khác biệt tiền tố; bắt đủ đột biến; κ ≥ 0,6 trên hai họ; Gateway RSS tăng ≤ 16 MiB (số của G1 PR14 làm mốc, chưa kiểm chứng) và không tăng fallback. Không đạt thì dừng sau giai đoạn 0 mà vẫn giữ bộ kiểm.

Công giai đoạn 0: khoảng **12 ngày kỹ thuật** + 1–2 ngày nhãn `[suy luận]`.

### Giai đoạn 1. Pring đầy đủ, một đường vẽ (khoảng 12 ngày, sau cổng 0)

| PR | Nội dung | Nghiệm thu |
|---|---|---|
| 4 | Bộ sinh và đối chiếu cho bảy họ Pring còn lại (26 loại); nhãn "chưa rõ hướng" cho mô hình hai chiều chưa phá vỡ, bỏ ưu tiên tiếp diễn (`pringInsightFocus.ts:32-39`); hiện cả hai chỉ số xu hướng | 0 mô hình hai chiều chưa phá vỡ ghi "tiếp diễn" |
| 5 | Danh sách quyền hiển thị theo họ × khung × khả năng (`oracleCoverage`), danh sách đầy đủ tách khỏi tóm tắt 3 + 3 | Họ chưa đạt không vẽ qua bất kỳ đường nào |
| 6 | Kiểm tương đương khung tuần: `isPartialWeek` theo lịch sàn **sau cờ riêng** (N6 đổi Bộ lọc), thứ Sáu nghỉ lễ, nến W giữ `partial` | Fixture tuần nghỉ lễ đạt, cờ tắt = main |
| 7 | Nhãn tránh nến theo pixel ở Renderer sau `measureText` (thay `LABEL_SPAN_BARS` ước lượng, N8) | Ảnh 360/768/1.440 px, DPR 1/2: không chồng nhãn |

### Giai đoạn 2. Mở thêm nguồn, từng nhóm (khoảng 14 ngày)

| PR | Nhóm | Điều kiện |
|---|---|---|
| 8 | CAN SLIM (oneil, extended, ghi nhận v1), IHS, Base | Đạt hai bậc cốc, hai bậc IHS; ghi tickRule HOSE cho CAN SLIM, **không** thay pivot |
| 9 | SEPA, Hợp lưu | **Trích hình trước bước rút gọn** (`sepaScan.js:19,57-58`, `convergence.ts:168-176`); đạt trên mẫu mới thì mở |
| 10 | Wyckoff Pro, Price Action, SMC/OB, MTF v3 qua sổ đăng ký mỏng (G3): nối bộ vẽ đã có ở `TVChartPanel.tsx`, **không tính mới** | Mỗi nguồn có test tiền tố sẵn; engine vẽ lại gắn "tạm" |
| 11 | Cổng 0, Chu kỳ 3D (chỉ đọc KV/route sẵn có) | Phân biệt xác nhận, hồi tố, kịch bản tạm |

Elliott, AI Chart Vision: chỉ đọc, gắn "tạm", không cam kết khớp.

### Giai đoạn 3. Mức giá, bất đồng, lịch sử (khoảng 6 ngày)

| PR | Nội dung | Nghiệm thu |
|---|---|---|
| 12 | Lớp dải mức giá (≤ 5 dải mặc định, mở được hết nguồn), gom theo khái niệm, bỏ mức vào lệnh và cắt lỗ | Mức giao dịch trên lưới bước giá theo sàn tại ngày, gồm ca HNX → HOSE từ 28/12 |
| 13 | Bảng bất đồng không bỏ phiếu, có lý do không đạt / không chạy / không đủ dữ liệu | Fixture cốc sâu 45%: SEPA nhận, CAN SLIM loại, ghi lý do cụ thể |
| 14 | Lịch sử "tại ngày t": KV theo ngày + `runId` và manifest hoàn tất (N9); cờ riêng | Xem ngày d trùng bộ lọc đã ghi ngày d; job tăng ≤ 5 giây |

### Ước lượng công

| Phần | Kỹ thuật | Nhãn tay |
|---|---:|---:|
| Giai đoạn 0 (cam kết) | ≈ 12 | 1–2 |
| Giai đoạn 1 | ≈ 12 | 6–9 |
| Giai đoạn 2 | ≈ 14 | 5–8 |
| Giai đoạn 3 | ≈ 6 | — |
| **Tổng** | **≈ 44 (40–55)** | **≈ 12–20** |

So với: Claude 24 + 3; G1 33 + 14–20; G2 47 + 5–8; G3 30,5 + 6–9; R tự dự toán 47–75 cho toàn dự án `[suy luận]`. Con số của Claude thấp vì không gồm bộ sinh đáp án cho 26 họ, hợp đồng thời điểm 4 loại, kiểm tuần nghỉ lễ và nhãn pixel. **Chỉ giai đoạn 0 là cam kết; phần còn lại cần đo lại sau cổng 0.**

### Không làm bây giờ

1. Định nghĩa chung kiểu A (đắt, ước hiệu năng không có số đo).
2. Bảng Supabase mới kiểu B (KV theo ngày đã đủ).
3. Máy trạng thái tăng dần kiểu G2 (chưa có điểm nghẽn CPU; worker mới là rủi ro bộ nhớ). Mở lại chỉ khi PR0 cho thấy CPU là điểm nghẽn.
4. Hợp đồng cửa sổ kiểu G3 với endpoint và 409 (M1: 0 lệch). Thay bằng dấu vân tay trong hợp đồng.
5. Đổi công thức xu hướng hay `priorOk` của engine (đã kiểm định, CLAUDE.md).

## 8. Mâu thuẫn và cách chọn (luật 5)

| Chủ đề | Bên A | Bên B | Chọn | Lý do |
|---|---|---|---|---|
| Cửa sổ chuỗi | Claude: cần hợp đồng ba cửa sổ | R + M1: còn hai, không ảnh hưởng | **R/M1** | Có số đo `[đo]` và có mã |
| Nơi tính | G2/G3: thêm worker hoặc endpoint | Claude/G1: dùng nguồn có sẵn | **Claude/G1** cho giai đoạn đầu | Chưa có bằng chứng điểm nghẽn; Gateway từng hết bộ nhớ |
| Ngưỡng nhãn | G1: κ ≥ 0,75, precision ≥ 0,9 | Claude: κ ≥ 0,6, precision ≥ 0,8 | **κ ≥ 0,6 làm cổng, báo 0,75 như mục tiêu** | Chưa có dữ liệu để biết ngưỡng nào khả thi; đo thí điểm rồi chốt |
| Kết cục N1 | R: sửa thống nhất | M2: chưa thấy ca thực | **Fixture trước, chưa sửa** | 0/156; sửa `insight.js` đổi cách đo đã khóa |
| Có vẽ cả hình đã thất bại | R: tách khỏi hình còn hiệu lực | Claude: vẽ với kết cục | **Vẽ có nhãn trạng thái; mặc định ưu tiên hình còn hiệu lực** | Hai bên cùng đúng ở các tầng khác nhau |

## 9. Chưa kiểm, chưa làm

- Chưa tái lập 138 khẳng định của R và các trích dẫn của G1–G3; chỉ kiểm các điểm ảnh hưởng thiết kế.
- Số đo M1, M2 chỉ trên 60 mã đầu, dữ liệu đến 2024, chuỗi từ 600 nến, khung ngày.
- Chưa đo hiệu năng trên Railway cho bất kỳ phương án nào (số của GPT là dự toán).
- Chưa kiểm điện thoại (< 760px) và việc bấm thử trên dinhtuan-ck thật.
- Quy tắc phiên đầu niêm yết, biên độ ngày đầu chưa kiểm trong repo (`G3` ghi `[chưa mở]`).
- Phản biện chéo không do GPT làm (hết hạn mức). Nếu muốn độc lập hơn, chạy lại lượt đó khi hạn mức GPT mở lại với prompt rút gọn.

**Tệp:** `docs/pring/insight-ban-do/` (bốn bản GPT, `kiem-do.mjs`) và tệp này. Chưa commit.

## 10. Quyết định của người dùng ngày 20/12/2026

Người dùng cho phép bắt đầu giai đoạn 0 (PR 0 đo nền, PR 1 sửa lỗi nhỏ), kèm yêu cầu: **phải tích hợp tất cả mô hình như mục tiêu ban đầu.**

Hệ quả cho phương án hợp nhất:
- **Không ẩn vĩnh viễn** họ mô hình chưa qua đối chiếu. Thay "họ chưa đạt thì ẩn" (mục 7, PR 5 và mục 1) bằng "mọi mô hình đều hiển thị; họ chưa qua đối chiếu mang nhãn *chưa đối chiếu*, họ đã qua mang nhãn *khớp engine*". Quyền hiển thị đổi từ cổng bật/tắt thành nhãn mức bằng chứng.
- Điều này làm **rủi ro R1 (ảo giác chính xác) tăng**: người dùng sẽ thấy mọi hình, kể cả hình chưa kiểm. Nhãn phải đủ nổi bật (không chỉ màu), và test chặn chuỗi cấm ("kiểm định", "tin cậy", "nên mua") phải vào PR 1 của giai đoạn tiếp theo.
- Họ hiếm thiếu mẫu (R4) không còn bị ẩn mà hiện kèm "chưa đủ mẫu để đối chiếu".
- Vẫn giữ nguyên các cổng đo ở giai đoạn 0; cổng chỉ quyết định **nhãn**, không quyết định **có hiện hay không**.
