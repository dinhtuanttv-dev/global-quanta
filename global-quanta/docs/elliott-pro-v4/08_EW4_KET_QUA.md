# 08 · Kết quả EW4 — điểm theo hướng dẫn (ew-v4.2)

*Sinh tự động bởi `scripts/elliott-ew4-compare.ts` · 2026-12-03 · VNINDEX tới 2026-12-03 (6410 phiên).*
*Nhãn chuẩn `gold-1` (ĐÃ DUYỆT 2026-12-03, khoá mã băm `df3df696e01b6504…`). Cấu hình hướng dẫn `gl-1`, λ = 0,5, mã băm cấu hình `7344a9feb9dbc2a9…` — chốt trước lần chấm này.*

## 1. Engine v4.2 làm gì

Cây v4.1 (EW3) + điểm cộng theo **hướng dẫn** Elliott (`v4/guidelines.ts`) cho mỗi cấu trúc đã xong, khi chọn cách chia và khi đếm bậc cao nhất: điểm = λ · Σ trọng số · đặc trưng (mỗi đặc trưng ∈ [−1, 1]).

| Hướng dẫn | Trọng số |
|---|---|
| `momentumPeak3` | 0,4 |
| `divergence5` | 0,2 |
| `volume3` | 0,3 |
| `alternation` | 0,3 |
| `channel` | 0,25 |
| `equality15` | 0,3 |
| `fibTime` | 0,1 |
| `fourthOfLesser` | 0,3 |
| `zigzagEquality` | 0,3 |

- Trọng số đặt trước theo sách; **chỉ λ** được chọn trên phần trong mẫu (Tuần 2010→2018, Ngày 2021→2023) + dữ liệu giả: λ ∈ {0; 0,5; 1; 2} → 0,5 (M4 Tuần trong mẫu 46,2%, M5 1,23 — tốt nhất; M2 giả +0,6 / +1,1 / +1,3 điểm %; Ngày trong mẫu M4 35,5%, M5 0,50, không kém λ = 0).
- **Không dùng** quy tắc 3-7-11: không có định nghĩa rõ ở cây này (zigzag có sóng con 5-3-5 = 13 chặng bậc dưới).
- Giao diện, panel, sổ `ew-scn-1.0`, v3.1 / v4.0 / v4.1 không đổi.

## 2. Ngoài mẫu: EW0 → EW3 (v4.1) → EW4 (v4.2)

| Engine | M1 F1 ngoài mẫu | M2 ngoài mẫu | M2 toàn bộ | M4 vị trí | M5 lật / 20 | M7 % bước |
|---|---|---|---|---|---|---|
| EW0 · v3 Tuần 750 phiên (panel) | 66,7% | 0,0% (6 nhãn) | 0,0% | 6,2% | 4,792 | 0,5% |
| EW0 · v3 Tuần lịch sử dài | 42,9% | 6,7% (15 nhãn) | 6,3% | 5,7% | 4,694 | 0,7% |
| EW3 · v4.1 Tuần | 72,7% | 33,3% (15 nhãn) | 28,6% | 18,3% | 2,005 | 0,0% |
| **EW4 · v4.2 Tuần** | 72,7% | 33,3% (15 nhãn) | 28,6% | 21,4% | 1,687 | 0,0% |
| EW0 · v3 Ngày (750 phiên) | 35,9% | 10,0% (10 nhãn) | 10,0% | 6,6% | 2,524 | 0,3% |
| EW3 · v4.1 Ngày (chung với Tuần) | 64,0% | 54,5% (11 nhãn) | 34,8% | 19,7% | 2,207 | 0,0% |
| **EW4 · v4.2 Ngày (chung với Tuần)** | 64,0% | 54,5% (11 nhãn) | 34,8% | 19,8% | 2,166 | 0,0% |

**So với EW3 (phần do hướng dẫn mang lại):** Tuần M2 ngoài mẫu +0,0 điểm %, M4 +3,1; Ngày M2 +0,0, M4 +0,1; M5 Tuần 2,005 → 1,687, Ngày 2,207 → 2,166.

