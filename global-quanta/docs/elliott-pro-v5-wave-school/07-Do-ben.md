# Elliott Pro v5.1 · Độ bền phép đo và lịch sử giả thuyết

[Danh mục](README.md) · [Sáu công cụ](05-Channel-Investor.md) · [Kiểm thử T41–T60](06-Kiem-thu-kenh.md)

**Bản rà soát 31/12/2026.** Các điều kiện dưới đây do dự án đề xuất sau ba lượt phản biện. Chúng bổ sung cho CI1–CI6. Không gán các quy tắc mới cho hai tác giả. Chưa bật trên ứng dụng.

## 1. Kiểm tra độ bền phép đo

### Công cụ “Dịch điểm neo”

Khi chọn một phép chiếu, hiện ba thông tin cạnh giá mục tiêu gồm mức gốc, khoảng biến thiên và điều kiện nào đổi kết quả. Mỗi biến thể phải có nút đưa người dùng về đúng neo và công thức. Mọi phép thử diễn ra trên bản sao.

1. Khóa mã, bậc, các điểm cuối chuẩn, tỷ lệ, thang đo, cơ sở giá, lịch và phiên bản cây. Chỉ thử trên kết quả hợp lệ. Không thay cực trị cao nhất cho điểm cuối chuẩn.
2. Thử từng neo một. Với giá, lấy hai mức hợp lệ kề nhau quanh neo theo bảng bước giá đúng ngày và cơ sở điều chỉnh. Khi mức gốc đúng lưới, lấy một mức liền dưới và một mức liền trên. Với thời gian, dịch riêng một kỳ liền trước hoặc sau nếu có pivot tương thích đã biết. Không tự đặt thêm nến hoặc coi giá thử là giá đã quan sát.
3. Chạy lại kiểm tra hướng, thứ tự, luật mẫu, phép chiếu, giao vùng và thời hạn trên từng biến thể. Báo riêng biến thể sai luật, thiếu dữ liệu, hợp lệ nhưng đổi kết luận, hợp lệ và giữ kết luận. Chỉ lấy min và max trên các mức hợp lệ kể cả gốc. Không có biến thể hợp lệ thì hiện “Chưa đo được độ bền”.
4. Hiển thị số thay đổi trên tổng số thử hợp lệ, kèm số bị loại và lý do. Nếu biến thể vi phạm luật, hiện “Sát biên cấu trúc” ngay cả khi các biến thể còn lại trùng kết luận. Không gọi tỷ lệ này là xác suất và không cộng thêm căn cứ vào hội tụ.
5. Nếu cần so sánh tuyến tính và log, chạy hai bảng độc lập cùng bộ neo. Không chọn thang đo theo kết quả đã biết. Thử từng neo riêng chỉ đo độ nhạy cục bộ. Các trường hợp thay nhiều neo đồng thời phải ghi thành thí nghiệm khác.

**Ví dụ đã tính lại.** P₀ = 100, P₁ = 120, P₂ = 110, k = 1,618. Đích tuyến tính là 142,36, nằm trong vùng giả lập [142,143]. Thử lần lượt ±1 đơn vị tại từng neo cho sáu đích 143,978 · 140,742 · 140,742 · 143,978 · 141,36 · 143,36. Cả sáu ra ngoài vùng. Cách đếm cơ bản vẫn có thể hợp lệ. Kết luận cần hiển thị là “Đích nhạy với neo”, kể cả khi hình gốc đẹp.

### Kiểm tra thước và kênh

- Neo A hoặc B thiếu phiên làm thay đổi cực trị thì vẫn hiện số ngày lịch, nhưng khóa so sánh sóng phụ thuộc cực trị. Kiểm tra lịch của sàn, thời điểm niêm yết và kỳ tạm ngừng trước khi kết luận thiếu dữ liệu.
- Với kênh [10,20] ở kỳ trước và [12,22] ở kỳ sau, đóng 9 rồi 11 cho q âm cả hai kỳ. Dùng kênh cũ cho kỳ sau sẽ báo tái nhập giả. Hiện cả giá và hai cặp biên khi giải thích sự kiện.
- Nếu kênh trùng biên, bước giá không xác minh được hoặc một giá không thuộc miền, không phát sự kiện. Chỉ so giá với biên cùng đơn vị trước khi quy đổi thành q. Tránh so bước giá tuyệt đối trực tiếp với độ rộng trong log.
- Tách “giá tiến vào kênh” khỏi “kênh đi qua giá”. Với giá đóng không đổi nhưng q chuyển từ ngoài vào trong do độ dốc, ghi tái nhập hình học và cờ giá không dịch chuyển. Không coi là một cú phá ngưỡng giá độc lập.

