# Tích hợp và nghiệm thu công cụ dài hạn

[Đặc tả CI1–CI6](05-Channel-Investor.md) · [Nền T01–T40](03-Nghiem-thu.md) · [Sổ tài liệu](README.md)

Đây là phần bổ sung cho v5.1. Các công cụ mới mặc định ở chế độ nghiên cứu. Phụ lục kiểm số học chạy độc lập, không thay kiểm thử trên ứng dụng.

## 1. Điểm nối trong dự án

Mốc đối chiếu a681aa0c, đường dẫn tính từ global-quanta/src. Chỉ đọc mã trong lần soạn này.

| Mã | Vị trí | Giới hạn đã thấy và cách xử lý |
|---|---|---|
| CI1 | components/MainTabs/TaVnIndex/TVChartPanel.tsx:1124–1127, lib/quant-core/elliott/v5/map.ts:23–32 | Lớp bản đồ hiện chỉ bật D/W, hàm dựng nhận nến ngày với tối thiểu 120 phiên. Thêm lớp bối cảnh M riêng, không đổi đầu vào hàm dựng |
| CI2 | lib/ta-command-center/chart/elliottMapScene.ts:24–44 | stepBars ước lượng bằng thời gian trung bình, giới hạn 2–240 để vẽ. Dùng chỉ số thật cho thước, cho phép cắt nét ở khung nhìn mà vẫn giữ nguyên số đo và neo |
| CI3 | lib/quant-core/elliott/v5/project.ts:27–63, lib/ta-command-center/chart/elliottMapScene.ts:24–26 | Bảo toàn phép chiếu và dải tuyến tính. Định dạng theo tài sản, không dùng làm tròn nguyên cho CFD. Chuyển đơn vị đúng một lần |
| CI4 | components/MainTabs/TaVnIndex/ElliottMapPanel.tsx, lib/quant-core/elliott/v5/scenarios.ts:22–30 | Lưu trạng thái vùng theo khóa riêng. Không đổi ngưỡng vô hiệu hoặc bộ đếm thời hạn của v5 |
| CI5 | lib/quant-core/elliott/channels.ts:1–65 | Có sẵn kênh cơ sở, cuối và điều chỉnh theo cửa sổ ElliottState. Chỉ dùng lại khi ánh xạ đúng cấu trúc, neo và chỉ số nến. Không truyền WaveCount thay cho ElliottState |
| CI6 | lib/quant-core/elliott/v5/library.ts:73–79 và global-quanta/backend/src/market/elliott/v5Ledger.js:20–27,52–58 | Giữ kết quả cũ. Phiên thử có mã riêng và không ghi vào sổ chính |

### Giao diện đề xuất

Trong Elliott Pro → Hiển thị, thêm nhóm **Bối cảnh dài hạn**. Trong Chiếu sóng, thêm **So cách đo**. Không tạo tab cấp ứng dụng. Màn hình hẹp mở một công cụ mỗi lần, có nút quay lại nhãn đang chọn.

1. Thanh đầu cho chọn mã, khung M/W/D, ngày phát lại và chế độ tính. Hiển thị hai nhãn riêng “Trục log” và “Đo tuyến tính” khi chúng khác nhau.
2. Biểu đồ chính giữ nến và cây gốc. Nền trong suốt cho vùng, đường mảnh cho kênh, ngoặc ngang cho thời lượng. Nét liền cho dữ liệu biết ở thời điểm chọn, nét đứt và nhãn mô phỏng cho đường dự kiến. Hiện vạch phân cách tại nến cuối đã biết. Tắt lớp nào chỉ ẩn lớp đó.
3. Chọn hai neo bằng chuột hoặc bàn phím, có bản số liệu thay thế hình. Cho khóa, đảo lựa chọn, hủy và khôi phục. Không âm thầm đổi pivot khi phóng to hoặc tải thêm lịch sử. Nếu đổi nguồn, yêu cầu đối chiếu neo lại.
4. Bên cạnh là bảng căn cứ gồm điều kiện, giá quan sát, khung, thời điểm biết, nguồn và trạng thái. Mỗi dòng “Chưa đủ” phải cho biết đang thiếu gì. Hiện vùng giá và giá trị chính xác khi rê chuột, tránh làm tròn trước khi so.
5. Dải dưới hiển thị các phiên bản và sự kiện theo thời gian. Chọn 31/10 trong ví dụ bạc phải ẩn cả điều kiện 56 lẫn diễn biến tháng 12. Mở lại bản 06/12 không tự hiển thị các nhãn viết sau đó.

