# T-047: Pring tự nâng cấp theo thời gian

Ngày 18/12/2026. Điều phối: Claude. Cố vấn chỉ đọc: GPT ([T-047-gpt-y-tuong.md](T-047-gpt-y-tuong.md)), tác nhân A (sàng lọc đặc trưng), tác nhân B (kiến trúc). Phần phát triển bẫy giảm, độ rộng và chuỗi mô hình nằm ở [t047/bay-giam-do-rong-chuoi-mo-hinh.md](t047/bay-giam-do-rong-chuoi-mo-hinh.md). Phản biện chéo của GPT: [T-047-gpt-phan-bien.md](T-047-gpt-phan-bien.md); xử lý ở mục 8.

**Nhãn:** Mô tả, chưa kiểm định. Mọi số trong tài liệu đều tính trên 2022–2024, là dữ liệu **đã nhìn**. Chúng chỉ dùng để xếp ưu tiên, không phải bằng chứng có lợi thế.

## Kết luận ngắn

1. **Chưa tìm thấy đặc trưng nào qua được kiểm định đa phép.**
   - Tác nhân A thử 70 đặc trưng: q nhỏ nhất 0,383. Số phép có p < 0,05 là 3, đúng bằng mức may rủi cho ra (khoảng 3,5).
   - Ý 18 của GPT (tỷ lệ thất bại gần đây) có IC −0,009.
   - RS SEPA có IC −0,002. Đây là đặc trưng GPT xếp số 1, cũng là giải pháp 1 của T-046.
2. **Có hai ứng viên đáng ghi trước:**
   - **bẫy giảm:** tín hiệu bán CONFIRMED trong [t−20, t] rồi bật thành tín hiệu mua. Riêng độ trễ 0–5 phiên thì dương cả 3 năm, PF 1,08.
   - **độ rộng thị trường:** dùng để loại tín hiệu khi breadthChg10 ≤ 0.

   Cả hai đều yếu dần qua các năm. Bẫy giảm chưa tách khỏi giả dược.
3. **Tự nâng cấp làm được, nhưng chậm.**
   - Với lợi thế 1%/lệnh trên toàn dòng sự kiện, lực phát hiện là 74% sau khoảng 52 tháng.
   - Bộ lọc giữ 15% sự kiện thì chỉ 14% sau 5 năm.
   - Mỗi năm thực tế chỉ chấm được 1–3 ý tưởng, và chỉ ý có lợi thế ≥ 2%/lệnh mới lộ ra trong 2–3 năm.
4. **Sổ SCR_PAT hiện tại không đủ để làm nền.** Cần sổ mới PRL-v1, ghi một lần, có đặc trưng và giả dược chụp tại t_detect.
5. **Thăng hạng luôn cần câu cho phép của người dùng.** Không chép cơ chế `decidePromotion` đang có, vì nó tự thăng hạng ([tuner.js:288](../../backend/src/market/research/tuner.js)).

## 1. Đặc trưng kiểm chứng được, xếp ưu tiên