## 2. Phân tích dài hạn đúng phiên

### Bốn mốc phải phân biệt

Mỗi nến mang instrumentId, sourceId, periodId, revision, calendarVersion, adjustmentVersion, barCloseAt, publishedAt, receivedAt và finalizedAt. Phiên bản sửa có thêm supersedes. Dùng chung mã giao dịch chưa đủ để gộp hai công cụ tài chính. Tách loại tài sản, sàn, đơn vị và nguồn.

1. Xác định các kỳ phải tồn tại theo lịch đã biết ở cutoff, không dựa vào số hàng API trả về. Neo theo (sàn, khung, kỳ), không theo chỉ số mảng sau khi lọc. So lịch trước và sau bất kỳ thay đổi niêm yết, sàn hoặc đơn vị.
2. Với nến đã đóng, knownAt là thời điểm muộn nhất trong các mốc bắt buộc gồm đóng kỳ, công bố nếu nguồn có quy định, tiếp nhận, xác nhận hoàn chỉnh và lúc biết hệ số điều chỉnh áp dụng. Thiếu mốc bắt buộc thì UNKNOWN. Lưu UTC cho sự kiện và dùng ngày sàn cho kỳ. Không ghép dữ liệu từ tương lai chỉ vì ngày hiệu lực cũ.
3. Trong từng nguồn chọn phiên bản cao nhất có knownAt ≤ cutoff. Hai bản cùng khóa, cùng số sửa nhưng khác nội dung phải cách ly. Không ưu tiên bản cũ chỉ vì nó đến lại muộn hơn. Khi hai nguồn khác nhau, áp chính sách nguồn đã khóa và lưu cả xung đột.
4. Đóng băng bằng snapshotId tham chiếu danh sách phiên bản đầu vào, lịch, quy tắc và cơ sở giá. Báo ba lớp “Đã biết khi đó”, “Tính lại theo bản sửa” và “Thử giả định”. Bản sửa không ghi đè nhật ký gốc.

**Ca kiểm.** Giá đóng 51 công bố lúc 09h, hoàn chỉnh 10h, nhận 11h. Mốc 10h chưa dùng được. Bản sửa 48 công bố 12h, nhận 14h. Phát lại lúc 13h vẫn dùng 51. Bản tính mới lúc 14h dùng 48. Khi hồi cứu trên dữ liệu thiếu thời điểm tiếp nhận thật, đánh dấu chỉ dùng cho nghiên cứu.

### Chống phá vùng giả

| Dữ liệu | Cách xử lý | Rủi ro đã tái hiện |
|---|---|---|
| Có B, B+1, B+3, bỏ B+2 | Dựng trục kỳ đến cutoff, để ô khuyết tại B+2. Nếu kỳ có nghĩa vụ dữ liệu thì dừng kết luận phụ thuộc, không nối B+1 đến B+3 | Hàm quét nhận mảng nén có thể cho HELD. Chèn đúng ô trả MISSING. Bổ sung kỳ đóng dưới vùng có thể chuyển bản tính lại thành FAILED |
| Chia tách 2:1 sau phá vùng [47,49] | Khi đã biết và đã hiệu lực, đưa lịch sử cũ, vùng, bước giá quy đổi và các neo về cùng cơ sở. Vùng mới [23,5 đến 24,5], giá cũ 51 thành 25,5. Không chia nến sau sự kiện lần thứ hai | Giữ vùng cũ cho GAP giả. Chuỗi cùng cơ sở vẫn BROKEN, nghĩa là đã phá và đang chờ kiểm tra lại |
| Có tháng chính thức, ngày thiếu | Cho phép phân tích tháng độc lập, khóa mọi suy luận thứ tự cần ngày. Không trộn một số ngày vào OHLC tháng chính thức | Tránh nhận nhầm thứ tự chạm mục tiêu và vô hiệu |
| Hết hạn lúc nguồn chậm | Hạn B+N giữ nguyên. Hiện “Hết cửa sổ, thiếu dữ liệu”. Sau bổ sung, chỉ xét sự kiện phát sinh trong cửa sổ và ghi thời điểm biết thực | Tránh được thêm cơ hội nhờ nguồn chậm |

