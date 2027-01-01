> Bản chép từ Claude Doc "Thiết kế: Diễn tập phiên mai và Mẫu sống" (rev 5, viết theo main 948cbc7). Chép ngày 02/01/2027; bảng và danh sách có thể mất định dạng.

# Thiết kế: Diễn tập phiên mai và Mẫu sống

 · 

Diễn tập phiên mai trả lời “mai mã nào có thể thành mẫu, và cần đóng cửa ở giá nào”. Mẫu sống trả lời “mẫu đã xuất hiện giờ ra sao”. Hai phần dùng chung một bộ luật và nối nhau theo ngày. Nên viết Diễn tập phiên mai trước, trong một PR riêng.

Bản này viết theo mã main 948cbc7. Chưa có dòng mã nào của dự án bị đổi.

Câu phải giữ đúng ở mọi nơi: đây là khả năng xuất hiện mẫu hoặc đóng cửa vượt mốc. Đó không phải khả năng có lãi. Các phép thử tới 2024 không thấy mẫu nào giúp tăng lãi một cách rõ ràng.

## Bạn cần chọn

| Câu hỏi | Mình nghiêng về | Nếu chọn cách kia |
| Kiểm trên dữ liệu 2025–2026 lúc nào? | Bạn đã chọn ngày 01/01/2027: kiểm một lần, trước khi bật. Chỉ đo mẫu và mốc, không mở lợi suất | Giữ kín 2025–2026 và chấm tiến 60 phiên; phải chờ khoảng ba tháng mới hiện số % |
| Ngưỡng thanh khoản mặc định? | 5 tỷ/phiên, giống thư viện mẫu hiện nay, có nút hạ xuống 1,5 tỷ | 1,5 tỷ ngay từ đầu: thấy mã như CST, nhưng danh sách dài và khó mua bán hơn |
| Mở Pattern Finder thì vào tab nào? | Ngày mai | Giữ Tự thiết kế như hiện nay, thường ra màn hình trống |
| Có gửi tin không? | Đợt đầu chỉ hiện trong trang | Thêm Hộp thư Thần đèn hoặc Telegram ở PR thứ ba |

Các mục còn lại đã chốt trong bản này và có thể viết mã ngay.

## Dùng lại, không viết lần hai

| Việc | Đã có ở | Cách dùng |
| 15 luật mẫu | patternFinder/catalog.js: catalog, detect, SPECIFIC | Gọi nguyên, không chép. Cần export SPECIFIC |
| Kho giá điều chỉnh, phiên liền mạch | patternFinder/service.js, worker.js, search.js | Chạy trong worker sẵn có, đọc index.stocks |
| Lịch nghỉ | patternFinder/sessions.js: scheduledOpen | Tìm phiên kế tiếp |
| Bước giá và biên độ | elite/executionVN.js: tickSize, VN_EXEC.limits | Dựng lưới giá ở Gateway |
| Trần, sàn, tham chiếu chính thức | marketDataService.getPriceLimits(ngày) | Ưu tiên khi đã có số của phiên kế |
| Cổ tức và cổ phiếu thưởng | adjusted/corporateActions.js | Tính tham chiếu ngày không hưởng quyền |
| Quyền mua | corpEvents.ticker(mã), loại RIGHTS | Bỏ mã khỏi diễn tập phiên đó |
| Vùng khớp và dải trên biểu đồ | hàm open() của Pattern Finder | Mở biểu đồ kèm đoạn mẫu |

Pattern Scanner đã có vòng đời riêng cho mẫu Pring: phá vỡ dứt khoát, giữ hai phiên, kéo về, đạt mục tiêu, thất bại. Mẫu sống không thay phần đó và không thêm giá mục tiêu. Nó chỉ theo 13 luật của Pattern Finder, và thêm khả năng vượt mốc đã đối chiếu thực tế.

Nền giá đã có “giá đóng cửa tối thiểu ở phiên kế” và “hạn sống của nền”. Hai số đó thuộc thang 4 bước và nền MA150. Diễn tập không tính lại và không gắn nhãn “nền”. Thẻ có thể đặt đường dẫn “Xem Nền giá”.