| Hạng | Đặc trưng | Nguồn ý | Bằng chứng mô tả (2022–2024) | Quyết định |
|---|---|---|---|---|
| 1 | Bẫy giảm [t−20, t]; biến thể trễ 1–5 | GPT ý 03, tác nhân A, T-046 giải pháp 3 | Chênh +1,36 [0,39; 2,52]; so với giả dược khớp độ trễ [−0,17; 1,55]; trễ 1–5 cho +1,16, PF 1,08, hơn giả dược cùng độ trễ [0,05; 3,11] | Ghi trước BT-1 và BT-2 |
| 2 | Độ rộng: loại khi breadthChg10 ≤ 0 | GPT ý 02, tác nhân A | ≤ 0 cho −1,56, PF 0,75, xấu 3/3 năm; > 0 cho ≈ 0 | Ghi trước BR-1 |
| 3 | Họ G1 (đôi, ba, VĐV ngược, đảo) | tác nhân A | +1,48, n 124, KTC chứa 0 | Chỉ chấm trên sổ tiến, vì họ `hs` đã dùng trên 2014–2021 |
| 4 | Hợp lưu IHS trong [t−20, t] | Claude (liên kết engine) | +0,33, n 211, 3/3 năm | Chỉ chấm trên sổ tiến |
| 5 | Lần thử thứ n (priorSignals250, priorFails250) | tác nhân A | IC +0,04, 3/3 năm, p 0,06–0,08 | Dự bị |
| 6 | Bộ lọc loại: cảnh báo nến, ATR nở | tác nhân A | IC âm, 3/3 và 2/3 năm | Dự bị |
| — | RS SEPA + marketUp | GPT ý 01, T-046 giải pháp 1 | IC ≈ 0 ở mọi chế độ | **Hạ ưu tiên** xuống dưới bẫy giảm |
| — | Tỷ lệ thất bại gần đây (cảm biến chế độ) | GPT ý 18 | IC −0,009 [−0,055; 0,042] | Bác bỏ ở bước sàng lọc |
| — | Tiếp diễn (lệnh mua trước đã đạt T1) | Claude | +0,16, PF 0,86 | Bác bỏ |
| — | Dự báo "mô hình tiếp theo" | Claude | Tín hiệu kế tiếp cùng hướng 32–55%, gần tung đồng xu | Bác bỏ làm tín hiệu; chỉ hiển thị mô tả nếu cần |
| — | Điểm engine, chiều cao, thanh khoản, đỉnh 52 tuần | tác nhân A | IC ≈ 0 | Không dùng |

Các ý còn lại của GPT chưa chấm:
- ý 10 (trong phiên);
- ý 11 (dòng tiền ngành);
- ý 12 (khối ngoại);
- ý 16 (SUE);
- ý 17 (cổ tức);
- ý 20 (HHI).

Lý do: snapshot thiếu dữ liệu point-in-time, gồm ngành theo thời gian, khối ngoại, ngày công bố kết quả và nến phút. Muốn chấm thì phải ghi dần trên sổ tiến (xem 2a).

## 2. Vòng tự nâng cấp

Vòng có sáu bước:
1. **Quan sát:** xem bảng mô tả sổ tiến.
2. **Ý tưởng:** GPT hoặc tác nhân đề xuất.
3. **Đăng ký:** PR vào registry, có băm, tốn một suất α.
4. **Chấm tuần tự.**
5. **Đề xuất thăng hạng:** cần câu cho phép.
6. **Giám sát và hạ hạng:** tự động, nhưng chỉ đưa về nhãn an toàn.

### 2a. Sổ sự kiện PRL-v1 (thay cho dùng SCR_PAT)

Sổ SCR_PAT thiếu nhiều thứ. Claude đã đối chiếu từng điểm với mã:

| Thiếu | Bằng chứng |
|---|---|
| Không ghi FAILED | [signalTracking.js:89](../../backend/src/market/strategies/signalTracking.js) → không có dữ liệu tiến cho bẫy giảm |
| Chỉ chấm T+3/5/10, từ đóng cửa ngày tín hiệu | [feedback.js:7](../../backend/src/market/research/feedback.js) |
| Không sao lưu bảng sổ | [ledgerBackup.js:8](../../backend/src/market/ledgerBackup.js) chỉ có tiền tố KV |
| Không lưu đặc trưng, hình học hay băm engine | — |

Thiết kế PRL-v1, theo tác nhân B, đã sửa:
- **Khoá:** `pring:ev:<ngày>`, ghi một lần, có mục lục tự lành như `alpha:snap:*` + [ledgerIndex.js](../../backend/src/market/ledgerIndex.js), có chuỗi băm theo ngày.
- **Mỗi sự kiện gồm:**
  - `tDetect` (lần đầu thấy CONFIRMED), lấy từ KV `pring:seen`;
  - hình học đóng băng;
  - vector đặc trưng point-in-time;
  - **10 giả dược chọn tại t_detect**: cùng ngày, cùng sàn, bậc ba RS, r20, GTGD20, và *không có sự kiện Pring trong [t−20, t]*. Tác nhân B viết ±20, là nhìn trước; đã sửa như ở T-046.
