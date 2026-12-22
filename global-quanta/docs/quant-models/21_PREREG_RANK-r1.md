# Prereg RANK-r1 — Xếp hạng mã bằng logistic trên nhãn cắt ngang (đăng ký 21/12/2026, trước khi chạy kiểm định nào)

- **Mã engine:** `rank-r1-1.0.0`.
- **Băm cấu hình:** `RANK_PREREG_HASH` trong `backend/src/market/quant/rankDefs.js` (hiện `5ff0d031d87fbd54`). Test `backend/test/quantRank.test.js` khoá băm này.
- **Đổi luật:** sau khi gộp, mọi thay đổi số phải thành RANK-r2.
- **Nguồn kế hoạch:** Doc "Kế hoạch 0 đồng", giai đoạn G4. Danh mục, phí, universe và cổng chép từ Radar A-r1 (`docs/radar-a/01_PREREG_A-r1.md`) để so được với nhau.
- **Kỳ vọng:** khả năng KHÔNG ĐẠT là cao (A-r1, IHS-r1, MTF-v2 đều không đạt). Khi đó mô hình giữ nhãn "Mô tả, chưa kiểm định" và không vào Điểm Elite.

## 1. Giả thuyết (nTrials = 3: λ ∈ {1, 10, 100})

Danh mục 20 mã xếp theo xác suất logistic có lợi suất 20 phiên sau phí cao hơn universe, placebo và momentum 6-1.

## 2. Dữ liệu và universe

Dữ liệu đã tải của RISK-r1 (`/ta-series` 5 năm, giá điều chỉnh cộng dồn) qua `prepareAlpha`. Universe như A-r1 (`radarEngine.universeAt`): GTGD trung bình 60 phiên ≥ 5 tỷ, ≥ 252 phiên lịch sử. Trần ngành theo ICB cấp 2 (`taxonomy.json`).

## 3. Đặc trưng tại ngày ce (chỉ dữ liệu tới hết ce), đổi sang phân vị cắt ngang trong universe cùng ngày

| Cột | Công thức |
|---|---|
| mom20, mom63 | ln(close_ce / close_{ce−20}), ln(close_ce / close_{ce−63}) |
| mom6_1 | ln(close_{ce−21} / close_{ce−126}) |
| ma50Gap | ln(close / MA50) |
| lnRV22, lnPK22 | ln biến động thực / Parkinson 22 phiên (đặc trưng rủi ro của G1) |
| valRatio | ln(GTGD TB 5 / GTGD TB 60) |
| hi52Gap | ln(close / đỉnh 250 phiên) |
| sectorMom20 | trung vị mom20 của ngành (≥ 3 mã, không thì trung vị universe) |
| anomScore | điểm bất thường rút gọn của G2: max z bền của ln GTGD, ln(H/L), \|lợi suất − VN-Index\| so với 60 phiên trước (không có khoảng trống mở cửa vì dữ liệu alpha không giữ giá mở cửa) |

Phân vị = hạng trung bình khi hoà, đưa về khoảng −0,5..0,5. Không dùng RS so VN-Index: sau khi đổi sang phân vị cắt ngang nó trùng hệt mom20.

## 4. Nhãn và mô hình

- **Nhãn:** y = 1 khi lợi suất log từ đóng cửa ce+1 tới ce+21 của mã lớn hơn trung vị universe cùng ngày (nhãn cắt ngang như `research/tuner.js`).
- **Mô hình:** logistic L2 (`structure/ml.js`) trên 10 phân vị, λ ∈ {1, 10, 100}.
- **Huấn luyện:** ở mỗi kỳ ce, mẫu từ các ngày c = ce0, ce0 + 5, … với c + 21 + 5 < ce (purge 21 + embargo 5). Cần ≥ 24 ngày mẫu và ≥ 2.000 mẫu.
- **Chọn λ:** IC trung bình (Spearman xác suất với lợi suất 20 phiên) cao nhất trên DEV, chọn một lần.

## 5. Danh mục (như A-r1)

20 mã tỷ trọng đều, tối đa 3 mã một ngành, giữ mã đang nắm nếu còn trong top 30, cân bằng mỗi 20 phiên, phí 0,30% × turnover. Không có trần trụ. Đối chứng: universe tỷ trọng đều, momentum 6-1 (cùng trần ngành), placebo 200 đường ngẫu nhiên cùng số mã thay mới, seed 20261221.

## 6. Giai đoạn

| Giai đoạn | Kỳ quyết định | Vai trò |
|---|---|---|
| DEV | Kết cục ce + 21 ≤ 31/12/2024 | Chọn λ, mô tả. Ghi hệ số đóng băng `rank-r1-model.json` (λ đã chọn, huấn luyện trên mọi mẫu đủ nhãn) |
| OOS một lần (phụ) | Từ 02/01/2025 | **KHOÁ** bằng `RANK_R1_OOS_APPROVED=1`, tự chặn lần hai. Chỉ là bằng chứng phụ vì 2025–2026 đã được A-r1 nhìn |
| **Sổ tiến (phán quyết chính)** | Từ khi bật `FEATURE_QUANT_RANK` với hệ số đóng băng | ≥ 24 kỳ 20 phiên. Gateway không huấn luyện lại |

## 7. Cổng (G1–G6 chép A-r1; G7 tầng ngành không áp dụng)

| Cổng | Điều kiện |
|---|---|
| G1 | ≥ 20 kỳ (OOS) hoặc ≥ 24 kỳ (sổ tiến); mỗi kỳ ≥ 100 mã |
| G2 | R − universe sau phí: trung bình > 0, cận dưới KTC 95% > 0 |
| G3 | R − placebo sau phí: cận dưới KTC 95% > 0 |
| G4 | Trung bình R > momentum 6-1 sau phí |
| G5 | DSR của R − universe ≥ 0,95, nTrials = 3, phương sai SR = phương sai SR của 3 λ (sổ tiến dùng giá trị đo trên DEV, lưu trong hệ số đóng băng) |
| G6 | Turnover trung bình ≤ 30% mỗi kỳ |

KTC: bootstrap khối 3 kỳ, 10.000 vòng, seed 20261221 (`alpha/validate.js`).

**Placebo trên sổ tiến:** mỗi kỳ 200 danh mục ngẫu nhiên mới cùng trần ngành (không giữ mã qua kỳ), trừ cùng phí với R.

## 8. Giới hạn

Thiên lệch sống sót ảnh hưởng mạnh tới xếp hạng: mã sụt mạnh rồi huỷ niêm yết không có trong mẫu, nên lợi suất universe và lợi suất danh mục đều bị nâng. Mọi báo cáo RANK-r1 phải ghi câu này. Số xếp hạng là MÔ TẢ, không phải khuyến nghị mua bán, không vào Điểm Elite.

## 9. Không làm

Không đổi đặc trưng, λ, danh mục hay cổng theo kết quả DEV / OOS / sổ tiến. Không chạy lại OOS. Không huấn luyện lại trên Gateway trong thời gian ghi sổ tiến.