## Phần A. Diễn tập phiên mai

### Người dùng thấy gì



- Tab mới “Ngày mai” đứng đầu trong AI Pattern Finder. Dòng đầu ghi phiên đang diễn tập: “Cho phiên thứ Hai 04/01 · tính từ giá đóng cửa 31/12”.
- Hai nhóm: “Có thể thành mẫu tăng” và “Có thể thành mẫu giảm”. Mặc định hiện mã có khả năng từ 30%. Trong phép thử 2020–2024, mức này cho trung bình 14 mã mỗi ngày trên 152 mã, và 61% số đó thành mẫu.
- Mỗi dòng: mã, tên mẫu, khoảng giá cần đóng cửa, khoảng đó so với giá hôm nay, khả năng xuất hiện, giá trị giao dịch 20 phiên.
- Nhãn phụ: “Trở lại” khi mẫu này vừa có trong 10 phiên trước; “Ngày không hưởng quyền” khi tham chiếu đã được chỉnh; “Giá tham chiếu ước tính” cho UPCoM.
- Bấm vào dòng: thước giá từ sàn tới trần, tô đoạn làm mẫu xuất hiện, và nút “Xem biểu đồ”.
- Sau 20 phiên chấm: một dòng kết quả thật, ví dụ “20 phiên qua: 61% mã trong danh sách đã thành mẫu”.

Trên điện thoại mỗi mã là một thẻ hai dòng, nút cao ít nhất 40 px. Trên máy tính là bảng, cột mã được ghim. Không dùng màu xanh, đỏ cho cột khả năng, vì dễ đọc thành mua, bán.

### Luật tính

Chỉ 13 luật dùng giá đóng cửa. Hai mẫu nến (low, high) cần giá mở cửa của ngày mai nên bị bỏ.

- Chọn mã. Nến cuối đúng phiên chốt, đã đóng, và có ít nhất 121 phiên liền mạch theo pos. Thiếu thì bỏ và đếm theo lý do.
- Phiên kế tiếp. Đi từ ngày sau phiên chốt tới ngày đầu tiên scheduledOpen cho là mở. Gọi scheduledOpen(phiên chốt + 15 ngày), vì hàm chỉ dựng lịch nghỉ tới năm của ngày truyền vào.
- Hệ số quyền. Nếu phiên kế là ngày không hưởng quyền: f = (P − tiền) / (P × (1 + tỷ lệ cổ phiếu)), với P là giá đóng cửa phiên chốt. Đây là công thức sẵn có của adjustOhlcSeries. Nhân cả chuỗi với f. Không có quyền thì f = 1.
- Tham chiếu. Buổi tối: HOSE và HNX lấy P × f; UPCoM lấy giá bình quân phiên chốt (giá trị khớp / khối lượng khớp) × f. Làm tròn tới bước giá gần nhất. Sáng phiên kế, lúc 08:45, lấy số chính thức từ getPriceLimits và tính lại các mã có tham chiếu khác. Không gọi getPriceLimits cho ngày kế từ tối trước, vì hàm này ghi luôn số nhận được vào kho. Sổ chấm vẫn giữ bản buổi tối.
- Lưới giá. Trần = làm tròn xuống của tham chiếu × (1 + biên độ), sàn = làm tròn lên của tham chiếu × (1 − biên độ). Biên độ 7% HOSE, 10% HNX, 15% UPCoM. Bước giá lấy theo mức giá đang xét, không theo tham chiếu. Duyệt mọi bước giá từ sàn tới trần.
- Thử từng mức. Với mỗi mức p và mỗi luật, chạy detect(luật, 259 phiên cuối + p).
- Trọng số. Lấy 120 lợi suất ngày gần nhất của chính mã. Mỗi lợi suất r cho giá tham chiếu × (1 + r), kẹp trong sàn và trần, rồi cộng 1/120 vào mức gần nhất.
- Kết quả. Gom các mức liền nhau mà luật đạt thành đoạn from–to. Khả năng của luật là tổng trọng số trên mọi đoạn.Hôm nay chưa đạt: ghi NEW, tức có thể xuất hiện.Hôm nay đang đạt: ghi KEEP, tức khoảng giá để mẫu còn lại. Mẫu sống dùng phần này.
- Hiển thị. Ẩn đoạn dưới 5%. Nếu cùng mã có mẫu cụ thể hơn theo SPECIFIC với khả năng không thấp hơn, chỉ hiện mẫu cụ thể. Xếp theo khả năng, rồi theo giá trị giao dịch.

