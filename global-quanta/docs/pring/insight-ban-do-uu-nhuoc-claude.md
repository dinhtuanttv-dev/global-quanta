# T-067 · Ưu và nhược điểm của Pring Insight SAU nâng cấp theo phương án hợp nhất (Claude phân tích)

19/12/2026 · so với main `eed224ac` · **Claude tự phân tích** vì GPT hết hạn mức (mở lại 00:45 ngày 20/12). Claude đánh giá phương án do chính Claude hợp nhất, nên độc lập kém. Cần đối chiếu với bản GPT khi có.

**Ký hiệu.** `[mã]` thấy trong mã (Claude mở lại). `[đo]` số đo đã có trong T-066. `[suy luận]` ước lượng hoặc suy ra. Phương án hợp nhất: `docs/pring/insight-ban-do-gia-gpt.md` mục 7 (giai đoạn 0 đến 3, 15 PR, cờ mặc định tắt).

## 1. Kết luận ngắn

- Giá trị lớn nhất của nâng cấp là **sự trung thực và khớp engine** của hình vẽ, không phải thêm tính năng. Giai đoạn 0 và 1 mang gần hết giá trị đó.
- Rủi ro lớn nhất không nằm ở kỹ thuật mà ở **cách người dùng đọc**: một bản đồ "đã đối chiếu" dễ bị đọc thành "đáng tin để mua", trong khi engine Pring vẫn không có lợi thế thống kê.
- Nên làm **hết giai đoạn 1 nếu cổng 0 đạt**, mở giai đoạn 2 từng nhóm, và **tách PR 14 (lịch sử theo ngày) ra khỏi gói** vì nó là phần rủi ro vận hành nhất.

## 2. Ưu điểm sau nâng cấp

| # | Ưu điểm | Hiện tại | Sau nâng cấp | Đo bằng gì | Chắc chắn |
|---|---|---|---|---|---|
| U1 | **Hình vẽ khớp engine, có bằng chứng** | Chỉ có vài test chống nhìn trước (`pringInsight.test.js:77`, `pringInsightV2.test.js:60`), không có phép đột biến, không có chuỗi giả lập có đáp án | Phát lại tiền tố 30 mã × 260 phiên, mutation test, chuỗi giả lập cho từng họ | 0 khác biệt tiền tố; bắt 100% đột biến nhìn trước | `[mã]` hiện trạng, `[suy luận]` kết quả |
| U2 | **Một bản đồ cho nhiều bộ lọc** | Insight chỉ vẽ hình của Pring. Tám bộ dựng hình riêng nằm rải trong `TVChartPanel.tsx` (cup, ihs, note, patternFull, patternSketch, priceAction, sepa, structure3) `[mã]` | Danh sách nguồn có quyền hiển thị, chọn nguồn và khung ở một chỗ | Số nguồn có đủ quyền hiển thị | `[mã]` / `[suy luận]` |
| U3 | **Hết nhãn "tiếp diễn" sai** | Mô hình hai chiều chưa phá vỡ luôn là "tiếp diễn" (`index.js:75`, `patterns.js:188`), và giao diện ưu tiên vẽ nó trước (`pringInsightFocus.ts:32-38`) | Nhãn "chưa rõ hướng", bỏ ưu tiên tiếp diễn, hiện cả hai chỉ số xu hướng | 0 mô hình hai chiều chưa phá vỡ ghi tiếp diễn | `[mã]` |
| U4 | **Phân biệt xác nhận, tạm, hồi tố** | Mọi hình cùng một dạng. Wyckoff v2, đỉnh cuối Elliott, swing cuối SEPA có thể đổi sau (`wyckoff.ts:83-88`, `elliottGet.js:110`, `sepa/indicators.js:183`) | Hợp đồng có trạng thái và bốn mốc thời điểm | 0 nguồn vẽ lại hiện như đã xác nhận | `[mã]` / `[suy luận]` |
| U5 | **Không mất mô hình thứ tư trở đi** | Chỉ 3 đang hình thành + 3 đã xác nhận mỗi khung (`insightGeometry.js:11`) | Danh sách đầy đủ, tóm tắt chỉ là chế độ xem | Số mô hình trong danh sách so với `scanPatterns` | `[mã]` |
| U6 | **Sửa các lỗi hiển thị đã thấy** | N2 nền tuần ẩn Scanner, N3 "20 phiên" ở khung tuần, chữ OB, thiếu điều kiện 260 phiên, ngày ISO (`TVChartPanel.tsx:1015-1019`, `PringInsightBlock.tsx:100,317`) | PR 1 sửa, mỗi lỗi có test lỗi trên mã cũ | Test đỏ trên mã cũ, xanh trên bản sửa | `[mã]` |
| U7 | **Bộ kiểm dùng lại được** | Không có | Giữ lại dù dừng sau giai đoạn 0; chạy lại mỗi khi engine hoặc bộ vẽ đổi | Số ca, số họ phủ | `[suy luận]` |
| U8 | **Mức giá đúng quy ước sàn** | Số làm tròn 1 đồng (`PringInsightBlock.tsx:18`); engine không biết sàn | Mức **giao dịch** làm tròn theo bước giá của sàn tại ngày, có ca HNX → HOSE 28/12 | 100% mức giao dịch nằm trên lưới | `[mã]` / `[suy luận]` |
| U9 | **Lịch sử "tại ngày t"** (PR 14) | Không có | Xem lại hình tại ngày đã biết | Hình tại ngày d trùng bộ lọc ghi ngày d | `[suy luận]` |

