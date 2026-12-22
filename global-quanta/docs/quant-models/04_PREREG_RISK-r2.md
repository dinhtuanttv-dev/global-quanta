# Prereg RISK-r2 — Xếp hạng rủi ro sụt mạnh tương đối, không phát biểu xác suất tuyệt đối (đăng ký 22/12/2026)

- **Mã engine:** `risk-r2-1.0.0`.
- **Băm cấu hình:** `RISK2_PREREG_HASH` trong `backend/src/market/quant/risk2Defs.js`. Test `backend/test/quantR2Defs.test.js` khoá băm. Đổi bất kỳ số nào ở đây hoặc trong `risk2Defs.js` thì phải viết RISK-r3.
- **Trạng thái:** đăng ký (băm khoá). Mã (`risk2.js`), dịch vụ Gateway sau công tắc tắt (`risk2Service.js`), công cụ AI `risk_rank_today` và script PC đã cài ở PR T-178; **chưa bật gì, chưa có sổ tiến, chưa chạy OOS**. RISK-r1 và băm `61b68f79fa5753a6` **không đổi**; RISK-r2 chạy song song, không thay thế r1 cho tới khi cổng đạt.
- **0 đồng:** không API trả phí, không thư viện mới, không đổi hạ tầng. Công tắc dự kiến `FEATURE_QUANT_RISK2`, mặc định tắt.
- **Nhãn:** "Mô tả, chưa kiểm định" cho tới khi cổng đạt trên sổ tiến **và** chủ dự án duyệt đổi nhãn.
- **Sửa đổi 22/12/2026 (trước khi duyệt, ghi vì phát hiện lúc cài đặt):** bản đầu đặt Q2/Q5 theo năm dương lịch với ≥ 1.500 cảnh báo mỗi đoạn. Đoạn nửa năm chỉ có khoảng 1.000 cảnh báo (top 5 % ≈ 8–9 mã/ngày × 125 phiên) nên cổng không thể đạt về mặt cấu trúc. Đổi sang đoạn 125 phiên liên tiếp, ≥ 700 cảnh báo mỗi đoạn. Băm cũ `1bc525a2d60e00ab` bị thay. Không đổi cổng nào khác, không dựa vào kết quả DEV để chọn con số 700 (chọn theo công suất: khoảng 2/3 số cảnh báo kỳ vọng mỗi đoạn).
- **Phạm vi:** chỉ mục tiêu **sụt mạnh (D)**. Mô hình biến động V của r1 không bị đụng; xem §9.

## 0. Những điều phải nói thẳng trước khi đọc tiếp

1. **Đây không phải mô hình dự báo chính xác hơn.** DEV cho thấy xếp hạng không cần mô hình theo biên độ Parkinson 22 phiên cho lift tương đương mô hình logistic của r1 (top 5 %: 1,87 so với 1,72 trên cùng mẫu chấm). RISK-r2 bỏ phần "mô hình" và **sửa cách nói với người dùng**, không nâng độ chính xác dự báo. Lift trần quanh 1,8 dù chọn lọc hơn (top 1–3 %).
2. **Điều được sửa là cách phát biểu.** Mô hình r1 nói "97 %" cho nhóm mà thực tế chỉ 39 % trúng (bin 0,9–1: 6.822 mẫu) và năm 2022 dự báo trung bình 0,87 khi thực tế 0,37. Tỷ lệ sụt mạnh nền **trôi theo năm** (36,6 % / 16,2 % / 13,7 % cho 2022 / 2023 / 2024), nên xác suất tuyệt đối không đáng tin. Cái ổn định là **tương đối so với mã trung bình cùng ngày** (lift 1,43 / 1,92 / 1,90 theo năm).
3. **Đã thử và thất bại trên DEV** (đều tính vào số lần thử): sửa lệch tỷ lệ nền (ECE không đổi, AUC 0,605 → 0,584), hiệu chuẩn lại Platt trượt (ECE 0,118 → 0,223), chỉ phát khi AUC gần đây cao (**ngược**: nhóm im lặng AUC 0,68, nhóm phát 0,51), điều kiện "đã giảm ≥ 15 % từ đỉnh 22 phiên" (lift gộp 2,2 nhưng 2024 chỉ 0,97). Kỹ năng không ổn định theo thời gian.
4. **DEV đã bị nhìn 9 lần**; số quy tắc đã so sánh **không ít hơn 20** (`nTrialsFloor`). DEV không còn là bằng chứng.
5. **Không hứa "gấp đôi" độ chính xác.** Thứ có thể đo và có thể gấp đôi là **độ lệch của câu AI nói** (xem cổng Q4), không phải lift.

## 1. Câu hỏi

Nếu mỗi ngày chỉ xếp hạng các mã trong universe theo biên độ Parkinson 22 phiên (không tham số, không huấn luyện), thì nhóm 5 % cao nhất có tỷ lệ sụt mạnh 20 phiên cao hơn mã trung bình cùng ngày ổn định theo thời gian không? Và câu phát biểu "gấp khoảng X lần mã trung bình cùng ngày" có đúng hơn đáng kể so với con số xác suất tuyệt đối của r1 không?