Ví dụ dùng làm test: REE ngày 30/12/2024 đóng cửa 49,18 (giá đã điều chỉnh). Kết quả là VCP NEW, đoạn 48,57–50,04, khả năng 75%. Ngày 31/12 REE đóng 49,84 và VCP xuất hiện.

### Dữ liệu trả về

GET /api/market/pattern-finder/tomorrow, cần Bearer token như các lượt quét khác. Không nhận tham số; lọc ở trình duyệt.

{
  "version": "pf-next-1", "rules": "pf-3.0",
  "asOf": "2026-12-31", "session": "2027-01-04",
  "scanned": 231, "skipped": { "NO_BAR": 2, "SHORT": 17, "RIGHTS": 1, "NEW_LISTING": 1 },
  "rows": [{
    "symbol": "REE", "exchange": "HOSE", "rule": "vcp", "kind": "NEW",
    "close": 49200, "ref": 49200, "refBasis": "CLOSE", "floor": 45800, "ceil": 52600,
    "p": 0.75, "runs": [{ "from": 48600, "to": 50000, "p": 0.75 }],
    "value20": 62000000000, "back": false, "ex": null
  }],
  "track": { "sessions": 20, "rows": 310, "appeared": 0.63 }
}

refBasis là CLOSE, AVERAGE (UPCoM, ước tính) hoặc OFFICIAL (số buổi sáng). Mọi giá tính bằng đồng.

Số trong ví dụ chỉ để minh hoạ. track là null khi chưa đủ 20 phiên chấm.

### Chỗ nối vào mã

| Tệp | Việc |
| patternFinder/rehearsal.js (mới) | Hàm thuần: nextSession, gridOf, rehearse, rehearseAll |
| patternFinder/worker.js | Nhận tin { tomorrow: { session, actions, rights, limits } } |
| patternFinder/service.js | Hàm tomorrow(): gom sự kiện quyền, hỏi worker, nhớ theo live.id. Tính sẵn sau khi kho phiên mới dựng xong |
| patternFinder/routes.js | Route mới; cờ tắt thì 404 |
| patternFinder/nextLedger.js (mới) | Ghi và chấm sổ |
| featureFlags.js, useMarketFeatures.ts | finderNext, mặc định tắt dù cờ chính bật |
| runtime.js | Việc patternNextClose lúc 17:30 ngày giao dịch. Đăng ký riêng, không nằm trong điều kiện finderWatch |
| AIPatternFinder/Tomorrow.tsx (mới), Panel.tsx, types.ts | Tab Ngày mai |

### Sổ chấm

- Lúc 17:30 ghi bản đã chốt vào kho KV, khoá local:pf-next:<YYYY-MM>. Khoá local: chỉ nằm trên Railway Volume. Ghi rồi thì không sửa.
- Mỗi phiên ghi: phiên bản, các dòng NEW từ 5%, và 20 mã đối chứng. Đối chứng là mã vừa mất mẫu trong 10 phiên trước, xếp theo số mẫu đã mất rồi theo biến động.
- Khi phiên kế đóng, chạy lại luật trên giá thật và ghi: xuất hiện hay không, giá đóng có nằm trong khoảng đã báo không.
- Loại khỏi phép chấm và đếm riêng: mã không khớp lệnh, mã có tham chiếu thật lệch quá một bước giá so với tham chiếu đã dùng. UPCoM chấm riêng khi tham chiếu chỉ là ước tính.

