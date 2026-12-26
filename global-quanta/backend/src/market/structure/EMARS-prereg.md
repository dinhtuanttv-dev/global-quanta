# EMA-RS: thêm RS / động lượng / ADX vào điểm mua EMA-Z — TIÊU CHÍ ĐẶT TRƯỚC (khoá 2026-12-26, T-245)

Người dùng giao 26/12, **sau khi đã biết EMA-Z không đạt** (cả 8 ô; kết quả bộ lọc theo hai nửa đã được xem). Vì vậy 2018–2020
**không còn là mẫu sạch**: đạt cũng chỉ là ứng viên để ghi sổ tiến cứu. Góp ý: 2 tác tử + GPT, không xem số. Không chạy 2021–2026.

## Sự kiện
Điểm mua A (hồi) và B (tích lũy) của EMA21, EMA50, EMA80–100, MA200 đúng như EMAZ-prereg.md (cùng mã, cùng đối chứng, cùng `d`).
Gộp trùng: mỗi mã giữ tín hiệu đầu tiên, bỏ mọi tín hiệu trong 20 phiên lịch sau nó. **Chọn:** tín hiệu 2014–2017 có kết quả biết
trước 2018. **Chấm:** tín hiệu 2018–2020.

## 15 điều kiện (tại đóng cửa ngày tín hiệu t; phiên của mã; I = VN-Index; Q = C/I)
| Mã | Nhóm trùng | Đạt khi |
|---|---|---|
| khangGiam | A | (C_t/C_P − 1) − (I_t/I_P − 1) > 0, P = phiên có H cao nhất trong 60 phiên |
| rsDinh | A | Q_t ≥ 0,97 × max Q 120 phiên |
| rs20 | A | (C_t/C_{t−20}) − (I_t/I_{t−20}) > 0 |
| hang60 | A | hạng C_t/C_{t−60} trong rổ ngày t ≥ 0,70 |
| rsTangToc | A | RS20(t) − RS20(t−20) ≥ 0,05 |
| adxManh | B | ADX14 (Wilder) ≥ 25 và +DI > −DI |
| adxNguoi | B | ADX tại P ≥ 25, ADX_t < ADX_P, +DI > −DI |
| diHoi | B | D = +DI − −DI > 0 và D_t − D_{t−5} ≥ 5 |
| adxLen | B | ADX_t > ADX_{t−5} |
| coBien | C | TB TR/C của 5 phiên t−4…t ≤ 0,75 × TB 20 phiên liền trước đó |
| canCung | C | TB V t−5…t−1 ≤ 0,8 × TB V t−25…t−6 (V = GTGD / giá điều chỉnh) |
| xacNhan | D | V_t ≥ 1,3 × TB V 20 phiên trước, C > O, (C−L)/(H−L) ≥ 0,6 |
| ganDinh | E | C_t ≥ 0,85 × max H 250 phiên |
| chamDau | F | 60 phiên trước t0 không có đợt nào khác của cùng đường bắt đầu |
| doRong | G | ≥ 50% mã trong rổ ngày t có C > EMA50 |
Thiếu lịch sử: tính là không đạt.

## Chọn điều kiện (chỉ trên phần chọn)
Δ = TB d(đạt) − TB d(không đạt). Giữ khi: Δ ≥ +0,3 điểm %; Δ > 0 ở ≥ 3/4 năm; tỷ lệ đạt 15–85%. Mỗi nhóm trùng giữ Δ lớn nhất; tối
đa 5 điều kiện. **Điểm = số điều kiện được chọn mà sự kiện thoả.** K = điểm nhỏ nhất sao cho nhóm điểm ≥ K không quá 30% phần chọn.
Không điều kiện nào qua: kết luận "không có", không nới.

## Cổng đạt (chấm một lần trên 2018–2020; phải đủ tất cả)
Nhóm điểm ≥ K: ≥ 200 sự kiện; d TB ≥ +1,0 điểm % và cận dưới KTC 95% > 0; hơn nhóm còn lại ≥ 1,0 điểm % d và ≥ 4 điểm % xác suất có
lãi 20 phiên; d > 0 ở ≥ 2/3 năm; lợi suất ròng 20 phiên TB > 0. Bootstrap như EMA-Z (khối 40 phiên, 5.000 lần, seed 20261226).

## Mô tả (không phán quyết)
- **Bảng tích điểm ý tưởng** (0–6 điểm mỗi điều kiện): Δd > 0 (chọn); Δd > 0 (chấm); Δ xác suất lãi > 0 (chọn); (chấm); Δ lãi ròng > 0
  ở cả hai phần; Δd > 0 ở ≥ 5/7 năm. Bảng này dùng cả hai phần nên **không dùng để chọn lại luật**.
- **Điểm chung nhóm thắng:** tỷ lệ đạt từng điều kiện ở nhóm lãi và nhóm lỗ (20 phiên), và nhóm đạt +10% trước với nhóm dính −7% trước.
- **Vùng hay yếu tố chung:** với nhóm điểm ≥ K, so lợi suất với mọi mã trong rổ cùng ngày cũng thoả ≥ K điều kiện đó (trừ chamDau;
  nếu chamDau được chọn thì ngưỡng cho mã đối chiếu hạ 1).

## Phụ lục: kết quả
**KHÔNG ĐẠT.** Chạy một lần 26/12/2026. Bảng: `docs/ema-rs/01_KET_QUA.md`.
