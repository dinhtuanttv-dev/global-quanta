# T-060 — Kết quả backtest ngược Pring Insight v2 (19/12/2026)

Kế hoạch viết trước khi chạy: [KE_HOACH_BACKTEST.md](KE_HOACH_BACKTEST.md). Mã: [backtest.mjs](backtest.mjs), [aggregate.mjs](aggregate.mjs).
Dữ liệu: snapshot 15/12/2026, 267 mã, nến ≤ 31/12/2024 (không dùng 2025+). Nhãn giữ: **Mô tả, chưa kiểm định**. Không chỉnh tham số theo kết quả.

## A. Kiểm đúng — tìm lỗi

| Kiểm | Kết quả |
|---|---|
| A1 point-in-time (203 mẫu: ngày ≤ dataAsOf, đường của mô hình xác nhận ≤ ngày xác nhận) | 0 lỗi |
| A2 ổn định khi thêm 20 nến tương lai (344 mô hình đã xác nhận so lại) | 0 lỗi — hình giống hệt, chỉ thêm kết cục |
| A3 kịch bản đúng chiều (12.307 mô hình đang hình thành) | **6 lỗi (0,05%) → ĐÃ SỬA** |
| A4 đầu mút hợp lệ | 0 lỗi |

**Lỗi A3:** với tam giác đã quá điểm hội tụ, biên đối diện (mức vô hiệu) nằm sai phía đường phá vỡ. Ví dụ CTR 13/12/2022: mua, phá vỡ 42.889, vô hiệu 44.934. Giao diện sẽ in "Nếu đóng cửa trên 42.889 … vô hiệu khi đóng cửa dưới 44.934", một câu vô nghĩa.
- **Sửa:** `scenarioOf` (backend `insightGeometry.js`) trả null khi thiếu mức hoặc thứ tự mức sai. Giao diện ghi "Không dựng kịch bản", chart không vẽ mức.
- **Test hồi quy:** dùng số thật của CTR và PLC (`backend/test/pringInsightV2.test.js`).

## B. Kịch bản của mô hình đang hình thành đã diễn ra thế nào

Mỗi mô hình được tính một lần, ở lần đầu xuất hiện trong khoảng ≤ 8% quanh đường phá vỡ. Các mức là đường ngang, đúng như người dùng thấy trên chart. Giới hạn 60 phiên.

Cách tính R và đối chứng:
- R = lãi/lỗ ÷ |giá vào − mức vô hiệu|.
- Đối chứng: cùng mã, ngày ngẫu nhiên, cùng chiều, cùng % tới mục tiêu và % tới vô hiệu.
- KTC 95% bootstrap theo mã.

| Nhóm | Mô hình | Đã vượt phá vỡ lúc thấy | Kích hoạt trong 60 phiên | Vô hiệu trước kích hoạt | Lệnh | Đạt / Dừng / Hết hạn | R TB [KTC 95%] | Đối chứng R | Chênh R − đối chứng |
|---|---|---|---|---|---|---|---|---|---|
| **2014–2021 — tất cả** | 6658 | 0.2% | 59.1% | 34.8% | 3926 | 25.9% / 25.8% / 48.3% | +0.12 [+0.08; +0.16] | +0.08 [+0.05; +0.13] | +0.04 [-0.01; +0.09] |
| 2014–2021 · tiếp diễn | 3937 | 0.2% | 60.7% | 34.2% | 2384 | 25.1% / 24.7% / 50.2% | +0.18 [+0.12; +0.24] | +0.16 [+0.10; +0.23] | +0.02 [-0.06; +0.10] |
| 2014–2021 · đảo chiều | 2721 | 0.1% | 56.8% | 35.8% | 1542 | 27.1% / 27.6% / 45.3% | +0.04 [+0.00; +0.12] | -0.03 [-0.09; +0.01] | +0.07 [+0.01; +0.16] |
| 2014–2021 · tăng | 3305 | 0.2% | 63.1% | 30.8% | 2079 | 27.8% / 22.6% / 49.6% | +0.25 [+0.19; +0.31] | +0.28 [+0.22; +0.34] | -0.03 [-0.09; +0.03] |
| 2014–2021 · giảm | 3353 | 0.1% | 55.2% | 38.8% | 1847 | 23.8% / 29.4% / 46.8% | -0.01 [-0.07; +0.05] | -0.13 [-0.19; -0.07] | +0.12 [+0.05; +0.19] |
| **2022–2024 — tất cả** | 5643 | 0.1% | 58.9% | 32.0% | 3321 | 24.4% / 27.0% / 48.6% | +0.07 [+0.03; +0.11] | +0.06 [+0.03; +0.10] | +0.01 [-0.05; +0.07] |
| 2022–2024 · tiếp diễn | 3348 | 0.2% | 60.4% | 32.0% | 2017 | 23.2% / 26.9% / 49.9% | +0.10 [+0.04; +0.15] | +0.08 [+0.04; +0.17] | +0.01 [-0.09; +0.08] |
| 2022–2024 · đảo chiều | 2295 | 0.0% | 56.8% | 32.0% | 1304 | 26.2% / 27.2% / 46.5% | +0.03 [-0.03; +0.09] | +0.01 [-0.04; +0.07] | +0.02 [-0.06; +0.10] |
| 2022–2024 · tăng | 2714 | 0.1% | 58.9% | 32.0% | 1597 | 20.2% / 28.4% / 51.4% | +0.07 [-0.01; +0.14] | +0.12 [+0.06; +0.18] | -0.06 [-0.15; +0.03] |
| 2022–2024 · giảm | 2929 | 0.2% | 59.0% | 32.1% | 1724 | 28.2% / 25.8% / 45.9% | +0.08 [+0.02; +0.13] | -0.01 [-0.06; +0.06] | +0.08 [+0.01; +0.14] |
## Đọc kết quả
- **Kích hoạt:** khoảng 59% mô hình được kích hoạt trong 60 phiên; khoảng 32–35% bị vô hiệu trước khi kích hoạt.
- **Sau kích hoạt:** đạt mục tiêu 1× khoảng 25%, chạm vô hiệu khoảng 26%, **gần một nửa hết 60 phiên** mà chưa ngã ngũ (mục tiêu 1× thường xa).
- **So với đối chứng:** R trung bình không hơn lệnh ngẫu nhiên cùng mức. Chênh +0,04 [−0,01; +0,09] ở 2014–2021 và +0,01 [−0,05; +0,07] ở 2022–2024, cả hai KTC chứa 0. Kịch bản là cách đọc của Pring, **không phải lợi thế giao dịch**. Giao diện ghi đúng câu này (`SCENARIO_BACKTEST`).
- **Nhóm giảm** có chênh dương ở cả hai giai đoạn: +0,12 [+0,05; +0,19] và +0,08 [+0,01; +0,14].
  - Đây là nhóm con nhìn thấy SAU khi chạy, nên chỉ là **giả thuyết**.
  - Muốn dùng thì phải ghi trước và chấm trên sổ tiến (dữ liệu chưa thấy), không đưa vào giao diện như bằng chứng.
- **Khung tuần:** không backtest, vì bảng PCF-1W đã có kỹ năng theo hướng âm. Hình khung tuần chỉ để đọc.
