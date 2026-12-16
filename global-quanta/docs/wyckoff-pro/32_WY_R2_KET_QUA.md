# 32 · Kết quả WY-r2: Wyckoff Pro `wy-pro-1.1` trên giai đoạn 3

## Thông tin lần chạy

- **Ngày chạy:** 16/12/2026, **một lần**. Người dùng cho phép đích danh.
- **Thời gian:** 06:05:53 → 06:07:10 UTC, 77 giây.
- **Tệp đặt trước:** `backend/src/market/wyckoff/WY-r2-prereg.md`, commit `75e6e075`.
- **Mã băm khớp tệp đặt trước:**
  - cấu hình `6ed72c69…`;
  - mã nguồn `6f600626…` (30 tệp);
  - dữ liệu `ab77798d…`;
  - nhãn chấm `8f1a7450…`, nhãn gốc `29406f3d…`.
- **Dấu chạy:** `C:\Users\HP\wyckoff-wyr2-data\WY-r2-DA-BAT-DAU.json`, có cả `startedAt` và `finishedAt`.
- **Tệp kết quả:** `src/lib/quant-core/wyckoffPro/eval/wy-r2-result.json`. Nhật ký màn hình: `wy-r2-log.txt`.
- Không tín hiệu nào bị loại vì thiếu giá VN-Index.

## Kết luận

| Cổng | Kết quả | Hệ quả theo tệp đặt trước §5 |
|---|---|---|
| (a) Ngày | **KHÔNG ĐẠT**: trượt 3/7 (W1, W6, W4b) | |
| (a) Tuần | **KHÔNG ĐẠT**: trượt 4/7 (W1, W6, W4a, W4b) | |
| **WY-r2** | **KHÔNG ĐẠT** | **Quy tắc dừng** (tệp 25 §4), xem bên dưới |
| (b) mua | KHÔNG ĐẠT: H1 trượt, H2 đạt riêng | H2 chỉ được ghi làm giả thuyết cho sổ ghi tiến |
| (b) bán | KHÔNG ĐẠT: H3, H4 âm | — |

**Quy tắc dừng:**
- Không làm giai đoạn 4 và không làm WY-r3 trên nhãn.
- **Wyckoff Pro giữ vĩnh viễn nhãn "mô tả"**: không vào điểm Elite, Hợp lưu hay Smart Note.
- v2 vẫn là engine mặc định.
- Kiểm định duy nhất còn lại là **sổ ghi tiến**, với cổng ghi trước.

## Cổng (a): 20 mã, toàn bộ thời gian có nhãn

| Thước đo | Ngày 1.1 | Ngày v2 | Cần | | Tuần 1.1 | Tuần v2 | Cần | |
|---|---|---|---|---|---|---|---|---|
| W1 độ đúng pha | 0,327 | 0,197 | ≥ 0,347 | ✗ | 0,243 | 0,251 | ≥ 0,401 | ✗ |
| W3 range cũ | 0 | 0,114 | ≤ 0,05 | ✓ | 0 | 0,349 | ≤ 0,05 | ✓ |
| W2 dương tính giả | 0,542 | 0,662 | ≤ 0,662 | ✓ | 0,314 | 0,335 | ≤ 0,335 | ✓ |
| W6 F1 sự kiện | 0,143 | 0,059 | ≥ 0,159 | ✗ | 0,134 | 0,056 | ≥ 0,156 | ✗ |
| W7 vẽ lại | 0 | — | ≤ 0,01 | ✓ | 0 | — | ≤ 0,01 | ✓ |
| W4a đúng hướng khi đã chốt | 0,910 | 0,678 | ≥ 0,828 | ✓ | 0,794 | 0,671 | ≥ 0,821 | ✗ |
| W4b độ phủ hướng | 0,278 | 0,784 | ≥ 0,40 | ✗ | 0,233 | 0,760 | ≥ 0,40 | ✗ |

**Đọc kết quả, nói thẳng:**
- **Hình mẫu giống hệt WY-r1** (tệp 18), nay lặp lại trên 20 mã engine chưa từng chấm:
  - Khi đã chốt hướng, wy-pro đúng nhiều hơn v2 rõ rệt: Ngày 91% so với 68%.
  - wy-pro không giữ range cũ và không vẽ lại.
  - F1 sự kiện gấp khoảng 2,4 lần v2.
  - **Nhưng wy-pro chốt hướng quá ít:** độ phủ hướng chỉ 23–28%, trong khi ngưỡng là 40%. F1 sự kiện cũng chưa đủ +0,10 so với v2.
