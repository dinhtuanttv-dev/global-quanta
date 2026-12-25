# T-235 · Đo mô tả "Bản tin tổng hợp" (nhãn Tầng 1) — Mô tả, chưa kiểm định

Script: `measure.mjs` (cùng thư mục) · số liệu đầy đủ: `result.json`. Dữ liệu `snap-2026-12-15-v2`, chỉ nến ≤ 2021-12-31, chặng 2018–2021.
Engine nạp nguyên bản bằng esbuild của repo: MTF v3 (`analyze3`, `context3At`), Wyckoff Pro (`wyckoffProScreen`, engine 1.0, wy-screen-1); lợi suất / chuẩn / đủ điều kiện từ `pring/validate.js`.

## Luật chốt trước khi chạy (ghi ở đầu script, không đổi sau khi xem kết quả)

| Nhóm | Nguồn | Tăng | Giảm | Trung tính |
|---|---|---|---|---|
| CẤU TRÚC | MTF v3, giai đoạn khung Ngày `D.stage` tại t | S2 | S4 | S1 / S3 / NA |
| GIAI ĐOẠN | `wyckoffProScreen(nến ≤ t).D` | side long (tích luỹ / tái tích luỹ), status ≠ failed | side short (phân phối / tái phân phối), status ≠ failed | side null, không có cấu trúc, hoặc failed |
| ĐỘNG LƯỢNG–KL | EMA50 ngày (MTF v3) + KL20/KL60 | close > EMA50 và KL20/KL60 ≥ 1 | close < EMA50 và KL20/KL60 ≥ 1 | còn lại |
| MÔ HÌNH | không dùng | | | |

Nhãn: **Thuận tăng** = ≥ 2 nhóm tăng, 0 nhóm giảm · **Thuận giảm** = ngược lại · **Mâu thuẫn** = có cả tăng và giảm · **Chưa rõ** = còn lại.
y = lợi suất vượt chuẩn T+20 (%), tức (đóng t+20 / mở t+1 − 1) trừ trung bình cùng ngày của các mã đủ điều kiện. Không trừ phí, không đổi dấu.
Mẫu được lấy mỗi 5 phiên lịch, chỉ lấy mã đủ điều kiện (V.eligibility) và ngày có t+20 ≤ 2021-12-31.
KTC 95% tính bằng bootstrap theo khối **tháng** (KTC chính, vì cửa sổ 20 phiên của các mẫu chồng nhau). Có thêm bootstrap theo cụm **ngày** (`bootstrapCi`, như V.stat), loại này hẹp hơn và lạc quan hơn. Seed 20261225, 2000 vòng.

Kiểm tra nhìn trước: so `analyze3` trên chuỗi cắt tại t với chuỗi đầy đủ (stage, Dow, EMA50) ở 615 điểm, **0 lệch**. Wyckoff luôn được chạy trên chuỗi cắt tại t.

## Chi phí

34 giây (Wyckoff 25 giây). Universe có 267 mã. Nạp được 225 mã có ≥ 260 nến tới 2021, trong đó 205 mã có quan sát. Tổng cộng **19.265 quan sát**, không phải lấy mẫu bớt mã.

## 1–2. Tần suất và lợi suất vượt chuẩn T+20 theo nhãn (2018–2021)

| Nhãn | Tần suất | n | TB y (%) | Trung vị | KTC tháng | KTC cụm ngày |
|---|---|---|---|---|---|---|
| Thuận tăng | 33,2% | 6.390 | +0,37 | −1,56 | [−0,03; +0,83] | [+0,10; +0,67] |
| Thuận giảm | 8,3% | 1.607 | −0,93 | −1,65 | [−2,03; +0,00] | [−1,58; −0,36] |
| Mâu thuẫn | **12,4%** | 2.392 | −0,65 | −1,71 | [−1,37; −0,01]* | [−1,10; −0,25] |
| Chưa rõ | 46,1% | 8.876 | +0,08 | −0,99 | [−0,13; +0,28] | [−0,10; +0,26] |

