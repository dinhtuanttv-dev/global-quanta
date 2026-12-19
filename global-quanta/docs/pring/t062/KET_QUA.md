# T-062 → T-064: Pring Insight v2: một mô hình, mô phỏng đầy đủ, nhãn tránh nến (19/12/2026)

Mô tả, chưa kiểm định. Sau cờ `FEATURE_PRING_INSIGHT_V2` (đang bật trên Gateway). Cờ tắt thì giao diện y như PI-1.

## Đã làm

| PR | Nội dung | Ai viết |
|---|---|---|
| PR1 (T-062) | Ba chế độ Mô hình / Chuỗi sự kiện / Tắt. Mặc định chỉ vẽ một mô hình, theo thứ tự ưu tiên: (1) tiếp diễn đang hình thành có kịch bản; (2) tiếp diễn đã xác nhận; (3) các mô hình còn lại. Trên khung D, cấu trúc tuần vẽ mờ ở nền. Khi Insight đang vẽ thì ẩn P5 và Bộ lọc trùng nguồn. | GPT (`GPT-PR1-ma.md`), Claude kiểm và áp |
| PR2 (T-063) | Vẽ một mô hình đầy đủ như Bộ lọc (dải thân, biên, nét đứt tới phá vỡ, đường cong, halo, đỉnh tam giác, vòng phá vỡ, vạch xác nhận, thất bại 50%, T1/T2/T3 kèm ✓). Mức luôn hữu hạn: đang hình thành thì tối đa 6 nến tương lai; đã xác nhận thì dừng ở kết cục hoặc dataAsOf. Nhãn ngắn. `insightToChartWeekly` đổi mọi trường ngày sang thứ Hai. Gateway thêm trường `targetsHitAfter` tính point-in-time. | Claude (GPT hết hạn mức) |
| PR3 (T-064) | Nhãn mức canh phải ở cuối mức và tránh nến. Tên mô hình ở đầu trái. Cột cờ không kéo dài. | Claude |

## Kiểm ngược (`node docs/pring/t062/check.mjs <thư mục>`)

Dữ liệu: snapshot 2026-12-15, cắt ở 2024-12-31. Mẫu gồm 60 mã đầu × 8 phiên trải đều 2016–2024.

| Kiểm | Kết quả |
|---|---|
| Mẫu / mô hình | 433 phiên, 1.404 mô hình (1.215 đã xác nhận, 280 có ✓; 96 có đỉnh tam giác, 50 có đường cong) |
| A1: không ngày nào vượt dataAsOf, kể cả các trường mới | 0 lỗi |
| A2: thêm 20 nến, hình đã xác nhận không đổi | 754 so, 0 lỗi |
| C1: `targetsHitAfter` tại t0 trùng phần ≤ t0 của kết quả tại t1 (không nhìn tương lai) | 754 so, 0 lỗi |
| C2: `targetsHitAfter` khớp `lifecycle.targetsHit` của engine | 437/437 khớp |
| C3: mục tiêu ≤ 3 và đúng chiều | 0 lỗi |

Phát hiện: 30 mô hình Đảo có T1 = T2 = T3, vì engine không đo được chiều cao của mô hình này. Insight chỉ vẽ một mức cho các mô hình đó. Bộ lọc có cùng tình trạng nhưng không sửa, vì là tab khác.

Phần kịch bản (B) không chạy lại: `scenarioOf` và cách chọn mô hình đang hình thành không đổi. Kết quả T-060 vẫn giữ: kịch bản không hơn lệnh ngẫu nhiên.

## Kiểm ảnh (`scripts/e2e/pring-insight-focus.e2e.mjs`)

- Đã chụp:
  - VIC khung D và W, dữ liệu backend cục bộ (`E2E_LOCAL_GEOMETRY=1`);
  - VIC và HPG, dữ liệu Gateway production.
- Màn hình 1920×1080 và 1366×768. Kết quả đạt, không lỗi trang.
- Lỗi thấy trên ảnh và đã sửa:
  1. Nhãn "Vô hiệu" và tên mô hình tràn mép phải nên bị `placeLabels` bỏ. Sửa: canh phải, chuyển tên mô hình sang đầu trái.
  2. Nhãn "Phá vỡ" đè lên nến cuối. Sửa: ô nhãn ước lượng 12 nến; không có chỗ trống thì đẩy ra ngoài cụm nến.
  3. Khung W, mô hình Cờ: đường Cột cờ bị kéo nét đứt lên đỉnh chart. Sửa: bỏ đoạn kéo dài.
- Chưa kiểm: màn điện thoại (< 760px), bảng "Thêm".

## Ranh giới

- `patternFullSceneItems` (Bộ lọc, Smart Note) không đổi.
- Renderer có thêm một trường tuỳ chọn `align: "end"` cho phần tử `text`. Phần tử không có trường này vẽ y như cũ; chỉ Insight dùng.
- Ô nhãn tránh nến là ước lượng theo số nến, không theo pixel. Khi phóng to, ước lượng thừa nên nhãn có thể bị đẩy xa mức hơn cần thiết.
