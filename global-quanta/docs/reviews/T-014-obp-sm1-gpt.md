# T-014: GPT rà soát mã SM1 (OBP-r1)

Ngày 05/12/2026. Codex (chỉ đọc) rà `src/lib/quant-core/obProbability.ts` và test so với bản đăng ký trước. Không chạy trên dữ liệu thật.

## Claude kiểm lại

Chấp nhận cả 7 phát hiện và đã sửa:

- **#1 (Cao)**: p hiển thị trước mốc chia có thể dùng nhãn tương lai. Sửa: thêm `obProbabilityAt` (nền tại ngày xác nhận trước C, nền cố định tại C từ C). Test: dựng lại từ dữ liệu cắt, 2 mã có lịch phiên lệch nhau.
- **#2 (Cao)**: so số thực ở biên. Claude tái hiện được trong Node: `0.42 >= 0.34 + 0.08` cho `false`, còn `(3 + 20·0,69)/24` cho `0.6999999999999998`. Sửa: so HP và (d) bằng nhân chéo số nguyên.
- **#3 (Trung bình)**: Newton thất bại ở ca có nghiệm hữu hạn. Sửa: khởi tạo a = logit(ȳ), b = 0; chuẩn hoá x; giảm bước theo log-likelihood; kiểm tra phân tách theo miền giá trị. Ca của GPT giờ cho b ≈ 1.
- **#4 (Cao)**: lượt bootstrap không xác định bị bỏ qua. Sửa: có lượt như vậy thì (b) KHÔNG ĐẠT; phân vị theo hạng ⌈f·n⌉, khoá ở prereg §5.
- **#5**: biên khởi động. Sửa: `bars.length <= 30`.
- **#6**: n báo sai khi nền rỗng. Sửa: đếm n trước khi tính p, thêm trường `unscored`.
- **#7 (Thấp)**: định dạng ngày. Sửa: `assertSessionDates` kiểm tra YYYY-MM-DD tăng dần.

Các test GPT đề xuất: đã thêm đa số. Chưa thêm (ghi chú cho SM2):
- hai sự kiện cùng nến gốc;
- thân đúng 0,1×ATR;
- OB đúng t = 29 / 30 dựng từ nến thật.

Những trường hợp này thuộc engine `zones.ts` hiện có, không đổi ở SM1.

## Báo cáo gốc của GPT

## Phát hiện

`OB` là `obProbability.ts`, `Test` là `obProbability.test.ts`, `PR` là `01_PREREG_OBP-r1.md`. Các ví dụ số dưới đây đều là dữ liệu tổng hợp.

| # | Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|---|
| 1 | **p hiển thị trước C có thể nhìn trước.** `obProbability` nhận nền do bên gọi truyền vào. Test (i) dùng nền tại ngày 450 cho cả OB trước ngày 300, nên hai kết quả có thể bằng nhau dù cùng dùng nhãn tương lai. Đường chấm ngoài mẫu dùng nền tại C đúng quy tắc. | Cao | `PR:73–83`; `OB:105–119,139–149,248–255`; `Test:84–86,95–103` | Thêm hàm tính p tại ngày xác nhận. Trước C, dùng `baseRates(universe, rec.date)`; từ C, dùng nền cố định tại C. Dùng hàm này cho chart và test (i). |
| 2 | **Hai phép so sánh có thể loại nhầm trường hợp đúng bằng ngưỡng.** Với nền `69/100`, `g=3, h=1`, p đúng bằng 0,70 nhưng mã tính ra `0.6999999999999998`. Với HP giữ `42/100` và toàn mẫu giữ `102/300`, chênh lệch đúng 8 điểm %, nhưng `0.42 >= 0.34 + 0.08` trả `false`. | Cao | `OB:125–129,148–149,267–272`; `PR:78–81,109` | Giữ tử và mẫu của nguồn nền đã chọn. So HP và chênh lệch 8 điểm % bằng nhân chéo số nguyên. Giữ p chưa làm tròn cho Brier và hiệu chuẩn. |
| 3 | **Newton có thể trả `null` dù độ dốc đúng bằng 1.** Đã tái hiện với hai nhóm tổng hợp `(p, số GIỮ, số THỦNG)` là `(0.99,1,1)` và `(990/991,10,1)`. Cả hai nhóm có đủ hai kết cục và nghiệm hữu hạn là `a = −ln(99), b = 1`. Bước Newton đầy đủ từ `(0,1)` làm phép khớp thất bại. | Trung bình | `OB:183–205,271`; `PR:108–111` | Khởi tạo `b=0`, `a=logit(trung bình y)`, chuẩn hóa `logit(p)` và giảm bước khi log-likelihood giảm. Kiểm tra phân tách hoàn toàn hoặc tựa hoàn toàn theo miền giá trị của hai lớp, thay vì suy ra từ độ lớn hệ số. |
| 4 | **Bootstrap bỏ các lượt không xác định rồi vẫn có thể cho (b) đạt.** Khi `r₀=0` hoặc `1`, một lượt rút có thể có Brier đối chứng bằng 0 dù Brier đối chứng toàn mẫu dương. `undefinedDraws` được đếm nhưng không tham gia phán quyết. | Cao | `OB:171–175,217–226,268–271`; `PR:105–111` | Nếu có lượt không xác định, giữ số lượt lỗi để báo cáo và cho (b) không đạt. Với đủ 2.000 lượt hợp lệ, khóa quy ước phân vị bằng test. `floor(f·n)` hiện lấy phần tử thứ **51 và 1.951**; prereg chưa chỉ định cách chọn hạng hay nội suy. |
| 5 | **Mất OB hợp lệ ở đúng biên khởi động.** Với 31 nến, OB xác nhận tại `t=30` đã tồn tại và có kết cục `CENSORED`, nhưng `buildObRecords` trả `[]`. OB chỉ xuất hiện khi thêm nến thứ 32. | Trung bình | `OB:33–43,75–86`; `PR:87,96` | Đổi điều kiện trả sớm thành `bars.length <= OBP_WARMUP`. Khóa bằng chuỗi tổng hợp có sự kiện xác nhận đúng nến 30. |
| 6 | **Nền rỗng làm báo sai cỡ mẫu (a).** Nếu có 300 OB ngoài mẫu đủ theo dõi và có nhãn nhưng không có nhãn trước C, cả 300 bị bỏ ở `pr.p == null`. Kết quả ghi `n=0, a=false`. Phán quyết chung KHÔNG ĐẠT vẫn đúng. | Trung bình | `OB:249–269`; `PR:77,97,104` | Đếm `n` và số GIỮ của tập đủ điều kiện trước khi tính p. Khi thiếu nền, giữ đúng cỡ mẫu và trả không xác định cho các chỉ số cần dự báo. |
| 7 | So ngày bằng chuỗi chỉ đúng khi mọi mã dùng cùng định dạng ngày phiên `YYYY-MM-DD` và nến tăng dần. `Bar.date` chỉ có kiểu `string`. Chẳng hạn `01/08/2025` có thể lọt vào nền trước `2025-07-01`. | Thấp | `math.ts:4`; `OB:88–91,112,254` | Kiểm tra định dạng và thứ tự ngày tại đầu vào chart/Gateway. Dùng ngày phiên để so giữa các mã, chỉ dùng chỉ số nến trong cùng chuỗi. |

## Test nên thêm