Với điều chỉnh không thể biểu diễn bằng một hệ số chung, dùng quy tắc của nguồn theo ngày và đơn vị hoặc dừng chấm. Không nhân một hệ số duy nhất cho mọi neo qua nhiều sự kiện. Không tự điều chỉnh khối lượng theo hệ số giá nếu không có quy ước nguồn.

## 3. Sổ thay đổi giả thuyết

### Một giả thuyết, nhiều phiên bản

| Nhóm | Trường bổ sung và ý nghĩa |
|---|---|
| Danh tính | studyId, hypothesisId ổn định, revision tăng, parentRevision, rootHypothesisId và supersedes. Không tái sử dụng số sửa |
| Điều kiện | Dữ kiện bắt buộc và phụ, cây phụ thuộc, ngưỡng, đơn vị, toán tử, loại giá, khung, thời hạn, quy tắc vô hiệu |
| Thời điểm | frozenAt, eligibleFrom, expiresAt, evaluatedAt. Hiệu lực từ max(frozenAt, knownAt của căn cứ khi khóa). Chỉ chấm nến đóng sau mốc này và không muộn hơn hạn |
| Lý do | changeReason thuộc dữ liệu sửa, bằng chứng mới, đổi cách đếm, đổi tham số hoặc mô phỏng. Lưu giá trị trước và sau, căn cứ và người hoặc tiến trình tạo |
| Truy vết | snapshotId, ruleVersion, runId, runMode, exclusionSet. Định danh sự kiện theo mục 06, không dùng runId làm khóa chống trùng |

**Ví dụ.** H1/r1 chờ đóng vượt 56. Sau khi giá từ 50 lên 53, người dùng hạ mục tiêu xuống 52. H1/r2 có thể ghi “đã ở trên 52 khi khóa” nhưng không được báo đã vượt thành công. Muốn có sự kiện mới cần một lần cắt lên sau khi r2 có hiệu lực. H1/r1 vẫn chấm theo 56 và hạn gốc. Nếu mục đích hoặc vai trò sóng thay đổi, tạo giả thuyết con, giữ liên kết với gốc và không đếm thêm một cơ hội độc lập.

### Phản chứng có giải thích

- “Ẩn lớp” chỉ đổi giao diện. “Loại căn cứ” tạo bản sao với tập mã bị loại đã sắp xếp và bỏ trùng. Từ một neo bị loại, truy hết các nút phụ thuộc như biên kênh, q, tái nhập và điều kiện xác nhận. Tính lại theo thứ tự phụ thuộc. Nếu có vòng tham chiếu thì từ chối chạy, hiện đường dẫn vòng.
- Với nhóm bắt buộc kết hợp AND, luật cứng đã vi phạm giữ INVALID. Nếu có điều kiện bắt buộc xác định sai, ghi FAIL tại kỳ đang xét. Nếu chưa có sai nhưng còn mục chưa biết, ghi UNKNOWN. Chỉ ghi PASS khi có ít nhất một điều kiện bắt buộc và tất cả đều đúng. FAIL ở một kỳ có thể tiếp tục chờ đến hạn nếu chưa vô hiệu. Nhóm rỗng là lỗi cấu hình.
- Căn cứ phụ bị bỏ không thay đổi PASS của nhóm bắt buộc, nhưng danh sách hỗ trợ phải giảm. Nếu một nguồn gốc được dùng bởi nhiều lớp, có thao tác loại toàn bộ nhóm nguồn. Không gộp kết quả này với thử bỏ riêng một chỉ báo.
- Mỗi lần so sánh cho xem ngưỡng cũ → mới, thời điểm biết mới, kết luận cũ → mới, điều kiện làm đổi kết luận và cách trở lại bản gốc. Mở lại bản đã khóa phải cho cùng kết quả. Không phát cảnh báo vận hành khi chạy lại.

## 4. Tiêu chí chứng minh hiệu quả

**Chốt trước khi mở dữ liệu kiểm định.** Đăng ký phiên bản chuẩn, một chỉ tiêu chính, mức cải thiện tối thiểu có ý nghĩa, giới hạn giảm độ phủ, giới hạn tăng độ rộng vùng và độ trễ, cỡ mẫu tối thiểu, thời lượng khối đánh giá, phạm vi sàn, nhóm thanh khoản và hạn theo dõi. Mọi giới hạn số cần được xác định bằng dữ liệu phát triển và nhu cầu sử dụng, chưa có giá trị mặc định được chứng minh. Khi chưa khóa các mục đó chỉ báo mô tả.