- **Thêm sự kiện BEAR_CONFIRMED, BEAR_FAILED** để có dữ liệu tiến cho bẫy giảm.
- **Lưu thêm vector của tập đủ điều kiện**, mỗi mã 11 số. Có vector này thì sau này tính được đặc trưng ngành hay khối ngoại mà không cần dữ liệu lịch sử.
- **Kết quả để riêng ở `pring:out:<ngày>`**, ghi khi đủ T+20 theo luật VN.
- **Cỡ:** khoảng 20–30 KB/ngày (ước tính), thêm tiền tố `pring:` vào sao lưu.

### 2b. Registry challenger

- Đặt trong git: `strategies/pring/registry.js`, khoá băm bằng test như `NG_PREREG_HASH`.
- Challenger chỉ được chấm trên sự kiện có `tDetect > registeredAt`. Sửa logic thì phải tạo id mới, tốn suất mới.
- Băm engine đổi thì lưu trữ đoạn cũ, mở đoạn mới. Vì vậy **phải làm PR-0 của T-046 trước khi bật sổ.**

### 2c. Chấm tuần tự

- **Điểm:** hạng của mã trong nhóm {mã + 10 giả dược}, cùng luật vào và ra, quy về [−1, 1].
- **Gộp theo khối tháng**, cắt ±0,3. Không cược từng sự kiện: khi có cú sốc chung theo tháng τ ≈ 1%, cược từng sự kiện báo nhầm 5,2% so với α 1,25%. Đây là mô phỏng của tác nhân B.
- **e-process aGRAPA.**
- **FDR trực tuyến e-LOND**, α = 0,05, 9 suất γ = (0,25; 0,20; 0,15; 0,10; 0,10; 0,05 ×4).
- **Dừng vì vô vọng:** e-process ngược cho H0′ "lợi thế ≥ 1%".
- **Hạn chót:** 36 tháng. Đã bỏ "600 sự kiện", vì với 65 sự kiện/tháng thì hạn đó hết sau ~9 tháng, mâu thuẫn với cổng 18 tháng.

### 2d. Thăng và hạ hạng

| Trạng thái | Điều kiện | Ai quyết |
|---|---|---|
| REGISTERED → SHADOW | PR registry merge | người dùng (merge) |
| SHADOW → CANDIDATE | Đủ cả 6 điều kiện:<br>• E ≥ 1/α_j<br>• ≥ 300 sự kiện, ≥ 18 tháng<br>• dương cả hai nửa<br>• PF danh mục ≥ 1,1<br>• không năm nào đóng góp > 50%<br>• không nằm trọn trong cửa sổ HNX→HOSE (22/12/2026–15/01/2027) | tự động (chỉ đổi nhãn nội bộ) |
| CANDIDATE → CHAMPION | Câu cho phép đích danh "thăng hạng PRING-Cx" | **người dùng** |
| CHAMPION → DEMOTED | e-detector CUSUM ≥ 120. Luật này duyệt cùng câu thăng hạng | tự động, chỉ đưa về nhãn "Mô tả, chưa kiểm định" và báo |
| Trôi (số sự kiện mỗi tháng ngoài 25–101, PSI, băm đổi) | — | chỉ cảnh báo |

### 2e. Meta-labeling ML-1 (chế độ ngầm)

- Thứ được kiểm định là *quy trình*:
  - hồi quy logistic L2, học lại mỗi tháng;
  - dự báo ghi vào sự kiện ngay tại t_detect;
  - purge và embargo ≥ 20 phiên. `walkForwardFolds` hiện chỉ embargo 5.
