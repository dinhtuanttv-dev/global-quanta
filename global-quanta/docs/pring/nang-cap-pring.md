# Nâng cấp Pring: vì sao chưa hoạt động, 3 giải pháp và phản biện chéo (T-046)

18/12/2026 · engine `backend/src/market/strategies/pring/` trên main `09af5403` · chỉ đọc mã và chạy phân tích cục bộ, chưa sửa mã đang chạy, chưa commit.

## Kết luận ngắn

- **Pring hiện không có lợi thế khi dùng làm tín hiệu mua.**
  - 2.211 tín hiệu mua 2022–2024 cho lợi suất vượt trội T+20 trước phí **+0,06%** (KTC 95% −0,38 đến +0,52). Sau phí 0,6% là **−0,54%** (−0,98 đến −0,08).
  - Danh mục theo lịch −0,76%/tháng, t Newey–West −4,05.
  - Mô phỏng theo luật VN cho PF 0,86.
- **Luật VN không phải nguyên nhân.** Trần/sàn, T+2/T+3, lô 100, sai sàn và mẫu nhỏ đều đã kiểm và không giải thích được mức lỗ. Cũng không phải do khớp quá mức: tham số chưa từng được dò.
  - Cận trên của lợi suất trước phí (0,52%) vẫn thấp hơn chi phí (0,6%). Vậy dù có lợi thế, lợi thế đó nhỏ hơn phí.
- **Lợi suất phụ thuộc mạnh vào năm:** PF 0,42 năm 2022; 2,09 năm 2023; 0,75 năm 2024. Lọc theo VN-Index trên/dưới MA200 không tách được chênh lệch này.
- **Tìm thấy một lỗi đo trong P3.** Giả dược R1 lấy cả những ngày *trước* phá vỡ ([validate.js:167](../../backend/src/market/strategies/pring/validate.js)). Vì vậy kết luận "p = 1, tín hiệu tệ hơn ngẫu nhiên" của P3 bị phóng đại.
  - Tính lại không nhìn trước: mua sau xác nhận −0,35% và mua muộn 21–40 phiên −0,59%. Hai số gần như bằng nhau, nghĩa là tín hiệu không mang thông tin T+20, chứ không phải xấu hơn ngẫu nhiên.
- **Khuyến nghị: làm tiếp có giới hạn, rồi dừng nếu trượt.**
  1. Làm PR-0: sửa đo lường, khoảng 3 ngày. Nhánh vẽ lịch sử trên chart cũng cần PR-0.
  2. Chạy chặng lọc 2014–2017 cho giải pháp 1 (bối cảnh chéo mã) và giải pháp 3 (bẫy giảm).
  3. Nếu cả hai trượt chặng lọc, dừng hẳn việc tìm lợi thế mua của Pring. Chỉ giữ Pring để nhận diện và vẽ, với nhãn "Mô tả, chưa kiểm định".
  4. Không làm PT-r1 (lưới tham số) và TM-r1 (dò theo khuôn mẫu).

## 0. Dữ liệu: đã nhìn và còn sạch

| Giai đoạn | Tình trạng | Dùng ở đây |
|---|---|---|
| 2013 | Làm nóng chỉ báo (cần 260 nến) | Làm nóng |
| 2014–2021 | IHS-r1 đã chạy lợi suất **họ `hs`** trên 267 mã này. Các họ khác chưa ai xem lợi suất. Tác nhân T-046 đã xem đặc trưng trước lúc vào lệnh (không có lợi suất). | Bộ phát triển cho 3 giải pháp, **loại họ `hs`**. Gọi là "bán mù", không phải mù hoàn toàn. |
| 2022–2024 | Bộ kiểm của IHS-r1 (đã dùng một lần). | Chỉ để chẩn đoán ở mục 1. **Cấm** dùng để chọn hoặc chấm giải pháp. |
| 2025 → 15/12/2026 | Khoá theo luật dự án. P3 đã dùng 22/10/2024–10/09/2026. | Chỉ đọc lại số P3 có sẵn trong `pring/validation.js`. Không chạy gì mới. |
| Từ 18/12/2026 | Sạch | Sổ ghi tiến, nơi chấm chính thức |

Snapshot dùng: `C:\Users\HP\ihs-r1-data\snap-2026-12-15-v2`, gồm 267 mã còn niêm yết tới 12/2026.
- Mỗi phiên có sàn lịch sử (`floor`) và giá danh nghĩa (`closeNominal`).
- Giá lưu theo nghìn đồng. Script nhân ×1.000 để khớp ngưỡng 5.000đ của P3.

Giới hạn lớn nhất là **thiên lệch sống sót**: không có mã đã huỷ niêm yết. Mọi kết quả lịch sử của chiến lược chỉ mua đều bị thổi phồng.

## 1. Giả thuyết thất bại

**Cách làm:**
- Tiêu chí bác bỏ được ghi trước khi chạy, ở [t046/diag-prereg.md](t046/diag-prereg.md).
- Chạy engine nguyên bản trên tín hiệu 2022-01-01 → 2024-12-31. Nến dùng tới 2025-03-31, chỉ để đo T+20 và T+60 của các tín hiệu cuối năm 2024.
- Quy tắc sự kiện và tập mã giống P3:
  - sự kiện là CONFIRMED lần đầu, khử trùng 20 phiên;
  - tập mã: ≥ 260 nến, giá ≥ 5.000đ, GTGD TB20 ≥ 5 tỷ.
