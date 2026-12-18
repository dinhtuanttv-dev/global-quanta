# T-044 — Vì sao chỉ phân tích 264 mã, và cách mở rộng

Ngày 18/12/2026. Chỉ đọc: không đổi mã, không đổi biến môi trường.
Nguồn:
- tác nhân Claude độc lập;
- GPT ([T-044-gpt.md](T-044-gpt.md));
- Claude đo trên production Gateway và trên VNDirect `stock_prices` (dữ liệu công khai, 20 phiên từ 20/11 đến 17/12).

## 1. Kết luận: 264 là đúng, và đúng theo thiết kế

| Bước | Số mã | Nơi quyết định |
|---|---|---|
| Mã cổ phiếu có dòng giá trong 20 phiên (HOSE 412, HNX 299, UPCOM 808) | 1.519 | SSI `DailyStockPrice`, cả 3 sàn (`scanner/marketDaily.js:43-77`) |
| Mã có giao dịch | 1.345 | |
| Mã có GTGD bình quân 20 phiên ≥ **1 tỷ** (bản dựng 13/12, cửa sổ 13/11–11/12) | 266 | `scanner/universe.js:16-20,49` |
| Cộng mã ghim chưa đạt ngưỡng (DHG, 0,89 tỷ) | **267** = `scanner:universe` | `universe.js:53-56`, `scannerJobs.js:266` |
| Bỏ mã có dưới 50 nến (HGI 28, DVV 32, AMY 18 — mới niêm yết) | **264** = Siêu Quét | `scanner/scanEngine.js:145` |

**Thứ đang chặn là ngưỡng 1 tỷ, không phải trần 300.**
- Vòng chọn dừng khi gặp mã đầu tiên dưới 1 tỷ, trước khi đủ 300 mã.
- Nếu chỉ nâng `SCANNER_UNIVERSE_SIZE` lên 500 hay 600, số mã vẫn là 267 (GPT đã thử với dữ liệu giả).
- Ngưỡng 260 phiên chỉ là độ dài lịch sử được tải. Một số bộ lọc như SEPA, Pring và MTF tự yêu cầu 260 nến, còn Siêu Quét chỉ cần 50.

**Vì sao chọn 1 tỷ:** tập này chiếm hầu hết thanh khoản thật của thị trường.

| GTGD bình quân 20 phiên | Số mã | HOSE / HNX / UPCOM | Phần GTGD toàn thị trường |
|---|---|---|---|
| ≥ 5 tỷ | 158 | 130 / 16 / 12 | |
| **≥ 1 tỷ** | **256** | 184 / 34 / 38 | **98,9 %** |
| ≥ 0,5 tỷ | 317 | 210 / 49 / 58 | |
| ≥ 0,3 tỷ | 363 | 232 / 63 / 68 | |
| ≥ 0,2 tỷ | 423 | 260 / 78 / 85 | |
| ≥ 0,1 tỷ | 503 | 293 / 100 / 110 | |
| > 0 | 1.345 | 410 / 282 / 653 | 100 % (9,28 nghìn tỷ/ngày) |

Ghi chú về bảng:
- Bảng lấy từ VNDirect, cửa sổ 20/11–17/12, công thức như `rankByLiquidity` (chia 20, phiên không giao dịch tính 0).
- Production ra 266 thay vì 256 vì dùng SSI và cửa sổ sớm hơn một tuần. Hai số cùng bậc độ lớn.

Hơn 1.000 mã còn lại cộng lại chỉ khoảng 1,1 % GTGD. Ở mức 0,3 tỷ một phiên:
- lệnh 100 triệu đồng đã bằng một phần ba khối lượng cả ngày;
- tín hiệu kỹ thuật dễ là nhiễu do vài lệnh nhỏ;
- trượt giá có thể lớn hơn lợi thế kỳ vọng.

Tập 264 mã là lựa chọn có chủ đích về khả năng giao dịch, không phải lỗi thiếu dữ liệu.

## 2. Vấn đề thật đã tìm thấy (đã kiểm từng `File:dòng`)