## Phần B. Mẫu sống

### Người dùng thấy gì

Tab mới “Mẫu sống” đứng thứ hai. Mỗi mẫu đang mở là một thẻ, gồm:

- trạng thái và số phiên đã ở trạng thái đó;
- mốc, và còn cách bao nhiêu %;
- khả năng đóng cửa vượt mốc trong 20 phiên, chỉ cho mẫu tăng;
- giá làm mất mẫu ở phiên kế, lấy từ dòng KEEP của Phần A;
- độ hiếm: “45 trên 1.000 đường ngẫu nhiên cũng có mẫu này”;
- với mẫu vừa vượt: đã vượt bao xa, và tỷ lệ rơi lại của nhóm đó.

Bộ lọc gồm trạng thái, mẫu và thanh khoản. Trên điện thoại, thẻ thu gọn chỉ hiện trạng thái, mốc và khả năng; phần còn lại mở khi bấm. Trong tab Mẫu có sẵn, mỗi mã có thêm nhãn trạng thái và bấm được sang thẻ này.

### Các trạng thái



Dấu s là +1 với mẫu tăng, −1 với mẫu giảm. “Vượt” nghĩa là s × (giá đóng − mốc) > 0. Nhịp dao động là độ lệch chuẩn của lợi suất log 60 phiên.

| Mã | Tên hiện | Điều kiện | Hết khi |
| FORMING | Đang dở | Luật đạt, giá chưa vượt mốc | Vượt, hỏng, tan, hoặc đủ 60 phiên |
| NEAR | Sát mốc | Như trên, còn cách mốc không quá một nhịp dao động ngày | Như trên |
| PAUSED | Tạm mất | Luật thôi đạt nhưng chưa phá giá giữ mẫu, tối đa 3 phiên | Đạt lại, hoặc tan |
| CROSSED | Vừa vượt | Giá đóng vượt mốc | Rơi lại, hoặc giữ đủ 10 phiên |
| HELD | Giữ được | 10 phiên sau khi vượt không đóng cửa dưới mốc | Hiện thêm 5 phiên |
| FELL_BACK | Rơi lại | Trong 10 phiên sau khi vượt, có phiên đóng cửa quay lại mốc | Hiện thêm 5 phiên |
| BROKEN | Hỏng | Phiên đầu luật thôi đạt, giá đóng xấu hơn giá giữ mẫu của phiên trước | Hiện thêm 5 phiên |
| FADED | Tan | Tạm mất quá 3 phiên | Hiện thêm 5 phiên |
| EXPIRED | Hết hạn | 60 phiên chưa vượt | Hiện thêm 5 phiên |

### Luật tính

- Phát lại, không lưu trạng thái. Mỗi phiên chạy lại 90 phiên cuối cho từng mã và từng luật. Cùng chuỗi giá thì luôn ra cùng trạng thái. Trong phép thử, 510 trên 510 lần phát lại 90 phiên khớp với phát lại toàn bộ.
- Mốc trước khi vượt cập nhật theo lần đạt gần nhất. Kiểm vượt bằng mốc của phiên trước, rồi mới xét mốc mới. Cần làm vậy vì luật Cờ tăng thôi đạt ngay khi giá vượt đỉnh.
- Mốc khi đã vượt bị khoá, không đổi nữa.
- Giá giữ mẫu là mức đóng cửa đầu tiên còn làm luật đạt, tính từ phía xấu (thấp với mẫu tăng, cao với mẫu giảm). Nếu không mức nào giữ được mẫu thì chuyển Tạm mất, không gọi là Hỏng.
- Khả năng vượt mốc. z = |ln(mốc / giá)| / (nhịp dao động × √20), rồi nội suy bảng dưới. Ngoài 3,5 thì ghi “dưới 1%”.
- Độ hiếm. Ghép 1.000 đường dài 260 phiên từ 120 lợi suất gần nhất của mã, chạy đúng luật đó, đếm số đường đạt. Hạt ngẫu nhiên lấy từ mã, luật và phiên chốt để mỗi lần mở ra cùng một số.
- Nhận muộn. Nếu lần đầu thấy mẫu thì giá đã vượt mốc, ghi “Nhận khi đã vượt” và không hiện tỷ lệ rơi lại. Trường hợp này chiếm khoảng 14%.

