# 06 · Kết quả EW2 — pivot đa thang và neo (ew-v4.0)

*Sinh tự động bởi `scripts/elliott-ew2-compare.ts oos` · 2026-12-03 · VNINDEX tới 2026-12-03 (6410 phiên).*
*Nhãn chuẩn `gold-1-draft` (BẢN NHÁP — chờ anh duyệt), mã băm `df3df696e01b6504…` — cùng bản EW0.*

## 1. Engine v4.0 làm gì

- **Neo cực trị lớn:** trên zigzag thang ×8 của cả chuỗi dài, lấy đáy thấp nhất và đỉnh cao nhất trong 1.000 nến cuối; cây sóng bắt đầu từ điểm **cũ hơn** trong hai điểm đó (VNINDEX hôm nay: Tuần neo 2009-02-27, Ngày neo 2023-11-01). Không còn cửa sổ 500 nến trượt.
- **Ngưỡng nền dính:** ATR% trung vị 1.000 nến, lượng tử theo bước log 2^(1/4) → pivot cũ không bị tính lại vì ATR dao động nhẹ.
- **Pivot đa thang:** mỗi pivot có hạng 0–3 (có mặt ở zigzag ×2 / ×4 / ×8); cấu trúc 3 / 5 sóng bắt đầu và kết thúc ở pivot lớn được cộng điểm (0,15 × hạng mỗi đầu).
- **Sửa L10:** sóng đẩy mà điểm cuối không vượt điểm gốc theo chiều sóng 1 bị loại.
- **Nhãn mở đầu theo xen kẽ:** chặng đơn ở mép phải (vừa xong một cấu trúc) mang nhãn 1 hoặc A của cấu trúc kế tiếp; chọn A nếu cấu trúc liền trước ở cùng bậc là sóng đẩy, chọn 1 nếu là điều chỉnh. v3 để trống nhãn ở bước này, sau đó đoán 1 / A theo số sóng con của chặng đang chạy — hai nguồn lật chính của M5 (đo trong mẫu: khoảng 55% "mất nhãn", khoảng 25% "1 ↔ A").
- Tham số chốt trước khi chấm ngoài mẫu: chỉ dùng phần trong mẫu của nhãn (Tuần ≤ 2018, Ngày ≤ 2023) và dữ liệu giả khi thiết kế; ngoài mẫu chạy một lần.
- Engine v3.1 (đang chạy trên panel và sổ `ew-scn-1.0`) **không đổi**: các tuỳ chọn mới chỉ bật khi v4 gọi. Giao diện chưa đổi (EW5).

## 2. So với số mốc EW0

| Engine · cấu hình | Nến | Cửa sổ từ | M0 phủ | M1 F1 (toàn bộ) | M1 F1 ngoài mẫu | M2 nhãn | M4 vị trí (ngoài mẫu) | M5 lật / 20 (ngoài mẫu) | M7 % bước |
|---|---|---|---|---|---|---|---|---|---|
| EW0 · v3 Tuần 750 phiên (panel) | 156 | 2023-12-01 | 19,2% | 66,7% | 66,7% | 0,0% | 6,2% | 4,792 | 0,5% |
| EW0 · v3 Tuần lịch sử dài | 1357 | 2017-02-24 | 50,0% | 40,8% | 42,9% | 6,3% | 5,7% | 4,694 | 0,7% |
| **EW2 · v4 Tuần lịch sử dài** | 1357 | 2009-02-27 | 69,2% | 50,0% | 66,7% | 9,5% | 8,7% | 2,103 | 0,0% |
| EW0 · v3 Ngày (750 phiên) | 750 | 2024-12-05 | 40,0% | 35,9% | 35,9% | 10,0% | 6,6% | 2,524 | 0,3% |
| **EW2 · v4 Ngày lịch sử dài** | 6410 | 2023-11-01 | 50,0% | 70,0% | 70,0% | 8,3% | 7,6% | 1,186 | 0,0% |

M6 lồng Ngày trong Tuần (từ 2024): EW0 750 phiên 37,9% · EW0 dài 38,5% · **v4 31,7%** (726 phiên). Lồng chặt là việc của EW3.

### Dữ liệu giả (200 chuỗi mỗi mức nhiễu)

| Engine | Nhiễu | M1 F1 | M2 nhãn | M3 top-3 | M7 |
|---|---|---|---|---|---|
| v3 (EW0) | 0,5% | 99,8% | 67,8% | 68,1% | 2 |
| v3 (EW0) | 1% | 98,7% | 37,6% | 38,0% | 13 |
| v3 (EW0) | 2% | 94,9% | 20,3% | 20,4% | 14 |
| **v4** | 0,5% | 99,9% | 65,1% | 65,5% | 0 |
| **v4** | 1% | 99,0% | 40,0% | 40,2% | 0 |
| **v4** | 2% | 94,8% | 20,3% | 20,4% | 0 |