## 2. Mục tiêu và nhãn

- **D(t) = 1** nếu min(close t+1..t+20) / close t − 1 ≤ −10 % (như r1) **với dung sai số học ε = 1e−9** ở biên (sửa lỗi R01 của r1: `90/100 − 1 = −0,09999999999999998` bị tính 0). Mẫu có phiên thứ 20 rơi quá 25 phiên lịch VN-Index sau t thì bỏ mẫu (như r1).
- Nhãn r2 được dùng cho **mọi** bên so sánh, kể cả r1 (r1 được chấm lại trên nhãn r2).

## 3. Quy tắc xếp hạng (không tham số, không huấn luyện)

- **Đặc trưng:** `lnPK22` như r1 (`riskFeatures.js`): ln của biên độ Parkinson 22 phiên, sàn 1e−4; phiên có H ≤ L hoặc thiếu H/L thì dùng r² của phiên đó.
- **Xếp hạng trong ngày:** các mã đủ điều kiện universe (như r1) xếp theo `lnPK22` giảm dần; hoà theo mã tăng dần.
- **Nhóm cảnh báo:** top **5 %** mỗi ngày, `k_t = max(1, round(0,05 · N_t))`.
- Không có bước huấn luyện, hiệu chuẩn hay conformal, nên **không có rò rỉ nhãn** kiểu R02 của r1. Mã chỉ dùng dữ liệu đến hết ngày t.
- Con số 5 % và `lnPK22` được chọn **sau khi nhìn DEV** (xem §0.4). `RV22` (lift 1,83) bị bỏ vì `lnPK22` (1,87) hơi cao hơn; chênh lệch nhỏ và nằm trong sai số.

## 4. Đối chứng cùng ngân sách

Mỗi ngày đối chứng phát **đúng `k_t` mã** của cùng ngày:

| Ký hiệu | Cách xếp hạng |
|---|---|
| E1 | xác suất sụt mạnh của r1 (`D-LOGIT-1`, cấu hình đã chọn trên DEV, `riskStatus.js`) giảm dần |
| E2 | `RV22` giảm dần |
| E0 | toàn bộ mã trong ngày (tỷ lệ nền cùng ngày) |

**Lift** = tỷ lệ D=1 của nhóm cảnh báo / tỷ lệ D=1 của E0 **cùng các ngày** (chuẩn hoá trong ngày, loại hiệu ứng thị trường chung).

## 5. Giai đoạn và bằng chứng

| Giai đoạn | Ngày | Vai trò |
|---|---|---|
| DEV | 01/07/2022 – 31/12/2024 | **Đã bị nhìn 9 lần.** Chỉ mô tả |
| OOS một lần, chung | 02/01/2025 – 30/11/2026 | **KHOÁ.** Chung một lệnh cho r1 và r2, chạy khi chủ dự án nói đúng "chạy OOS RISK-r1 và RISK-r2 một lần" (lệnh gộp `scripts/quant-oos-joint.mjs`, cưỡng chế bằng mã từ T-180); không trước 16:00 ngày 24/12/2026 |
| **Sổ tiến (bằng chứng chính)** | Từ phiên đầu sau khi bật `FEATURE_QUANT_RISK2` | ≥ **250 phiên** có kết cục đã chốt (nhãn 20 phiên, nên cần thêm 20 phiên chờ) |

**Sổ tiến bất biến:** mỗi ngày lưu bản chụp tập mã được chấm, `lnPK22`, tập cảnh báo của r2, của E1 và E2 tại thời điểm t; chỉ bổ sung kết cục sau. **Sổ riêng cho từng cấu hình** (băm prereg + cặp cấu hình thực tế), không trộn (sửa lỗi R06 của r1).

## 6. Cổng (áp cho OOS rồi cho sổ tiến)

KTC: bootstrap khối 20 ngày, 2.000 vòng, seed 20261222, hai phía 95 %.

| Cổng | Điều kiện |
|---|---|
| Q1 | Lift của nhóm cảnh báo r2: ≥ **1,5** và cận dưới KTC ≥ **1,3** (DEV 1,71 – 1,87: ngưỡng thấp hơn có chủ ý vì thiên lệch chọn quy tắc) |
| Q2 | Ổn định: lift ≥ **1,3** trong **mỗi đoạn 125 phiên liên tiếp** của giai đoạn đánh giá (đoạn cuối < 125 phiên thì ghép vào đoạn trước), mỗi đoạn ≥ **700** mẫu cảnh báo |
| Q3 | Không kém r1: hiệu tỷ lệ trúng r2 − E1 có cận dưới KTC > **−1,5 điểm phần trăm**. Tuyên bố "vượt r1" chỉ khi cận dưới > 0 |
| Q4 | **Độ lệch phát biểu** (định nghĩa dưới): tỷ số (độ lệch của xác suất tuyệt đối r1) / (độ lệch của phát biểu lift r2) ≥ **2** |
| Q5 | ≥ 700 mẫu cảnh báo mỗi đoạn (như Q2), trải ≥ 8 cụm 20 phiên |