- Có 2.211 tín hiệu mua và 2.415 tín hiệu giảm. KTC là bootstrap theo cụm ngày. Kiểm lại bằng khối tháng cho kết quả gần như trùng (mục 1.2).
- Mô phỏng lệnh theo **luật thật**:
  - biên HOSE/HNX/UPCoM 7/10/15% theo sàn của từng phiên;
  - bán sớm nhất ở mở cửa e+3 nếu mua trước 29/08/2022, ở đóng cửa e+2 từ ngày đó;
  - chi phí mua 0,25%, bán 0,35%;
  - dừng lỗ ở mức thất bại 50%, mục tiêu 1×, tối đa 60 phiên.

Script và số liệu: [t046/extract.mjs](t046/extract.mjs), [t046/analyze.mjs](t046/analyze.mjs), [t046/diag.json](t046/diag.json).

### 1.1 Bảng giả thuyết

| # | Giả thuyết | Tiêu chí ghi trước | Bằng chứng (2022–2024 trừ khi ghi khác) | Kết luận |
|---|---|---|---|---|
| H1 | Không có lợi thế thật | ĐÚNG khi KTC 95% của x trước phí chứa 0 **và** không hơn giả dược | Trước phí +0,06% [−0,38; +0,52], n 2.211, 605 ngày. Không hơn giả dược (p = 1; giả dược bị lệch, xem 1.2). Danh mục theo lịch −0,76%/tháng, t NW −4,05, chỉ 9/36 tháng dương. Ba năm đều ≤ 0: 2022 −0,46, 2023 −0,01, 2024 −1,13 (sau phí). P3 trong mẫu cũng âm: G1 −1,8, G2 −1,73, G3 −0,40, G4 −0,62. | **ĐÚNG** |
| H2 | Chi phí ăn mất lợi thế | ĐÚNG khi cận dưới KTC trước phí > 0 nhưng sau phí ≤ 0. SAI khi TB trước phí ≤ 0. | TB trước phí +0,06% > 0 nhưng cận dưới −0,38% < 0, nên không rơi vào hai vế trên. Cận trên trước phí 0,52% < phí 0,6%: lợi thế lớn nhất mà dữ liệu còn cho phép vẫn nhỏ hơn chi phí. | **CHƯA ĐỦ BẰNG CHỨNG** theo tiêu chí. Thực chất là không có gì để phí ăn. |
| H3 | Trần/sàn ăn lợi thế | ĐÚNG khi ≥ 5% tín hiệu bị bỏ hoặc kẹt **và** nhóm bị bỏ tốt hơn ≥ 1 điểm % | 0/2.211 tín hiệu khoá trần ở phiên vào. Hàm nhận diện có chạy: bắt được 167 phiên khoá trần và 224 phiên khoá sàn trong cửa sổ. 3 lệnh kẹt sàn lúc bán. Bỏ hẳn trần/sàn: PF 0,86 → 0,86, TB −0,73% → −0,73%. | **SAI** |
| H4 | T+2/T+3 ăn lợi thế | ĐÚNG khi "bán được từ T+1" có PF ≥ 1,2 trong khi luật thật PF < 1 | Luật thật PF 0,86 (−0,73%). Bán được từ T+1: PF 0,90 (−0,51%). Chênh 0,22 điểm %, dưới ngưỡng 0,3. Lệnh trước 29/08/2022 tệ hơn nhiều (PF 0,37) vì trùng đợt sập 2022, không phải vì T+3. | **SAI** |
| H5 | Lô 100 ăn lợi thế | ĐÚNG khi tiền nhàn rỗi ≥ 5% **và** đổi dấu kết quả | Vốn 100 triệu, 20 triệu mỗi vị thế: tiền nhàn rỗi TB 8,9% (p95 29%), 6 lệnh không mua nổi 1 lô. Lợi suất theo % không đổi dấu: −0,73% → −0,67% trên vốn. HOSE chỉ dùng lô 100 từ 04/01/2021, trước đó là lô 10. | **SAI** |
| H6 | Khớp quá mức | SAI khi tham số đặt trước, không dò, **và** cả trong mẫu lẫn ngoài mẫu đều âm | [config.js:6](../../backend/src/market/strategies/pring/config.js) ghi rõ ngưỡng đặt trước từ sách, chưa dò. P3 trong mẫu âm ở cả 4 nhóm. 2022–2024 âm ở G2/G3/G4. | **SAI** |
| H7 | Nhận dạng trễ | ĐÚNG khi vào ở phá vỡ hơn ≥ 1 điểm % (KTC > 0), hoặc ≥ 50% quãng tới T1 đã đi trước lúc vào | Vào ở phá vỡ hơn vào ở xác nhận +0,10 điểm % [−0,06; +0,25]. Lúc vào, trung vị mới đi 12,6% quãng tới T1 (p75 25%). | **SAI** |
| H7b | *Thêm sau khi xem kết quả, chỉ mô tả:* mua đuổi sau nhịp tăng ngắn | (không ghi trước) | Trước tín hiệu 20 phiên giá đã tăng trung vị +2,8%. Tác nhân thấy +4,9% trong 5 phiên ở 2014–2021 (nền +0,4%). Nhưng mua muộn 21–40 phiên **không** tốt hơn (−0,59% so với −0,35%, cùng tập ghép). Con số +2,10% "vào trước 20 phiên" dùng ngầm thông tin tương lai, vì lúc đó chưa biết sẽ có xác nhận. | **CHƯA ĐỦ BẰNG CHỨNG**. Giá có chạy trước, nhưng hoãn mua không cứu được. |
| H8 | Lợi thế chỉ ở một nhóm mã hay chế độ | ĐÚNG khi có ô (nhóm × chế độ × thanh khoản) với q BH < 0,1, TB > 0, cùng dấu ≥ 2/3 năm | Đúng **1/24** ô đạt: G1 (đảo chiều cổ điển) × VN-Index dưới MA200 × thanh khoản giữa, n **19**, +7,3% [2,2; 12,5], q 0,072, chỉ có ở 2022–2023. Toàn bộ G1: +1,48% [−0,89; +3,64], n 124. Chế độ MA200: trên −0,68%, dưới −0,35%. Theo năm mô phỏng: PF 0,42 / 2,09 / 0,75. | **ĐÚNG theo tiêu chí, nhưng yếu**: n 19 < 30, một ô trong 24, rất có thể là trúng ngẫu nhiên. Biến động theo năm là có thật nhưng MA200 không bắt được. |
| H9 | Dữ liệu hoặc sàn sai | ĐÚNG khi biên 6,5% chung so với biên theo sàn khác nhau ở ≥ 5% lệnh, hoặc lọc giá danh nghĩa đổi ≥ 10% tín hiệu, **và** đổi dấu | Cờ khoá trần lệch giữa hai cách: 0%. Lọc giá danh nghĩa bỏ 0% tín hiệu (mã thanh khoản ≥ 5 tỷ đều > 5.000đ). Không có bước nhảy giá vượt biên + 1%. Engine (6,5%, T+2,5) so với luật thật: −0,76% so với −0,73%. Sàn lúc tín hiệu: HOSE 1.779, HNX 241, UPCoM 191. | **SAI** về đổi dấu. Vẫn có lỗi đo cần sửa, xem 1.2. |
| H10 | Mẫu nhỏ | SAI khi hiệu ứng nhỏ nhất phát hiện được (MDE, power 80%) ≤ 1 điểm % và TB vẫn ≤ 0 | Toàn bộ: SD 10,2%, SE 0,23%, MDE **0,64** điểm %, TB −0,54%. Theo nhóm, MDE G1 3,24, G2 0,94, G3 1,03, G4 1,62. Mô phỏng: MDE 1,07. | **SAI** cho toàn bộ và G2. **ĐÚNG** cho G1 và G4: mẫu quá nhỏ để kết luận. |

