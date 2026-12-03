# 09 · Kết quả EW-r1 — kiểm định đặt trước Elliott Pro v4

*Chạy một lần bởi `scripts/elliott-ewr1.ts` · 2026-12-03 · VNINDEX tới 2026-12-03 (6410 phiên).*
*Tệp đặt trước: `backend/src/market/elliott/EW-r1-prereg.md` (commit `440eaffe`, trước lần chạy). Nhãn `gold-1` `df3df696e01b6504…` · cấu hình `7344a9feb9dbc2a9…` — khớp.*

| Cổng | Thước đo | Giá trị | Điều kiện | Kết quả |
|---|---|---|---|---|
| G1 | M7 vi phạm luật cứng (Tuần · Ngày) | 0,0% · 0,0% | = 0 | ĐẠT |
| G2 | M6 Ngày lồng trong Tuần | 100,0% (phủ 100,0%) | = 100%, phủ ≥ 90% | ĐẠT |
| G3 | M2 nhãn đúng ngoài mẫu, Tuần | 33,3% (15 nhãn) | ≥ 16,7% và ≥ 60% | **KHÔNG ĐẠT** |
| G4 | M4 vị trí ngoài mẫu (Tuần · Ngày) | 21,4% · 19,8% | Tuần ≥ 16,2%; Ngày ≥ 16,6% | ĐẠT |
| G5 | M5 lật / 20 bước (Tuần · Ngày) | 1,687 · 2,166 | ≤ 1 | **KHÔNG ĐẠT** |

**Kết luận: EW-r1 KHÔNG ĐẠT (trượt G3, G5).** Theo tệp đặt trước, v4 vẫn hiện trong Elliott Pro và gắn nhãn **mô tả**; không chỉnh engine rồi chạy lại dưới tên EW-r1 (lần thử mới cần tệp EW-r2).

- Phần ngoài mẫu đã được dùng để báo cáo EW2–EW4, nên đây không phải dữ liệu chưa từng thấy; dữ liệu chưa thấy thật sự là sổ thời gian thực `ew-v4` (EW6).
- Đây là kiểm định độ đúng của cách đếm so với nhãn chuẩn, **không** phải kiểm định lợi nhuận; không công bố lợi thế giao dịch.
