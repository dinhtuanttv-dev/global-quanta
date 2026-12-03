# 07 · Kết quả EW3 — bậc tuyệt đối và lồng Tuần → Ngày (ew-v4.1)

*Sinh tự động bởi `scripts/elliott-ew3-compare.ts oos` · 2026-12-03 · VNINDEX tới 2026-12-03 (6410 phiên).*
*Nhãn chuẩn `gold-1-draft` (BẢN NHÁP — chờ anh duyệt), mã băm `df3df696e01b6504…` — cùng bản EW0 / EW2.*

## 1. Engine v4.1 làm gì

- **Cây từ trên xuống, bậc theo thang biên độ cố định** (`v4/degree.ts`: 1%, 2%, 4% … 128%, chung cho mọi khung). Các chặng ở thang cao nhất còn ≥ 3 chặng là sóng bậc cao nhất; mỗi sóng được chia thành sóng con bằng cách **chọn 2 hoặc 4 điểm xoay** bên trong sao cho thành MỘT cấu trúc hợp lệ có điểm cao nhất (luật cứng, Fibonacci, chữ ký sóng con), cộng điểm khi đúng loại mà bậc trên chờ (sóng 1 / 3 / 5 / A / C → đẩy; 2 / 4 / B → điều chỉnh). Đệ quy tới thang nền (`v4/scaleTree.ts`).
- **Phân tích chung Tuần → Ngày** (`v4/jointParse.ts`): đếm Tuần trước; mọi pivot Tuần đặt về đúng phiên tạo đỉnh / đáy; cây Ngày giữ nguyên các bậc và nhãn của Tuần, chỉ chia tiếp các sóng nhỏ nhất bằng dữ liệu ngày. Ngày không thể mâu thuẫn với Tuần.
- Giữ từ EW2: neo cực trị lớn, luật "sóng đẩy phải tiến" (L10), sóng mở đầu ở mép phải mang nhãn 1 / A theo xen kẽ; đoạn hồi sau cực trị cuối chỉ thành sóng mới ở bậc cao nhất khi ≥ ½ ngưỡng thang đó.
- v3.1 (panel, sổ `ew-scn-1.0`) và v4.0 không đổi; giao diện chưa đổi (EW5).

## 2. So với EW0 và EW2 (ngoài mẫu)

| Engine | Cửa sổ từ | M0 phủ | M1 F1 ngoài mẫu | M2 ngoài mẫu | M2 toàn bộ | M4 vị trí | M5 lật / 20 | M7 % bước |
|---|---|---|---|---|---|---|---|---|
| EW0 · v3 Tuần 750 phiên (panel) | 2023-12-01 | 19,2% | 66,7% | 0,0% (6 nhãn) | 0,0% | 6,2% | 4,792 | 0,5% |
| EW0 · v3 Tuần lịch sử dài | 2017-02-24 | 50,0% | 42,9% | 6,7% (15 nhãn) | 6,3% | 5,7% | 4,694 | 0,7% |
| EW2 · v4.0 Tuần | 2009-02-27 | 69,2% | 66,7% | 13,3% (15 nhãn) | 9,5% | 8,7% | 2,103 | 0,0% |
| **EW3 · v4.1 Tuần** | 2009-02-27 | 69,2% | 72,7% | 33,3% (15 nhãn) | 28,6% | 18,3% | 2,005 | 0,0% |
| EW0 · v3 Ngày (750 phiên) | 2024-12-05 | 40,0% | 35,9% | 10,0% (10 nhãn) | 10,0% | 6,6% | 2,524 | 0,3% |
| EW2 · v4.0 Ngày | 2023-11-01 | 50,0% | 70,0% | 9,1% (11 nhãn) | 8,3% | 7,6% | 1,186 | 0,0% |
| **EW3 · v4.1 Ngày (chung với Tuần)** | 2009-02-24 | 100,0% | 64,0% | 54,5% (11 nhãn) | 34,8% | 19,7% | 2,207 | 0,0% |

M6 lồng Ngày trong Tuần (mỗi phiên từ 2024): EW0 37,9% · EW2 31,7% · **EW3 100,0%**, phủ 98,2% (713 / 726 phiên có đủ cách đếm Tuần và Ngày).

### Dữ liệu giả (200 chuỗi mỗi mức nhiễu)

| Engine | Nhiễu | M1 F1 | M2 nhãn | M3 top-3 | M7 |
|---|---|---|---|---|---|
| v3 (EW0) | 0,5% | 99,8% | 67,8% | 68,1% | 2 |
| v3 (EW0) | 1% | 98,7% | 37,6% | 38,0% | 13 |
| v3 (EW0) | 2% | 94,9% | 20,3% | 20,4% | 14 |
| v4.0 (EW2) | 0,5% | 99,9% | 65,1% | 65,5% | 0 |
| v4.0 (EW2) | 1% | 99,0% | 40,0% | 40,2% | 0 |
| v4.0 (EW2) | 2% | 94,8% | 20,3% | 20,4% | 0 |
| **v4.1 (EW3)** | 0,5% | 99,0% | 47,8% | 47,9% | 0 |
| **v4.1 (EW3)** | 1% | 97,3% | 45,2% | 45,3% | 0 |
| **v4.1 (EW3)** | 2% | 91,9% | 40,3% | 40,5% | 0 |

## 3. Nghiệm thu EW3