- **§3(i)–(ii).** Dùng hai mã có lịch phiên khác nhau. Với OB trước C, dựng lại nền từ dữ liệu cắt tại ngày xác nhận rồi so p với bản đầy đủ. Với OB xác nhận **đúng C**, đảo nhãn của một OB cùng mã phân định sau C và kiểm `r_cell`, `r₀`, p đều giữ nguyên. Thêm nhãn phân định đúng C để khóa dấu `<`. Test hiện tại đã so nền từ dữ liệu cắt, nhưng OB thử p ở `t=120`, sau khi nhãn ở `105` đã được biết. (`Test:95–111,128–139`)
- **§3(iii)–(iv).** Giữ test hiệu chuẩn nhiều mức p, seed cố định hiện có. Bổ sung ca Newton ở phát hiện 3 và ca tựa phân tách. Test hiện hữu đã so bản đóng gói Gateway với bản dựng lại từng byte; thêm một bộ nến tổng hợp đi qua hai điểm vào Gateway/chart để so `records`, p và phán quyết. (`Test:178–192`; `quantCoreBundle.test.ts:8–12`; `gateway.ts:20–22`)
- **Biên vùng và khởi động.** Tạo hai sự kiện cùng nến gốc, kiểm sự kiện đầu cung cấp `kind,D,V`. Cho thân đúng `0,1×ATR(t)` để kiểm giữ thân. Tạo OB tại `t=29` và `30`, kiểm cả danh sách OB lẫn đóng góp vào nền và `g/h`. Test helper hiện chủ động đếm các bản ghi `t<30`, dù đường chạy qua builder đã lọc chúng. (`PR:56–63`; `zones.ts:30–39`; `Test:92,142–146`)
- **Phán quyết.** Khóa hai ví dụ đúng ngưỡng ở phát hiện 2, `n=299/300`, `hpN=99/100`, nền rỗng và cận dưới đúng 0. Dùng hai mã có số OB khác nhau để kiểm việc rút lặp lấy nguyên cụm, cùng trường hợp chỉ một số lượt có mẫu số Brier bằng 0. Test bootstrap hiện chỉ kiểm tính lặp lại và thứ tự hai cận. (`Test:194–212`)

## Không thấy lỗi

- **Gán nhãn §2.** Hai cửa sổ đều bao gồm hai đầu mút. Gap được tính là tương tác, ATR cố định tại `k`, xét giá đóng cửa từ chính `k`. `CENSORED`, `NO_TOUCH` và `EXPIRED` được phân biệt đúng theo số nến thực có. (`OB:9–11,33–51`; `Test:17–63`)
- **Ghép sự kiện và lịch sử.** `computeStructure` phát tối đa một sự kiện cho mỗi `(index, dir)`, vùng giữ chỉ số và hướng của sự kiện sinh nó. Với đầu vào từ builder, OB `t<30` đã bị loại trước khi dựng nền và lịch sử. `g/h` lấy mọi ô của đúng mã với `resolvedIndex < t`. (`structure.ts:58–67,81–89`; `zones.ts:30–39`; `OB:82–91,142–145`)
- **Nền và tập chấm ngoài mẫu.** Với ngày phiên chuẩn, nền lấy nhãn phân định **trước C**. Các ngưỡng D/V, thứ tự ô đủ 50 → D×V đủ 50 → `r₀` → `NONE`, và tổng trọng số tiên nghiệm 20 đều đúng. Tập chấm yêu cầu xác nhận từ C, có nhãn và `t+159≤L`, kể cả OB phân định sớm. (`OB:9–20,57–58,90–91,111–129,148,249–257`)
- **Chấm điểm §5.** Hai Brier dùng cùng OB và cùng trọng số. Bootstrap mặc định rút nguyên mã có hoàn lại 2.000 lần, seed `20261205`, giữ nguyên p và `r₀`. Điều kiện skill và cận dưới đều là `>0`, khoảng slope đóng `[0,7; 1,3]`, và phán quyết chung yêu cầu cả bốn tiêu chí. Universe, nguồn nến SSI, ảnh chụp và số lần chạy thuộc bước Gateway/SM2. Rà soát này không chạy dữ liệu thị trường hay tính tỉ lệ thực. (`OB:18–20,168–175,209–226,268–276`; `PR:92–111`)