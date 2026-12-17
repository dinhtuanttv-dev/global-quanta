# Prereg A-r1 — Radar dẫn dắt ngành (đăng ký 17/12/2026, trước khi chạy bất kỳ kiểm định nào)

- **Mã engine:** `radar-a-1.0.0`.
- **Băm cấu hình:** `RADAR_PREREG_HASH` trong `backend/src/market/radar/radarDefs.js`. Có test khoá băm này.
- **Đổi luật:** phải viết A-r2 mới.

## 1. Giả thuyết (nTrials = 2)

- **H-A1:** danh mục A0 (chỉ điểm mã) có spread 20 phiên sau phí dương so với universe.
- **H-A2:** danh mục A1 (0,75 điểm mã + 0,25 điểm ngành) tốt hơn A0 sau phí.

## 2. Đối chứng (cùng ngày, cùng phí, cùng trần ngành 3 mã)

- Universe thanh khoản, tỷ trọng đều.
- M1: Top 20 của ngày quyết định (từ bản chụp `alpha:snap`, chỉ áp cho sổ ghi tiến).
- Momentum 6-1: top 20, áp cùng giới hạn.
- Placebo: chọn ngẫu nhiên với cùng số mã thay mới và cùng trần ngành; 200 đường, seed 20261217.

## 3. Ba giai đoạn

| Giai đoạn | Dữ liệu | Vai trò | Trạng thái |
|---|---|---|---|
| **DEV** | Ngày quyết định có t + 21 ≤ 31/12/2024 | Kiểm tra mã chạy đúng và mô tả kết quả. **Không chỉnh tham số theo kết quả** | Được chạy |
| **OOS một lần** | Ngày quyết định từ 02/01/2025 tới phiên cuối có đủ t + 21 | Kiểm định xác nhận một lần | **KHOÁ.** Chỉ chạy khi chủ dự án nói câu duyệt riêng. Script đòi `RADAR_A_OOS_APPROVED=1` và tự chặn chạy lần hai |
| **Ghi tiến** | Từ ngày công tắc bật | Bằng chứng chính, vì giai đoạn 2025–2026 đã được nhìn gián tiếp qua T3 và các nghiên cứu khác | Chạy tự động |

## 4. Cổng đạt (áp riêng cho OOS và cho ghi tiến)

| Cổng | Điều kiện |
|---|---|
| G1 | ≥ 20 cửa sổ 20 phiên không chồng lấn (OOS), hoặc ≥ 24 cửa sổ (ghi tiến); mỗi ngày ≥ 100 mã |
| G2 | A1 − universe, sau phí: trung bình > 0, cận dưới KTC 95 % > 0 |
| G3 | A1 − placebo, sau phí: cận dưới KTC 95 % > 0 |
| G4 | Trung bình A1 > M1 và > momentum 6-1, sau phí (M1 chỉ có trong sổ ghi tiến) |
| G5 | DSR của A1 − universe: xác suất ≥ 0,95, nTrials = 2, srVariance = phương sai SR của A0 và A1 |
| G6 | Turnover trung bình ≤ 30 % mỗi kỳ |
| G7 | Chỉ để công nhận tầng ngành: A1 − A0 có cận dưới KTC 95 % > 0 |

**Kết luận**
- **ĐẠT** khi qua G1–G6. Khi đó đề xuất đổi nhãn thành "Có bằng chứng", nhưng việc đổi nhãn vẫn cần chủ dự án duyệt.
- Không qua G7 thì không được nói rằng điểm ngành làm tăng hiệu quả.
- **KHÔNG ĐẠT:** giữ nhãn mô tả vĩnh viễn với A-r1.

**KTC:** bootstrap khối trên chuỗi chênh lệch theo cặp; khối 3 kỳ, 10.000 vòng, seed 20261217, phân vị 2,5 % và 97,5 %.

## 5. Chẩn đoán (chỉ báo cáo, không phải cổng)

- Lợi suất theo 10 phân vị điểm.
- So các nhóm hạng 1–10, 11–20, 21–40.
- IC 20 phiên của A0 và A1.
- Kết quả theo bối cảnh thị trường. Chỉ kết luận cho nhóm bối cảnh có ≥ 6 cửa sổ.

## 6. Không làm

- Không chỉnh trọng số 0,75 / 0,25, các ngưỡng, hay cửa sổ 20 / 63 / 60 phiên theo kết quả DEV hay OOS.
- Không chạy lại OOS.
- Không đổi M1, NG-r1, L3 hay CF3.
