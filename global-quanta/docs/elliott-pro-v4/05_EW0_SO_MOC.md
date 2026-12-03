# 05 · Số mốc EW0 — engine hiện tại (ew-v3.1)

*Sinh tự động bởi `scripts/elliott-ew0-baseline.ts` · 2026-12-03 · dữ liệu VNINDEX tới 2026-12-03 (6410 phiên; DNSE 2000-07-28→2017-08-23, VNDIRECT_FINFO 2017-08-24→2026-12-03).*

**Nhãn chuẩn:** `gold-1-draft` (BẢN NHÁP — chờ anh duyệt), mã băm khối nhãn `df3df696e01b6504…`. Kiểm luật cứng của nhãn: Tuần 0 vi phạm, Ngày 0 vi phạm.

> Số mốc tính trên **bản nháp**. Khi anh sửa nhãn, chạy lại script để có số mốc chính thức (khoá mã băm) trước EW2.

## 1. VNINDEX

Bậc chấm: Tuần = primary + intermediate; Ngày = intermediate + minor. Ánh xạ bậc chuẩn → level engine: phép gán đơn điệu **tốt nhất** (rộng rãi với engine cũ).

| Cấu hình | Nến engine thấy | Cửa sổ từ | M0 phủ | M1 F1 (recall / precision) | M2 nhãn (toàn bộ) | M2 ngoài mẫu | M3 top-3 | M4 vị trí (ngoài mẫu, cuốn chiếu) | M5 lật / 20 bước | M7 vi phạm (cây cuối / % bước) |
|---|---|---|---|---|---|---|---|---|---|---|
| Tuần · 750 phiên (như hôm nay) | 156 | 2023-12-01 | 19,2% | 66,7% (100,0% / 50,0%) | 0,0% | 0,0% | 0,0% | 6,2% | 4,792 | 0 / 0,5% |
| Tuần · lịch sử dài (EW1) | 1357 | 2017-02-24 | 50,0% | 40,8% (100,0% / 25,6%) | 6,3% | 6,7% | 6,3% | 5,7% | 4,694 | 0 / 0,7% |
| Ngày (engine chỉ nhìn 500 nến) | 750 | 2024-12-05 | 40,0% | 35,9% (100,0% / 21,9%) | 10,0% | 10,0% | 10,0% | 6,6% | 2,524 | 0 / 0,3% |

M4 theo bậc — Tuần 750: {"primary":0.083,"intermediate":0.039} · Tuần dài: {"primary":0.076,"intermediate":0.037} · Ngày: {"intermediate":0.032,"minor":0.102}.

**M6 lồng Ngày trong Tuần** (mỗi phiên từ 2024): 750 phiên 37,9% (581 phiên) · lịch sử dài 38,5% (576 phiên).

## 2. Dữ liệu giả (200 chuỗi mỗi mức nhiễu, 2 bậc lớn nhất)

| Nhiễu / nến | M0 phủ | M1 F1 | M1 recall | M2 nhãn | M3 top-3 | M7 |
|---|---|---|---|---|---|---|
| 0,5% | 99,8% | 99,8% | 99,9% | 67,8% | 68,1% | 2 |
| 1% | 99,8% | 98,7% | 98,7% | 37,6% | 38,0% | 13 |
| 2% | 99,8% | 94,9% | 94,5% | 20,3% | 20,4% | 14 |

## 3. Kết luận

**Quy tắc EW1: CHƯA đổi** khung Tuần trong panel sang lịch sử dài với engine hiện tại (kém ở M1 F1, M4 vị trí). M1 F1: 750 phiên 66,7% → lịch sử dài 40,8% · M2 nhãn: 750 phiên 0,0% → lịch sử dài 6,3% · M4 vị trí: 750 phiên 6,2% → lịch sử dài 5,7%. Lịch sử dài vẫn phủ nhiều pivot chuẩn hơn hẳn (M0 19,2% → 50,0%); nó được dùng cho trang duyệt nhãn và cho engine mới ở EW2–EW3.

- **Phát hiện L10 (lỗi engine):** trên dữ liệu giả, engine nhận 29 cấu trúc "nêm mở rộng" (ED) có sóng 4 vượt điểm gốc, nên cả cấu trúc đẩy kết thúc ngược phía điểm đầu (vi phạm luật "sóng đẩy phải tiến"). Sửa ở EW2: `classifyMotive` thêm luật cứng no-net-progress.
- Ở nhiễu thấp (0,5%) engine tìm gần như đủ pivot (M1 99,8%) nhưng chỉ gán đúng nhãn 67,8%: điểm yếu chính là **gán nhãn và bậc**, không phải tìm pivot — đúng trọng tâm EW3–EW4.
- Precision M1 thấp (engine đặt đầu mút cấu trúc lớn ở chỗ nhãn chuẩn không có pivot) và M5 ≈ 4,694 lần lật / 20 tuần: cách đếm Tuần đổi liên tục — đúng lỗ hổng L6, L7 (EW2).

## 4. Định nghĩa (tóm tắt — đầy đủ ở 02 §4)

- **M0** tỉ lệ pivot chuẩn (2 bậc lớn nhất) nằm trong cửa sổ engine nhìn thấy. **M1** ghép pivot cùng loại lệch ≤ 1 tuần / ≤ 3 phiên; precision tính trên đầu mút cấu trúc ở 2 level cao nhất của engine.
- **M2** nhãn khớp ở level được ánh xạ; **M3** tính cả phương án thay thế của engine và của nhãn chuẩn.
- **M4** mỗi bước ngoài mẫu dựng lại cây chỉ với dữ liệu tới bước đó; đúng khi nhãn sóng đang chạy ở level ánh xạ = sóng chuẩn đang chạy.
- **M5** đổi nhãn sóng đang chạy KHÔNG theo thứ tự tự nhiên (1→2→…→5, A→B→C, kết thúc → cấu trúc mới), quy về 20 bước.
- **M6** (bản v0) sóng Ngày lớn nhất đang chạy bắt đầu không sớm hơn sóng Tuần nhỏ nhất đang chạy và, nếu là sóng đẩy, cùng chiều.
- **M7** cấu trúc đẩy vi phạm luật cứng (kiểm độc lập với engine).