### 1.2 Kiểm phụ và lỗi đo (viết sau khi xem kết quả chính)

| Kiểm | Kết quả | Hệ quả |
|---|---|---|
| Trần 3 mô hình mỗi phiên ([index.js:102](../../backend/src/market/strategies/pring/index.js)) | Bỏ trần bằng bản sao engine trong scratchpad: thêm 14 sự kiện (0,6%), TB −0,52% thay vì −0,54% | Có thật nhưng nhỏ. PR-0 thêm tuỳ chọn `maxOut`. |
| KTC khối tháng (cửa sổ T+20 chồng nhau) | Sau phí: [−0,95; −0,11] so với [−0,98; −0,08] theo ngày | Không đổi kết luận. PR-0 vẫn dùng khối tháng. |
| Giả dược R1 của P3 lấy mọi ngày trong tháng ([validate.js:161–184](../../backend/src/market/strategies/pring/validate.js)) | Ngày trước tín hiệu +2,10%; tín hiệu −0,35%; sau 21–40 phiên −0,59% | **Lỗi đo của P3.** "p = 1 ở cả 4 nhóm" phóng đại mức tệ. PR-0 dùng giả dược không nhìn trước. |
| Sự kiện CONFIRMED mà giá đã chạm T1 trước hoặc đúng phiên xác nhận ([lifecycle.js:45–49](../../backend/src/market/strategies/pring/lifecycle.js)) | 52/2.698 (1,9%) | PR-0 chỉ nhận sự kiện khi trạng thái thật tại t là CONFIRMED. |
| `simulateVnTrade` ([vnBacktest.js:32–50](../../backend/src/market/strategies/vnBacktest.js)) | GPT tái hiện 2 lỗi: thoát hết giờ ở O[j+1] dù phiên đó khoá sàn; quên trạng thái đã thủng dừng lỗ khi phiên đầu được bán bị khoá sàn | Hiếm (3 lệnh kẹt sàn trong 2.153), nhưng phải sửa trước khi tin PF. Chỉ sửa trong bộ chạy nghiên cứu, sau cờ. |
| Mốc T+ ([ihs-r1/lib.mjs:125–128](../../backend/scripts/ihs-r1/lib.mjs)) chọn theo ngày mua | Lệnh mua 25/08/2022 đã bán được chiều 29/08 (GPT dẫn thông báo Chính phủ) | PR-0 chọn chế độ theo ngày thanh toán. |
| Phá vỡ trước khi mô hình được nhận ra (pivot cuối có `ci > endIdx`) | Các ca này bị loại khỏi phép thử, vì `confirmDate === t` ([validate.js:72](../../backend/src/market/strategies/pring/validate.js)), nhưng trên production vẫn hiện CONFIRMED | PR-0 định nghĩa sự kiện theo **ngày phát hiện** `t_detect`. |

