# MF-r1 — KẾT QUẢ: **KHÔNG ĐẠT** (19/12/2026)

- Prereg: `PREREG.md`, SHA-256 (bản LF lúc khoá) `f3c72dbafff11ed1bb4c54780cdaa2338610baee7cddfcc9c08354fd7ec3b4fc`, commit db5db9fd, khoá **trước** khi đọc dữ liệu.
- Dữ liệu: đọc (chỉ đọc) volume Gateway `/data/local` qua `railway ssh` ngày 19/12 06:39 (giờ VN):
  - sổ `market_signal_ledger` có 32.531 dòng; trong đó STEALTH_20 có 6.507 dòng, **3.051 dòng hướng mua** (16/12/2025 → 18/12/2026);
  - giá ngày `md/*` có 300 phiên (07/10/2025 → 18/12/2026).
  - Ảnh chụp JSONL SHA-256 `6ea4420bb3b604c57bb73b15d261c6f11d77e3a3b491efe1b60b773aff305416`.
  - VN-Index không có trong `md/`, nên lấy từ `/api/market/ta-series?ticker=VNINDEX`; tệp SHA-256 `8de6f5c9…`, chỉ dùng cho kiểm tra độ vững.
- Script chấm: `score.mjs` (đúng các bước của prereg, không tham số tinh chỉnh). Đã chạy thử trước: trên dữ liệu ngẫu nhiên → KHÔNG ĐẠT; trên dữ liệu có cài lợi thế +0,4%/phiên → ĐẠT.
  - Kiểm tay 3 tín hiệu: HDB 30/12/2025, HDB 31/12/2025, CTG 30/12/2025. Giá vào = giá mở cửa điều chỉnh phiên T+1, giá ra = giá đóng cửa điều chỉnh phiên T+10, nghỉ lễ 1/1 được bỏ qua.

## Mẫu
3.051 tín hiệu mua:
- 729 bị loại vì chưa đủ điều kiện mã (chưa đủ 60 phiên trong ảnh chụp, hoặc GTGD TB20 < 5 tỷ, hoặc giá < 5.000đ);
- 4 bị bỏ vì mở cửa T+1 ở giá trần.

| Kỳ hạn | n | Cụm (tuần) | Vượt trội ròng TB | KTC 95% | p một phía | Holm | Nửa đầu / nửa sau | Vượt trội thô (trước phí) |
|---|---|---|---|---|---|---|---|---|
| T+3 | 2.272 | 50 | **−0,32%** | [−0,52; −0,12] | 0,999 | 1 | −0,35% / −0,29% | +0,28% |
| **T+10** | 2.192 | 48 | **−0,35%** | [−0,87; +0,18] | 0,906 | 1 | −0,65% / −0,05% | +0,25% |
| T+20 | 1.999 | 46 | −0,35% | [−1,07; +0,38] | 0,833 | 1 | +0,02% / −0,72% | +0,25% |

## Cổng H1 (T+10)

| Cổng | Kết quả |
|---|---|
| n ≥ 200 | đạt (2.192) |
| trung bình > 0 | **không đạt** |
| cận dưới KTC > 0 | **không đạt** |
| hai nửa cùng > 0 | **không đạt** |
| Holm p < 0,05 | **không đạt** |

## H2 (mô tả)
Phần chênh do giả định vào lệnh tại giá đóng cửa ngày tín hiệu thay vì giá mở cửa T+1: −0,01%, KTC [−0,11; +0,09]. **Giả định giờ vào lệnh hầu như không quan trọng.** Lợi thế mất đi chủ yếu vì phí và vì chuẩn so sánh.

## Độ vững (không đổi kết luận)
- **Bỏ tín hiệu lặp 10 phiên** (n 453 ở T+10): −0,01%, KTC [−0,71; +0,79].
- **So VN-Index** (thay cho trung bình đều): T+3 −0,48% [−0,75; −0,22]; T+10 −0,75% [−1,42; −0,09]; T+20 −1,12%. Vượt trội thô T+3 chỉ +0,12%.
  - Sổ research báo tỷ lệ đúng T+3 54,4% so với nền 50,2% (gộp mua và bán, chưa trừ phí). Tỷ lệ đúng có lệch, nhưng **biên lợi nhuận quá nhỏ so với phí 0,6%**.

## Quyết định (theo prereg)
- Hạ nhãn Stealth 20 trong Trung tâm Dòng tiền về **"Mô tả"**, kèm câu "MF-r1 KHÔNG ĐẠT: vào lệnh T+1 sau phí −0,35%/10 phiên".
- Đề xuất (không tự sửa `signalRegistry.js`): xem lại bậc A của STEALTH_20 trong E2, vì bằng chứng của bậc này đo tỷ lệ đúng trước phí, gộp cả hai chiều.
- Giới hạn: ≈ 12 tháng tín hiệu, thị trường chủ yếu giảm cuối 2026; tín hiệu bán (direction −1) không kiểm.
