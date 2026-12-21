# Prereg RISK-r1 — Mô hình rủi ro 20 phiên (đăng ký 21/12/2026, trước khi tải dữ liệu hay chạy kiểm định nào)

- **Mã engine:** `risk-r1-1.0.0`.
- **Băm cấu hình:** `RISK_PREREG_HASH` trong `backend/src/market/quant/riskDefs.js` (hiện `61b68f79fa5753a6`). Test `backend/test/quantRiskDefs.test.js` khoá băm này.
- **Đổi luật:** sau khi bản này được gộp, mọi thay đổi số trong tệp này hoặc trong `riskDefs.js` phải thành RISK-r2 (băm mới, OOS mới).
- **Nguồn kế hoạch:** Doc "Kế hoạch 0 đồng: mô hình định lượng làm công cụ cho AI Thần đèn", giai đoạn G0 và G1.
- **0 đồng:** kiểm định chạy trên PC của chủ dự án bằng `backend/scripts/risk-r1-validate.mjs`. Không gọi API trả phí, không thêm thư viện, không đổi Railway.

## 1. Câu hỏi

Mô hình nhỏ có dự báo rủi ro 20 phiên tới của từng mã tốt hơn các cách đơn giản không?

- **Mục tiêu V (biến động):** RV20f(t) = sqrt(trung bình r², r = log lợi suất đóng cửa của chính mã ở 20 phiên t+1..t+20).
- **Mục tiêu D (sụt mạnh):** D(t) = 1 nếu min(close t+1..t+20) / close t − 1 ≤ −10%, ngược lại 0.

## 2. Dữ liệu

