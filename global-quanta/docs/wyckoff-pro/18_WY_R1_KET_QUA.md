# 18 · Kết quả WY-r1 — Wyckoff Pro `wy-pro-1.0`

**Ngày chạy:** 04/12/2026, **một lần**, sau khi commit tệp đăng ký trước `backend/src/market/wyckoff/WY-r1-prereg.md` (commit `08474fcb`).

**Mã băm khớp tệp đăng ký trước:**
- cấu hình `2d781273…`
- mã nguồn `83cca745…`
- nhãn ai-3 `587aa06d…`
- nhãn giai đoạn 2 `6f4c87ac…`

**Tệp kết quả:** `src/lib/quant-core/wyckoffPro/eval/wy-r1-result.json`, gồm toàn bộ tín hiệu và số mô tả.

## Kết luận

| Cổng | Kết quả | Hệ quả theo tệp đăng ký trước |
|---|---|---|
| (a) mô tả, Ngày + Tuần | **KHÔNG ĐẠT**: Ngày trượt 4/7, Tuần trượt 2/7 | v2 vẫn là engine mặc định. wy-pro giữ dòng "thử nghiệm". v3 giữ nguyên. |
| (b) lợi suất, phía mua (H1 + H2) | **KHÔNG ĐẠT** | Toàn bộ Wyckoff Pro mang nhãn **MÔ TẢ**, không vào điểm Elite / Hợp lưu. |
| (b) lợi suất, phía bán (H3 + H4) | **KHÔNG ĐẠT**: H3 đạt, H4 thiếu mẫu và âm | Không dùng phía bán. |

Không chỉnh engine rồi chạy lại dưới tên WY-r1. Một lần thử mới phải có tệp đăng ký trước mới (WY-r2).

## Cổng (a): 30 mã, ngoài mẫu (Ngày từ 2024, Tuần từ 2022, tới 03/12/2026)

| Thước đo | Ngày wy-pro | Ngày v2 | Cần | | Tuần wy-pro | Tuần v2 | Cần | |
|---|---|---|---|---|---|---|---|---|
| W1 độ đúng pha | 0,360 | 0,211 | ≥ 0,361 | ✗ (thiếu 0,001) | 0,284 | 0,194 | ≥ 0,344 | ✗ |
| W3 range cũ | 0 | 0,133 | ≤ 0,05 | ✓ | 0 | 0,404 | ≤ 0,05 | ✓ |
| W2 dương tính giả | 0,619 | 0,570 | ≤ 0,570 | ✗ | 0,500 | 0,767 | ≤ 0,767 | ✓ |
| W6 F1 sự kiện | 0,132 | 0,051 | ≥ 0,151 | ✗ | 0,184 | 0,056 | ≥ 0,156 | ✓ |
| W7 vẽ lại | 0 | — | ≤ 0,01 | ✓ | 0 | — | ≤ 0,01 | ✓ |
| W4a đúng hướng khi đã chốt | 0,817 | 0,650 | ≥ 0,800 | ✓ | 0,887 | 0,623 | ≥ 0,773 | ✓ |
| W4b độ phủ hướng | 0,288 | 0,788 | ≥ 0,40 | ✗ | 0,310 | 0,810 | ≥ 0,40 | ✗ |

**Đọc:**
- **wy-pro tốt hơn v2 rõ rệt ở:**
  - range cũ: 0 so với 13–40% ở v2, tức đã sửa lỗi L1;
  - đúng hướng khi đã chốt: 82–89% so với 62–65%;
  - F1 sự kiện: gấp 2,5–3 lần;
  - không vẽ lại.
- **Nhưng wy-pro chốt hướng quá ít.** Độ phủ chỉ 29–31%, trong khi trong mẫu là 44–47%.
- **Khung Ngày báo cấu trúc ở chỗ không có nhiều hơn v2** (W2 0,62 so với 0,57), và F1 sự kiện chưa đủ +0,10.
- **W1 khung Ngày** thiếu đúng 0,001 so với ngưỡng. Quy tắc không có dung sai, nên vẫn tính là trượt.

