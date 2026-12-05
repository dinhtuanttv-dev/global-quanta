<!-- T-012 · GPT (Codex CLI) · 05/12/2026 · Claude kiểm lại ở cuối tệp -->

## A. Lỗi đã xác minh

Đã chạy `node --test backend/test/sepaIntraday.test.js` tại `global-quanta` và cả 5 test đều đạt. Các ca dưới đây dùng dữ liệu giả lập trên hàm hiện tại hoặc lần theo đường gọi Gateway → React. Chúng xác minh hành vi của mã nguồn, chưa đo tần suất lỗi trên thị trường thật. Đường dẫn trong bảng tính từ `global-quanta/`.

| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| **KL đầu phiên có thể báo đạt giả.** Lúc 09:15, giá vừa vượt pivot, TB50 là 1 triệu cp và ATO khớp 100.000 cp. Hàm trả `BREAKOUT`, `1,70×`, `reliable=true`. Phiên giả lập có thể kết thúc với đúng 1 triệu cp, tức chỉ `1,00×`. Trước đợt khớp ATC lớn cũng có thể báo yếu quá sớm. | Cao | `backend/src/market/strategies/sepa/indicators.js:233`, `sepa/intraday.js:38,49` | So KL lũy kế với tỷ trọng KL lịch sử tại **cùng pha**. Tách nhãn “đạt theo dự phóng”, “KL đã khớp đủ ngưỡng” và “đạt cuối phiên”. |
| **Dùng đồng hồ HOSE cho cả ba sàn.** Mã HNX lúc 09:10 nhận `ATO` dù đang khớp liên tục. Mã UPCoM lúc 14:50 nhận `PT`, dừng ở 255 phút và giao diện chuyển sang nhịp 10 phút dù sàn còn khớp liên tục tới 15:00. HNX có PLO sau ATC. | Cao | `backend/src/market/calendar.js:70`, `backend/src/market/strategies/sepaIntraday.js:24`, `src/hooks/useSepaIntraday.ts:20,33` | Xác định pha theo sàn của từng mã. Tách KL đấu giá, liên tục, PLO và thỏa thuận theo khả năng phân loại của nguồn. [Giờ HOSE](https://staticfile.hsx.vn/Uploads/UploadDocuments/2372209/2.Trading%20hours.pdf) · [HNX và UPCoM](https://upcom.hnx.vn/vi-vn/hoi-dap.html) · [PLO tại HNX](https://www.ssi.com.vn/khach-hang-ca-nhan/quy-dinh-giao-dich-tai-hnx) |
| **Không xét khả năng khớp ở trần.** Pivot 50.000, giá khớp bằng trần 50.500, sổ lệnh không còn dư bán, KL đủ. Hàm vẫn trả `BREAKOUT` và đủ điều kiện gửi chuông. | Cao | `backend/src/market/normalizer.js:184,195`, `backend/src/market/strategies/sepaIntraday.js:37`, `src/components/MainTabs/TaVnIndex/SepaIntradayStrip.tsx:33` | Giữ sự kiện giá, gắn cờ riêng “chạm trần”, “trống bên bán” hoặc “chưa rõ dư bán” theo độ mới và độ đầy đủ của sổ lệnh. Chạm trần tự nó chưa chứng minh không thể mua. Xử lý đối xứng ở sàn giá. |
| **Pivot sai mặt bằng vào ngày GDKHQ.** Snapshot T−1 có pivot 50.000. Ngày chia tách 2:1, giá 25.500 đã vượt pivot quy đổi 25.000 nhưng hàm trả `BELOW`. Bộ điều chỉnh bỏ sự kiện nằm sau cây nến cuối, còn route dùng thẳng pivot đã lưu. | Cao | `backend/src/market/adjusted/corporateActions.js:43–46`, `backend/src/market/strategies/sepaIntraday.js:37` | Lưu ngày và cơ sở giá của snapshot. Áp sự kiện có hiệu lực đến hôm nay đúng một lần cho toàn bộ mức giá. Quy đổi đơn vị KL riêng khi số cổ phần thay đổi. Thiếu hệ số đáng tin thì tạm ngừng đánh giá mã. |
| **Quote cũ vẫn tạo trạng thái hôm nay.** Giá hôm qua 50.500, pivot 50.000 sinh `BREAKOUT_LOW_VOL`, `projRatio=null` và `since` hôm nay. UI hiện dòng này, dù chuông bị chặn bởi `reliable=false`. Nghiêm trọng hơn, lúc 10:00 dùng quote 09:15 cùng ngày, KL 400.000, TB50 một triệu lại ra `1,70×`, `reliable=true`. | Cao | `backend/src/market/strategies/sepaIntraday.js:27,31–43`, `src/components/MainTabs/TaVnIndex/SepaIntradayStrip.tsx:33,51` | Kiểm tra ngày VN, giờ khớp, tuổi quote và nguồn trước khi phân loại. Quote thiếu giờ hoặc quá cũ trả `STALE` với thời điểm cuối. Tính dự phóng theo giờ của quote. |
| **Scan quá hạn vẫn được dùng.** Giữ nguyên KV từ tuần trước, cấp quote mới vượt pivot cũ. Route vẫn xử lý và chỉ chép `scanDataAsOf` ra kết quả. Sau lượt quét cuối ngày, mở lại tab cũng có thể đem setup vừa tạo so với giá đóng cửa cùng ngày. | Cao | `backend/src/routes/market.js:291–297`, `backend/src/market/strategies/sepaIntraday.js:55–56` | Khóa snapshot hợp lệ trước phiên và ngày hiệu lực. Hiển thị lại bản ghi của phiên khi xem ngoài giờ. |
| **`firstSeen` mất khi restart và phụ thuộc lần đọc.** Gateway thấy phá vỡ 09:15, khởi động lại, lần GET tiếp theo lúc 09:30 trả “từ 09:30”. Chuyển từ KL yếu sang đủ KL cũng tạo khóa thời gian riêng. | Trung bình | `backend/src/routes/market.js:287–297`, `backend/src/market/strategies/sepaIntraday.js:40–43` | Lưu bền thời điểm quan sát vượt giá và thời điểm lần đầu đạt KL. Dùng khóa duy nhất để retry hoặc hai tiến trình không sinh sự kiện trùng. |
| **201 mã làm hỏng cả lượt.** Route chuyển toàn bộ ứng viên vào một lần gọi. Với 201 mã khác nhau, `getQuotes` ném `ValidationError` trước khi đọc quote đầu tiên. | Cao | `backend/src/routes/market.js:293–294`, `backend/src/market/marketDataService.js:309–311` | Gộp mã trùng giữa các bộ lọc, chia lô ≤200, giới hạn đồng thời và trả rõ mã/lô thiếu. |
| **Đóng tab có thể mất cả sự kiện.** Bật chuông, đóng panel lúc 10:00, mã vượt lúc 10:02 và tụt lại lúc 10:05. Mở lại lúc 10:10 không có lịch sử để báo. Ngay khi mở tab, hai lần lấy mẫu cách 60 giây cũng có thể bỏ qua một lần vượt ngắn. | Trung bình | `src/hooks/useSepaIntraday.ts:29–35`, `src/components/MainTabs/TaVnIndex/SepaIntradayStrip.tsx:24–37`, `backend/src/routes/market.js:288–297` | Gateway quan sát độc lập và ghi sổ. UI đọc bù từ lần xem cuối. Muốn nhận chuông khi đóng trình duyệt cần Web Push có đăng ký riêng. |

## B. Engine chung và trigger cho bảy bộ lọc

**Đơn vị xử lý là một điều kiện trên một mã.** Sau quét cuối phiên, mỗi bộ lọc xuất bản ghi gọn gồm mã, sàn, bộ lọc, ID setup, khung nến, ngày dữ liệu, phiên hiệu lực, hướng, mức/vùng, cơ sở giá, quy tắc KL và phiên bản. Engine hỗ trợ `CROSS_UP`, `CROSS_DOWN`, `ENTER_ZONE`. Một lần vượt cần hai quan sát hợp lệ ở hai phía. Nếu mở cửa nhảy qua mức, ghi “gap qua mức”. Nếu lần quan sát đầu tiên đã ở trên mức và thiếu dữ liệu trước đó, ghi “đã ở trên mức, chưa rõ lúc vượt”. Với vùng giá, nhảy qua cả vùng chỉ chứng minh có gap.

| Bộ lọc | Trigger giá | Quy tắc KL và ý nghĩa |
|---|---|---|
| Pattern Scanner | Với từng `FORMING` trong `patterns[]`, dùng biên trên cho `bull`, biên dưới cho `bear`. Tách “chạm biên” với “đạt độ xuyên” của Pring, bằng `max(1% × mức, 0,5 × ATR)` theo khung. `BREAKOUT` đã có chỉ theo dõi retest riêng. | Tăng có tiêu chí bổ trợ ≥1,5× TB25 thanh, giảm không bắt buộc KL. Với khung tuần dùng KL tuần lũy kế và TB25 tuần. Chỉ xác nhận đóng nến theo đúng khung. |
| Hợp lưu v2 | `ENTER_ZONE` khi giá khớp từ ngoài vào `[zone.low, zone.high]`. Hiện `side=buy/sell`, tâm `zone.price` và các mức thành phần `levels[]`. `plan` cung cấp bối cảnh nếu có. | Giữ quy tắc Hợp lưu. Chạm vùng tự nó không có ngưỡng KL cứng. |
| Golden SEPA | Dùng cùng sự kiện SEPA, gắn các xác nhận Golden đã biết trước phiên và áp bộ lọc số xác nhận của panel. | Cùng 1,4× TB50 và vùng +5%. Một lần vượt có thể xuất hiện ở hai góc nhìn nhưng chỉ gửi một chuông. |
| CAN SLIM cốc tay cầm | `SETUP` có tay cầm hợp lệ, giá trước ≤ `pattern.cup.pivot`, giá mới > pivot và ≤ pivot × 1,05. `FORMING` chỉ có pivot dự kiến. Hiện riêng tier `oneil` và `extended`. | ≥1,5× TB50 phiên hoàn tất. Vượt với KL yếu, thiếu KL hoặc quá +5% có nhãn riêng. |
| Base Breakout | Từ `SETUP`, vượt `metrics.basePivot`. Thủng `baseLow` là sự kiện mất nền. `BREAKOUT` có sẵn chỉ theo dõi diễn biến sau phá vỡ. | Hiện tỷ lệ so TB20. Trong v2, 2,5× cho đủ điểm thành phần KL, không phải điều kiện bắt buộc của breakout. Các điều kiện cuối ngày vẫn do scanner đánh giá. |
| SEPA | Giữ đúng ba danh sách hiện hành và các trạng thái `FORMING`, `NEAR_PIVOT`, `SQUAT`. Vượt pivot trong vùng đến +5%. | ≥1,4× `vol50`. Đánh dấu riêng lần vượt lại sau `SQUAT`. |
| AI Chart Vision | Chỉ theo mã đang chọn hoặc đã đăng ký. Từ snapshot có sẵn, vượt cạnh trên kháng cự hoặc thủng cạnh dưới hỗ trợ của khung tham chiếu. Xuất mức số từ backend, tránh phân tích chuỗi mô tả. | Không thêm điều kiện KL. Hiện “đang vượt trong phiên” đến khi nến tham chiếu đóng. Không gọi lại AI theo nhịp quote. |

**Mức của đường nghiêng hôm nay.** `patternScan.js:45–58` chỉ lưu `levelNow` đã làm tròn tại phiên quét. Cần xuất hai neo đã xác nhận của đúng đường biên hoặc hệ số từ `pring/core.js:69–71`. Với neo `(i₁,p₁)`, `(i₂,p₂)`, tính `L(i) = p₂ + (p₂−p₁) × (i−i₂)/(i₂−i₁)` trên cùng cơ sở giá. Ví dụ biên giảm từ 52.000 ở thanh 10 xuống 50.000 ở thanh 20 thì thanh 21 dùng **49.800**. `i` là chỉ số thanh giao dịch của mã. Sang phiên ngày kế tiếp tăng một thanh ngày, còn trong cùng tuần giữ nguyên chỉ số thanh tuần. Khóa neo trước phiên, kiểm tra hạn mô hình và chỉ làm tròn khi hiển thị.

**KL theo pha.** Từ dữ liệu khớp sẵn có của các phiên hoàn tất trước T, tính `F(pha, phút)` là trung vị tỷ phần KL lũy kế trên KL cuối phiên. Khi đủ mẫu, tỷ lệ dự phóng bằng `KL_lũy_kế / (F × TB_N)`. Dùng cùng loại KL ở tử và mẫu, tách trước/sau lần khớp ATO, ATC. Nếu lịch sử của mã thưa, dùng nhóm cùng sàn và thanh khoản có ghi nguồn. Thiếu cả mẫu nhóm thì vẫn báo vượt giá và KL thực có. Nếu KL thực đã đủ `k × TB_N`, ghi rõ ngưỡng đã đạt mà không cần ngoại suy.

**Gateway và React.** Một tác vụ trong giờ giao dịch tái dùng stream và cache của `getQuotes`, phân phối mỗi quote cho mọi trigger của mã. Ghi lần chuyển trạng thái vào kho bền hiện có. `GET /api/market/strategies/intraday` đọc snapshot chung và sự kiện sau `cursor`, hỗ trợ lọc theo bộ lọc/mã. Giữ route SEPA cũ như lớp tương thích. Một hook ở cấp tab “2. Bộ Lọc” cấp dữ liệu cho dải cảnh báo chung, hiển thị giờ khớp, mức hôm nay, KL thực/dự phóng, cờ chất lượng và bộ lọc nguồn.

## C. Lộ trình chia PR

1. **PR1 — Sửa SEPA và khóa ca hồi quy.** Bao phủ 09:15, HNX/UPCoM 14:50, quote cũ, GDKHQ, trần trống bán, scan sai phiên và 201 mã. Xác minh kết quả vẫn trả được khi một lô lỗi.
2. **PR2 — Engine và sổ sự kiện.** Chốt hợp đồng trigger, snapshot trước phiên, xử lý quote theo sàn, lưu bền, khóa chống trùng và endpoint gộp. Kiểm tra restart giữa phiên, đọc bù theo `cursor` và sai số dự phóng theo pha.
3. **PR3 — Tích hợp bảy bộ lọc và UI.** Đối chiếu từng adapter với scanner cuối ngày. Kiểm tra đường nghiêng ngày/tuần, pivot dự kiến của cốc, hai hướng Hợp lưu, một chuông cho Golden/SEPA và phạm vi một mã của Chart Vision.
4. **PR4 — Đăng ký trước, chạy sổ tiến.** Trước ngày bắt đầu, chốt phiên bản, tập ứng viên, mẫu đối chứng cùng bộ lọc/sàn/thanh khoản, kỳ hạn và cách xử lý thiếu dữ liệu. Ghi nối tiếp mọi ứng viên, lần quan sát, lần báo, khoảng mất nguồn và mã không báo. Đo tỷ lệ còn vượt mức khi đóng nến, sai số dự phóng KL so với KL cuối phiên, độ trễ và biến động theo hướng trigger sau 1/5/20 phiên so với đối chứng. Khi mô phỏng khớp, chỉ dùng giá khả thi **sau** cảnh báo và giữ riêng trường hợp không khớp. Công bố cỡ mẫu, khoảng bất định, kết quả theo bộ lọc và phiên bản. Mỗi lần đổi quy tắc bắt đầu một kỳ đo mới.

## D. Rủi ro

- **Heap Railway khoảng 690 MB.** Chỉ giữ trigger gọn, quote mới nhất và bảng tỷ phần KL theo pha. Đọc snapshot từng bộ lọc, giới hạn cache và số lô đang chạy. SSI REST có thể gọi từng mã bên trong một lô (`ssiFcV2Provider.js:191`), nên cần đo cả heap đỉnh, độ trễ vòng quét và độ phủ khi tải cao.
- **Giới hạn quan sát.** Quote lấy mẫu không cho biết mọi giao dịch giữa hai lần đọc. Sổ phải lưu cả `quoteTime`, giờ Gateway nhận và khoảng mất dữ liệu. Dữ liệu chỉ có ngày, giá dự kiến đấu giá hoặc sổ lệnh thiếu bên mua/bán cần mang nhãn riêng.
- **Giới hạn diễn giải.** Bảy bộ lọc chia sẻ mã, dữ liệu và mức giá nên nhiều nhãn có thể mô tả cùng một sự kiện. Mọi cảnh báo trong phiên mang nhãn **mô tả, chưa đạt kiểm định ngoài mẫu**. Đếm hiệu quả theo sự kiện gốc và chỉ gắn kết quả cuối phiên khi dữ liệu đó thực sự có.
---

## Claude kiểm lại (05/12/2026)

Đối chiếu mã tại `origin/main` eb6f0f87:

| # | Phát hiện | Kết luận | Bằng chứng |
|---|---|---|---|
| A1 | Ngoại suy KL tuyến tính | **Chấp nhận (Cao)** | `sepa/indicators.js:233` `volumeSoFar × 255 / phút`; ATO khớp dồn nên lúc 09:15 hệ số ×17 |
| A2 | Đồng hồ HOSE cho mọi sàn | **Chấp nhận (Cao)** | `calendar.js:70-78` chỉ có một bảng phiên; UPCoM khớp liên tục tới 15:00, không có ATO/ATC |
| A3 | Không xét trần | **Chấp nhận (Cao)**, chỉ gắn cờ, không chặn | Quote có `ceiling`/`ask` (`normalizer.js:184,195`) nhưng `intradayBreakout` không đọc |
| A4 | Ngày GDKHQ | **Chấp nhận (Cao)** | `corporateActions.js:45` bỏ sự kiện `i >= n` (`OUT_OF_RANGE`) → pivot T−1 chưa quy đổi |
| A5 | Quote cũ / số phút theo giờ hiện tại | **Chấp nhận (Cao)** | `sepaIntraday.js:26-37`: `minutes` lấy từ `now`, không từ `q.time` |
| A6 | Snapshot quét quá hạn | **Chấp nhận (Trung bình)**: hạ mức vì job quét chạy mỗi ngày; vẫn cần chặn khi job lỗi | `routes/market.js:291` không kiểm `dataAsOf` |
| A7 | `firstSeen` trong RAM | **Chấp nhận (Trung bình)** | `routes/market.js:287` `new Map()`; mỗi lần `railway up` đều mất |
| A8 | > 200 mã ném lỗi | **Chấp nhận (Cao khi gộp 7 bộ lọc)** | `marketDataService.js:311`; SEPA một mình chưa chạm ngưỡng, nhưng hợp các bộ lọc thì vượt |
| A9 | Đóng tab mất sự kiện | **Chấp nhận (Trung bình)** | Chuông chạy trong trình duyệt (`SepaIntradayStrip.tsx:24-37`) |
| B | Kiến trúc trigger chung + sổ sự kiện + endpoint gộp | **Chấp nhận**, xem phương án ở `docs/intraday-alerts/00_RA_SOAT_VA_PHUONG_AN.md` | Pring: `breakoutVolRatio 1,5`, `volAvg 25` (`pring/config.js:21`), khớp bảng GPT |
| B-đường nghiêng | Xuất 2 neo, tính mức cho thanh hôm nay | **Chấp nhận** | `summarizePattern` chỉ có `levelNow` đã làm tròn tại phiên quét (`patternScan.js:52`) |
| C4 | Đo bằng sổ tiến + đăng ký trước | **Chấp nhận** | Theo quy tắc dự án: mọi cảnh báo trong phiên là MÔ TẢ cho tới khi có prereg ĐẠT |

Không có phát hiện nào bị bác bỏ. Ghi chú: các liên kết web GPT dẫn là ngoài repo, Claude chưa mở; giờ phiên HNX/UPCoM cần đối chiếu lại quy chế hiện hành trước khi code.