| # | Vấn đề | Mức | File:dòng | Ai thấy |
|---|---|---|---|---|
| A1 | **Chuyển sàn HNX→HOSE ngày 28/12:** biên độ trần/sàn có thể theo sàn cũ (xem dưới bảng) | **Cao, hạn 28/12** | `scannerJobs.js:410`; `cong0/cong0Service.js:125,176`; `cycle3d/cycle3dService.js:103`; `routes/market.js:336`; `strategies/intraday/engine.js:40`; `exchangeOf.js:4-10` | Tác nhân, GPT; Claude bổ sung trường hợp phiên 28/12 |
| A2 | Hai tập mã khác nhau: Siêu Quét và hầu hết tính năng dùng `scanner:universe` (267); `/api/market/universe`, `syncEod`, leadership, Event Radar dùng VN30∪VN100 (100) | Trung bình | `marketDataService.js:459-494`; `jobs.js:60-61`; `routes/market.js:198,248` | Tác nhân, GPT |
| A3 | Mã dưới 50 nến vẫn chiếm chỗ trong tập (267 → 264) mà giao diện không nói vì sao | Thấp | `universe.js:45-56`; `scanEngine.js:145` | Cả hai |
| A4 | Giao diện ghi "~300 mã", thực tế 267 | Thấp | `src/lib/cotuc/universe-stocks.ts:1`; `timing-signals.schema.ts:11` | Tác nhân |
| A5 | Trường `cutoff` của job lấy GTGD mã hạng 300 dù mã đó không đạt ngưỡng, nên dễ hiểu nhầm | Thấp | `scannerJobs.js:283` | GPT |
| A6 | Không lưu lịch sử thành phần tập mã, nên backtest dùng tập hiện tại và có thiên lệch sống sót | Trung bình (nghiên cứu) | `scannerJobs.js:265-278` | GPT |
| A7 | Thanh khoản chia 20 kể cả phiên không giao dịch, nên mã mới niêm yết hoặc mã tạm ngừng bị đánh thấp | Thấp | `universe.js:25,38` | Cả hai |

Chi tiết A1:
- Tập mã chỉ dựng lại Chủ nhật 20:00. Bản 27/12 vẫn ghi HNX cho 35 mã, vì phiên cuối của các mã này là 23/12 (24–25/12 tạm ngừng).
- Cổng 0, Cycle3D, SEPA trong phiên và engine trong phiên đọc sàn từ tập này, nên dùng biên độ HNX ±10 % thay cho HOSE ±7 % từ 28/12 đến 03/01/2027.
- `currentExchangeMap`, nơi Elite đã sửa, cũng lấy sàn theo phiên `market_daily` mới nhất. Vậy suốt phiên 28/12, trước job 15:05, nó vẫn trả HNX.

**Bác bỏ hoặc hạ mức:**
- GPT xếp "cổ phiếu cảnh báo/kiểm soát chưa bị lọc" ở mức Cao. Hạ xuống Thấp: ngưỡng 1 tỷ đã loại phần lớn các mã này, và đó là việc khi mở rộng, không phải lỗi hiện tại.
- Ước tính RAM 240–480 MB cho 1.600 mã (của tác nhân) chỉ là ước tính từ mã nguồn, chưa đo. Ghi đúng là ước tính.

## 3. Nếu mở rộng thì cái gì sẽ đổi (bản đồ phụ thuộc)

Hơn 25 nơi đọc `scanner:universe`. Danh sách đủ ở báo cáo tác nhân, tóm tắt trong TASKS T-044. Các nơi đổi **nghĩa** nếu tập lớn lên:
- **Điểm tương đối:** RS rating, phân vị FA, phân vị thanh khoản và breadth (`scanEngine.js:79,107-111,187`). Thêm 100 mã kém thanh khoản thì điểm của chính 264 mã cũ đổi theo, dù dữ liệu của chúng không đổi.
- **Sổ tiến và prereg đã khoá trên "≥ 1 tỷ":** LS-r1, TO, KQ, WS-r2, MTF-momentum, cùng sổ Elite (`elite/decisionService.js:190-196`). Đổi tập giữa chừng làm hỏng tính so sánh.
- **Trần kỹ thuật:**
  - frontend từ chối cả lô nếu trên 600 tín hiệu (`timing-signals.schema.ts:12`);
  - SSE tối đa 500 mã;
  - BCTC 400 mã mỗi lượt, tải lại sau 7 ngày (`scannerJobs.js:288-299`);
  - backfill bộ lọc 60 mã mỗi đêm (`strategyJobs.js:86`);
  - `runScan` chạy đồng bộ, không nhường vòng lặp sự kiện (`scanEngine.js:107-117`). Đây là đúng loại lỗi đã làm bảng giá chậm ở T-042.