M6 lồng Ngày trong Tuần (từ 2024): 100,0%, phủ 100,0% (EW3: 100,0%, phủ 98,2%).

### Dữ liệu giả (200 chuỗi mỗi mức nhiễu)

| Engine | Nhiễu | M1 F1 | M2 nhãn | M7 |
|---|---|---|---|---|
| v3 (EW0) | 0,5% | 99,8% | 67,8% | 2 |
| v3 (EW0) | 1% | 98,7% | 37,6% | 13 |
| v3 (EW0) | 2% | 94,9% | 20,3% | 14 |
| v4.1 (EW3) | 0,5% | 99,0% | 47,8% | 0 |
| v4.1 (EW3) | 1% | 97,3% | 45,2% | 0 |
| v4.1 (EW3) | 2% | 91,9% | 40,3% | 0 |
| **v4.2 (EW4)** | 0,5% | 99,0% | 48,4% | 0 |
| **v4.2 (EW4)** | 1% | 97,4% | 46,3% | 0 |
| **v4.2 (EW4)** | 2% | 91,8% | 41,6% | 0 |

## 3. Nghiệm thu EW4

| Cổng | EW0 | v4.2 | Điều kiện | Kết quả |
|---|---|---|---|---|
| M2 ngoài mẫu Tuần (so panel 750 phiên) | 0,0% | 33,3% | ≥ EW0 + 10 điểm % | ĐẠT |
| M2 ngoài mẫu Tuần (so lịch sử dài v3) | 6,7% | 33,3% | ≥ EW0 + 10 điểm % | ĐẠT |
| M4 ngoài mẫu Tuần (so panel 750 phiên) | 6,2% | 21,4% | ≥ EW0 + 10 điểm % | ĐẠT |
| M4 ngoài mẫu Tuần (so lịch sử dài v3) | 5,7% | 21,4% | ≥ EW0 + 10 điểm % | ĐẠT |
| M2 dữ liệu giả nhiễu 0,5% | 67,8% | 48,4% | ≥ 90% | KHÔNG ĐẠT |

**EW4 KHÔNG ĐẠT đủ cổng (trượt: M2 dữ liệu giả nhiễu 0,5%).** Các cổng M2 / M4 so với EW0 phần lớn do EW3 (cây v4.1) mang lại — xem dòng "So với EW3" ở trên.

## 4. Vì sao dữ liệu giả chưa tới 90% (chẩn đoán trong mẫu, v4.1, 200 chuỗi)

| Nhiễu | Nhãn chuẩn đúng ở **một bậc bất kỳ** của engine | Đúng ở bậc được ánh xạ (= M2) |
|---|---|---|
| 0,5% | 63,2% | 46,6% |
| 1% | 60,0% | 44,2% |

- **~37% nhãn sai ở mọi bậc:** lỗi cấu trúc (chọn sai điểm chia), hướng dẫn chỉ xếp lại các cấu trúc hợp lệ nên sửa được rất ít.
- **~16% nhãn đúng nhưng nằm sai tầng:** bậc theo biên độ — sóng đẩy không có nhịp hồi đủ lớn là MỘT chặng ở thang trên cùng còn sóng điều chỉnh sau nó là BA chặng, nên cùng một bậc (primary / intermediate) rơi vào hai tầng khác nhau.
- Việc tiếp theo nếu muốn đạt cổng này: **chuẩn hoá bậc** (gộp / tách tầng để cùng bậc cùng tầng) trước khi chấm hướng dẫn. Không chỉnh trọng số để ép số liệu giả.

## 5. Kết luận

v4.2 **không** đạt đủ EW4. Đây là kiểm độ đúng của cách đếm, **không** phải lợi thế giao dịch. Engine vẫn là THỰC NGHIỆM; mặc định trên giao diện chỉ đổi sau EW7 (EW-r1).
