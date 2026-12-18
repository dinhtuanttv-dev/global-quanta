# T-050: kết quả BT-BR-r1. Cả ba KHÔNG ĐẠT

Chạy ngày 18/12/2026 bằng [prereg-run.mjs](prereg-run.mjs) đúng như bản ghi trước [prereg-BT-BR.md](prereg-BT-BR.md). Bản ghi trước đã khoá ở commit 3e132ed2 trước khi chạy, và script không sửa sau khi chạy. Kết quả máy: [prereg-result.json](prereg-result.json).

- Cỡ dữ liệu: 2.700 tín hiệu mua (trừ họ `hs`) và 43.030 ngày giả dược. Tất cả trên nến ≤ 2021.
- Quy tắc dừng không kích hoạt: BT-1 đúng dấu ở S1 nên họ bẫy giảm không bị dừng; BR-1 đúng dấu ở S1.

| Giả thuyết | Chặng | n | Chênh (điểm %) | KTC 95% | p một phía | PF luật VN | t NW danh mục |
|---|---|---|---|---|---|---|---|
| BT-1 bẫy giảm trễ 1–20 so với giả dược khớp trễ | S1 2014–2017 | 326 | +0,17 | [−0,73; 1,11] | 0,36 | 1,03 | −0,72 |
| | S2 2018–2021 | 773 | +0,02 | [−1,15; 1,16] | 0,50 | 1,47 | −3,18 |
| BT-2 trễ 1–5 | S1 | 54 | **−0,57** | [−3,05; 2,17] | 0,66 | 0,91 | −0,40 |
| | S2 | 180 | +0,32 | [−1,41; 2,06] | 0,36 | 1,05 | −1,51 |
| BR-1 lọc breadthChg10 > 0, danh mục có lọc − không lọc (%/tháng) | S1 | 488/821 | +0,23 | [−0,90; 1,39] | 0,34 | 0,93 (giữ lại) / 0,99 (tất cả) | −2,44 |
| | S2 | 1.163/1.879 | +0,44 | [−0,62; 1,61] | 0,22 | 1,46 / 1,53 | −1,97 |

Holm m = 3 trên S2:

| Giả thuyết | p | Ngưỡng | Kết quả |
|---|---|---|---|
| BR-1 | 0,22 | 0,0167 | trượt |
| BT-2 | 0,36 | 0,025 | trượt |
| BT-1 | 0,50 | 0,05 | trượt |

| Cổng | BT-1 | BT-2 | BR-1 |
|---|---|---|---|
| Đúng dấu cả hai chặng | đạt | **trượt** | đạt |
| Holm | trượt | trượt | trượt |
| PF > 1 (S2) | đạt | đạt | đạt |
| t NW ≥ 2 (S2) | trượt | trượt | trượt |
| **Kết luận** | **KHÔNG ĐẠT** | **KHÔNG ĐẠT** | **KHÔNG ĐẠT** |

## Đọc kết quả

- **Bẫy giảm.** Hiệu ứng +1,16 ở trễ 1–5 (2022–2024, đã nhìn) không lặp lại trên 2014–2021: trễ 1–5 cho −0,57 rồi +0,32. Định nghĩa rộng chỉ cho +0,17 / +0,02. Kết quả 2022–2024 nhiều khả năng do chọn sau khi xem dữ liệu.
- **Độ rộng.** Lọc breadthChg10 > 0 cho danh mục tốt hơn một chút cả hai chặng (+0,23 / +0,44 %/tháng), nhưng KTC chứa 0 và p 0,22.
  - t NW âm của danh mục có lọc nghĩa là tự nó vẫn kém thị trường. Lọc chỉ làm bớt kém, không tạo lợi thế.
  - PF ở bước lọc còn thấp hơn khi không lọc (0,93 so với 0,99, rồi 1,46 so với 1,53).
- **PF > 1 ở S2** (1,05–1,47) trong khi x âm hoặc gần 0: 2018–2021 là giai đoạn thị trường tăng mạnh. PF tính trên lãi lỗ tuyệt đối, nên PF > 1 không có nghĩa là có lợi thế.

## Hệ quả (theo mục 4 và 5 của bản ghi trước)

- Bẫy giảm và độ rộng **không có lợi thế mua trên 2014–2021**. Cả hai chỉ còn được hiển thị trong Pring Insight, với nhãn "Mô tả, chưa kiểm định". Khối đã ghi rõ KHÔNG ĐẠT (PR PI-2).
- Ba giả thuyết **không** được cấp suất 4–6 của e-LOND như ứng viên có bằng chứng lịch sử.
  - Sổ tiến PRL-v1 vẫn ghi đặc trưng của chúng (bẫy giảm, độ trễ, breadthChg10) để quan sát.
  - Muốn chấm lại thì phải đăng ký challenger mới với id mới và tốn suất mới.
- Không đổi thông số nào của engine Pring, và không dùng dữ liệu 2022+ hay 2025+ để chỉnh.