**Độ lệch phát biểu.** Sau mỗi 20 phiên, từ các cảnh báo **đã biết kết cục** trong 250 phiên gần nhất, tính lift quá khứ `L̂`; phát biểu cho 20 phiên kế tiếp là "gấp khoảng `L̂` lần mã trung bình cùng ngày" (làm tròn 0,1). Độ lệch của đoạn = |L̂ − lift thực của đoạn| / lift thực của đoạn. Với r1: nhóm top 5 % theo xác suất r1, phát biểu là trung bình xác suất dự báo `p̄` của nhóm; độ lệch = |p̄ − tỷ lệ D thực của nhóm| / tỷ lệ D thực. Lấy trung bình độ lệch qua các đoạn 20 phiên. Đo thử đúng định nghĩa này trên DEV (17 đoạn 20 phiên, mô tả, lạc quan vì DEV đã bị nhìn nhiều lần): độ lệch phát biểu lift của r2 trung bình **0,34**, của xác suất r1 **1,48**, tỷ số **4,3**. Con số 0,34 cho thấy phát biểu lift **không chính xác**: lift quá khứ lệch khoảng một phần ba so với lift thực của đoạn kế tiếp. Q4 chỉ nói r2 *ít sai hơn* r1, không nói r2 *đúng*.

**Cây quyết định (đăng ký trước):**

1. Qua Q1–Q5 → công cụ AI dùng phát biểu **tương đối** và **bỏ** con số xác suất tuyệt đối của r1 khỏi lời AI nói (r1 vẫn tính, vẫn ghi sổ).
2. Qua Q1, Q2, Q5 nhưng trượt Q4 → vẫn dùng phát biểu tương đối (nó không tệ hơn) nhưng không tuyên bố "đúng hơn".
3. Trượt Q1, Q2 hoặc Q5 → KHÔNG ĐẠT; công cụ AI nói rõ "chưa có bằng chứng xếp hạng ổn định" và giữ nhãn "Mô tả, chưa kiểm định".
4. Trượt Q3 (kém r1 quá 1,5 điểm) → giữ r1 để xếp hạng, nhưng vẫn phát biểu tương đối (để sửa lỗi phát biểu).

## 7. Cách AI được phép nói (đăng ký trước)

- Được nói: "xếp trong nhóm 5 % mã biến động cao nhất hôm nay; lịch sử nhóm này sụt mạnh ≥ 10 % trong 20 phiên **gấp khoảng L̂ lần** mã trung bình cùng ngày" + nhãn "Mô tả, chưa kiểm định".
- **Cấm nói** phần trăm xác suất sụt mạnh của một mã như một dự báo. Được nói **tỷ lệ đã quan sát** của 20 phiên gần nhất đã biết kết cục như một sự thật mô tả ("trong 250 phiên đã chốt, X % mã sụt mạnh"), không như dự báo.
- Mã ngoài universe, thiếu dữ liệu hoặc không được chấm: nói đúng trạng thái đó, không nói "an toàn" (cùng sửa A06).

## 8. Quy tắc chống tự lừa

- Không đổi `lnPK22`, 5 %, ε, nhãn, cổng hay đối chứng theo kết quả DEV / OOS / sổ tiến. Muốn đổi thì viết RISK-r3.
- Không dùng dữ liệu từ 2025 trở đi để chỉnh tham số. Không chạy lại OOS.
- **Cấm đổi thước đo.** Mọi so sánh với r1 dùng nhãn §2 và đối chứng cùng ngân sách §4.
- **Thiên lệch sống sót:** universe chỉ gồm mã đang niêm yết lúc tải; mã sụt rồi huỷ niêm yết không có trong mẫu, nên tỷ lệ D và lift đều có thể bị đánh giá thấp hoặc cao so với thực tế. Mọi báo cáo phải ghi câu này.

## 9. Không nằm trong RISK-r2

- **Mục tiêu V (biến động):** r1 cho thấy HAR thuần (QLIKE 0,3249) tốt hơn HAR-X được chọn (0,3590). Chọn lại V là việc của một prereg riêng, vì đó là câu hỏi khác (dự báo giá trị, có hiệu chuẩn khoảng).
- **Dự báo xác suất tuyệt đối:** không làm; DEV cho thấy mọi cách hiệu chuẩn lại đều tệ hơn hoặc không đổi.

## 10. Việc triển khai (mục 1–4 đã cài ở PR T-178, sau công tắc tắt; bật trên Railway cần câu cho phép riêng; OOS chung với r1 chưa có lệnh gộp)

1. Hàm xếp hạng + nhãn có ε + đối chứng cùng ngân sách (hàm thuần, test biên 100 → 90, hoà, thiếu dữ liệu).
2. Dịch vụ Gateway sau `FEATURE_QUANT_RISK2`, sổ bất biến theo cấu hình.
3. Cập nhật công cụ AI theo §7.
4. Script PC: pha `dev` mô tả, pha `oos` khoá, chạy chung với RISK-r1.