**Chênh Thuận tăng − Thuận giảm: +1,31%, KTC tháng [+0,25; +2,53] (48 tháng).**

\* Ở một lần rút bootstrap khác trong cùng script (bảng mục 4), KTC tháng của Mâu thuẫn ra [−1,33; +0,02]. Nghĩa là nhãn này nằm sát ranh giới, không nên coi là có liên hệ chắc.

Khi xét riêng từng nhãn, KTC tháng của Thuận tăng và Thuận giảm đều chứa 0 hoặc chạm 0. Chênh chủ yếu đến từ phía Thuận giảm. Thị trường cơ sở không bán khống được, nên phía này ít giá trị sử dụng.

## 3. Độ ổn định của nhãn

- Tỷ lệ đổi nhãn giữa hai lần lấy mẫu liên tiếp (5 phiên): **20,2%** (18.575 cặp).
- Theo nhóm: CẤU TRÚC đổi 5,7%, GIAI ĐOẠN 9,4%, ĐỘNG LƯỢNG–KL 20,5%. Nhóm động lượng gây phần lớn số lần đổi nhãn.
- Thời gian giữ nhãn trung vị: **15 phiên**. Thuận tăng 20, Thuận giảm 10, Mâu thuẫn 5, Chưa rõ 20. Các chuỗi bị cắt ở hai đầu mẫu vẫn được tính.

## 4. Số nhóm đồng thuận và y

| Trạng thái | n | TB y (%) | KTC tháng |
|---|---|---|---|
| tăng 3 | 1.715 | +0,35 | [−0,55; +1,36] |
| tăng 2 | 4.675 | +0,38 | [−0,05; +0,84] |
| tăng 1 | 4.738 | +0,47 | [+0,11; +0,83] |
| 0 (cả ba trung tính) | 1.671 | −0,22 | [−0,98; +0,46] |
| giảm 1 | 2.467 | −0,47 | [−1,01; +0,02] |
| giảm 2 | 1.416 | −0,99 | [−2,00; −0,18] |
| giảm 3 | 191 | −0,53 | [−3,16; +1,48] |
| Mâu thuẫn | 2.392 | −0,65 | [−1,33; +0,02] |

Gộp theo hướng (y đổi dấu ở phía giảm): k=1 +0,47 [+0,13; +0,82] · k=2 +0,52 [+0,08; +0,99] · k=3 +0,36 [−0,46; +1,30] · k≥2 +0,48 [+0,05; +0,97].
**Thêm nhóm đồng thuận không làm y tăng dần.** 3/3 nhóm không hơn 1/3 nhóm. Phía tăng, "tăng 1" còn cao hơn "tăng 2" và "tăng 3", dù chênh nằm trong nhiễu.
So với T-047 (hợp lưu ≥ 2 engine +0,14%, KTC chứa 0): k≥2 ở đây là +0,48 với KTC tháng vừa trên 0. Số này gồm cả phía giảm đã đổi dấu. Chỉ xét phía tăng (tăng 2 + tăng 3, tức nhãn Thuận tăng) thì KTC vẫn chứa 0.

So với từng nhóm riêng (chênh tăng − giảm, KTC tháng):

| Nhóm | Chênh | KTC |
|---|---|---|
| CẤU TRÚC | +0,92 | [+0,22; +1,73] |
| GIAI ĐOẠN | +0,81 | [−0,42; +2,00] |
| ĐỘNG LƯỢNG–KL | +1,15 | [+0,44; +1,97] |

Chênh của nhãn tổng hợp (+1,31) chỉ hơn nhóm động lượng đứng riêng một chút, và các KTC chồng lấn nhiều.