### Bản ghi mở rộng chỉ dành cho nghiên cứu

| Đối tượng | Trường cần có |
|---|---|
| Phiên | studyId, version, symbol, venue, instrumentId, unit, timeZone, calendarId, timeframe, priceBasis, dataRevision, cutoff, knownAt, runMode |
| Cây và neo | countId, countRevision, nodePath, degree, anchorIds, anchorTimes, anchorKnownAt, sourceLegIds, terminalEventId |
| Cách đo | displayScale, measureScale, timeUnit, rawValues, tickRuleId, missingPeriods, drawingVersion |
| Vùng và kênh | regionId, low, high, side, lockedAt, expiryPeriods, channelType, channelAnchorIds, reentryPolicy, rsiPeriod, ruleVersion |
| Nhật ký | eventId, studyVersion, sourceUrl, publishedAt, receivedAt, barCloseAt, evaluatedAt, before, after, reason, excludedInputs |

Mỗi lần đổi neo, bộ quy tắc, hạn hoặc cơ sở giá sinh phiên bản mới. Khóa chống trùng gồm studyId, hypothesisId, revision, instrumentId, timeframe, runMode, snapshotId, tập loại trừ đã chuẩn hóa, conditionId, eventType và periodId. runId chỉ phục vụ truy vết lần chạy, không tạo sự kiện mới khi thử lại cùng dữ liệu. Xem [quy ước sau rà soát](07-Do-ben.md). Khi hai nến nguồn xung đột, tạm dừng kết quả phụ thuộc. Đổi mã lúc tải hủy yêu cầu cũ hoặc từ chối kết quả sai khóa. Nếu bản ghi không có metadata mới, hiển thị v5 cũ và chỉ tạo bản sao nghiên cứu khi đủ dữ liệu. Không đưa tùy chọn phóng to hay màu sắc vào khóa kết quả.

## 2. Hai mươi ca bổ sung

Mọi giá ngoài ca đọc ảnh là giả lập. Kiểm thử hai hướng cho mọi luật hướng tính. Với các ca vùng tăng dùng [47,49], N = 3 và đóng trước phá bằng 48 trừ khi ghi khác.

| ID | Công cụ | Tình huống | Kỳ vọng |
|---|---|---|---|
| T41 | CI1 | Tháng đang mở, giá ngày đã vượt vùng | Tháng tạm tính. Không có sự kiện đóng tháng |
| T42 | CI1 | Thiếu một phiên bắt buộc khi tự gom, không có nến tháng chính thức, tuần bắc cầu qua tháng | Báo khuyết, không chuyển cả tuần sang tháng sau |
| T43 | CI1 | Có 120 nến tháng, thiếu nến ngày | Lớp tháng mô tả độc lập. Không thay đầu vào v5 |
| T44 | CI2 | Từ tháng 1/2000 đến tháng 3/2020, đủ dữ liệu | 242 khoảng, 243 nến tính cả hai đầu. Thu phóng không ép về 240 |
| T45 | CI2 | Như T44 nhưng mất một tháng giữa kỳ | 242 khoảng lịch, 241 khoảng quan sát, 1 kỳ thiếu |
| T46 | CI2 | 31/01 → 31/03 năm 2023 và 2024, thêm 31/03 → 31/05 năm 2024 | Lần lượt 59, 60, 61 ngày, cả ba đều 2 khoảng tháng |
| T47 | CI3 | 10 → 40, hồi 50%, chiếu k = 1 từ 20 | Hồi 25 và 20, chiếu 50 và 80. Chỉ một nguồn hình học |
| T48 | CI3 | Đổi trục hiển thị, giữ phương pháp đo. Thử neo 0 | Kết quả cũ giữ nguyên. Từ chối neo không dương |
| T49 | CI3 | Dùng hai nhãn hồi trên ảnh với giả định chung hai neo | Khôi phục xấp xỉ 49,83166 và 3,46001 theo log. Không tự ghi pivot |
| T50 | CI4 | Ảnh có low 48,869, đường 48 với ε = 0 | Còn cách 0,869. Không xác nhận giao đường hoặc giữ vùng |
| T51 | CI4 | Đóng đúng 49 rồi đóng 51 với low 47 | Nến đầu chưa phá, nến sau phá. Chưa xét retest trên nến phá |
| T52 | CI4 | Sau phá có low 46 và đóng 50 | Giao, xuyên rồi hồi. Giữ theo đóng cửa, kiểm luật Elliott riêng |
| T53 | CI4 | Sau phá, nến kế high 46, low 44 | GAP, không có tiếp xúc giả |
| T54 | CI4 | B+2 đóng trong vùng, B+3 đóng 50 | Giữ ngay kỳ cuối. Nếu đóng 49 thì hết hạn chưa giữ |
| T55 | CI5 | Kênh [10,20], đóng 8 rồi 15, sau đó thay neo | q = −0,2 rồi 0,5 là tái nhập. Không so chéo phiên bản |
| T56 | CI5 | Từ 8 lên 22 qua kênh [10,20], hoặc hai đường trùng | Không ghi tái nhập. Kênh rộng 0 không có q |
| T57 | CI5 | Đỉnh 100 rồi 110, RSI 74 rồi 68, pivot thứ hai cần hai nến xác nhận | Chỉ công bố phân kỳ giảm sau xác nhận. Chuỗi giá phẳng không phát sinh phân kỳ |
| T58 | CI6 | Xem lại 31/10 rồi 06/12, loại RSI khỏi mô phỏng, tiếp đến loại điều kiện kênh | Không lộ mốc 56 vào tháng 10. Bỏ RSI không xác nhận giá. Thiếu kênh thì chưa đủ |
| T59 | CI6 | Dữ liệu chỉ có ảnh và các bài đăng, không có chuỗi giá định danh | Không gán thành công hay thất bại cho dự báo tháng 12 |
| T60 | CI6 | Đổi mã khi tải, mở bản cũ, phát lại hai lần, tắt công cụ | Không trộn mã, không nhân đôi sự kiện, khôi phục lớp v5 và giữ sổ gốc |