Ba điều dễ viết sai khi phát lại:

- Độ dài chuỗi: 90 phiên phát lại cần thêm 259 phiên đứng trước để luật dài nhất đọc đủ. Kho trong worker giữ tới 760 phiên nên đã có sẵn.
- Giá giữ mẫu của phiên quá khứ: chỉ tính ở ngày luật vừa thôi đạt, trên lưới 0,25% quanh giá đóng cửa hôm trước, vì giá đã điều chỉnh không còn khớp bước giá. Bước giá thật chỉ dùng cho phiên kế.
- Sau Hết hạn: chỉ mở lần mới khi luật đã thôi đạt ít nhất một phiên. life.js trong gói tham chiếu đã có điểm này.

| z | 0 | 0,1 | 0,2 | 0,3 | 0,4 | 0,5 | 0,7 | 0,9 | 1,2 | 1,6 | 2,2 | 3,5 |
| Khả năng (%) | 82,1 | 75,7 | 67,6 | 60,1 | 53,1 | 46,6 | 35,4 | 26,6 | 17,2 | 9,9 | 4,6 | 1,0 |

Bảng dựng từ mọi ngày của 2014–2019 rồi khoá. Không dựng lại khi đổi kho giá.

| Vượt mốc bao xa khi đóng cửa | Rơi lại trong 10 phiên, 2014–2024 |
| Dưới 0,5 nhịp dao động | 78% |
| 0,5 đến dưới 1 | 67% |
| 1 đến dưới 1,5 | 55% |
| Từ 1,5 | 43% |

Bản trước ghi 32% ở dòng cuối. Con số đó tính lẫn cả những lần nhận mẫu khi giá đã vượt sẵn, trong khi thẻ không hiện tỷ lệ cho các lần này. Bảng trên đã bỏ chúng ra.

Mẫu giảm chưa hiện khả năng. Khi thử 2020–2024, bảng cho mẫu giảm báo cao hơn thực tế tới 11 điểm %. Mẫu tăng lệch tối đa 5,4 điểm % trong cùng giai đoạn. Xét riêng từng đoạn hai năm thì mẫu tăng có lúc lệch tới 8,8 điểm %.

### Dữ liệu trả về và chỗ nối

GET /api/market/pattern-finder/life, cần Bearer token. Thêm ?symbol=FPT để lấy một mã.

{
  "version": "pf-life-1", "rules": "pf-3.0", "table": "touch-2014-2019", "asOf": "2027-01-04",
  "rows": [{
    "id": "REE|vcp|2027-01-04", "symbol": "REE", "rule": "vcp",
    "state": "NEAR", "since": "2027-01-04", "sessions": 1,
    "pivot": 50300, "close": 49900, "gapPct": 0.008, "gapVol": 0.6,
    "touch20": 0.73, "keepFrom": 48700, "rarity": 45,
    "over": null, "fellBackRate": null, "late": false,
    "from": { "asOf": "2026-12-31", "p": 0.75, "runs": [[48600, 50000]] }
  }]
}

| Tệp | Việc |
| patternFinder/life.js (mới) | Hàm thuần replay, lifeAll |
| patternFinder/touchTable.js (mới) | Hai bảng trên, kèm mã phiên bản |
| worker.js, service.js, routes.js | Như Phần A, chạy ngay sau diễn tập để dùng lại dòng KEEP |
| featureFlags.js, useMarketFeatures.ts | finderLife, mặc định tắt, cần finderNext |
| AIPatternFinder/Life.tsx (mới), Catalog.tsx | Tab Mẫu sống và nhãn trạng thái |

## Hai phần nối nhau thế nào