Tương quan dấu giữa các nhóm: CẤU TRÚC–GIAI ĐOẠN 0,21 · CẤU TRÚC–ĐỘNG LƯỢNG 0,30 · GIAI ĐOẠN–ĐỘNG LƯỢNG 0,21.

## 5. Theo năm (TB y %, KTC tháng; mỗi năm 12 khối)

| Năm | Thuận tăng | Thuận giảm | Mâu thuẫn | Chưa rõ | Tăng − Giảm |
|---|---|---|---|---|---|
| 2018 | +1,01 [−1,64; +2,86] | −1,46 [−2,93; −0,14] | −0,64 | +0,09 | +2,48 [−1,27; +5,35] |
| 2019 | +1,08 [−0,31; +2,67] | −0,85 [−2,15; +0,46] | −0,28 | −0,15 | +1,93 [−0,59; +4,71] |
| 2020 | +0,32 [−0,24; +0,95] | +0,02 [−2,09; +1,20] | −1,37 | +0,25 | +0,29 [−1,39; +2,77] |
| 2021 | +0,12 [−0,31; +0,62] | −4,38 [−6,83; −1,91] (n=133) | −0,26 | +0,12 | +4,50 [+1,95; +7,09] |

Chênh Tăng − Giảm dương cả 4 năm, nhưng chỉ năm 2021 có KTC không chứa 0, và năm đó Thuận giảm chỉ có 133 quan sát. Riêng Thuận tăng thì cả 4 năm KTC đều chứa 0: **không thấy liên hệ** ở phía tăng. Tần suất Thuận tăng thay đổi theo pha thị trường: 18,6% năm 2018, 46,7% năm 2021.

## Kết luận mô tả

- Có chênh Thuận tăng − Thuận giảm khoảng +1,3% sau 20 phiên, KTC tháng không chứa 0. Dấu ổn định qua 4 năm nhưng từng năm riêng đều rộng.
- Phía tăng đứng riêng không thấy liên hệ.
- Gộp nhiều nhóm không mạnh hơn rõ rệt so với một nhóm đơn: có 3 nhóm đồng thuận không tốt hơn có 1.
- Khoảng 1/8 quan sát bị Mâu thuẫn. Nhãn đổi khoảng 1 lần mỗi 5 lần lấy mẫu, chủ yếu do nhóm động lượng.

## Hạn chế

- **Nhìn trước:** đã kiểm `analyze3` (0/615 lệch). Wyckoff được chạy trên chuỗi cắt tại t. `wyckoffProScreen` cắt cửa sổ 750 nến, nên kết quả phụ thuộc độ dài lịch sử có sẵn. Chuẩn cùng ngày dùng toàn bộ tập mã đủ điều kiện, giống R5.
- **Thiên lệch sống sót:** universe là danh sách mã hiện tại (12/2026), không gồm mã đã huỷ niêm yết. Mã thiếu nến trước 2021 bị loại (42 mã).
- **Nhóm không độc lập:** cả ba nhóm đều dựng từ giá (và khối lượng), tương quan dấu 0,2–0,3. "Đồng thuận" không phải ba bằng chứng độc lập.
- **Mẫu chồng nhau:** mẫu cách 5 phiên nhưng y đo 20 phiên. KTC cụm ngày vì vậy quá hẹp, nên dùng KTC tháng. Có thêm nhiều phép so sánh (4 nhãn × 4 năm × nhóm) mà chưa hiệu chỉnh đa kiểm định.
- **Thiếu dữ liệu:** không có khối ngoại / tick, nên nhóm "dòng tiền" được thay bằng luật EMA50 + KL20/KL60 đơn giản. Nhóm MÔ HÌNH (Pattern Scanner) không được đưa vào.
- y không trừ phí. Trung vị âm ở mọi nhãn vì phân bố lệch.
- Bộ phát triển 2018–2021 có pha tăng mạnh 2020–2021. Chưa chạm giai đoạn khoá từ 2025, chưa kiểm định ngoài mẫu.
