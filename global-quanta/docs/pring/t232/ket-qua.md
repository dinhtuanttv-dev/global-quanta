# T-232 I16WU-r1: kết quả — **KHÔNG ĐẠT**

Chạy một lần ngày 25/12/2026, sau commit khoá `ca9d4245` (kế hoạch [03_PREREG_I16WU.md](../t231/03_PREREG_I16WU.md), script [prereg-run.mjs](prereg-run.mjs), băm LF `db995ccc…` khớp [HASH.txt](HASH.txt)). Số đầy đủ: [prereg-result.json](prereg-result.json).

- Bộ máy: `pring/P5:I01,I02,I04,I05,I06,I10,I13,I15,I16WU,WARN`; nến ≤ 31/12/2024; chặng 2022-01-01 → 2024-12-31 (T+20 trong chặng).
- Hạt 20261225, bootstrap khối tháng 10.000 lần.

## Cổng

| Cổng | Kết quả | Đạt? |
|---|---|---|
| 1. n ≥ 100 | n = 259 (đối chứng đà 302) | Đạt |
| 2. H1: TB x sau phí > 0, qua Holm | −0,19 điểm %, KTC 95% [−1,87; 1,72], p = 0,57 | **Không** |
| 3. H2: thắng đối chứng đà, qua Holm | chênh +0,44 (đối chứng −0,63), KTC [−1,54; 2,66], p = 0,31 | **Không** |
| 4. PF luật VN > 1 | PF 0,77; 250 lệnh, TB −1,10%/lệnh, thắng 34,8% (STOP 161, T1 78, hết giờ 11; bỏ 7 thiếu mức/cửa sổ, 2 gap) | **Không** |
| 5. ≥ 2/3 năm TB > 0 | 2022: −3,27 (n 62); 2023: −0,29 (n 115); 2024: +2,28 (n 82) — 1/3 | **Không** |

## Báo cáo thêm (không phải cổng)

- Chạm T1 trong 20 phiên: 27,0%. Đóng cửa thủng mức thất bại trong 20 phiên: 42,9%.
- MFE 20 phiên +9,56%, MAE −8,83% (tính từ mở cửa T+1).
- Danh mục lịch (≤ 10 sự kiện/tháng): t Newey–West (trễ 3) = −0,71.

## Đọc kết quả

- Lợi thế +1,46 điểm % sau phí ở 2018–2021 (S5) **không lặp lại** trên 2022–2024: TB về khoảng 0, PF dưới 1 sau phí và luật T+.
- Đúng như lo ngại khi chọn nhóm sau khi xem 8 ô: con số S5 là kết quả tìm kiếm. Chạy thử trước khoá trên 2018–2021 cũng đã cho thấy H2 không qua (chênh +0,61, p 0,24): phần lớn "lợi thế" là đà chung, không riêng hình nêm.
- Phụ thuộc chế độ: chỉ 2024 (năm hồi) dương.
- Sai lệch đã biết vẫn còn (sống sót, 2022–2024 bán mù) — mục 7 kế hoạch. Chúng không cứu được kết quả: trượt 4 cổng, không phải sát ngưỡng.

## Hệ quả (theo mục 6 kế hoạch)

- `I16W` / `I16WU` **giữ tắt**. Không đổi `PSV2_FIXES` trên Gateway, không xin suất registry (P4 không làm).
- Ghi nhận: "nêm tăng phá lên không có lợi thế xác nhận trên 2022–2024".
- Không dò lại ngưỡng, không đổi chặng, không chạy lại. Mã sửa `I16WU` giữ trong repo (tắt) để tái hiện được kết quả này.