- Tối ngày T, Ngày mai báo REE có 75% khả năng thành VCP nếu đóng cửa trong khoảng đã nêu.
- Hết ngày T+1, luật VCP đạt. Mẫu sống mở thẻ mới, start là T+1.
- Thẻ tra sổ của tối T theo mã và luật. Có dòng khớp thì ghi “Đã báo tối 31/12, khả năng 75%”.
- Từ đó Ngày mai không còn liệt kê REE ở nhóm mới. Dòng KEEP của REE cấp giá giữ mẫu cho thẻ.
- Khi mẫu tan hoặc hỏng, mã có thể quay lại Ngày mai với nhãn “Trở lại”.

Với ví dụ thật của REE: báo ngày 30/12/2024, mẫu mở ngày 31/12 ở trạng thái Sát mốc, còn cách mốc 0,6 nhịp dao động.

## Trường hợp khó

| Trường hợp | Xử lý |
| Mai là ngày nghỉ, hoặc nghỉ đột xuất báo muộn | Tính lại session khi lịch nghỉ đổi. Sổ chấm theo phiên thật kế tiếp |
| Phiên chốt chưa về kho | Hiện danh sách tối trước, ghi rõ ngày và câu “đang chờ dữ liệu phiên mới” |
| Mã thiếu nến phiên chốt, tạm ngừng | Bỏ, đếm vào NO_BAR. Mẫu sống giữ trạng thái của phiên cuối và ghi “chưa có giá mới” |
| Đứt chuỗi phiên | Phát lại bắt đầu từ sau chỗ đứt. Chưa đủ 121 phiên thì bỏ |
| Ngày không hưởng quyền | Nhân hệ số f trước khi thử. Phát lại Mẫu sống dùng chuỗi đã điều chỉnh nên mốc tự đổi theo |
| Quyền mua, tiền chia từ 50% giá trở lên | Bỏ mã phiên đó, ghi RIGHTS |
| Quyền công bố sau khi đã ghi sổ | Không sửa sổ. Loại khỏi phép chấm do lệch tham chiếu |
| Mã mới niêm yết hoặc trở lại sau thời gian dài | Biên độ đặc biệt; điều kiện 121 phiên đã loại phần lớn. Còn lại ghi NEW_LISTING |
| Mã chuyển sàn | Sàn lấy từ listing(); biên độ phiên kế theo sàn mới |
| Giá qua mốc 10.000 và 50.000 đồng | Bước giá đổi ngay trên lưới. Ví dụ tham chiếu 51.100: sàn 47.550, trần 54.600 |
| Một luật có nhiều đoạn giá | Hiện đoạn khả năng cao nhất, thêm “và 1 khoảng khác” |
| Khả năng gần 100% | Hiện tối đa “trên 95%” |

## Cờ, tốc độ và cách lùi

- FEATURE_PATTERN_NEXT và FEATURE_PATTERN_LIFE, mặc định tắt, chỉ có tác dụng khi FEATURE_AI_PATTERN_FINDER=1.
- Tắt cờ: route trả 404, không có việc chạy theo lịch, giao diện giống hệt main.
- Lùi: đặt cờ bằng 0 rồi khởi động lại Gateway. Sổ vẫn nằm trên Volume. Không đổi lược đồ dữ liệu.
- Trong máy thử, 252 mã mất 0,9 giây cho diễn tập, 1,8 giây cho vòng đời và khoảng 2 giây cho độ hiếm của chừng 130 mẫu đang mở. Giới hạn nghiệm thu là 10 giây cho tất cả trên Gateway, mỗi phiên một lần. Chia việc theo nhóm 25 mã để lượt tìm kiếm của người dùng xen vào được.
- Sổ dự kiến dưới 2 MB mỗi năm. Không ghi khi ổ còn dưới 40 MB, theo cùng mức của snapshot.js.

## Test cần có