- **Khung Tuần, độ đúng pha của wy-pro còn thấp hơn v2** (0,243 so với 0,251). Ở khung này wy-pro không hơn v2 về pha.
- **Thay đổi G3 (1.1 so với 1.0, chỉ khung Ngày) gần như trung tính** trên mã mới:
  - W1 tăng 0,011, W2 tăng 0,002 (xấu đi), W4b giảm 0,016.
  - Mức cải thiện nhỏ đo được trên tập chỉnh (tệp 26) không chuyển sang mã mới.
  - DW giai đoạn 3 là 0,65; trên tập chỉnh là 0,705.
- **Ghi chú nhãn (T-007):** W2 và W6 có nhiễu nhãn, vì người gán nhãn thứ hai gán dày hơn và mốc SOS/SOW chỉ khớp 56%. Nhưng các thước đo trượt chủ yếu là **W4b và W1**: engine không chốt hướng, và pha không khớp. Nhiễu nhãn ở W2/W6 không giải thích được hai thước đo này.

**Chỉ mô tả, theo thời gian** (W6 ở hai đoạn là hồi cứu):

| | W1 Ngày | W2 Ngày | W4a Ngày | W4b Ngày | W1 Tuần | W2 Tuần | W4a Tuần | W4b Tuần |
|---|---|---|---|---|---|---|---|---|
| 1.1 trước mốc | 0,309 | 0,516 | 0,887 | 0,245 | 0,233 | 0,275 | 0,883 | 0,186 |
| 1.1 từ mốc | 0,343 | 0,595 | 0,926 | 0,306 | 0,254 | 0,464 | 0,738 | 0,276 |
| v2 từ mốc | 0,193 | 0,595 | 0,648 | 0,794 | 0,238 | 0,736 | 0,631 | 0,795 |

Mốc tách: Ngày 2024-01-01, Tuần 2022-01-01. Ở khung Tuần, dương tính giả và độ đúng hướng xấu đi rõ ở giai đoạn gần đây, giống WY-r1.

## Cổng (b): lợi suất vượt VN-Index, 20 mã, trước chi phí

| Giả thuyết | Tín hiệu (ngày) | TB vượt | Sau chi phí 0,3% | p một phía | Placebo | Hơn placebo | Đạt |
|---|---|---|---|---|---|---|---|
| H1 · mua · Ngày (20 phiên) | 118 (114) | +0,68% | +0,38% | 0,21 | +0,44% | +0,24 điểm | ✗ |
| H2 · mua · Tuần (4 tuần) | 43 (40) | +3,74% | +3,44% | 0,027 | +0,76% | +2,97 điểm | ✓ |
| H3 · bán · Ngày | 68 (60) | −1,63% | −1,93% | 0,97 | −0,14% | −1,50 điểm | ✗ |
| H4 · bán · Tuần | 16 (15) | −1,31% | −1,61% | 0,94 | −0,09% | −1,21 điểm | ✗ (thiếu mẫu) |

Với phía bán, "vượt" đã đổi dấu: số dương nghĩa là cổ phiếu yếu hơn VN-Index.

**Đọc kết quả:**
- **Phía mua khung Ngày không có lợi thế,** lần thứ hai (WY-r1: −0,16%).
- **Phía bán đảo dấu.** H3 đạt ở WY-r1 (+2,83%) nhưng âm trên mã mới (−1,63%). Điều này xác nhận nghi ngờ ở tệp 18 rằng H3 của WY-r1 là may.
- **H2 (mua · Tuần) dương ở cả hai lần:**
  - WY-r1: +2,74%, p 0,074, 31 tín hiệu.
  - WY-r2: +3,74%, p 0,027, 43 tín hiệu trên 19 mã, rải 2015–2026.
  - Đây là tín hiệu **đáng ghi vào sổ ghi tiến**, chưa phải lợi thế:
    - có 4 kiểm định ở mỗi lần, và một kết quả p = 0,027 đứng một mình;
    - lợi suất 4 tuần của các tín hiệu gần nhau chồng lấn;
    - chỉ có 43 tín hiệu;
    - và theo §5, cổng (a) trượt thì (b) không mở được việc gì.

## Việc tiếp theo (đề xuất, mỗi việc cần cho phép riêng)

1. **Sửa câu chữ dòng "thử nghiệm · mô tả"** ở lớp Wyckoff Pro và cột "Mẫu Wyckoff" để ghi rõ WY-r2 không đạt. Chỉ đổi chữ, không đổi logic.
2. **Sổ ghi tiến H2 (mua · Tuần):** viết cổng trước, ghi từ dữ liệu sau 04/12/2026, chấm khi đủ ≥ 30 tín hiệu mới. Đây là kiểm định duy nhất còn được phép.
3. **Không chỉnh engine, không làm giai đoạn 4, không WY-r3.**