**So với trong mẫu** (tệp 17), wy-pro giảm rõ ở W2 Ngày (0,44 → 0,62) và W4b (0,47 → 0,29). Một phần do 20 mã giai đoạn 2. Ngay trên **phần trong mẫu của giai đoạn 2**, tức dữ liệu engine chưa từng thấy, W2 là 0,30 (Ngày) và 0,27 (Tuần). Vậy phần lớn dương tính giả nằm ở giai đoạn 2024–2026, không phải ở các mã mới.

**Chỉ mô tả (ngoài mẫu):**

| | W1 Ngày | W4a Ngày | W4b Ngày | W1 Tuần | W4a Tuần | W4b Tuần |
|---|---|---|---|---|---|---|
| Giai đoạn 1 (10 mã) | 0,319 | 0,842 | 0,214 | 0,265 | 0,981 | 0,274 |
| Giai đoạn 2 (20 mã) | 0,380 | 0,809 | 0,327 | 0,294 | 0,848 | 0,327 |
| Độ tin vừa + cao | 0,258 | 0,787 | 0,254 | 0,208 | 0,816 | 0,293 |

## Cổng (b): lợi suất vượt VN-Index (29 mã, trước chi phí)

| Giả thuyết | Tín hiệu (ngày) | TB vượt | Sau chi phí 0,3% | p một phía | Placebo | Hơn placebo | Đạt |
|---|---|---|---|---|---|---|---|
| H1 · mua · Ngày (20 phiên) | 74 (67) | −0,16% | −0,46% | 0,57 | −0,40% | +0,24 điểm | ✗ |
| H2 · mua · Tuần (4 tuần) | 31 (28) | +2,74% | +2,44% | 0,074 | +0,55% | +2,19 điểm | ✗ (p ≥ 0,05) |
| H3 · bán · Ngày | 48 (40) | +2,83% | +2,53% | 0,016 | +1,18% | +1,64 điểm | ✓ |
| H4 · bán · Tuần | 18 (14) | −3,17% | −3,47% | 0,89 | −0,06% | −3,10 điểm | ✗ (thiếu mẫu) |

Với phía bán, "vượt" đã đổi dấu: số dương nghĩa là cổ phiếu yếu hơn VN-Index.

**Đọc:**
- **Phía mua khung Ngày không có lợi thế.** Lợi suất vượt gần 0 và không hơn placebo.
- **Phía mua khung Tuần dương** nhưng không có ý nghĩa thống kê. Chỉ có 31 tín hiệu.
- **Phía bán khung Ngày (H3) đạt riêng lẻ.** Nhưng tệp đăng ký trước yêu cầu H3 **và** H4 cùng đạt. H4 ngược dấu và thiếu mẫu.
  - Với 4 kiểm định, một kết quả p = 0,016 đứng một mình rất có thể là may.
  - **H3 không được dùng làm lợi thế.** Nếu muốn kiểm tiếp, H3 phải có tệp đăng ký trước mới (WY-r2) và dữ liệu mới, ví dụ sổ ghi tiến `wy-v4`.

## Việc tiếp theo (đề xuất, cần cho phép riêng)

1. **Giữ wy-pro ở dòng "thử nghiệm · mô tả".** Sửa câu chữ dòng này để ghi số ngoài mẫu thay cho số trong mẫu. Đã làm trong PR này.
2. **Không chuyển Hợp lưu v2 / Smart Note / `signalTracking`.**
3. **Sổ ghi tiến `wy-v4`** (tệp 07 §2) là cách duy nhất để có dữ liệu chưa thấy thật sự, nếu muốn tiếp tục.
4. **WY-r2, nếu làm**, nên nhắm đúng hai điểm yếu đã thấy: độ phủ hướng (W4b) và dương tính giả ở khung Ngày. Mọi chỉnh sửa chỉ được làm trên phần trong mẫu, rồi đăng ký trước lại.