## 2. Ba giải pháp (đã sửa sau phản biện, xếp theo ưu tiên)

Có 8 đề xuất độc lập: GPT đưa 4 ([T-046-gpt-giai-phap.md](T-046-gpt-giai-phap.md)), tác nhân phụ đưa 4. Tôi chọn 3 rồi đem phản biện chéo bằng một tác nhân khác và GPT ([T-046-gpt-phan-bien.md](T-046-gpt-phan-bien.md)). Bản dưới đây là bản đã sửa theo phản biện.

### PR-0: hạ tầng đo lường chung (làm trước, không phải giải pháp)

Thêm `backend/scripts/pring-r2/` và tuỳ chọn trong `pring/`. Mọi thứ nằm sau cờ `FEATURE_PRING_RESEARCH`, chỉ chạy trên máy. Khi cờ tắt, test so khớp sâu với main trên fixture của `backend/test/pringPatterns.test.js`.

1. **Sự kiện quan sát được:**
   - `scanPatterns(S, t, { maxOut })`;
   - sự kiện tính tại `t_detect`, tức phiên đầu tiên quét thấy trạng thái CONFIRMED thật;
   - **đóng băng hình học `g`** tại `t_detect`, gồm `level(i)`, `failLevel`, T1, mức vô hiệu;
   - cắt `meanVol` ở t (patterns.js:13, :48, :76 đang đọc khối lượng sau t trong phần `checks`).
2. **Giá:**
   - giá điều chỉnh cho hình học;
   - giá danh nghĩa cho ngưỡng 5.000đ, lô và bước giá;
   - test bất biến khi nhân giá ×1.000.
3. **Luật VN theo ngày:**
   - biên theo `floor` của từng nến (snapshot đã đổi đúng ngày cho ACB, SHB, VIB, LPB, POW, BSR);
   - UPCoM ±10% trước 01/07/2015 (Quyết định 383/QĐ-SGDHN), ±15% từ ngày đó;
   - bán sớm nhất:
     - trước 2016: thanh toán 9h T+3, nên bán từ mở cửa e+3, độ nhạy e+4 (mốc do GPT dẫn nguồn UBCKNN, tôi chưa tự đối chiếu văn bản);
     - 2016 tới 26/08/2022: mở cửa e+3;
     - sau đó: chiều e+2, chọn theo ngày thanh toán;
   - lệnh bán gặp khoá sàn được treo tới khi khớp, gồm cả thoát hết giờ;
   - lô 10 trên HOSE trước 04/01/2021;
   - chi phí: mua 0,25%, bán 0,35%. Độ nhạy phí 0,3% mỗi chiều trước 2018.
4. **Thống kê:**
   - bootstrap khối tháng liên tiếp, độ nhạy 3 và 6 tháng;
   - danh mục theo lịch dùng **lợi suất vượt trội** so với rổ đều tỷ trọng của tập đủ điều kiện, tính cả tháng cầm tiền mặt;
   - t Newey–West lag 3;
   - giả dược không nhìn trước;
   - băm dữ liệu, băm mã nguồn, băm danh sách 267 mã.
5. **Đợt chuyển HNX→HOSE ngày 28/12/2026 cho sổ ghi tiến:**
   - căn mọi chuỗi theo lịch phiên chung; phiên 24–25/12 để trống và không cho khớp;
   - từ 28/12, biên 7% và bước giá HOSE;
   - gắn cờ và báo riêng các lệnh có cửa sổ chạm 22/12/2026–15/01/2027.

**Công sức:** khoảng 3 ngày. Nhánh vẽ lịch sử lệnh trên chart (PR4/PR5 của bản thiết kế) cũng cần chính phần này.

### Luật chấm chung cho 3 giải pháp

- **Một cấu hình mỗi giải pháp**, đặt từ quy ước có sẵn, không lưới.
- **Chặng 1, lọc, 2014–2017:** trượt thì dừng hẳn giải pháp. Sau chặng 1 chỉ được sửa lỗi đã ghi sổ kèm băm mã. Đổi logic thì giải pháp chuyển thẳng sang sổ ghi tiến.
- **Chặng 2, xác nhận, 2018–2021:** không chồng lên chặng 1.
  - Mỗi giải pháp có **một p chính**.
  - Holm m = 3 trên ba p chính, ngưỡng 0,0167 / 0,025 / 0,05.
  - Các điều kiện khác là cổng độ vững và phải đạt hết. Kiểu giao này không làm phồng sai lầm loại I.
- **Deflated Sharpe chỉ báo cáo, không làm cổng quyết định:** N = 21 phép thử trên cùng dữ liệu, kèm N ≈ 50 cho cả dòng nghiên cứu Pring. Lý do: chưa ước lượng nhất quán được phương sai Sharpe giữa các phép thử.
- **Trước khi chạy:** đếm số sự kiện dự kiến (không xem lợi suất) để tính lực thống kê. Nếu n dự kiến dưới ngưỡng thì giải pháp đi thẳng sang sổ ghi tiến.
- **Sổ ghi tiến từ 18/12/2026 là nơi chấm chính thức:**
  - ngày chấm cố định sau **24 tháng**;
  - ≥ 18 tháng có vị thế;
  - ngưỡng t lấy theo phân phối t với df = số tháng − 1;
  - Holm m = 3.
  - Bật ghi sổ trên Gateway là đổi cờ production, **cần người dùng cho phép riêng**.
