# Biên bản đối soát trước v5.1 · 31/12/2026

[Mục lục nguồn](README.md) · [Bộ đếm](02-Bo-dem.md) · [40 ca nghiệm thu](03-Nghiem-thu.md)

## Phạm vi kết luận

Đã giao ba lượt rà soát độc lập về nguồn, công thức và mã. Đã sửa tài liệu sau khi đối chiếu các phát hiện. Đây là lần duyệt đặc tả. Chưa có kết quả kiểm định ngoài mẫu hoặc nghiệm thu sản phẩm v5.1.

| Câu hỏi | Bằng chứng và quyết định |
|---|---|
| Đủ bài nào? | Đối chiếu từng ID trong sổ nguồn với 25 trang lưu công khai và 25 ID video. Đủ số 1–23. Hai bản số 3 có nội dung bổ sung. Hai bản số 9 trùng phần chữ nhưng ID video khác. Các trang lưu có thể dùng chung dữ liệu |
| Đọc sâu đến đâu? | Đọc phần chữ và đối chiếu hình mẫu. Không tuyên bố đã phiên âm toàn bộ video. Không suy diễn bài chưa có từ khung hình cuối bài 23 |
| Khi nào 5 nhịp không phải cả sóng 2? | Theo [bài 17](https://www.xitter.gq/TheMacroWhale/status/2128921960071446657) và [bài 19](https://www.xitter.gq/TheMacroWhale/status/2132887158851527162), phân biệt toàn bộ nhịp phản ứng với một nhánh A hoặc C bên trong. Bổ sung ngoại lệ cho diễn giải bài 22 |
| Mức nào của tác giả? | [Bài 21](https://www.xitter.gq/TheMacroWhale/status/2135416324163551308) đưa ra ba mức hồi và ba mức chiếu. Dung sai, lưới giá, độc lập nguồn và quy tắc nhóm là thiết kế thử nghiệm. Chúng không phải bằng chứng về lợi thế thống kê |
| Điều gì thay đổi trong cách đếm? | Đề xuất quét cả râu nến của 2 và 4, yêu cầu chứng minh hai nút cùng kết thúc một sự kiện, dùng tiêu chí chung toàn nhóm khi xếp hạng. Chưa đưa các thay đổi vào engine |
| Có thể dùng kết quả trước giờ biết không? | Không. Tách chế độ hồi cứu từ điểm neo và đánh giá sau khi biết dữ liệu. Điểm cuối dự báo phải có quy tắc ghép cố định với kết quả. Nếu nhánh đã bị loại, không chọn một nhánh khác để thay thế dự báo cũ |
| Đã thử gì trên mã? | 14 chuỗi giả lập × 2 chiều, chạy hàm thật evaluateLifecycle tại a681aa0c. 28/28 cho trạng thái cuối như dự kiến. Không gọi giao diện, Gateway, kho dữ liệu hoặc mạng trong phép thử này |
| Còn phải chứng minh gì? | Chạy đủ 40 ca tích hợp theo phạm vi, đo ngoài mẫu trên dữ liệu theo thời điểm, kiểm độ phủ, độ ổn định và tỷ lệ loại mẫu. 28 kiểm tra hàm không tương đương 28 trong 40 ca nghiệm thu |

## Quy tắc so sánh kết quả

Trong nghiên cứu, cố định một sự kiện đầu tiên cho mỗi kịch bản sau kích hoạt. Với nến vừa có khả năng đạt đích vừa có khả năng vô hiệu, nếu không giải được trình tự thì xếp mơ hồ. Nếu không mơ hồ, ghi nhận sự kiện đầu tiên trong các nhóm giao vùng, nhảy qua vùng, vô hiệu, hết hạn. Chưa đáo hạn và chưa kích hoạt báo riêng. Không chuyển một lần nhảy qua vùng thành chạm bằng cách đợi giá quay lại. Báo riêng kết quả kế thừa của v5 theo sổ lưu.

Để đánh giá điểm kết thúc, khóa mã, bậc, hướng, mốc đầu và vai trò sóng trước khi xem tương lai. Ghép điểm cuối đầu tiên được xác nhận theo cùng bộ quy tắc trên đúng nhánh. Nếu không ghép được, báo tỷ lệ thiếu và nguyên nhân. Không loại im lặng các nhánh sai. Khi so bản mới với bản cũ, báo cả tập giao và tập đầy đủ để tránh thiên lệch do chỉ giữ trường hợp dễ.

## Phụ lục A · Tái hiện vòng đời hiện tại

Chạy từng khối độc lập bằng Node.js 24 ở thư mục gốc Git trong môi trường có commit a681aa0c. Khối A đọc đúng tệp TypeScript của dự án qua git show, loại chú thích kiểu và gọi hàm trong bộ nhớ. Không sửa bản làm việc. Bộ dữ liệu dùng đơn vị giá giả lập, thời gian là chỉ số có cùng độ rộng. Từ 14 ca gốc, phép phản chiếu quanh 110 đổi chiều và hoán đổi high với low.

Theo thứ tự trong mã, kiểm chạm vô hiệu, đóng đúng ngưỡng, râu vượt nhưng đóng dưới, nến kích hoạt, đạt đích hôm sau, xung đột, hai biên chờ, kích hoạt ở phiên 61, hai biên theo dõi, đạt đích ở phiên 121, giữ target1 sau 121 phiên và nhảy qua đích. Kiểm trạng thái cuối của hàm, chưa kiểm toàn bộ nhật ký sự kiện.

```js
const { execFileSync } = require('node:child_process')
const { stripTypeScriptTypes } = require('node:module')
const assert = require('node:assert/strict')
const ref = 'a681aa0c:global-quanta/src/lib/quant-core/elliott/v3/scenarios.ts'
const src = execFileSync('git', ['show', ref], { encoding: 'utf8' })
const js = stripTypeScriptTypes(src)
import('data:text/javascript;base64,' + Buffer.from(js).toString('base64')).then(({ evaluateLifecycle }) => {
  const quiet = [111,119,115], start = [111,143,121], hit = [112,143,130]
  const flat = n => Array(n).fill(quiet)
  const cases = [
    [[ [110,121,121] ], 'invalidated'],
    [[ [111,143,120] ], 'waiting'],
    [[ [111,143,119] ], 'waiting'],
    [[start], 'triggered'],
    [[start,hit], 'target1'],
    [[start,[110,143,120]], 'invalidated'],
    [flat(60), 'waiting'],
    [flat(61), 'expired'],
    [[...flat(60),start], 'triggered'],
    [[start,...flat(120)], 'triggered'],
    [[start,...flat(121)], 'expired'],
    [[start,...flat(120),hit], 'target1'],
    [[start,hit,...flat(121)], 'target1'],
    [[start,[143,150,147]], 'target1'],
  ]
  for (const dir of [1,-1]) {
    const p = x => dir === 1 ? x : 220-x
    const sc = {dir, createdAt:'000', trigger:{price:p(120)}, invalidation:{price:p(110)},
      targets:[142.36,162.36].map(x=>({price:p(x)})), expiry:{waitBars:60,runBars:120}}
    for (const [seq,expected] of cases) {
      const bars = seq.map(([l,h,c],i)=>({time:String(i+1).padStart(3,'0'),
        low:Math.min(p(l),p(h)),high:Math.max(p(l),p(h)),open:p(c),close:p(c)}))
      assert.equal(evaluateLifecycle(sc,bars).state,expected)
    }
  }
  console.log(cases.length*2,'OK')
})
```

## Phụ lục B · Kiểm số học độc lập

Khối B kiểm ví dụ của đặc tả, không gọi bộ tính của ứng dụng. Lưới giá trong ví dụ là bước cố định theo đơn vị 0,01. Với thị trường có nhiều nấc bước giá, phải tra từng nấc đúng phiên và sàn.

```js
const assert = require('node:assert/strict')
let m = 1, c = 1
for (const sum of [8,34,144]) {
  ;[m,c] = [3*m+2*c,2*m+c]
  assert.equal(m+c,sum)
}
for (const [a,b,p2,w2,w3] of [
  [100,120,110,[11236,11000,10764],[13000,14236,16236]],
  [120,100,110,[10764,11000,11236],[9000,7764,5764]]
]) {
  const scaled = x => Math.round(100*x)
  assert.deepEqual([.382,.5,.618].map(r=>scaled(b-r*(b-a))),w2)
  assert.deepEqual([1,1.618,2.618].map(k=>scaled(p2+k*(b-a))),w3)
  assert.equal(Math.round(1000*(w3[1]/100-p2)/(b-a)),1618)
}
function grid(ranges,step) {
  const lo = Math.max(...ranges.map(r=>r[0]))
  const hi = Math.min(...ranges.map(r=>r[1]))
  const first = Math.ceil(lo/step)*step
  const out = []
  for (let p=first;p<=hi;p+=step) out.push(p)
  return out
}
assert.deepEqual(grid([[14231,14241],[14235,14245]],5),[14235,14240])
assert.deepEqual(grid([[14236,14239]],5),[])
assert.deepEqual(grid([[1,3],[2,4],[4,5]],1),[])
assert.deepEqual(grid([[1,3],[2,4],[3,5]],1),[3])
assert.ok(Math.abs((2/10+3/30)/2-.15)<1e-12)
console.log('OK')
```
