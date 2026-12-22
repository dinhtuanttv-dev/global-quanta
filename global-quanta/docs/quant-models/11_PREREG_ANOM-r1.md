# Prereg ANOM-r1 — Phát hiện bất thường theo phiên (đăng ký 21/12/2026, trước khi chạy kiểm định nào)

- **Mã engine:** `anom-r1-1.0.0`.
- **Băm cấu hình:** `ANOM_PREREG_HASH` trong `backend/src/market/quant/anomDefs.js` (hiện `c0c10699f14b6740`). Test `backend/test/quantAnom.test.js` khoá băm này.
- **Đổi luật:** sau khi gộp, mọi thay đổi số phải thành ANOM-r2.
- **Nguồn kế hoạch:** Doc "Kế hoạch 0 đồng", giai đoạn G2. Dùng chung dữ liệu đã tải của RISK-r1 (`risk-r1-validate.mjs fetch`), cùng universe theo thời điểm.

## 1. Câu hỏi

Phiên có điểm bất thường cao có báo trước biến động lớn trong 5 phiên sau nhiều hơn ngày thường của chính mã đó không?

## 2. Điểm bất thường tại ngày t (chỉ dữ liệu tới hết t)

So mỗi thước đo với trung vị và MAD của **60 phiên trước t** của chính mã (cần ≥ 40 giá trị hợp lệ; MAD = 0 thì bỏ thước đo đó). z = (x − trung vị) / (1,4826 · MAD).

| Thước đo | Công thức | Lấy |
|---|---|---|
| Khối lượng | ln(KL phiên t) | z, đuôi trên |
| Biên độ | ln(cao / thấp) | z, đuôi trên |
| Khoảng trống mở cửa | \|ln(mở cửa t / đóng cửa phiên trước)\| | z, đuôi trên |
| Lợi suất vượt chỉ số | ln(close t / close trước) − ln(VNI t / VNI cùng phiên trước) | \|z\| |

**Điểm** = giá trị lớn nhất của bốn z trên. **Cờ** khi điểm ≥ 4. Chỉ một cấu hình (nTrials = 1), không có tham số học từ dữ liệu.

## 3. Kết cục

Kết cục tại t = 1 nếu trong 5 phiên t+1..t+5 của mã có phiên với |lợi suất vượt chỉ số| > 2σ, σ = độ lệch chuẩn lợi suất vượt chỉ số của 60 phiên trước t. Phiên t+5 phải rơi trong 8 phiên lịch VN-Index, nếu không thì bỏ mẫu.

## 4. Giai đoạn

| Giai đoạn | Ngày | Trạng thái |
|---|---|---|
| DEV | Từ 01/07/2022, kết cục kết thúc ≤ 31/12/2024 | Được chạy, chỉ mô tả |
| OOS một lần | 02/01/2025 – 30/11/2026 | **KHOÁ.** Script đòi `ANOM_R1_OOS_APPROVED=1` và tự chặn lần hai |
| Sổ tiến | Từ phiên đầu sau khi bật `FEATURE_QUANT_ANOMALY` | Tối thiểu 60 phiên đã chốt kết cục |

## 5. Cổng A1 (OOS, rồi sổ tiến)

Cần đạt cả sáu:

1. Tỷ lệ kết cục của phiên có cờ ≥ 1,3 lần tỷ lệ của phiên không cờ (cùng universe, cùng giai đoạn).
2. Khoảng Wilson 95% của hai tỷ lệ không chạm nhau (cận dưới của phiên có cờ > cận trên của phiên không cờ).
3. KTC 95% bootstrap khối 20 ngày (2.000 vòng, seed 20261221) của tỷ số có cận dưới > 1. Thêm điều kiện này vì cờ của nhiều mã trong cùng một ngày không độc lập, khoảng Wilson một mình sẽ quá hẹp.
4. ≥ 300 cờ.
5. Cờ rơi vào ≥ 8 cụm 20 phiên khác nhau.
6. Tỷ số của điểm bất thường lớn hơn tỷ số của mốc "chỉ khối lượng" (cờ khi z khối lượng ≥ 4).

**Kết luận:** ĐẠT khi qua A1 trên OOS rồi trên sổ tiến. KHÔNG ĐẠT thì giữ nhãn "Mô tả, chưa kiểm định".

## 6. Khác với bản kế hoạch

- **Mốc so sánh:** kế hoạch ghi "hơn Stealth 5/20". Stealth 5/20 cần dữ liệu tick (chỉ có từ 02/10/2026), nên không chấm được trên 2022–2026. Bản này dùng mốc "chỉ khối lượng" chấm được trên cùng dữ liệu ngày. So với Stealth chỉ làm được trên sổ tiến, và là chẩn đoán, không phải cổng.
- **Thêm điều kiện 3** (bootstrap khối ngày) như lý do ở trên.

## 7. Giới hạn

Universe chỉ gồm mã đang niêm yết lúc tải (Gateway không có danh sách mã đã huỷ niêm yết): còn thiên lệch sống sót. Mọi báo cáo ANOM-r1 phải ghi câu này. Dữ liệu tải bằng script cũ của Radar không có giá mở cửa; thước đo khoảng trống cần dữ liệu tải bằng `risk-r1-validate.mjs fetch`.

## 8. Không làm

Không đổi ngưỡng 4, cửa sổ 60, kỳ hạn 5 phiên hay hệ số 2σ theo kết quả DEV / OOS. Không chạy lại OOS.