- **Kết quả lịch sử ĐẠT chỉ đủ để mở sổ ghi tiến**, không đổi nhãn. Nhãn chỉ đổi khi sổ ghi tiến đạt.

### Giải pháp 1 (ưu tiên 1): bối cảnh chéo mã, mô hình Pring trong mã dẫn dắt và thị trường thuận

**Nguồn:** tác nhân GP2 và GPT hạng 3.

**Xử lý giả thuyết:** H8 (lợi suất phụ thuộc chế độ, PF 0,42 → 2,09 → 0,75 theo năm) và H1 (đổi tập được phép mua).

**Thay đổi:**
- Thêm `pring/context.js` sau `FEATURE_PRING_CONTEXT`. Chỉ mua sự kiện CONFIRMED (định nghĩa của PR-0) khi có đủ hai điều kiện:
  - `marketContextM(VN-Index).marketUp(date)` đúng, tức VN-Index đóng cửa trên EMA21 ([marketGate.js:24, :35](../../backend/src/market/strategies/marketGate.js)). Đây là M của CAN SLIM đã có sẵn, tra theo ngày tín hiệu, không dùng `lastDate`;
  - RS rating ≥ 70, dùng **đúng công thức SEPA có sẵn**: lợi suất 63/126/189/252 phiên, trọng số 0,4/0,2/0,2/0,2 ([sepa/indicators.js](../../backend/src/market/strategies/sepa/indicators.js), [sepa/config.js:15](../../backend/src/market/strategies/sepa/config.js)). Xếp hạng tại từng t trong tập đủ điều kiện lúc đó.
- Không dò ngưỡng nào.

**Kiểm:**
- Chặng 1 và chặng 2 trên 2014–2021, trừ họ `hs`. Cấm dùng mọi dữ liệu từ 2022.
- **p chính:** chênh lợi suất danh mục so với giả dược khớp. Giả dược là mã khác:
  - cùng ngày;
  - cùng bậc ba RS rating;
  - cùng bậc ba lợi suất 20 phiên (tách khỏi động lượng ngắn hạn);
  - cùng sàn, cùng bậc ba thanh khoản;
  - không có sự kiện Pring trong [t−20, t]. Không dùng cửa sổ ±20: phần sau t là nhìn trước, GPT phát hiện ở T-047, Claude đã xác minh.
- Hai đối chứng phụ:
  - (A) mua mọi CONFIRMED hợp lệ, để đo giá trị của bộ lọc;
  - (B) chỉ RS và chế độ, không cần Pring, để đo giá trị thêm vào của Pring.

**Ngưỡng ĐẠT (chặng 2):** p chính qua Holm, cộng đủ các cổng sau:
- n ≥ 300 lệnh, ≥ 36 tháng có vị thế;
- TB vượt trội ròng > 0 với cận dưới KTC (khối tháng) > 0;
- hơn cả đối chứng A và đối chứng B;
- danh mục ≤ 10 vị thế, lô theo năm, mỗi lệnh ≤ 5% GTGD20: TB tháng > 0, t NW ≥ 2;
- PF ≥ 1,2 ở cả hai mức phí;
- TB > 0 ở cả hai nửa của chặng.

Sổ ghi tiến: ≥ 100 lệnh, ≥ 18 tháng, TB vượt trội tháng > 0, t ≥ t tới hạn (df), PF ≥ 1,1.

**Công sức:** 1,5 ngày sau PR-0.

**Rủi ro:**
- Lợi thế có thể chỉ là động lượng; giả dược khớp sẽ lộ ra điều này.
- Ai cũng biết đường đi của VN-Index 2014–2021, nên bộ lọc chế độ gần như chắc giúp lợi suất tuyệt đối. Vì vậy chỉ chấm lợi suất vượt trội.
- Thiên lệch sống sót: chặng 1 chỉ có 119–184 mã.
- Bộ lọc giữ lại khoảng 15% sự kiện (ước tính, chưa đo).

**Dừng hẳn:** chặng 1 có chênh với giả dược ≤ 0, hoặc n dự kiến < 150.

**Lý do tin:**
- Engine hiện không có bối cảnh thị trường hay sức mạnh tương đối chéo mã. Nó chỉ có MA200 của chính mã ([core.js:120](../../backend/src/market/strategies/pring/core.js)).
- Chênh lệch theo năm rất lớn nhưng MA200 không bắt được.
- Khung tuần là kết quả dương duy nhất của P3 trong mẫu.

### Giải pháp 2 (ưu tiên 2): vào lại khi kiểm tra đường phá vỡ, rồi đóng cửa lấy lại

**Nguồn:** GPT hạng 2, sửa nặng theo phản biện.

**Xử lý giả thuyết:** H7b (không mua ngay sau nhịp tăng) và H2 (dừng lỗ gần hơn, R lớn hơn).

**Thay đổi:** thêm `reclaimEntry()` sau `FEATURE_PRING_RECLAIM`.
- Từ `t_detect`, theo dõi tối đa 10 phiên bằng `lifecycle(S, t′, gFrozen)`.
- Nhận phiên đầu tiên có đủ các điều kiện:
  - `L ≤ gFrozen.level(t′)`;
  - `C > level(t′)`;
  - `C > C[t′−1]`;
  - chưa FAILED, chưa chạm T1, chưa qua mức vô hiệu.