- Học lại không tốn suất α mới. Đổi công thức thì là challenger mới.
- Khởi động lạnh khi có ≥ 300 sự kiện đã đáo hạn, khoảng 6 tháng.
- Không huấn luyện trên 2014–2021.

## 3. Lộ trình PR

Tất cả nằm sau cờ, mặc định tắt. Khi cờ tắt, hành vi y như main, có test snapshot chứng minh.

| PR | Nội dung | Cờ |
|---|---|---|
| PR-0 (T-046) | Hạ tầng đo; sửa 2 lỗi ra lệnh khi khoá sàn bằng **tuỳ chọn mới** của `simulateVnTrade`, mặc định giữ hành vi cũ. Lý do: hàm này dùng chung với CANSLIM ([canSlimV2.js:283](../../backend/src/market/strategies/canSlimV2.js)), Nền phá vỡ ([baseBreakoutV2.js:138](../../backend/src/market/strategies/baseBreakoutV2.js)) và Hợp lưu ([convergenceV2.js:79](../../backend/src/market/strategies/convergenceV2.js)). Có test hồi quy đầu ra từng chiến lược | `FEATURE_PRING_RESEARCH` |
| L0 | `pring/events.js`: t_detect, đóng băng hình học, đặc trưng, giả dược | (thuần, không có cờ) |
| L1 | `pring/ledger2.js` ghi sổ PRL-v1 sau `recordSignals` lúc 15:45; ledgerHealth, sao lưu | `FEATURE_PRING_LEDGER2` |
| L2 | `pring/outcomes.js` + job 16:50: kết quả theo luật VN cho sự kiện và giả dược | cùng cờ |
| L3 | `pring/eprocess.js` thuần: aGRAPA, e-LOND, e-detector. Test Monte Carlo báo nhầm ≤ α | — |
| L4 | `registry.js` + `PRING_REG_HASH` + route chỉ cho admin | `FEATURE_PRING_REGISTRY` |
| L5 | ML-1 chạy ngầm, job Chủ nhật | cùng cờ |
| L6 | Giao diện, chỉ làm khi có CANDIDATE và câu cho phép | — |

Tác động tới tab khác:
- **Chạm mã dùng chung:** `strategyJobs.js` (thêm một lệnh gọi sau cờ), `ledgerBackup.js` (thêm tiền tố), `ledgerHealth.js` (chỉ thêm spec khi cờ bật).
- **Bảo vệ:**
  - test snapshot cho `ledgerRows` và KV khi cờ tắt;
  - không đổi `scanPatterns`, `patternScan.js` hay SCR_PAT;
  - job mới có timeout 10 phút, chạy hàng nền;
  - trần 200 KB cho mỗi tài liệu ngày.
- **Tải Gateway:** ước tính dưới 50 ms và dưới 1 MB mỗi ngày, chưa đo. Phải đo heap sau khi bật, vì Gateway từng OOM.

## 4. Lực thống kê (mô phỏng của tác nhân B, ước tính)

| Lợi thế/lệnh | 10 sự kiện/tháng | 30/tháng | 65/tháng |
|---|---|---|---|
| 0 (báo nhầm, khối tháng) | 0,1% | 0,1% | 0,0% |
| 0,5% | 2,8% | 4,0% | 2,2% |
| 1% | 13,8% | 51% | 74% (52 tháng) |
| 2% | 86% (41 tháng) | 100% (26 tháng) | 100% (24 tháng) |

Rủi ro lớn nhất là chế độ thị trường kéo dài. Với tự tương quan khối ρ = 0,8, báo nhầm là 5–12%, vượt α. Cách bù:
- khớp thêm ngành vào giả dược khi có dữ liệu;
- cổng "không năm nào > 50%";
- người dùng duyệt thăng hạng.

Chưa có lời giải thống kê đầy đủ cho rủi ro này.