## 3. Kiểm chứng hiệu quả trước khi thay mặc định

- Chạy nền cũ và thêm từng công cụ trên cùng dữ liệu đã khóa theo thời điểm. Không coi ví dụ bạc là tập kiểm định độc lập vì đã dùng để thiết kế. Với mã Việt Nam, tách trường hợp niêm yết ngắn, chia tách, thanh khoản thấp và thiếu lịch sử tháng.
- Đo riêng chất lượng công cụ và chất lượng dự báo. Với công cụ, đo thời gian người phân tích tìm đúng điểm neo và tỷ lệ nhầm “gần” thành “đã chạm” trên tập biểu đồ ẩn tên, đảo thứ tự có và không có lớp mới. Với dự báo, giữ định nghĩa chỉ tiêu và mẫu số trong tài liệu 03, báo thêm độ rộng vùng, tỷ lệ khuyết và số kịch bản không thể kết luận.
- Không chọn tuyến tính hay log sau khi biết kết quả. Khóa lựa chọn, loại kênh, N, dung sai và tiêu chí đánh giá trước tập ngoài mẫu. So cả số lần bỏ lỡ và số lần nhận sai. Tách mẫu theo thời gian, tránh cửa sổ kết quả chồng nhau. Nếu hiệu quả không rõ thì chỉ cung cấp chức năng đo, không thay xếp hạng.
- Trình tự triển khai đề xuất là CI1–CI3 trước, CI4–CI5 tiếp theo, CI6 và kiểm định ngoài mẫu sau cùng. Không bật phát hành tự động.

## 4. Phép kiểm tham chiếu có thể chạy lại

Khối JavaScript dùng Node.js 24. Đã chạy 50 phép so sánh, gồm 22 phép kiểm số học và biên kênh, 11 chuỗi nến theo cả hai hướng và 6 đối chiếu kỳ thiếu hoặc cơ sở giá. Hai phép kiểm cố ý tái hiện cách xử lý sai để đối chứng. Hàm scan yêu cầu đầu vào đủ trục kỳ (dùng align để chèn null cho kỳ thiếu) và cùng cơ sở giá. Hàm nhận nến đã chuẩn hóa và đã đóng, mỗi hàng gồm low, high, close. Mẫu đơn giản chỉ kiểm trạng thái cuối, chưa kiểm cờ phụ, nguồn dữ liệu, vẽ, lưu phiên, thời điểm biết hoặc các bộ đếm v5. Không dùng nó thay cho kiểm thử T41–T60.