- Sau phiên đó, **đặt lệnh LO trước phiên** với giá = min(level + 0,5 ATR, T1, trần), làm tròn theo bước giá danh nghĩa:
  - khớp ở O nếu O ≤ giá đặt;
  - nếu không, khớp ở giá đặt khi L ≤ giá đặt;
  - nếu không nữa thì bỏ lỡ.
  - (HNX và UPCoM không có ATO, nên không giả định biết giá mở.)
- Dừng lỗ, mục tiêu và hạn chót tính từ phiên xác nhận, giống đối chứng.

**Kiểm:**
- Chặng 1 và chặng 2, trừ họ `hs`.
- **Đơn vị phân tích là mọi sự kiện CONFIRMED.** Nếu reclaim không kích hoạt thì giữ tiền mặt.
- **p chính:** chênh lệch NAV ròng giữa nhánh reclaim và nhánh mua ngay sau xác nhận, trên cùng tập cơ hội, cùng vốn, cùng lịch.
- Không được so trên giao của hai tập lệnh: đối chứng như vậy đã bị điều kiện hoá vào tương lai và gần như tự thua.

**Ngưỡng ĐẠT:** p chính qua Holm, cộng đủ các cổng sau:
- n ≥ 300 lệnh khớp;
- nhánh reclaim tự nó có TB vượt trội ròng > 0 với cận dưới > 0;
- PF ≥ 1,2;
- danh mục t NW ≥ 2;
- TB > 0 ở cả hai nửa.
- Nếu 150–299 lệnh: "chưa đủ mẫu", chuyển sang sổ ghi tiến.

**Công sức:** 2–3 ngày.

**Rủi ro:**
- **Tiên nghiệm yếu:** P3 C5 (vào ở pullback) đã âm cả trong mẫu (−0,62%) lẫn ngoài mẫu (−0,46%). C5 được tính vào số phép thử tích luỹ.
- Bỏ lỡ các nhịp tăng thẳng.
- Dừng lỗ gần thì đụng T+.

**Dừng hẳn:** chặng 1 có TB nhánh reclaim ≤ 0, hoặc hơn 40% lệnh bị dời bán tới mốc T+.

**Lý do tin:** đây là cách duy nhất vẫn mua theo mô hình mà không mua lúc giá đã chạy. Phá vỡ có kiểm tra lại là quy tắc ch6 của Pring ([lifecycle.js:57–60](../../backend/src/market/strategies/pring/lifecycle.js)).

### Giải pháp 3 (ưu tiên 3): mua "bẫy giảm", tức mô hình giảm đã xác nhận rồi thất bại

**Nguồn:** tác nhân GP3, phương án dự phòng được đưa lên thay GP1 vì GP1 bị loại.

**Xử lý giả thuyết:** H1 (đổi cách dùng tín hiệu) và H7 (vào sau cú rũ bỏ, không đuổi nhịp tăng).

**Thay đổi:** sự kiện `BEAR_TRAP`, sau `FEATURE_PRING_TRAP`.
- Điều kiện: mô hình giảm đã có `confirmDate` và thất bại đúng phiên t, với lý do "Quay lại ≥ 50% thân" ([lifecycle.js:51](../../backend/src/market/strategies/pring/lifecycle.js)). Quét với `maxOut` không giới hạn, vì trạng thái FAILED bị xếp hạng −1000 và hay bị cắt ([index.js:95–102](../../backend/src/market/strategies/pring/index.js)).
- Lệnh LO mua phiên t+1, cùng cách khớp như giải pháp 2.
- Dừng lỗ: đáy thấp nhất giữa phá vỡ và lúc thất bại, trừ 0,5 ATR.
- Mục tiêu: biên đối diện của mô hình. Tối đa 20 phiên.

**Kiểm:** chặng 1 và chặng 2, trừ họ `hs`.
- **p chính:** TB vượt trội ròng so với giả dược cùng mã, độ trễ cố định k = 40 phiên (không nhìn trước).

**Ngưỡng ĐẠT:** p chính qua Holm, cộng các cổng sau:
- n ≥ 200;
- TB ròng > 0 với cận dưới > 0;
- PF ≥ 1,2;
- danh mục t NW ≥ 2;
- TB > 0 ở cả hai nửa.

**Công sức:** 1 ngày.

**Rủi ro:**
- **Thiên lệch sống sót mạnh nhất** trong ba giải pháp: mua lúc giảm trên tập 267 mã còn sống tới 2026.
- Chẩn đoán 2022–2024 chỉ cho thấy dấu hiệu yếu: sau tín hiệu giảm, mã hơn tập chung +0,19% [−0,23; +0,63].

**Dừng hẳn:** chặng 1 có TB ≤ 0.

**Lý do tin:**
- Engine đã tính sẵn trạng thái thất bại sau xác nhận, nên gần như không tốn mã.
- Đây là cách duy nhất chỉ mua mà vẫn khai thác được đặc tính "phá vỡ không mang thông tin" của Pring.

### Không chọn