**Không tốn thêm:** dữ liệu ngày đã có đủ 3 sàn trong kho (`md/<date>`). Mở rộng không thêm request SSI cho dữ liệu ngày.

## 4. Các giả định để tăng số mã

| | Giả định | Số mã (đo 17/12) | Đánh giá |
|---|---|---|---|
| H1 | Nâng trần 300 lên 500/600, giữ ngưỡng 1 tỷ | 267 (không đổi) | **Bác:** không có tác dụng |
| H2 | Hạ ngưỡng chung xuống 0,5 tỷ | ~317 + ghim | Đổi điểm và sổ của tập cũ, phạm luật "không đổi công thức bộ lọc có sẵn" |
| H3 | Hạ ngưỡng chung xuống 0,3 tỷ | ~363 + ghim | Như H2, rủi ro thanh khoản cao hơn |
| **H4** | **Hai bậc: Lõi ≥ 1 tỷ giữ nguyên + bậc Mở rộng 0,3–1 tỷ (≥ 18/20 phiên có giao dịch, ≥ 50 nến), sau công tắc** | 264 lõi + ~100 mở rộng | **Đề xuất** |
| H5 | Chế độ mã mới niêm yết (< 50 nến): chỉ hiện giá, thanh khoản, nhãn "mới niêm yết" | +3 hiện nay | Đề xuất, đi cùng H4 |
| H6 | Toàn bộ HOSE (412 mã) | 412 | Hoãn: thêm ~180 mã ít giao dịch, lợi ích thấp |

Về H4: trong 107 mã ở dải 0,3–1 tỷ, có 101 mã giao dịch ≥ 18/20 phiên (trung vị 19). Đây là nhóm thanh khoản trung bình thật, không phải mã "chết".

## 5. Phương án đề xuất và cách chứng minh trước khi bật

**Nguyên tắc** (theo CLAUDE.md):
- không đổi công thức có sẵn;
- tính năng mới có công tắc, và khi công tắc ở mặc định thì hành vi y như `main`;
- không chỉnh tham số bằng dữ liệu từ 2025 trở đi.

| Pha | Nội dung | Chứng minh (tiêu chí đạt) |
|---|---|---|
| **U0 (làm trước 28/12)** | Sửa A1: sàn hiện tại theo lịch `EXCHANGE_TRANSITIONS` (từ `effective`, mã HNX trong danh sách chuyển tính là HOSE). Dùng chung cho Cổng 0, Cycle3D, SEPA trong phiên, engine trong phiên và Elite. Thêm dựng lại tập mã sau phiên 28/12. | Test: ngày 28/12 với phiên cuối 23/12 HNX phải ra HOSE (lỗi trên mã cũ). Production 28/12: biên độ của 35 mã = ±7 %. |
| U1 | Sửa hiển thị: số mã thật, lý do bỏ mã (A3–A5). Lưu ảnh chụp thành phần tập mã mỗi lần dựng (A6). | Giao diện hiện "264 / 267, 3 mã mới niêm yết"; kho có `scanner:universe:history`. |
| U2 | `FEATURE_UNIVERSE_TIERS` (mặc định tắt): bậc Mở rộng tính riêng. Lõi giữ nguyên mọi phân vị, sổ và prereg. Mã mở rộng được chấm điểm theo bối cảnh của lõi, như `customScan.js` đang làm với danh mục tự chọn. | Cờ tắt: kết quả quét giống `main` từng byte trên cùng dữ liệu. Cờ bật: 264 mã lõi có điểm không đổi; thêm ~100 mã gắn nhãn "Mở rộng". |
| U3 | Prereg **UX-r1** trên bộ phát triển (2020–2024, không dùng dữ liệu 2025+): tín hiệu Siêu Quét ở dải 0,3–1 tỷ so với lõi. Vào lệnh mở cửa T+1, giữ 5/10/20 phiên, phí khứ hồi 0,6 % / 1,0 % / 1,5 %, tập mã point-in-time tại từng ngày. | Bậc Mở rộng chỉ được **xếp hạng chung** nếu đạt: vượt trội sau phí 1,0 % dương, cận dưới KTC 95 % (bootstrap theo cụm ngày) > 0. Không đạt thì giữ nhãn "Mô tả, chưa kiểm định", chỉ hiển thị. |
| U4 | Tải và an toàn: đưa `runScan` vào worker hoặc chia lô (như L1b/T-042); nâng trần 600 ở frontend; BCTC cho bậc Mở rộng tải lại sau 30 ngày. | Đo `/health.eventLoop` trong phiên: không nghẽn > 200 ms do quét; heap tăng < 60 MB; job BCTC xoay đủ vòng trong 7 ngày cho lõi. |

