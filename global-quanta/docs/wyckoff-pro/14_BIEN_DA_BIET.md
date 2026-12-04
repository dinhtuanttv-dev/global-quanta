# 14 · Biên đã biết (known-at) khi chấm độ trùng range

Ngày: 04/12/2026. Nguồn yêu cầu: T-005 §4 (tệp 09), tệp 12 §6 bước 2.

## 1. Vấn đề

Biên cuối của nhãn chuẩn có khi chỉ xác lập ở UA hoặc ST-B nhiều tháng sau Phase A (ví dụ PNJ Ngày: kháng cự 50,550 ở UA tháng 11/2021). Chấm engine bằng biên cuối từ đầu Phase A là phạt engine vì thông tin chưa có tại thời điểm đó.

## 2. Định nghĩa

Tại nến *i* của một cấu trúc bắt đầu ở nến *s*:

- hỗ trợ đã biết = max(hỗ trợ cuối, đáy thấp nhất từ *s* đến *i*);
- kháng cự đã biết = min(kháng cự cuối, đỉnh cao nhất từ *s* đến *i*).

Râu climax, Spring, UTAD vượt biên cuối bị kẹp lại, nên không làm rộng biên. Tính tự động từ giá, không sửa bộ nhãn (mã băm gold-ai-2 giữ nguyên). Mã: `knownBoundsFn` trong `src/lib/quant-core/wyckoffPro/eval/score.ts`.

## 3. Thước đo mới (chỉ mô tả, không thuộc cổng WY-r1)

| Mã | Ý nghĩa |
|---|---|
| W5s | Theo từng bước gold có cấu trúc: độ trùng giá giữa **biên cuối** gold và range engine đang báo; 0 nếu engine không báo. |
| W5k | Như W5s nhưng dùng **biên đã biết** tới ngày của bước. |

W5 cũ (mỗi cấu trúc lấy range dự báo trùng nhất, thời gian × giá, biên cuối) giữ nguyên.

W1 (đúng pha) không dùng biên nên không đổi. Cổng WY-r1 (a) không có W5, nên **mức cổng ở tệp 08 / 12 §5 giữ nguyên**.

## 4. Kết quả (bộ nhãn gold-ai-2)

| Engine · khung · đoạn | W5 | W5s | W5k |
|---|---|---|---|
| wy-pro · Ngày · trong mẫu | 0,514 | 0,532 | 0,547 |
| wy-pro · Tuần · trong mẫu | 0,413 | 0,422 | 0,414 |
| v2 · Ngày · trong mẫu | 0,294 | 0,386 | 0,383 |
| v2 · Ngày · ngoài mẫu | 0,211 | 0,377 | 0,388 |
| v2 · Tuần · trong mẫu | 0,251 | 0,398 | 0,383 |
| v2 · Tuần · ngoài mẫu | 0,252 | 0,318 | 0,309 |

wy-pro ngoài mẫu **chưa chạy** (để dành cho WY-r1).

## 5. Kết luận

- Chênh lệch W5s → W5k nhỏ (≤ 0,015 cho cả hai engine). Biên hồi cứu **không làm lệch đáng kể** phép chấm, nên không cần đổi bộ nhãn hay cổng.
- Một số mã lệch nhiều hơn theo từng khung (HPG Tuần 0,343 → 0,298; DGC Tuần 0,285 → 0,232; VCB Ngày 0,447 → 0,492), nhưng ngược chiều nhau, cộng lại triệt tiêu.
- Báo cáo WY-r1 sẽ in kèm W5s và W5k để mô tả.