| Cổng | EW0 | v4.1 | Điều kiện | Kết quả |
|---|---|---|---|---|
| M6 lồng Ngày trong Tuần (từ 2024) | 37,9% | 100,0% (phủ 98,2%, 713/726 phiên) | = 100% và phủ ≥ 90% | ĐẠT |
| M2 ngoài mẫu Tuần (so panel 750 phiên) | 0,0% | 33,3% | ≥ EW0 + 10 điểm % | ĐẠT |
| M2 ngoài mẫu Tuần (so lịch sử dài v3) | 6,7% | 33,3% | ≥ EW0 + 10 điểm % | ĐẠT |
| M7 vi phạm luật cứng (cây cuối Tuần + Ngày + 600 chuỗi giả; % bước cuốn chiếu) | — | 0 cấu trúc · 0,0% bước | = 0 | ĐẠT |

M2 ngoài mẫu Tuần chỉ có 15 nhãn chuẩn để chấm (mỗi nhãn ≈ 6,7 điểm %): kết quả nhạy với từng nhãn, và nhãn còn là bản nháp.

**Điểm yếu ngoài mẫu (không thuộc cổng EW3, ghi để không che):**
- **M5 Ngày tăng trở lại:** 2,207 lật / 20 phiên (EW2 1,186, EW0 2,524) — cổng EW2 "M5 ≤ 50% EW0" **không còn đạt** ở khung Ngày. Cây Ngày đi theo Tuần, nên mỗi lần cách đếm Tuần đổi thì Ngày đổi theo. M5 Tuần 2,005 (EW2 2,103, EW0 4,792).
- M1 ngoài mẫu Ngày 64,0% (EW2 70,0%).
- EW6 (ảnh chụp cách đếm hằng ngày, đo M5 thật) và cổng G5 của EW-r1 (M5 ≤ 1 / 20 phiên) sẽ đo lại độ ổn định; v4.1 hiện chưa đạt G5.

## 4. Cách chọn thiết kế (chỉ trong mẫu) và điểm yếu

Cuốn chiếu trong mẫu: Tuần 2010→2018, Ngày 2021→2023; dữ liệu giả 200 chuỗi × nhiễu 0,5% / 1% / 2%. Ngoài mẫu chạy một lần sau khi chốt.

**Khung Tuần (trong mẫu)**

| Phương án | M1 trong mẫu | M2 trong mẫu | M4 | M5 | Giả M2 (0,5 / 1 / 2%) | Quyết định |
|---|---|---|---|---|---|---|
| v4.0 (EW2, dựng từ dưới lên) | 28,6% | 0,0% | 21,5% | 0,95 | 65,1 / 40,0 / 20,3% | số so sánh |
| v4.1a: từ trên xuống, chia sóng con ngưỡng ×0,5 / 0,35 / 0,7 | 55,6% | 50,0% | 17,7% | 1,73 | 26,1 / 25,6 / 22,5% | giả kém: ngưỡng cố định bỏ sót sóng 2 / 4 nhỏ |
| v4.1b: quét ngưỡng mịn | 50,0% | 50,0% | 22,9% | 2,58 | 35,9 / 34,6 / 29,2% | sóng 4 nhỏ hơn sóng con của sóng 3 kéo dài → không ngưỡng nào tách được |
| v4.1c: **chọn điểm chia** (2 hoặc 4 điểm xoay) theo cấu trúc hợp lệ điểm cao nhất | 29,9% | 66,7% | 46,0% | 1,30 | 46,3 / 44,5 / 39,7% | bước quyết định |
| **v4.1 (chốt): + hai lượt, sóng con theo loại mà bậc trên chờ** | **37,5%** | **66,7%** | **46,0%** | **1,30** | **47,8 / 45,2 / 40,3%** | **chốt** |
| v4.1 với bậc trên cùng ≥ 2 chặng | 37,5% | 66,7% | 37,5% | 2,08 | 42,5 / 40,8 / 37,5% | kém hơn, bỏ |
| Độ nhạy: thưởng loại sóng 0 / 1,6; ≤ 9 / 17 chặng mịn | 29,9–55,6% | 50,0–66,7% | 45,4–46,7% | 1,21–1,41 | 46,2–50,9% (0,5%) | phẳng → giữ 0,8 / 13 |

**Khung Ngày (phân tích chung, trong mẫu 2021→2023):** M4 35,0% (v4.0 độc lập: 41,4%), M5 0,52 (0,48), M1 trong mẫu 100%, M2 trong mẫu 33,3%; M6 trong mẫu 100% với phủ 99,9% (747 / 748 phiên).

Điểm yếu đã biết trước khi chấm ngoài mẫu:
- **Dữ liệu giả nhiễu thấp kém v4.0** (M2 47,8% so với 65,1% ở nhiễu 0,5%), hơn v4.0 ở nhiễu 1% / 2%. Nguyên nhân chính còn lại: bậc theo biên độ — một sóng đẩy không có nhịp hồi đủ lớn là MỘT chặng ở thang trên cùng, còn sóng điều chỉnh sau nó là BA chặng, nên cùng một bậc nằm ở hai tầng.
- **M5 Tuần cao hơn v4.0** (1,30 so với 0,95 trong mẫu), vẫn dưới một phần ba EW0.
- M4 Ngày thấp hơn v4.0 độc lập trong mẫu: Ngày giờ phải theo cách đếm Tuần.
- Khung Tháng chưa đo (không có nhãn chuẩn Tháng); bậc theo thời lượng chưa dùng (nhãn nháp VNINDEX không theo bảng thời lượng sách: sóng ③ bậc primary kéo dài 10 năm).

## 5. Kết luận

**EW3 ĐẠT cả các cổng.** — v4.1 là nền cho EW4 (điểm theo hướng dẫn). Đây là kiểm độ đúng / độ nhất quán của cách đếm, **không** phải lợi thế giao dịch. Số đo trên nhãn **bản nháp**; chạy lại khi anh duyệt nhãn.