## 3. Nghiệm thu EW2

| Cổng | EW0 | v4 | Điều kiện | Kết quả |
|---|---|---|---|---|
| M5 Tuần (so cấu hình panel 750 phiên) | 4,792 | 2,103 | ≤ 50% số mốc EW0 | ĐẠT |
| M5 Tuần (so lịch sử dài v3) | 4,694 | 2,103 | ≤ 50% số mốc EW0 | ĐẠT |
| M5 Ngày | 2,524 | 1,186 | ≤ 50% số mốc EW0 | ĐẠT |
| M1 F1 ngoài mẫu Tuần (so 750 phiên) | 66,7% | 66,7% | ≥ số mốc EW0 | ĐẠT |
| M1 F1 ngoài mẫu Tuần (so lịch sử dài v3) | 42,9% | 66,7% | ≥ số mốc EW0 | ĐẠT |
| M1 F1 ngoài mẫu Ngày | 35,9% | 70,0% | ≥ số mốc EW0 | ĐẠT |

## 4. Cách chọn thiết kế (chỉ trong mẫu) và điểm yếu

Cuốn chiếu trong mẫu: Tuần 2010→2018, Ngày 2021→2023; dữ liệu giả 200 chuỗi × nhiễu 0,5% / 1%.

| Phương án (trong mẫu) | M5 Tuần | M4 Tuần | M5 Ngày | M4 Ngày | Giả M2 (0,5% / 1%) | Quyết định |
|---|---|---|---|---|---|---|
| v3 (Tuần dài / Ngày 750) | 3,98 | 5,8% | 4,36 | 2,8% | 67,8% / 37,6% | số mốc |
| Neo + hạng pivot + L10 | 4,11 | 5,7% | 4,66 | 3,3% | 65,0% / 39,3% | M5 không giảm → tìm nguyên nhân lật |
| + chỉ pivot đã xác nhận | — | — | — | — | — | số lần lật (mọi bậc) chỉ giảm 22% Tuần / 18% Ngày, bỏ |
| + chốt cấu trúc theo tiền tố (cửa sổ 6 / 8 / 10 nút) | 3,98–4,11 | ≤ 5,7% | 4,34–4,63 | ≤ 3,5% | 21,5–63,7% / 17,3–39,8% | không giúp, bỏ |
| + nhãn mở đầu theo số sóng con | 2,55 | 12,5% | 3,04 | 21,5% | 65,0% / 39,9% | còn lật 1 ↔ A |
| **+ nhãn mở đầu theo xen kẽ (v4.0)** | **0,95** | **21,5%** | **0,48** | **41,4%** | **65,1% / 40,0%** | **chốt** |
| v4.0 bỏ neo | 0,95 | 21,5% | 0,56 | 41,0% | 63,5% / 39,3% | neo cần để cây Tuần phủ 2009→ |
| v4.0 bỏ hạng pivot | 0,61 | 23,2% | 0,56 | 41,4% | 62,7% / 38,1% | lẫn lộn; giữ thiết kế đã định trước |

Điểm yếu:
- **M4 ngoài mẫu tăng ít** (Tuần 6,2% → 8,7%, Ngày 6,6% → 7,6%), thấp hơn nhiều so với trong mẫu (21,5% / 41,4%). Cách đếm ổn định hơn nhưng chưa đúng hơn bao nhiêu. Gán bậc tuyệt đối (EW3) và điểm theo hướng dẫn (EW4) mới nhắm vào M2 / M4.
- **M6 lồng Ngày trong Tuần giảm** (37,9% → 31,7%): hai khung vẫn dựng độc lập; EW3 xử lý.
- **M2 Ngày giảm nhẹ** (10,0% → 8,3%); dữ liệu giả nhiễu 0,5%: M2 67,8% → 65,1%. M7 về 0 ở mọi mức nhiễu.
- M5 qua cổng sát ngưỡng (Tuần −56%, Ngày −53%). M1 ngoài mẫu Tuần bằng đúng cấu hình 750 phiên (không tăng).
- Chế độ `is` của script cũng in M1 tĩnh trên cây toàn chuỗi (cây này phủ cả phần ngoài mẫu). Thiết kế đã chốt trước lần in đó và không đổi sau.

## 5. Kết luận

**EW2 ĐẠT cả các cổng.** — v4.0 là nền cho EW3 (bậc tuyệt đối + lồng Tháng → Tuần → Ngày). Đây là kiểm độ đúng / độ ổn định của cách đếm, **không** phải lợi thế giao dịch. Số đo trên nhãn **bản nháp**; chạy lại khi anh duyệt nhãn.