Giá trị còn lại nếu **dừng ở giai đoạn 0**: U6, U7, U4 (một phần), U3. Đây là phần rẻ nhất và chắc nhất.

## 3. Nhược điểm và rủi ro mới

| # | Nhược điểm | Cơ chế (dẫn chứng) | Mức | Dấu hiệu sớm | Cách giảm |
|---|---|---|---|---|---|
| R1 | **Ảo giác chính xác: "đã đối chiếu" bị đọc thành "đáng tin"** | Engine không có lợi thế: 2.211 tín hiệu, +0,06% trước phí, −0,54% sau phí, PF 0,86 (`nang-cap-pring.md:8-10`); P3 mọi nhóm KHÔNG ĐẠT; kịch bản không hơn ngẫu nhiên (T-060: +0,04 và +0,01 R, KTC chứa 0) | **Cao** | Người dùng hỏi "mô hình này có đáng mua không" ngay trên bản đồ | Dùng chữ "khớp engine", không dùng "đã kiểm định" / "tin cậy". Test chặn chuỗi cấm. Tiêu chí cấp 4 (đúng diễn giải) cần đo bằng người đọc, hiện chưa có phép đo |
| R2 | **Bộ kiểm có thể chỉ chứng minh "engine đúng định nghĩa của chính nó"** | Oracle do ta viết cũng có thể sao chép hiểu sai của engine. Nhãn tay mới chạm tới "đúng với mắt người" | Cao | Oracle và engine luôn khớp 100% ngay lần đầu | Mutation test; đáp án sinh từ neo, không từ engine; nếu κ thấp, ghi thẳng "chỉ đúng theo định nghĩa của engine" |
| R3 | **Khó có "hai người gắn nhãn độc lập"** | Dự án một người dùng. Kế hoạch cần hai người, 120 đến 300 biểu đồ mỗi vòng, 12–20 ngày công nhãn `[suy luận]` | **Cao** | Không tìm được người thứ hai, hoặc nhãn do chính tác giả gắn | Quyết định trước ai gắn nhãn. Nếu chỉ một người: đo nhất quán với chính mình sau vài ngày, ghi rõ giới hạn, không báo κ như độc lập |
| R4 | **Nhiều họ sẽ bị ẩn mặc định, bản đồ không "phủ mọi bộ lọc" như mục tiêu** | Họ hiếm thiếu mẫu: nhóm cờ, tròn, cốc chỉ n = 27 ngoài mẫu (`validation.js:103-107`). Precision ≥ 0,8 và recall ≥ 0,7 không đo nổi trên n nhỏ | Cao | Quá nửa họ ở trạng thái "chưa đủ mẫu" | Quy tắc "chưa đủ mẫu thì ẩn" viết trước; báo cho người dùng biết họ nào bị ẩn và vì sao |
| R5 | **Bộ kiểm lịch sử không chạy được trên CI** | Snapshot nằm ngoài repo: `docs/pring/t047/dev.mjs:10` trỏ `C:/Users/HP/ihs-r1-data` `[mã]` | Trung bình | Test phát lại lịch sử chỉ chạy trên một máy | Tách hai nhóm: CI (chuỗi giả lập, mutation, fixture); cục bộ (phát lại lịch sử thật). Ghi hash snapshot vào báo cáo |
| R6 | **Bảo trì tăng: thêm hợp đồng, adapter, danh sách quyền** | `TVChartPanel.tsx` đã 2.366 dòng, 8 bộ dựng hình; backend Pring 5.854 dòng `[mã]`. Thêm hợp đồng `MapItemV1`, khoảng 9 adapter, `oracleCoverage`, sổ đăng ký | Trung bình | Mỗi lần sửa engine phải chạy lại oracle và cập nhật quyền | Khóa phiên bản trong khóa quyền; thiếu khóa thì không vẽ; adapter chỉ ánh xạ, không chứa logic nhận dạng |
| R7 | **Thời gian CI và chạy bộ kiểm tăng** | 5.200 ca Pring D/W (G1) + 2.400 cửa sổ đối chiếu (G3) `[suy luận]` | Thấp | CI vượt vài phút | Chạy bộ nặng theo lịch, chỉ chạy bộ nhẹ trên mỗi PR |
| R8 | **Áp lực lên Gateway Hobby** | Gateway từng hết heap 11 lần ngày 23/10 và Railway dừng sau 10 lần khởi động lại (bộ nhớ dự án). Hiện heap 98–154 MB trên giới hạn 688 MB, RSS 296–376 MB `[đo]`. Danh sách đầy đủ tăng kích thước phản hồi so với 3 + 3 | Trung bình | RSS tăng liên tục sau khi bật cờ; số lần fallback `cpuPool` tăng | PR 0 đo nền; trần RSS đặt theo số đo, không lấy số của GPT (≤ 16 MiB chưa kiểm chứng); phân trang phản hồi; cờ riêng cho từng giai đoạn |
| R9 | **PR 14 ghi KV theo ngày: thêm egress và nguy cơ đụng sổ khóa** | Job 15:45 hiện đã quét 5 bộ lọc (`strategyJobs.js:199`); sổ PRL-v1 dùng tiền tố `pring:ev:` và có sao lưu tiền tố (`featureFlags.js:27-29`) | Trung bình đến cao | Job 15:45 kéo dài; KV tăng nhanh; cảnh báo egress | Dùng **tiền tố KV mới**, không dùng `pring:ev:` / `pring:out:`; ghi một lần; manifest hoàn tất; cờ riêng; đo egress |
| R10 | **Đụng tab khác qua mã dùng chung** | `patternFullSceneItems` (Bộ lọc, Smart Note) phải giữ đầu ra; `isPartialWeek` ở `patternScan.js:29` là bộ gộp tuần của Bộ lọc, sửa theo lịch sàn đổi cả Bộ lọc (N6) | Trung bình | Test chụp SceneItem của Bộ lọc đổi; số mô hình tuần của Bộ lọc đổi | Mọi thay đổi chạm mã dùng chung đặt sau cờ riêng, cờ tắt = main; đã có test snapshot (`patternSketchParity`, `sepaSketchParity`) |
| R11 | **Chạm sổ đã khóa** | OBP-r1 băm cả `quantCore.mjs` (`obpR1.js:16-17`); PRL-v1 ghi một lần, chuỗi băm (`ledger2.js:1-5`) | Cao nếu sai | Hash `quantCore.mjs` đổi; sổ có dòng mới ngoài lịch | Adapter chỉ đọc; không đưa mã nào vào `quantCore.mjs`; CI so hash trước và sau |
| R12 | **Giao diện dày hơn** | Smart Note v2 đã có 7 mục xếp chồng; kế hoạch thêm lớp mức giá, bảng bất đồng, chế độ chọn nguồn. Chưa kiểm màn < 760px và bảng "Thêm" (`t062/KET_QUA.md:40`) | Trung bình | Màn điện thoại phải cuộn nhiều; người dùng không tìm thấy mô hình chính | Mặc định chỉ mô hình chính và cảnh báo bẫy tăng; mọi thứ còn lại vào "Chi tiết". Thêm tiêu chí đo: số mục hiển thị mặc định, ảnh 360/768/1.440 px |
| R13 | **Nhãn trên chart vẫn là ước lượng** | `LABEL_SPAN_BARS = 12` đếm nến, không biết thu phóng (`pringInsightDetail.ts`) `[mã]` | Thấp | Nhãn đè nến khi zoom sát | PR 7 chuyển sang kiểm va chạm theo pixel ở Renderer |
| R14 | **Chuyển sàn HNX → HOSE rơi đúng giai đoạn 0** | Hiệu lực 28/12, ngừng giao dịch 24–25/12; còn **9 ngày** nữa. `exchangeOnDate` là hàm dự phóng theo sàn, không nhận mã (`exchangeOf.js:10-20`, R #110) | Trung bình | Mã chuyển sàn đổi bước giá và biên độ giữa chừng | Fixture 23/12, 24–25/12, 28/12 trong PR 1 và PR 2; chưa làm tròn mức nào theo sàn mới cho tới khi có dữ liệu thật |
| R15 | **Ước lượng công có thể sai nhiều** | GPT: 47–75 ngày cho toàn bộ; bản hợp nhất 40–55 kỹ thuật + 12–20 nhãn | Trung bình | PR 3 vượt 6 ngày | Chỉ cam kết giai đoạn 0; đo lại sau cổng 0 |

## 4. Điều KHÔNG đổi sau nâng cấp

Giới hạn của chính phương án. Cần nói thẳng trong báo cáo và trong giao diện.

| Điều không đổi | Bằng chứng |
|---|---|
| Engine Pring không có lợi thế thống kê. Bản đồ chính xác hơn không làm tín hiệu tốt hơn | P3 các nhóm KHÔNG ĐẠT; T-060 kịch bản không hơn lệnh ngẫu nhiên; T-047 hợp lưu từ 2 engine +0,14% KTC chứa 0 |
| Kịch bản "nếu đóng cửa trên X → mục tiêu Y" vẫn là quy tắc của Pring, không phải dự báo | `insightGeometry.js` đầu tệp |
| Bảng tần suất mô hình kế tiếp vẫn có kỹ năng ≈ 0 và thiên kiến sống sót | `forecastTable.js`, `forecastTableW.js` (R #135, #137) |
| Độ rộng (BR-1 KHÔNG ĐẠT, p 0,22) và OBP-r1 (không đạt hiệu chuẩn) vẫn trượt | `nang-cap-pring.md`, `t050/ket-qua.md` |
| Bản đồ không giúp **chọn mã** | Kết luận chung của ba góc nhìn trong bản rà soát |
| Các bộ lọc khác (SEPA, CAN SLIM…) vẫn không có lợi thế đã chứng minh; chính xác hơn về hình học không đổi điều đó | `tu-nang-cap-pring.md`, `06_KET_QUA_IHS-r1.md` |
| Hình học đúng định nghĩa engine, nhưng bốn định nghĩa cốc tay cầm vẫn mâu thuẫn nhau. Bản đồ chỉ hiện bất đồng, không phân xử | R §2.5 |

## 5. So hai kịch bản

| | Chỉ giai đoạn 0 | Đủ 4 giai đoạn |
|---|---|---|
| Công kỹ thuật | ≈ 12 ngày + 1–2 nhãn | ≈ 44 (40–55) + 12–20 nhãn |
| Giá trị chính | Sửa lỗi người dùng đã thấy (U6); hợp đồng thời điểm; bộ kiểm hai họ; **biết liệu cả hướng này có khả thi** | Pring 26 loại đối chiếu (U1, U3, U5); các nguồn khác (U2); mức giá, bất đồng, lịch sử |
| Rủi ro | Thấp | R3, R4, R8, R9, R12 tăng đáng kể |
| Điểm dừng | Cổng 0 | Sau giai đoạn 1: đã có Pring đầy đủ |

| Giai đoạn | Giá trị tăng thêm | Rủi ro tăng thêm | Điểm dừng hợp lý |
|---|---|---|---|
| 0 | Sửa lỗi + cổng khả thi | Thấp | **Bắt buộc dừng và đánh giá ở đây** |
| 1 | **Lớn nhất cho mục tiêu "mô phỏng chính xác mọi mô hình"**: đủ 26 loại Pring, nhãn trung thực, quyền hiển thị | Trung bình (nhãn tay) | **Điểm dừng chính** |
| 2 | Phụ thuộc từng nhóm. CAN SLIM, IHS, Base rẻ; SEPA, Hợp lưu cần trích hình trước khi KV rút gọn (`sepaScan.js:19,57-58`, `convergence.ts:168-176`); Wyckoff Pro, PA, SMC, MTF3 chỉ nối bộ vẽ đã có | Trung bình | Mở **từng nhóm** theo kết quả đối chiếu, không mở cả gói |
| 3 | Dải mức giá (PR 12) và bảng bất đồng (PR 13) có giá trị người dùng cao. Lịch sử theo ngày (PR 14) giá trị thấp so với chi phí | PR 14 cao (R9) | Làm PR 12–13; **hoãn PR 14** cho đến khi có người dùng cần lịch sử |

## 6. Việc cần sửa hoặc bổ sung trong phương án hợp nhất

| # | Vấn đề | Đề xuất |
|---|---|---|
| 1 | Không nói ai gắn nhãn (R3) | Quyết định trước giai đoạn 0 (PR 3b). Nếu chỉ một người, đổi κ thành đo nhất quán với chính mình sau vài ngày và ghi rõ giới hạn |
| 2 | Bộ kiểm lịch sử phụ thuộc snapshot ngoài repo (R5) | PR 3: tách kiểm CI và kiểm cục bộ; ghi hash snapshot |
| 3 | Họ hiếm thiếu mẫu (R4) | Viết trước quy tắc: dưới số ca tối thiểu thì "chưa đủ mẫu" và ẩn; không đòi precision trên n nhỏ |
| 4 | Chuyển sàn 28/12 (R14) | Thêm fixture 23/12, 24–25/12, 28/12 vào PR 1 và PR 2 |
| 5 | Cấp 4 "đúng diễn giải" chưa có phép đo (R1) | Thêm vào PR 1: test chặn chuỗi cấm ("kiểm định", "tín hiệu", "nên mua"). Thêm kiểm với 3–5 người đọc: tỷ lệ hiểu đây không phải tín hiệu mua |
| 6 | Ngưỡng RSS ≤ 16 MiB lấy từ G1 chưa kiểm chứng (R8) | Đặt trần sau PR 0 theo số đo Railway thật |
| 7 | PR 14 dùng tiền tố có thể đụng sao lưu sổ (R9) | Tiền tố KV mới, cờ riêng, đo egress; hoãn PR 14 (mục 5) |
| 8 | Chưa có tiêu chí giảm độ dày giao diện (R12) | Thêm vào PR 7: số mục mặc định ≤ ngưỡng, ảnh 360/768/1.440 px |
| 9 | Đổi `isPartialWeek` sẽ đổi Bộ lọc (R10) | Cờ riêng, test snapshot Bộ lọc, fixture tuần có thứ Sáu nghỉ lễ |

## 7. Kết luận

1. **Nên làm**, nhưng theo từng cổng, không cam kết đủ bốn giai đoạn. Giai đoạn 0 rẻ và trả lời đúng câu hỏi lớn nhất: cách này có khả thi và có đáng không.
2. **Dừng hợp lý nhất là sau giai đoạn 1** (Pring đầy đủ + quyền hiển thị). Phần sau mở theo nhóm, theo bằng chứng.
3. **Điều cần canh nhất không phải CPU mà là cách người dùng đọc**: chính xác hơn khiến bản đồ trông đáng tin hơn, trong khi lợi thế thống kê vẫn bằng 0. Tên nhãn và tiêu chí cấp 4 phải được xử lý ở PR 1, không để cuối.
4. **Điểm yếu lớn nhất của chính kết luận này:** phần ưu điểm phần lớn là `[suy luận]` (chưa có số đo sau nâng cấp), và Claude đang đánh giá phương án của Claude. Đối chiếu với bản GPT khi hạn mức mở lại (T-067 giữ trạng thái chờ).
