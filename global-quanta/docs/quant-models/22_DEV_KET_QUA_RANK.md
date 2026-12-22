# RANK-r1: kết quả giai đoạn DEV (chạy 22/12/2026, chỉ mô tả)

**DEV chỉ mô tả, không phải phán quyết.** Prereg RANK-r1 (băm `5ff0d031d87fbd54`) không đổi sau lần chạy này. Phán quyết chính của RANK-r1 là **sổ tiến** (≥ 24 kỳ 20 phiên), không phải DEV. OOS phụ (từ 02/01/2025) **chưa chạy**: lệnh bị khoá cho tới khi chủ dự án nói "chạy OOS RANK-r1 một lần".

## Dữ liệu và cách chạy

| Mục | Giá trị |
|---|---|
| Lệnh | `node scripts/rank-r1-validate.mjs dev <dataDir> <outDir>` (dữ liệu RISK-r1 dùng chung, để ngoài repo) |
| Nguồn giá | Gateway `/ta-series` 5 năm, chuỗi điều chỉnh cộng dồn |
| Bộ mã | 245 mã dùng được (universe hiện tại), có thiên lệch sống sót |
| Lịch dữ liệu | 21/12/2021 → 21/12/2026; lưới cân bằng từ 23/12/2022, 49 kỳ |
| Số kỳ DEV có kết quả | **17 kỳ** (quyết định từ 17/08/2023 tới 27/11/2024). Đầu ra của script ghi "DEV 25 kỳ" ở dòng tiêu đề, nhưng 8 kỳ đầu chưa đủ mẫu huấn luyện (prereg cần ≥ 24 ngày mẫu và ≥ 2.000 mẫu) nên không có xếp hạng |
| Số mã mỗi kỳ | 160–180 (trung bình 171,6) |
| Phí | 0,30 % × turnover |
| Thời gian chạy | 2,8 giây |

## Kết quả (lợi suất log 20 phiên sau phí, trung bình mỗi kỳ)

| Danh mục | Trung bình mỗi kỳ |
|---|---|
| Momentum 6-1 | **+2,74 %** |
| Universe (bình quân đều) | +0,73 % |
| Placebo (200 đường) | +0,73 % |
| **R (RANK-r1, λ = 1)** | **−0,11 %** |

**Chênh lệch, khoảng tin cậy 95 % bằng bootstrap khối 3 kỳ**

| Chênh lệch | Trung bình | KTC 95 % | p một phía |
|---|---|---|---|
| R − universe | −0,84 % | [−1,98 %; +0,40 %] | 0,908 |
| R − placebo | −0,84 % | [−1,98 %; +0,35 %] | 0,916 |
| R − momentum | −2,85 % | không tính trong báo cáo | không tính |

**Chỉ số khác**
- λ được chọn: **1** (3 giá trị λ ∈ {1, 10, 100}); IC trung bình trên các kỳ DEV: **−0,082**. Báo cáo chỉ ghi IC của λ được chọn, không ghi IC của λ = 10 và λ = 100.
- IC dương chỉ ở 5/17 kỳ. R cao hơn universe ở 7/17 kỳ, cao hơn momentum ở 3/17 kỳ.
- DSR của R − universe: xác suất 0,061 (SR −0,32, nTrials = 3, T = 17).
- Turnover trung bình: **53,8 %** mỗi kỳ.

## Cổng nếu áp lên DEV (chỉ để đọc, không có giá trị phán quyết)

| Cổng | Kết quả | Số |
|---|---|---|
| G1 (≥ 20 kỳ OOS / ≥ 24 kỳ sổ tiến) | không đạt | 17 kỳ DEV (không áp dụng cho DEV, chỉ ghi lại) |
| G2 R − universe: trung bình > 0 và cận dưới KTC > 0 | không đạt | −0,84 %, cận dưới −1,98 % |
| G3 R − placebo: cận dưới KTC > 0 | không đạt | cận dưới −1,98 % |
| G4 R > momentum 6-1 | không đạt | −0,11 % so với +2,74 % |
| G5 DSR ≥ 0,95 | không đạt | 0,061 |
| G6 turnover ≤ 30 % | không đạt | 53,8 % |

## Đọc kết quả

1. **Trên DEV, xếp hạng không có dấu hiệu hữu ích.** IC âm (−0,082) và R thua cả universe lẫn momentum, tức tệ hơn việc chọn ngẫu nhiên có cùng trần ngành (placebo). Không cổng nào đạt nếu áp lên DEV. Theo prereg mục 9, **không đổi đặc trưng, λ hay danh mục theo kết quả này**; muốn đổi thì phải viết RANK-r2.
2. **Momentum đơn giản mạnh hơn nhiều.** Momentum 6-1 +2,74 % mỗi kỳ so với R −0,11 %. Trên DEV, momentum 6-1 là đối chứng mạnh hơn mô hình này (chưa kiểm OOS, và đây không phải khuyến nghị).
3. **Mẫu nhỏ.** 17 kỳ và khoảng tin cậy rộng, nên kết quả âm này cũng chưa chắc; nhưng nó không cho thấy chiều dương nào để chờ.
4. **Turnover 53,8 %** vượt xa 30 %, giống A-r1 (62 %).
5. **Thiên lệch sống sót** ảnh hưởng mạnh tới xếp hạng: mã sụt mạnh rồi huỷ niêm yết không có trong mẫu, nên lợi suất universe và danh mục đều bị nâng.

## Hệ số đóng băng (cho sổ tiến)

Script ghi `rank-r1-model.json` (λ = 1, 11 hệ số, `srVariance` 0,00334978, **34.020 mẫu, 194 ngày, huấn luyện tới 11/11/2026**). Theo prereg mục 6 hệ số này được huấn luyện trên **mọi** mẫu đủ nhãn, **kể cả giai đoạn 2025–2026**, không chỉ DEV. Hệ quả cần biết:

- Hệ số đã nhìn 2025–2026, nên **OOS phụ của RANK-r1 không còn là kiểm định ngoài mẫu sạch** cho hệ số này (prereg đã ghi OOS chỉ là bằng chứng phụ, và 2025–2026 đã bị A-r1 nhìn). Phán quyết chính là sổ tiến, tính từ ngày bật `FEATURE_QUANT_RANK`.
- Đã chép nguyên nội dung vào `RANK_MODEL` trong `backend/src/market/quant/rankModel.js`; hash `5ff0d031d87fbd54` trùng `RANK_PREREG_HASH` (test `quantRank.test.js` đạt). `FEATURE_QUANT_RANK` vẫn **tắt**: PR này không đổi hành vi của Gateway.

## Việc đã làm sau DEV

- `rankModel.js` điền từ `rank-r1-model.json`; báo cáo thô `docs/quant-models/rank-r1-out/rank-r1-dev-report.json` và `rank-r1-model.json`. Không sửa `rankDefs.js`. Không commit dữ liệu giá.
- **OOS chưa chạy.**
