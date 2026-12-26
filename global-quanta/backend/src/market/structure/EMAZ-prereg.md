# EMA-Z: vùng EMA21, EMA50, EMA80/100, MA200 — TIÊU CHÍ ĐẶT TRƯỚC (khoá 2026-12-26, T-244)

Người dùng giao 26/12. Góp ý trước khi khoá: 3 tác tử + GPT, không ai xem lợi suất. **DEV 2013–2020 đã được dùng nhiều lần**
(MA-r2 đã thử "chạm đường": không đạt), nên đạt cũng chỉ là **ứng viên**, chưa phải đã kiểm định. Không chạy 2021–2026.

## Dữ liệu
Như MA-r3 (cùng tệp, cùng sha), cắt sau 2020-12-31. Phiên của mã = có khớp. Cần ≥ 252 phiên của mã trước ngày chạm; trung vị GTGD 60
phiên lịch tại phiên trước ngày chạm ≥ 5 tỷ. Gồm mã đã huỷ niêm yết. Khối lượng quy đổi V = GTGD khớp / giá đóng điều chỉnh.

## Đợt kéo ngược (mỗi mã × nhóm)
Đường: G1 EMA21; G2 EMA50; G3 vùng EMA80–EMA100 (cạnh trên U = max, cạnh dưới B = min); G4 SMA200. Đường đơn: U = B.
- **Ngày chạm t0:** L[t0] ≤ U[t0−1] × 1,005; 20 phiên trước có ≥ 16 phiên C > U; C[t0−1] > U[t0−1] × 1,005; đỉnh cao nhất 20 phiên
  trước ≥ U[t0−1] + 1,5 × a, với a = ATR14 tại t0−1.
- **Gãy:** L[j] / B[j−1] − 1 < −5% (ưu tiên hơn mọi điều kiện cùng phiên). Đợt kết thúc.
- **Hồi (lấy lại) r:** phiên đầu C[r] > U[r] trong [t0, t0+K−1]; K = 5 (G1), 10 (G2, G3), 15 (G4). Không có: hết hạn.
- **Tích lũy:** cửa sổ 5 phiên w…w+4 đầu tiên, w trong [r, r+10], mọi C ≥ U × 0,995 và (đỉnh − đáy) ≤ 2,5 × a.
- Đợt mới chỉ mở khi cả 20 phiên trước nằm sau phiên kết thúc đợt cũ. Các nhóm độc lập (một mã có thể thuộc nhiều nhóm).

**Hai điểm mua (mở cửa phiên lịch kế):** A "hồi" = sau phiên r; B "tích lũy" = sau phiên w+4. Thêm **X "gãy"** (mô tả).

## Giao dịch và đo
Không mua được khi không khớp hoặc kịch trần (đếm riêng). Phí 0,3% mỗi chiều. Bán ở mở cửa phiên lịch mua+h (h = 10, 20, 60), kịch
sàn / không khớp thì phiên bán được kế tiếp; hết dữ liệu thì giá đóng cuối. Chỉ nhận tín hiệu từ 2014 có mua+60 ≤ 31/12/2020.
"+10% trước −7%": trong 40 phiên lịch, chỉ tính từ phiên thứ 3 sau mua (hàng về), mở cửa dưới −7% hoặc đáy chạm −7% tính thua trước.
MFE/MAE 20 phiên: mô tả.

## Đối chứng
Cùng ngày tín hiệu: mã trong rổ (≥ 5 tỷ, ≥ 252 phiên), **không có đợt cùng nhóm bắt đầu trong 10 phiên lịch gần nhất hoặc đang mở**
(chỉ dùng quá khứ); gần nhất theo hạng phần trăm của lợi suất 120 phiên, ATR/giá, GTGD60, mỗi biến lệch ≤ 0,25; lấy 5, cần ≥ 3.
Cùng quy tắc mua bán. **d = lợi suất ròng 20 phiên của sự kiện − TB đối chứng.**
**Đường giả** (cùng máy): EMA28, EMA65, EMA130, SMA160 đối ứng G1–G4.

Làm rõ trước khi chạy (không đổi định nghĩa): "gần nhất" = tổng trị tuyệt đối ba độ lệch, hoà thì mã theo ABC; mã sự kiện đã ra khỏi
rổ ngày tín hiệu thì hạng = tỷ lệ mã trong rổ thấp hơn; phễu đếm theo ngày chạm, sự kiện nhận theo ngày tín hiệu; UPCoM thiếu cột
trần/sàn thì không chặn (như MA-r3).

## Sai số
Gộp theo ngày tín hiệu, stationary bootstrap khối trung bình 40 phiên lịch, 5.000 lần, seed 20261226; ước lượng tổng/số sự kiện.

## Cổng (8 phép thử = 4 nhóm × A, B; Holm một phía 5%)
Một ô là **ỨNG VIÊN** khi đủ cả: d ≥ +1,0 điểm %; p Holm < 0,05; lợi suất ròng 20 phiên TB > 0; xác suất có lãi hơn đối chứng ≥ 3 điểm %;
≥ 300 sự kiện; d > 0 ở cả 2014–2017 và 2018–2020; d hơn d của đường giả ≥ 0,5 điểm %. Thiếu một: **KHÔNG ĐẠT**.

## Bộ lọc (khối lượng, pinbar, bối cảnh)
V0 = trung vị V của 50 phiên t0−55…t0−6.
- `can`: TB V[r−5…r−1] < 0,8 V0. `bung`: V[r] ≥ 1,5 V0. `canNen` (chỉ B): TB V[w…w+4] < 0,8 V0.
- `pin`: có phiên j trong [t0, r] với biên ≥ 0,8a; râu dưới ≥ 2×thân và ≥ 60% biên; râu trên ≤ 20% biên; C ≥ U; L ≤ U[j−1]×1,005.
- `vni`: VN-Index > SMA50 ngày tín hiệu. `manh`: hạng lợi suất 120 phiên ≥ 0,7. `doc`: U[t0−1] > U[t0−21]. `nong`: độ sâu đến r ≥ −1%.
- `canBung` = can và bung. `pinBung` = pin và bung.

**Chọn:** trên 2014–2017, gộp A và B của 4 nhóm; nâng = TB d(có lọc) − TB d(mọi sự kiện). Đủ điều kiện: giữ ≥ 20% và ≥ 200 sự kiện,
nâng > 0. Lấy tối đa 2 bộ lọc nâng cao nhất. **Kiểm** trên 2018–2020, một lần: đạt khi nâng ≥ +1,0 điểm % và p Holm < 0,05.
Mọi ô khác là **mô tả, chưa kiểm định**.

## Phụ lục: kết quả
**Cả 8 ô KHÔNG ĐẠT; 2 bộ lọc được chọn đều không đạt khi kiểm.** Chạy một lần 26/12/2026, mã ở commit 71555944. Bảng: `docs/ema-z/01_KET_QUA.md`.