```js
const assert = require('node:assert/strict')
let checks = 0
function eq(a,b) { assert.deepEqual(a,b); checks++ }
function near(a,b) { assert.ok(Math.abs(a-b)<1e-7); checks++ }
const d = Math.log(13.1308/9.5851)/.118
const top = 13.1308*Math.exp(d/2), bottom = 13.1308*Math.exp(-d/2)
near(top,49.83165738)
near(bottom,3.46000751)
near(top*(bottom/top)**.618,9.5851)
near((48.869/48-1)*100,1.8104166667)
eq(10+(40-10)/2,25)
eq(40*(10/40)**.5,20)
eq(20+1*(40-10),50)
eq(20*(40/10)**1,80)
eq(20*(10/40)**1,5)
eq(12*(2020-2000)+3-1,242)
eq((Date.UTC(2024,2,31)-Date.UTC(2024,0,31))/86400000,60)
const days = (a,b) => (Date.parse(b)-Date.parse(a))/86400000
eq(days('2023-01-31','2023-03-31'),59)
eq(days('2024-03-31','2024-05-31'),61)
function q(p,u,v,log=false,tick=0) {
  if (![p,u,v].every(x=>Number.isFinite(x)&&x>0) ||
      !Number.isFinite(tick) || tick<0 || u===v || Math.abs(v-u)<tick) return null
  const g=log?Math.log:x=>x
  const lo=g(Math.min(u,v)), hi=g(Math.max(u,v))
  const r=(g(p)-lo)/(hi-lo)
  return Number.isFinite(r)?r:null
}
eq(q(10,10,10),null)
eq(q(15,10,10),null)
eq(q(0,10,20,true),null)
eq(q(10,10,10.25,false,.5),null)
near(q(20,10,40,true),.5)
near(q(20,10,40),1/3)
eq(q(9,10,20)<0 && q(11,12,22)<0,true)
eq(q(15,20,10),.5)
eq(q(8,10,20),-.2)
function scan(s,region,prev,rows,n) {
  const [a,b]=region.map(x=>s*x).sort((x,y)=>x-y)
  let active=false, seen=false, count=0, last=s*prev
  for (const row of rows) {
    if (!row) return 'MISSING'
    const [low,high,close]=row, c=s*close
    const l=Math.min(s*low,s*high), h=Math.max(s*low,s*high)
    if (!active) {
      active=last<=b && c>b
    } else {
      count++
      if (h<a && last>b) return 'GAP'
      if (c<a) return 'FAILED'
      seen = seen || (l<=b && h>=a)
      if (seen && c>b) return 'HELD'
      if (count===n) return seen?'UNRESOLVED':'UNTOUCHED'
    }
    last=c
  }
  return !active?'WAIT':seen?'TESTING':'BROKEN'
}
const B=[47,52,51], outside=[50,51,51], inside=[48,50,48.5]
const cases=[
  [[[47,51,49]],'WAIT'],
  [[B],'BROKEN'],
  [[B,inside],'TESTING'],
  [[B,[49,52,50]],'HELD'],
  [[B,[46,52,50]],'HELD'],
  [[B,[44,46,45]],'GAP'],
  [[B,inside,[44,46,45]],'FAILED'],
  [[B,outside,inside,outside],'HELD'],
  [[B,outside,outside,outside],'UNTOUCHED'],
  [[B,inside,inside,inside],'UNRESOLVED'],
  [[B,null,inside],'MISSING']
]
for(const [rows,result] of cases){
  eq(scan(1,[47,49],48,rows,3),result)
  const inv=rows.map(r=>r && [100-r[1],100-r[0],100-r[2]])
  eq(scan(-1,[51,53],52,inv,3),result)
}
// Một bản ghi mỗi kỳ sau khi chọn phiên bản và kiểm chất lượng.
function align(expected, rows) {
  const byId = new Map(rows)
  if (byId.size!==rows.length || new Set(expected).size!==expected.length)
    throw Error('duplicate')
  return expected.map(id=>byId.get(id) ?? null)
}
const sparse = [[1,B],[2,inside],[4,outside]]
eq(scan(1,[47,49],48,sparse.map(x=>x[1]),3),'HELD') // phản ví dụ bỏ kỳ
eq(scan(1,[47,49],48,align([1,2,3,4],sparse),3),'MISSING')
eq(scan(1,[47,49],48,align([1,2,3,4],[...sparse,[3,[45,48,46]]]),3),'FAILED')
const half = ([l,h,c])=>[l/2,h/2,c/2]
eq(scan(1,[47,49],48,[B,half(outside)],3),'GAP') // phản ví dụ trộn cơ sở
eq(scan(1,[23.5,24.5],24,[half(B),half(outside)],3),'BROKEN')
eq(scan(1,[47,49],48,[B,outside],3),'BROKEN')
console.log(checks,'OK')
```
