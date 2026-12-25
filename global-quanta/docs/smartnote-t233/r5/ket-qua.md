# T-233 R5 — Độ chuẩn hình và kết cục T+20 (mô tả, 2018–2021)

Ngày 25/12/2026. **Mô tả, chưa kiểm định.** Đây không phải kiểm định đặt trước: không có giả thuyết khoá trước, không có cổng ĐẠT / KHÔNG ĐẠT.

## Cách đo

- Dữ liệu: ảnh chụp `snap-2026-12-15-v2` (như T-232), 225 mã đủ dữ liệu. Chỉ nạp nến ≤ 2021-12-31; script dừng nếu lọt nến sau mốc.
- Engine: `pring/P5:I01,I02,I04,I05,I06,I10,I13,I15,WARN`, đúng bộ sửa mặc định production (không I03 / I16 / I16W / I16WU).
- Sự kiện: ngày phá vỡ được xác nhận (CONFIRMED) của Pattern Scanner khung ngày, lọc trùng 20 phiên theo mã / hướng / loại. Có 5.693 sự kiện thô; 3.698 sự kiện đủ T+20 trong chặng.
- Điểm: dựng thẻ bằng chính `fromPring` (Gateway), chấm bằng chính `shapeScore.ts` (R3), biên dịch bằng esbuild, không chép tay công thức.
- Kết cục y: lợi suất vượt chuẩn T+20 theo đúng hướng mô hình (`excessOf`). Mô hình tăng tính x và đã trừ phí 0,6%; mô hình giảm tính −x.
- Khoảng tin cậy 95%: bootstrap khối theo tháng (48 tháng), seed 20261226.
- Script: [measure.mjs](measure.mjs). Kết quả đầy đủ: [r5-result.json](r5-result.json).

Lưu ý: tại ngày xác nhận, mọi mô hình đều "còn hiệu lực" và dữ liệu đều mới. Hai phần này là hằng số, nên điểm chỉ khác nhau ở tỷ lệ tiêu chí sách đạt và thứ tự mức giá. Chỉ 23 / 3.698 sự kiện có thứ tự mức giá sai chiều.

## Kết quả

| Nhóm | n | y trung bình | Spearman (điểm, y) | KTC 95% | Nhóm ba cao − thấp (điểm %) | KTC 95% |
|---|---|---|---|---|---|---|
| Tất cả | 3.698 | −0,02 | −0,021 | [−0,057; 0,016] | +0,41 | [−0,66; 1,65] |
| Mô hình tăng | 1.957 | −0,61 | −0,004 | [−0,062; 0,048] | +0,75 | [−1,00; 2,67] |
| Mô hình giảm | 1.741 | +0,63 | −0,012 | [−0,051; 0,029] | +0,23 | [−0,65; 1,14] |

- Spearman theo từng năm 2018–2021 (tất cả): −0,027; −0,075; −0,019; −0,001.
- Tỷ lệ y > 0 gần như phẳng giữa các nhóm ba: 50,6% / 47,8% / 48,1%.
- Trung bình nhóm cao hơn nhóm thấp, nhưng tương quan hạng quanh 0. Như vậy chênh trung bình đến từ một số sự kiện ở đuôi, không phải xu hướng đều.
- Độ chuẩn hình tương quan 0,79 với điểm `score` Pring có sẵn. Điểm Pring cũng không có tương quan hạng (−0,039).
  - Riêng mô hình giảm, chênh nhóm ba của điểm Pring là +1,22 [0,15; 2,30].
  - Đây là một trong nhiều phép so sánh khám phá, chưa hiệu chỉnh đa kiểm định, nên không kết luận gì.

## Kết luận

- Trên 2018–2021, Độ chuẩn hình **không cho thấy liên quan** tới lợi suất vượt chuẩn T+20. Khoảng tin cậy của mọi chỉ số chính đều chứa 0.
- Điều này khớp với cách R3 trình bày: điểm đo mức khớp sách và hình học, "không phải xác suất thắng". Nhãn "Mô tả, chưa kiểm định" giữ nguyên.
- Không đổi trọng số (0,6 / 0,25 / 0,15) theo kết quả này, đúng luật không chỉnh tham số bằng dữ liệu.
- Mô hình tăng ở ngày xác nhận có y trung bình −0,61% sau phí. Kết quả này khớp với T-230 (không có lợi thế sau phí).
- Không đề xuất prereg cho Độ chuẩn hình: tín hiệu trên bộ phát triển bằng 0.