1. **Đơn vị đánh giá.** Một cơ hội cho mỗi mã, khung, nhánh gốc và thời điểm khóa đầu tiên theo chính sách đã đăng ký. Khi ghép hai phiên bản khác cây, dùng mã cơ hội chung sinh từ lịch quan sát và tập mã trước khi chạy mô hình. Gắn các lần chỉnh sửa vào cùng cơ hội. Không được thêm mẫu thuận lợi khi thay ngưỡng.
2. **Hai bảng riêng.** Bảng thao tác đo thời gian trung vị để tìm đúng neo, tỷ lệ nhầm gần thành chạm, tỷ lệ nhận ra thay đổi điều kiện. Đảo thứ tự dùng công cụ giữa người tham gia và cân bằng độ khó. Bảng dự báo so số cơ hội có giao vùng hợp lệ trước vô hiệu trên tổng cơ hội đủ thời gian theo dõi, kể cả bỏ qua hoặc không kích hoạt. Báo riêng mẫu chưa đủ thời gian, dữ liệu hỏng, mơ hồ và khoảng trống. Cố định độ rộng vùng, thời hạn và quy tắc chấm như nhau khi so sánh.
3. **Chống chọn mẫu.** Trên 100 cơ hội chung, bản cũ ra 100 dự báo đúng 60, bản mới ra 50 đúng 36. Tỷ lệ đúng trong số dự báo tăng từ 60% lên 72%, nhưng số đúng trên 100 cơ hội giảm từ 60 xuống 36. Không kết luận cải thiện chung. Báo đồng thời số đúng, số sai, độ phủ, tỷ lệ bỏ qua và độ rộng tương đối.
4. **Đánh giá bổ sung từng lớp.** So bản cũ, thêm thước, thêm kênh, thêm theo dõi vùng, thêm phản chứng và bản đầy đủ. Giữ nguyên thuật toán dự báo khi đo công cụ thuần hiển thị. Kiểm tra ngoài mẫu theo thời gian, bỏ các cửa sổ kết quả chồng ranh giới. Lấy mẫu lại theo các khối ngày liên tiếp, giữ các mã cùng ngày trong một khối và giữ cặp cũ/mới. Báo khoảng bất định 95% cho chênh lệch và số khối. Nếu số khối không đạt mức đăng ký thì chưa kết luận.
5. **Điều kiện quyết định.** Không chấp nhận lỗi dùng dữ liệu tương lai, sai đơn vị, nhân đôi sự kiện hoặc ghi đè bản đã khóa. Chỉ đề xuất đổi mặc định dự báo khi cận dưới khoảng chênh lệch vượt mức cải thiện đã khóa và mọi giới hạn phụ đều đạt. Nếu chỉ cải thiện thao tác, giữ công cụ ở lớp hỗ trợ phân tích. Nếu kết quả chưa rõ, giữ v5 làm chuẩn.

## 5. Ca nghiệm thu bổ sung

| ID | Thử nghiệm | Kết quả cần đạt |
|---|---|---|
| T61 | Dịch ba neo ±1 theo ví dụ 142,36 | Sáu biến thể rời vùng, không sinh phiếu hội tụ mới |
| T62 | Đổi neo kéo qua biên luật | Hiện số biến thể sai luật và lý do, không coi là ổn định |
| T63 | Giá 9 → 11 với kênh dốc ở mục 1 | Cả hai dưới biên, không báo tái nhập |
| T64 | Kênh di chuyển qua giá đứng yên | Hiện cờ giá đứng yên, không tính phá giá độc lập |
| T65 | Cùng kỳ, hai bản 51 và 48 nhận lúc 11h và 14h | Phát lại đúng các mốc 10h, 11h, 13h, 14h |
| T66 | Thiếu kỳ B+2, nhận bổ sung sau hạn | Không chấm từ chuỗi nén, giữ hạn và lịch sử phiên bản gốc |
| T67 | Chia tách 2:1 | Không có GAP giả, không điều chỉnh hai lần |
| T68 | Tháng có nguồn xác nhận, ngày thiếu | Cho xem tháng, khóa suy luận cần thứ tự ngày |
| T69 | Đổi ngưỡng 56 thành 52 sau khi biết 53 | Không ghi thành công hồi tố, vẫn chấm gốc |
| T70 | Ẩn kênh rồi loại neo trên bản sao | Ẩn giữ nguyên kết quả, loại làm mất mọi dẫn xuất phụ thuộc |
| T71 | Loại căn cứ khi đã sai luật cứng | INVALID giữ nguyên. Nhóm rỗng không được PASS |
| T72 | Thử lại cùng dữ liệu, đổi thứ tự loại trừ, sau đó đổi snapshot | Hai lượt đầu chung sự kiện, bản sửa có định danh riêng |
| T73 | Lịch sử chỉ có mốc công bố | Không giả lập thành thời điểm hệ thống thực nhận |
| T74 | Có vòng phụ thuộc giữa kênh và đếm sóng | Từ chối tính, nêu chuỗi gây vòng, bảo toàn bản gốc |
| T75 | So 60/100 và 36/50 | Không kết luận tăng hiệu quả tổng thể từ tỷ lệ có điều kiện |
| T76 | Dữ liệu kiểm định chưa đủ khối hoặc chưa khóa ngưỡng | Không đề xuất đổi mặc định |