## 5. Mâu thuẫn và lựa chọn (luật 5)

| Vấn đề | Ý kiến | Chọn | Vì sao |
|---|---|---|---|
| Ưu tiên số 1 | GPT: RS SEPA + marketUp | Bẫy giảm | Tác nhân A: IC RS ≈ 0 ở mọi chế độ. Claude chạy lại bẫy giảm thấy khớp |
| Ý 18 | GPT xếp top 4 | Bác bỏ | Claude chạy: IC −0,009 |
| Đơn vị cược | GPT: từng sự kiện, Z = clip(D/0,02) | Khối tháng (tác nhân B) | Từng sự kiện báo nhầm 5,2% > α khi có cú sốc chung |
| Dãy γ của e-LOND | GPT: 1/[i(i+1)], vô hạn suất | 9 suất dồn đầu (tác nhân B) | Mỗi năm chỉ chấm 1–3 ý; dồn α vào vài suất đầu thì lực cao hơn |
| Giả dược ±20 phiên | Tác nhân B, T-046 bản cũ | [t−20, t] | Nửa sau t là nhìn trước. GPT phát hiện, Claude xác minh, đã sửa trong [nang-cap-pring.md](nang-cap-pring.md) |
| Luật tiến của 3 giải pháp T-046 (Holm, 24 tháng) và registry | Tác nhân B: gộp vào suất 1–3 của e-LOND, chia α 0,6 cho lần nhìn cố định và 0,4 cho e-process | **Chờ người dùng quyết** | Nếu chạy riêng, tổng sai lầm cả dòng Pring lên ~0,10 |
| Hợp lưu với engine khác | Ý tưởng của người dùng | Chỉ chấm IHS trên sổ tiến | Khả thi kỹ thuật (29 giây cho 3 năm). Các engine đều đã KHÔNG ĐẠT riêng lẻ |

## 6. Việc cần người dùng quyết

1. Duyệt bộ ghi trước BT-1, BT-2, BR-1 (Holm m = 3), chạy trên 2014–2021 trừ họ `hs`, có quy tắc dừng.
2. Chọn cách gộp luật tiến T-046 với registry (mục 5).
3. Cho phép làm PR-0 và L0–L4 sau cờ tắt. Bật cờ trên Gateway cần câu cho phép riêng.

## 7. Chưa làm / giới hạn

- Thiên lệch sống sót: snapshot chỉ có mã còn niêm yết. Sổ tiến không có lỗi này.

- Chưa đọc ngày ghi đầu tiên của SCR_PAT trên production, chưa đo heap Gateway.
- Chưa có ngành, khối ngoại hay ngày công bố point-in-time. Vì vậy 6 ý của GPT chưa chấm.
- Mô phỏng lực dùng mô hình giản lược: nhiễu t(4), giả dược độc lập.
- Khoảng 100 phép đã chạy trên 2022–2024. Vài kết quả "đẹp" là do may rủi.

## 8. Phản biện chéo (GPT) và xử lý

GPT nêu 20 điểm. Claude kiểm từng điểm.