| Đề xuất | Lý do |
|---|---|
| GP1 "Không đuổi phá vỡ": cờ hoãn mua (tác nhân xếp hạng 1) | Cả hai phản biện cùng bác. Thống kê D đo sai câu hỏi, giả dược sau t vẫn nằm trong vùng cờ. Chẩn đoán cho thấy mua muộn 21–40 phiên không tốt hơn (−0,59% so với −0,35%). GP1 còn mâu thuẫn trực tiếp với giải pháp 2. Giữ lại một phép **mô tả** trong PR-0: D₍k=20₎. |
| Thoát theo đóng cửa (GPT hạng 1) | Lợi suất T+20 trước phí ≈ 0, nên đổi đường thoát khó tạo lợi thế. Giữ làm phép đo phụ trong PR-0. |
| Vào sớm ở phá vỡ (GPT hạng 4, tác nhân GP4) | Vào ở phá vỡ chỉ hơn vào ở xác nhận +0,10 điểm % [−0,06; +0,25] (H7). |
| PT-r1 (lưới 12 tổ hợp) | H6 SAI: tham số chưa từng dò, lỗi nằm ở cách dùng tín hiệu. Lưới chỉ thêm phép thử. |
| TM-r1 (dò theo khuôn mẫu) | Chưa có giả thuyết lợi thế. Khuôn mẫu do người viết đặt. |

## 3. Phản biện chéo: những gì đã sửa

Một tác nhân khác và GPT tấn công độc lập bản nháp 3 giải pháp.

| # | Phát hiện | Ai thấy | Mức | Đã sửa thế nào |
|---|---|---|---|---|
| 1 | GP1 đo sai câu hỏi: D so với các ngày vẫn mang cờ; số liệu chẩn đoán không ủng hộ dấu kỳ vọng | Cả hai | Cao | **Bỏ GP1**, đưa bẫy giảm lên thay |
| 2 | Giả dược P3 nhìn trước, vì lấy cả ngày trước phá vỡ | Tác nhân (L2), Claude kiểm lại | Cao | Sửa cách đọc H1. PR-0 dùng giả dược không nhìn trước |
| 3 | GP2 thắng nhờ cách dựng nếu đối chứng chỉ gồm sự kiện về sau có reclaim | Cả hai | Cao | Đơn vị là mọi CONFIRMED, giữ tiền mặt khi không kích hoạt, so NAV cùng lịch |
| 4 | Phá vỡ trước khi pivot cuối được xác nhận; hình học đổi theo ngày quét | Cả hai | Trung bình–Cao | `t_detect` và đóng băng `g` trong PR-0 |
| 5 | "Mua ở mở cửa nếu O ≤ …" không thực hiện được (lệnh ATO, HNX/UPCoM không có ATO) | Cả hai | Cao | Lệnh LO đặt trước phiên, làm tròn bước giá |
| 6 | RS120 p70 không phải công thức có sẵn; `marketContextM up` mơ hồ | Cả hai | Cao | Dùng đúng RS của SEPA; ghi đích danh `marketUp` |
| 7 | Giả dược "cùng thập phân vị RS" không tách được động lượng ngắn hạn | Cả hai | Cao | Khớp thêm lợi suất 20 phiên, sàn, thanh khoản; có đối chứng B |
| 8 | Holm m = 3 chỉ đúng khi mỗi giải pháp có một p chính | Cả hai | Trung bình–Cao | Một p chính mỗi giải pháp; các điều kiện khác là cổng phải đạt hết |
| 9 | N = 11 cho Deflated Sharpe quá thấp và chưa có căn cứ | Cả hai | Trung bình | DSR chỉ báo cáo, với N = 21 và N ≈ 50 |
| 10 | Chặng 2 chứa chặng 1; bỏ 2021 không tạo mẫu độc lập | GPT | Trung bình | Chặng 1 là 2014–2017, chặng 2 là 2018–2021, không chồng nhau |
| 11 | Lực thống kê thấp; sổ ghi tiến 9–12 tháng với t 1,645 quá lỏng | Cả hai | Cao | Đếm n trước khi chạy; sổ ghi tiến 24 tháng, t theo df |
| 12 | Thiên lệch sống sót (115–240 mã có dữ liệu theo năm) | Cả hai | Cao | Ghi thành giới hạn; lịch sử chỉ để loại, ĐẠT chỉ trên sổ ghi tiến |
| 13 | Ai cũng biết đường đi VN-Index 2014–2021, nên bộ lọc chế độ gần như chắc giúp lợi suất tuyệt đối | Tác nhân | Trung bình | Chỉ chấm lợi suất vượt trội |
| 14 | UPCoM ±10% trước 01/07/2015; lô 10 HOSE trước 2021; T+ theo ngày thanh toán | GPT | Cao | Đưa vào PR-0 |
| 15 | Hai lỗi kẹt sàn trong `simulateVnTrade` | GPT | Cao | Sửa trong bộ chạy nghiên cứu, có test hồi quy |
| 16 | Đợt chuyển HNX→HOSE ngay đầu sổ ghi tiến; VN-Index sắp có thêm mã HNX | Cả hai | Cao | Lịch phiên chung, gắn cờ cửa sổ 22/12–15/01. Với giải pháp 1, ghi trước là dùng VN-Index như sở công bố |
| 17 | `meanVol` trong `checks` đọc khối lượng sau t | Tác nhân | Thấp | Cắt ở t trong PR-0. Không ảnh hưởng điểm hay tập sự kiện |
| 18 | `level`, T1, `failLevel`, `marketContextM` có dùng dữ liệu sau t không | Tác nhân | — | Đã kiểm: không, nếu `g` dựng tại t |

**Chỗ bất đồng và lựa chọn (luật 5):**