**Vì sao đây là phương án đúng:**
1. Phủ được hơn 99 % GTGD là đủ, vì phần còn lại không giao dịch được ở quy mô có ý nghĩa.
2. Không làm hỏng các sổ tiến đang chạy, cũng không hỏng tính so sánh của điểm cũ.
3. Mọi mở rộng đều có công tắc, nên tắt là về y như hiện tại.
4. Bậc Mở rộng phải qua kiểm định ngoài mẫu mới được trộn vào xếp hạng.

**Chưa làm:** chưa chạy UX-r1, chưa đo heap thật với 370 mã. Các con số chi phí ở mục 3 là ước tính từ mã nguồn.

## Kết quả triển khai (18/12/2026)

| Pha | PR | Kết quả |
|---|---|---|
| U0 chuyển sàn HNX→HOSE | #619 + bản sửa T-045 | `EXCHANGE_TRANSITIONS` (hiệu lực 28/12), job `applyExchangeTransitions` 06:00 + khi khởi động; Cổng 0 / Cycle3D dùng biên độ theo sàn của từng nến |
| U1/U2 bậc Mở rộng | #620 | `FEATURE_UNIVERSE_TIERS=1`: GTGD TB20 ≥ 0,3 tỷ, ≥ 18/20 phiên có giao dịch, tối đa 200 mã, chấm bằng cùng bộ chấm và cùng bối cảnh của bậc lõi |
| U3 UX-r1 | tài liệu `UX-r1-prereg.md`, `UX-r1-result.json` | **ĐẠT**. 227 ngày (06/2020–12/2024, chưa đụng giai đoạn khoá). IC h=20: lõi 0,0158, Mở rộng 0,0349, chênh +0,019 [−0,013; 0,051], tức bậc Mở rộng không kém bậc lõi. Nhóm top 1/5 sau phí 1% không có lợi thế (−0,37%) |
| U4 chi phí | đo trên production | 91 mã Mở rộng được chấm (VUG bị bỏ vì có 29 nến < 50); extendScan 26 s, độ trễ vòng sự kiện tối đa 38 ms; BCTC của mã Mở rộng làm mới 30 ngày một lần; giá trực tiếp chỉ mở cho các dòng đang hiện |

Bảng giao dịch và Siêu Quét trên dinhtuan-ck hiện **355 mã**, trước đây 264.

Kiểm tra trong phiên 28/12/2026: sàn của các mã trong tập phân tích, KV `exchange:moved`, và nhánh nạp thêm sàn đích khi thiếu dữ liệu.

**Lưu ý có sẵn:** nến Cổng 0 lấy từ screenerSeries không có `refPrice`/`closeNominal`, nên cờ trần/sàn của Cổng 0 trên production luôn ở trạng thái "không biết". Bản sửa U0 không đổi hành vi này.