| Điểm | Kết luận | Xử lý |
|---|---|---|
| Bootstrap chênh lệch lấy mẫu riêng hai nhóm | Đúng | Đổi sang bootstrap ghép theo tháng, chạy lại. Kết luận không đổi |
| Giả dược A7 chưa khớp độ trễ; nhóm thật có trễ 0 | Đúng một phần | Thêm A8 khớp độ trễ. Trễ 0 có n = 0, nên không ảnh hưởng |
| Giả dược trong PRL-v1 loại chính đối chứng mà BT-1 cần | Đúng | Mỗi giả thuyết khoá bộ đối chứng riêng trong registry. Đối chứng của BT-1 và BT-2 là ngày sau tín hiệu bán, không có mua, khớp độ trễ |
| Ngưỡng r20 ở A6 tính trên toàn kỳ | Đúng | Chỉ dùng để mô tả. Kết luận cơ chế hạ xuống mức thăm dò |
| Thiên lệch sống sót (267 mã còn niêm yết) | Đúng | Ghi vào giới hạn. Sổ tiến PRL-v1 lưu tập đủ điều kiện từng ngày nên không có lỗi này |
| Cắt hai đầu (lịch sử đầu kỳ, C2 cuối kỳ) | Đúng | Ghi vào giới hạn. C2 vốn đã bị bác bỏ |
| PRL-v1 cần luồng nghiên cứu riêng: engine chỉ trả 3 mô hình, FAILED xếp cuối | Đúng | L0/L1 gọi luồng nghiên cứu trước bước cắt 3 mô hình, sau cờ. Đầu ra tab giữ nguyên |
| `tDetect` phụ thuộc KV `seen` | Đúng | L1 phải dựng lại `seen` từ sổ khi mất KV, ghi nguyên tử, cấm hồi tố tín hiệu |
| Nhãn x (T+20) khác PF (60 phiên); embargo của ML-1 | Đúng | Ghi ngày đáo hạn thực của từng nhãn. ML-1 chỉ học trên nhãn đã đáo hạn |
| Hạn 600 sự kiện mâu thuẫn với cổng 18 tháng | Đúng | Bỏ 600, hạn 36 tháng. Lực phải mô phỏng lại qua toàn bộ cổng trước L3 |
| Cổng "không năm nào > 50%" | Đúng | Đổi thành kiểm tra bỏ từng năm: bỏ năm nào thì E và dấu vẫn giữ |
| e-process sau khi cắt có hợp lệ không | Một phần | Dưới H0 *đối xứng* (do giả dược hoán đổi được), cắt đối xứng vẫn giữ trung bình 0, nên vẫn hợp lệ. Nhưng chính giả định đối xứng có thể sai khi chế độ thị trường kéo dài (ρ = 0,8 báo nhầm 5–12%). Vì vậy E chỉ là điều kiện cần cho CANDIDATE, không bao giờ tự thăng hạng |
| Điểm hạng và "lợi thế 1%" khác đơn vị | Đúng | L3 chọn một đại lượng cho cả e-process thuận, e-process ngược và bảng lực |
| Ngân sách e-LOND hết sau 9 suất | Đúng, có chủ đích | Một sổ ngân sách lâu dài, thứ tự cấp suất theo ngày merge registry. Không đặt lại α. Hết suất thì phải có quyết định mới của người dùng |
| CUSUM ≥ 120 chưa hiệu chuẩn | Đúng | L3 phải mô phỏng thời gian trung bình tới báo nhầm và độ trễ phát hiện trước khi dùng |
| BT-2 hậu nghiệm, chưa có một p chính | Đúng | Một p chính (so với giả dược cùng độ trễ). PF là cổng phụ |
| BR-1 so sánh hai nhóm ngày khác nhau | Đúng | Đổi thành so danh mục có và không lọc, cùng lịch, vốn, phí |
| Quy tắc dừng loại cả BT-2 | Đúng | Chỉ dừng khi BT-1 và BT-2 cùng sai dấu |
| PR-0 sửa `simulateVnTrade` dùng chung | **Đúng, quan trọng** | Thêm tuỳ chọn, mặc định cũ, test hồi quy CANSLIM, Nền phá vỡ, Hợp lưu |
| Tác vụ CPU chặn Gateway; sao lưu đọc lại mọi khoá | Đúng | Evaluator chạy qua `runCpu` hoặc worker. Sao lưu tăng dần cho `pring:`. Đo heap trước khi bật cờ |
| Thiếu so trực tiếp với champion, lưu trạng thái, phục hồi sau hạ hạng | Đúng | Thêm vào L4: so ghép cặp challenger với champion trên cùng sự kiện, trạng thái e-process tính lại tất định từ sổ, hạ hạng về phiên bản an toàn trước đó |