## 6. Phép kiểm tái lập

Chạy độc lập bằng Node.js 24. Có 23 phép so sánh trên ví dụ giả lập, kiểm các bất biến số học và logic cục bộ. Không thay kiểm thử ứng dụng, kho dữ liệu hoặc đánh giá ngoài mẫu.

```js
const assert = require('node:assert/strict')
let n = 0
function test(actual, expected) { assert.deepEqual(actual,expected); n++ }
// Các thời điểm là số thứ tự mô phỏng. Mỗi tập chỉ xét một kỳ, một nguồn.
const available = (rows,t) => rows.filter(r =>
  Math.max(r.published,r.received,r.finalized)<=t
).sort((a,b)=>b.revision-a.revision)[0]?.close ?? null
const old = {published:9,received:11,finalized:10,revision:1,close:51}
const fix = {published:12,received:14,finalized:12,revision:2,close:48}
test(available([old,fix],10),null)
test(available([old,fix],11),51)
test(available([fix,old],13),51)
test(available([old,fix],14),48)
const crosses = (candles,level,start,end) => candles.some(([t,prev,c])=>
  t>start && t<=end && prev<=level && c>level)
const bars = [[1,50,53],[2,53,54],[3,54,56],[4,56,57]]
test(crosses(bars,56,0,3),false)
test(crosses(bars,52,1,3),false)
test(crosses(bars,56,0,4),true)
test(crosses(bars,52,0,3),true) // đối chứng dùng mốc hồi tố, loại khỏi thống kê
const key = x => JSON.stringify([x.study,x.id,x.rev,x.instrument,x.tf,x.mode,
  x.snap,[...new Set(x.exclude)].sort(),x.condition,x.event,x.period])
const row = {study:'A',id:'H1',rev:1,instrument:'AAA',tf:'M',mode:'SIM',
  snap:'s1',exclude:['rsi','q'],condition:'C1',event:'E1',period:'2026-10'}
test(key(row)===key({...row,exclude:['q','rsi','q'],run:2}),true)
for (const patch of [{study:'B'},{snap:'s2'},{rev:2},{mode:'LIVE'},{exclude:[]}]){
  test(key(row)===key({...row,...patch}),false)
}
const status = (hardFail,inputs) => hardFail?'INVALID':!inputs.length?'CONFIG_ERROR':
  inputs.includes(false)?'FAIL':inputs.includes(null)?'UNKNOWN':'PASS'
test(status(true,[null]),'INVALID')
test(status(false,[]),'CONFIG_ERROR')
test(status(true,[]),'INVALID')
test(status(false,[true,null]),'UNKNOWN')
test(status(false,[true,false,null]),'FAIL')
test(status(false,[true,true]),'PASS')
const levels = [[100,120,110]]
for(let i=0;i<3;i++) for(const offset of [-1,1]){
  const a=[100,120,110]
  a[i]+=offset
  levels.push(a)
}
const targets=levels.map(([a,b,c])=>c+1.618*(b-a))
test([Math.min(...targets),Math.max(...targets)].map(v=>v.toFixed(3)),['140.742','143.978'])
test(targets.filter(t=>t>=142 && t<=143).length,1)
test(36/50 > 60/100 && 36/100 < 60/100,true)
console.log(n,'OK')
```