| Mục | Quy định |
|---|---|
| Nguồn | Gateway `/api/market/ta-series?range=5y`, chỉ nhận `priceBasis = ADJUSTED_CUMULATIVE`, bỏ nến `partial` và nến giá ≤ 0 |
| Chỉ số | VNINDEX, cùng route. Lịch phiên = các ngày có nến VN-Index |
| Danh sách mã | `/api/market/scanner/universe` lúc tải (mã đang niêm yết) |
| Universe theo thời điểm | `research/universeAt.js` tại ngày t: minValue 1 tỷ đồng (trung vị GTGD 20 phiên), minSessions 120, phiên gần nhất cách t ≤ 10 ngày; chỉ dùng phiên trước t. Mã còn phải có nến đúng ngày t |
| Nơi để dữ liệu | Ngoài repo, ví dụ `C:\Users\HP\gq-data\risk-r1\`. Không commit dữ liệu giá (repo công khai) |

**Thiên lệch sống sót còn lại:** universe chỉ dựng từ mã đang niêm yết lúc tải, vì Gateway không có danh sách đầy đủ mã đã huỷ niêm yết. Mã bị huỷ niêm yết sau một đợt sụt mạnh không có trong mẫu, nên tỷ lệ D thật có thể cao hơn số đo được. Mọi báo cáo RISK-r1 phải ghi câu này.

## 3. Đặc trưng (chỉ dùng dữ liệu đến hết ngày t)

r_i = ln(close_i / close_{i−1}) trên nến của chính mã. RV_k = sqrt(trung bình r_i² của k phiên gần nhất tới t). Log dùng sàn 1e−4.

| Cột | Công thức |
|---|---|
| lnRV1, lnRV5, lnRV22 | ln(max(RV_k, 1e−4)), k = 1, 5, 22 (bộ HAR) |
| lnPK5, lnPK22 | Biên độ Parkinson k phiên: sqrt(trung bình (ln(H/L))² / (4 ln 2)). Phiên có H ≤ L hoặc thiếu H/L thì dùng r_i² cho phiên đó |
| lnVniRV22 | ln RV22 của VN-Index tại ngày t |
| lnValRatio | ln(GTGD trung bình 5 phiên / GTGD trung bình 60 phiên) |
| regUp, regDown | Nhãn chế độ của VN-Index ngày t theo `classifyRegime` (giá, MA20, MA50, MA50 của 10 phiên trước); SIDEWAY là mốc 0 |

Chỉ dùng lợi suất và tỷ lệ, không dùng mức giá tuyệt đối. Mã cần ít nhất 61 phiên trước t.

## 4. Mô hình (nTrials = 11, liệt kê hết)

| Mã cấu hình | Mục tiêu | Vai trò | Mô tả |
|---|---|---|---|
| V-RV22 | V | Mốc | Phương sai dự báo = RV22² |
| V-EWMA | V | Mốc | RiskMetrics λ = 0,94, khởi tạo bằng trung bình r² 22 phiên đầu |
| V-HAR | V | Mốc | OLS gộp mọi mã: ln RV20f ~ lnRV1 + lnRV5 + lnRV22 |
| V-HARX-0.1 / 1 / 10 / 100 | V | Ứng viên | Ridge trên 9 đặc trưng đã chuẩn hoá, λ trong [0,1; 1; 10; 100], không phạt chặn |
| D-BASE | D | Mốc | Tỷ lệ D = 1 trong tập huấn luyện theo từng chế độ VN-Index |
| D-LOGIT-1 / 10 / 100 | D | Ứng viên | Logistic L2 (`structure/ml.js`) trên 9 đặc trưng, rồi hiệu chỉnh isotonic |

- HAR và HAR-X dự báo ŷ = ln RV20f. Phương sai dự báo = exp(2ŷ + 2s²), s² là phương sai phần dư trên tập huấn luyện.
- D-LOGIT: logistic huấn luyện trên 80% ngày đầu của tập huấn luyện (bỏ 20 phiên cuối của phần này), isotonic trên 20% ngày sau.
- Mỗi lần huấn luyện dùng tối đa 120.000 mẫu, lấy đều theo thứ tự (ngày, mã) khi vượt trần.

## 5. Walk-forward

- Lưới huấn luyện bắt đầu ở phiên lịch đầu tiên từ 01/07/2022, rồi mỗi 20 phiên. DEV và OOS dùng chung lưới.
- Ở mỗi mốc c, chỉ dùng mẫu có c_mẫu + 20 (purge) + 5 (embargo) < c. Mô hình dự báo cho 20 phiên lịch [c, c + 20).
- Một mốc chỉ huấn luyện khi có ≥ 60 ngày và ≥ 3.000 mẫu. Mọi cấu hình được chấm trên **cùng** tập mẫu (giao của các cấu hình có dự báo).
- Khoảng 80% (cổng V2): ŷ ± q, q là phân vị ⌈(n+1)·0,8⌉/n của |phần dư| thật của các dự báo trước đó đã đủ nhãn trước c, trong 250 ngày lịch gần nhất, cần ≥ 2.000 phần dư.
- λ của HAR-X chọn theo QLIKE trung bình thấp nhất trên DEV; λ của logistic chọn theo Brier thấp nhất trên DEV. Chọn một lần, ghi vào báo cáo DEV.

## 6. Ba giai đoạn

| Giai đoạn | Ngày dự báo | Vai trò | Trạng thái |
|---|---|---|---|
| **Khởi động** | 12/2021 – 06/2022 | Tích đủ 120 phiên cho universe và cửa sổ đặc trưng | — |
| **DEV** | Từ 01/07/2022, nhãn kết thúc ≤ 31/12/2024 | Chọn λ, kiểm mã chạy đúng. Không chỉnh luật theo kết quả | Được chạy |
| **OOS một lần** | 02/01/2025 – 30/11/2026, nhãn đủ 20 phiên | Phán quyết | **KHOÁ.** Script đòi `RISK_R1_OOS_APPROVED=1` và tự chặn lần chạy thứ hai |
| **Sổ tiến** | Từ phiên đầu sau khi bật trên Gateway | Xác nhận | Tối thiểu 60 phiên đã chấm |

Khoảng 2025–2026 đã được A-r1 dùng cho giả thuyết khác (lợi suất ngành). Biến động và sụt mạnh từng mã chưa ai nhìn trên khoảng này.

## 7. Cổng đạt (áp cho OOS, rồi cho sổ tiến)

| Cổng | Điều kiện |
|---|---|
| V1 | QLIKE trung bình của HAR-X đã chọn thấp hơn cả V-HAR, V-EWMA và V-RV22. Với từng mốc: Diebold–Mariano một phía p < 0,05 trên chuỗi chênh lệch QLIKE trung bình theo ngày. Phương sai dài hạn dùng nhân chữ nhật độ trễ 19 (= kỳ hạn − 1, như bài gốc Diebold–Mariano 1995) kèm hiệu chỉnh mẫu nhỏ Harvey–Leybourne–Newbold; nếu phương sai ra ≤ 0 thì dùng Newey–West Bartlett độ trễ 20. Cần đạt cả ba (kiểm định giao–hợp, không cần hiệu chỉnh đa so sánh) |
| V2 | Tỷ lệ RV20f nằm trong khoảng 80% conformal: 76–84% |
| D1 | Brier skill so với D-BASE > 0 và cận dưới KTC 95% > 0 (bootstrap khối 20 ngày, 2.000 vòng, seed 20261221); ECE 10 bin ≤ 0,03; AUC > 0,55; ≥ 1.000 mẫu |

QLIKE(σ², h) = σ²/h − ln(σ²/h) − 1, với σ² = RV20f². Mẫu có σ² < 1e−8 bị bỏ khỏi QLIKE.

**Vì sao không dùng Newey–West Bartlett độ trễ 20 như bản kế hoạch:** nhãn 20 phiên chồng nhau nên chuỗi chênh lệch có tự tương quan tới độ trễ 19. Mô phỏng 1.000 chuỗi MA(19) kỳ vọng 0, 500 ngày (gần bằng số ngày OOS): Bartlett 20 bác bỏ 11% thay vì 5%, nhân chữ nhật 19 + HLN bác bỏ 6,6%. Test `quantRiskModels.test.js` giữ mô phỏng này.

**Kết luận**
- **ĐẠT** khi qua V1, V2, D1 trên OOS rồi trên sổ tiến ≥ 60 phiên. Đổi nhãn sang "Có bằng chứng" vẫn cần chủ dự án duyệt.
- Mô hình biến động và mô hình sụt mạnh được kết luận riêng: V cần V1 + V2, D cần D1.
- **KHÔNG ĐẠT:** mô hình giữ nhãn "Mô tả, chưa kiểm định". Công cụ AI vẫn có thể trả số, nhưng phải kèm nhãn đó và không được nói là đã kiểm định.

## 8. Không làm

- Không chỉnh đặc trưng, λ, ngưỡng −10%, kỳ hạn 20 phiên hay cổng theo kết quả DEV hoặc OOS.
- Không chạy lại OOS. Không thêm cấu hình ngoài danh sách ở mục 4.
- Không dùng dữ liệu tick, nến phút hay số liệu cơ bản trong RISK-r1.