- Lưới giá: sàn, trần và số bước cho tham chiếu 9.990, 10.000, 49.950, 51.100 (HOSE), 15.300 (HNX), 20.100 (UPCoM), theo golden.json.
- Diễn tập: ba chuỗi mẫu REE, FPT, VNM trong golden.json ra đúng kết quả. Mọi giá trong from–to làm luật đạt, mức ngay ngoài thì không.
- Quyền: chuỗi có f = 0,9 phải cho cùng mẫu như chuỗi đã nhân sẵn.
- Phiên kế: 31/12/2026 ra 04/01/2027; phiên trước Tết ra đúng ngày mở lại.
- Vòng đời: mỗi chuyển trạng thái một test; ba chuỗi MWG, REE, FPT trong golden.json; phát lại 90 phiên khớp phát lại đủ.
- Không nhìn trước: cắt chuỗi tại T, kết quả của T không đổi khi thêm phiên sau.
- Sổ: ghi lại lần hai không đổi bản đầu; mã không khớp lệnh và mã lệch tham chiếu bị loại.
- Cờ tắt: route 404 và giao diện giống bản hiện tại.
- Giao diện: 390 px và 1440 px, bàn phím, trạng thái trống, trạng thái chờ dữ liệu.

Test phải trượt khi bỏ phần mã tương ứng. Chạy thêm tsc --noEmit, npm run lint:ui và toàn bộ patternFinder*.test.js.

## Tiêu chí chốt trước khi kiểm

Các mức dưới đây đặt ra sau khi xem kết quả tới 2024 và trước khi mở dữ liệu từ 2025. Định nghĩa từng phép đo nằm trong PF-NEXT-LIFE-prereg.md của gói tham chiếu. Nếu hai nơi khác nhau, tệp đó đúng. Không đổi sau khi khoá.

| Phép đo | Đạt khi | Chạy thử 2020–2024 | Số đoạn hai năm đạt |
| M1. Diễn tập nói đúng có mẫu hay không tại giá đóng thật | Từ 98% | 99,2% | 5 trên 5 |
| M2. Khả năng xuất hiện mẫu so với thực tế, mỗi nhóm từ 200 dòng | Lệch không quá 8 điểm % | Lệch lớn nhất 3,0 | 5 trên 5 |
| M3. 20 mã đầu so với đối chứng | Ít nhất gấp 2 lần, khoảng tin cậy của chênh lệch trên 0 | 9,2 so với 2,6 mã | 4 trên 4 |
| M4. Khả năng vượt mốc của mẫu tăng, mỗi nhóm từ 200 dòng | Lệch không quá 8 điểm % | Lệch lớn nhất 5,4 | 3 trên 5 |
| M5. Brier so với luôn báo một tỷ lệ chung | Thấp hơn, khoảng tin cậy trên 0 | 0,195 so với 0,261 | 5 trên 5 |
| M6. Tỷ lệ rơi lại, mỗi nhóm từ 100 dòng | Lệch không quá 8 điểm %, và giảm dần theo thứ tự | Lệch lớn nhất 1,3 | 3 trên 4 |

Mỗi đoạn hai năm dùng 252 mã, giống cỡ của lần kiểm thật. Đoạn 2015–2016 không đủ dữ liệu cho M3 và M6.

M4 có thể trượt thật. Nó trượt ở hai trong năm đoạn thử. Nếu lần kiểm cũng trượt, trang ẩn % vượt mốc, còn mốc, khoảng cách và trạng thái vẫn dùng được.

Đạt không có nghĩa là có lãi. Chuỗi giá ngẫu nhiên cũng đạt được M2 và M4, vì hai phép này chỉ đo con số % có đúng không.

Cách chạy trên 2025–2026:

- Chạy thử: fetch giá cắt tại 31/12/2024, rồi dev. Sửa lỗi bao nhiêu lần cũng được.
- Khoá: lock ghi mã băm của bộ luật, hai bộ tính, hai bảng, tiêu chí và chính kịch bản. Commit tất cả.
- Tải giá tới 31/12/2026: fetch --once. Lệnh từ chối nếu chưa khoá, chưa commit hoặc mã đã đổi.
- Kiểm: once, chỉ sau khi bạn đồng ý bằng lời. Kịch bản kiểm đủ dữ liệu trước, tính sáu phép đo, ghi kết quả rồi từ chối mọi lần chạy sau.
- Trượt phép nào thì ẩn con số đó. M1 trượt thì không bật tính năng nào. Commit kết quả kể cả khi trượt, không chỉnh ngưỡng rồi chạy lại.