| Vấn đề | Bên A | Bên B | Chọn |
|---|---|---|---|
| Xếp hạng GP1 | Tác nhân đề xuất: hạng 1 | Hai phản biện: bỏ | Bỏ. Số liệu ghép cặp của Claude cùng hướng với hai phản biện. |
| Bán sớm nhất năm 2014–2015 | Tác nhân phản biện: e+4 là chính | GPT dẫn UBCKNN: thanh toán 9h T+3 | e+3 là chính, e+4 là độ nhạy, vì có nguồn. Tôi chưa tự đối chiếu văn bản. |
| Ghép nhiều điều kiện khi kiểm định | GPT: kiểm định giao–hợp, p = max | Tác nhân: một p chính, còn lại là cổng | Dùng một p chính cộng cổng phải đạt hết. Hai cách tương đương về α; cách này dễ ghi trước hơn. |
| Có giữ Deflated Sharpe làm cổng | GPT: bỏ nếu không ước lượng được | Tác nhân: giữ với N ≥ 21 | Chỉ báo cáo, không làm cổng |
| Thứ tự ưu tiên | GPT: giải pháp 2 trước | Tác nhân: giải pháp 1 trước | Giải pháp 1 trước, vì giải pháp 2 gần với C5 đã trượt |

## 4. Khuyến nghị

1. **Dừng đầu tư tìm lợi thế qua tham số.** Không làm PT-r1, không làm TM-r1. Giữ nhãn "Mô tả, chưa kiểm định" cho Pring.
2. **Làm PR-0** (khoảng 3 ngày, sau cờ, chỉ chạy trên máy). Nhánh vẽ lịch sử trên chart cũng cần phần này, nên dù kết quả nghiên cứu ra sao cũng không phí.
3. **Chạy chặng 1 (2014–2017)** cho giải pháp 1 và giải pháp 3 (khoảng 2,5 ngày). Giải pháp 2 chỉ chạy nếu giải pháp 1 qua chặng 1, và khi đó chạy như biến thể bên trong bộ lọc bối cảnh.
4. **Quy tắc dừng hẳn:** nếu cả giải pháp 1 và 3 trượt chặng 1, ghi "Pring khung ngày không có lợi thế mua trên dữ liệu VN" và dừng mọi nghiên cứu lợi thế của Pring.
5. **Nếu một giải pháp qua chặng 2:** chỉ mở sổ ghi tiến. Việc này cần người dùng cho phép bật cờ trên Gateway. Nhãn chỉ đổi sau 24 tháng sổ ghi tiến đạt. Thời gian thực tế tới lúc có kết luận chính thức: khoảng 2 năm.

**Ngân sách tối đa:** khoảng 6–8 ngày làm, chưa tính thời gian chờ sổ ghi tiến.

## 5. Chưa làm và giới hạn

- **Chưa chạy giải pháp nào** trên 2014–2021. Bộ phát triển vẫn chưa ai xem lợi suất (trừ họ `hs`).
- **Chưa tự đối chiếu văn bản pháp lý** cho các mốc GPT dẫn:
  - T+3 năm 2012–2015;
  - UPCoM ±10% trước 01/07/2015;
  - mốc 29/08/2022 theo ngày thanh toán;
  - lô 10 HOSE trước 04/01/2021.
- **Biên của phiên đầu sau khi chuyển sang HOSE chưa tra.**
- **Cách nguồn điều chỉnh cổ tức tiền** (nhân hay cộng) chưa kiểm.
- **Chẩn đoán dùng engine nguyên bản**, nên còn mang các lỗi đo ở 1.2: trần 3 mô hình, sự kiện chạm T1 sớm, hai lỗi kẹt sàn. Đã đo: các lỗi này không đổi dấu kết luận.
- **Lô 100 ở H5** tính cho cả 2022–2024. Đúng với HOSE từ 2021, nên hợp lệ cho cửa sổ này.
- **Thiên lệch sống sót** không sửa được với dữ liệu hiện có.
- **Kết luận H8** dựa trên 24 ô trên một cửa sổ đã bị nhìn, nên rất dễ là trúng ngẫu nhiên.

## Phụ lục: tệp

| Tệp | Nội dung |
|---|---|
| [t046/diag-prereg.md](t046/diag-prereg.md) | Tiêu chí bác bỏ, ghi trước khi chạy |
| [t046/extract.mjs](t046/extract.mjs) | Trích sự kiện, 8 tiến trình, khoảng 3 phút |
| [t046/analyze.mjs](t046/analyze.mjs) | Kiểm H1–H10 |
| [t046/diag.json](t046/diag.json) | Số liệu đầy đủ |
| [t046/check2.mjs](t046/check2.mjs) | Kiểm nhận diện trần/sàn; giả dược trước và sau tín hiệu |
| [t046/check3.mjs](t046/check3.mjs) | Trần 3 mô hình; KTC khối tháng (cần bản sao engine không trần trong scratchpad) |
| [t046/check4.mjs](t046/check4.mjs) | Sự kiện đã chạm T1 trước lúc xác nhận |
| [T-046-gpt-giai-phap.md](T-046-gpt-giai-phap.md) | GPT đề xuất độc lập |
| [T-046-gpt-phan-bien.md](T-046-gpt-phan-bien.md) | GPT phản biện chéo |

Báo cáo của tác nhân đề xuất và tác nhân phản biện được tóm vào mục 2 và mục 3.