Kịch bản pf-next-life-validate.mjs đã viết sẵn. Mình đã chạy nó trên giá tới 2024, và chạy trọn năm bước trên giá giả để thử các chốt chặn. Nó chưa gọi Gateway thật.

Sau khi bật, sổ chấm tiến là phép kiểm chính. Nếu 60 phiên liền lệch quá 8 điểm %, ẩn số % và báo trong trang.

## Thứ tự viết

- PR 1, Ngày mai và bộ kiểm: rehearsal.js, route, tab, sổ chấm, cờ tắt. Đưa luôn life.js, touchTable.js, tệp tiêu chí và kịch bản kiểm vào đây, vì lần kiểm chung cần đủ hai bộ tính.
- Kiểm một lần trên 2025–2026, sau khi PR 1 xong và bạn đồng ý chạy. Đạt thì bật được Ngày mai.
- PR 2, Mẫu sống: route, tab, nhãn trong thư viện, đường nối từ sổ. Không sửa life.js và hai bảng đã khoá.
- PR 3, nếu bạn chọn: gửi tin khi đổi trạng thái; trong phiên, báo giá hiện tại đang nằm trong hay ngoài khoảng.

Chưa làm trong ba PR này: mẫu dở dang của nét tự vẽ, hai mẫu nến, và khả năng cho mẫu giảm.

## Lệnh giao cho phiên VS Code

Đọc bản thiết kế "Diễn tập phiên mai và Mẫu sống" và gói pattern-finder-ban-tham-chieu.zip.
Chỉ làm PR 1. Thêm dòng vào global-quanta/docs/TASKS.md trước khi viết mã.

1. Viết Phần A. Dùng lại detect() và các hàm trong mục "Dùng lại, không viết lần hai";
   không sửa luật trong catalog.js.
2. Đưa life.js và touchTable.js vào patternFinder/, chưa nối vào giao diện.
   Giữ tên và tham số của rehearse, replay, sigma60, touch20, HOLD vì kịch bản kiểm gọi chúng.
3. Chép PF-NEXT-LIFE-prereg.md vào backend/src/market/patternFinder/ và
   pf-next-life-validate.mjs vào backend/scripts/. Không đổi ngưỡng, cửa sổ hay cách đo.
4. Cờ FEATURE_PATTERN_NEXT mặc định tắt. Tắt cờ thì giao diện và route phải giống hệt main.
5. Viết test theo mục "Test cần có", gồm golden.json.
6. Trong thư mục backend, chạy thử trên giá tới 2024:
   node scripts/pf-next-life-validate.mjs fetch <thư mục giá ngoài kho git> --den 2024-12-31
   node scripts/pf-next-life-validate.mjs dev <thư mục giá đó> src/market/patternFinder/pf-next-life
   Gửi tôi bảng kết quả.
7. Mở PR nháp rồi dừng.

Chưa chạy lệnh lock, fetch --once hay once: mỗi lệnh chờ tôi nói rõ. Không mở giá từ 2025 bằng cách nào khác.
Không gộp, không deploy, không bật cờ.

## Giới hạn của các con số

Các phép thử dùng giá CafeF công khai, 528 mã từng có giá trị giao dịch từ 5 tỷ, tới hết 2024. Kho của dự án có 252 mã và không có mã đã rời sàn. Giai đoạn 2020–2024 đã được xem trong nhiều việc khác của dự án, nên chưa phải kiểm định sạch. Giá 2025–2026 cũng đã được các kiểm định khác của dự án dùng để đo lợi suất, nhưng hai bộ tính ở đây chưa từng chạy trên đoạn đó. Mã tham chiếu chỉ để đối chiếu, chưa chạy trên Gateway.
