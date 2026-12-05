# CH-r1 — Đăng ký trước: Cốc tay cầm v2 (CAN SLIM)

Ngày đăng ký: 05/12/2026 (viết TRƯỚC khi triển khai engine `cup-handle-2.0.0` lên Gateway).
Phạm vi: bộ lọc CAN SLIM (`/api/market/strategies/camslim`), engine `screener-v2/S6+cup-v2`.

## 1. Vì sao

Bộ nhận dạng v1 (`detectCupHandle` trong `canSlimV2.js`) chỉ trả BREAKOUT / SETUP, không bắt buộc khối lượng phá vỡ,
không đo độ tròn chữ U, không kiểm độ dốc tay cầm. Sơ đồ O'Neil (4 ảnh tham chiếu của user) yêu cầu thêm: đà tăng trước,
đáy tròn, KL cạn ở đáy và tay cầm, tay cầm ở nửa trên, phá vỡ pivot với KL ≥ 1,5× trung bình.

## 2. Mốc v1 (chụp 05/12/2026 từ Gateway, engine `screener-v2/S6`)

Kỳ: 2024-12-17 → 2026-12-04, ngoài mẫu từ 2026-05-02. Nhãn hiện tại: EXPERIMENTAL ("Ngoài mẫu mới 10 lệnh (< 30)").

| Mẫu | n | Tỉ lệ thắng | TB ròng | Trung vị | PF | Kỳ vọng R |
|---|---|---|---|---|---|---|
| Toàn kỳ | 55 | 32,73% | +0,31% | −4,73% | 1,06 | 0,04 |
| Trong mẫu | 45 | 33,33% | +1,40% | — | 1,29 | 0,18 |
| Ngoài mẫu | 10 | 30,00% | −4,61% | — | 0,07 | −0,57 |

CI ngoài mẫu (TB ròng): [−7,58%; −1,52%]; t so với nền ngoài mẫu −1,64. Nền nắm giữ 10 phiên: toàn kỳ −0,74%, ngoài mẫu −1,95%.

## 3. Quy tắc v2 (khoá tại đăng ký này — không chỉnh sau khi thấy kết quả)

ĐIỀU KIỆN CỨNG (thiếu một → không phải cốc tay cầm):

1. Cốc 35–325 phiên; sâu 12–40% (từ môi trái tới đáy cốc, giá cao / thấp).
2. Đà tăng trước cốc ≥ 30% trong 130 phiên trước môi trái.
3. Không có đỉnh nào trong cốc cao hơn max(môi trái, môi phải); môi phải trong 85–105% môi trái.
4. Đáy chữ U: đáy cốc nằm ở 20–80% thời gian cốc và số phiên đóng cửa trong 25% dưới cùng của cốc ≥ max(6, 30% số phiên cốc)
   (chữ V thẳng = 25%, chữ U hình sin ≈ 46%).
5. Tay cầm 5–25 phiên, đỉnh tay cầm không vượt môi phải, sâu ≤ 15%, đáy tay cầm ở nửa trên của cốc.
6. Tay cầm không dốc lên: độ dốc hồi quy giá đóng cửa × số phiên ≤ +2% giá môi phải.
7. Đáy tay cầm ≥ MA200 (khi đủ 200 phiên).
8. BREAKOUT: phiên đầu tiên đóng cửa > pivot (= đỉnh tay cầm + 1 bước giá HOSE), ≤ pivot + 5%, phiên trước ≤ pivot, VÀ KL ≥ 1,5× TB50 (50 phiên trước).
   Vượt pivot thiếu KL = `WEAK_BREAKOUT` (chỉ hiển thị, không vào backtest / sổ).
9. Chọn môi trái: các đỉnh dao động (cao nhất trong ±3 phiên) cao hơn mọi đỉnh tới môi phải, thử từ cao nhất (tối đa 4 ứng viên),
   lấy ứng viên đầu tiên qua mọi điều kiện cứng.

TIÊU CHÍ MỀM — "độ chuẩn mẫu" (% tiêu chí đạt / tiêu chí đo được; CHỈ HIỂN THỊ, không lọc, không vào điểm CAN SLIM):

sâu 15–35% · KL đà tăng trước ≥ KL 50 phiên trước đó · KL đáy cốc < KL cạnh trái · KL cạnh phải > KL đáy · KL tay cầm < TB50 ·
cốc sâu ≤ 2,5× mức sụt VN-Index cùng kỳ · tay cầm ≤ 12% · môi phải ≥ 95% môi trái · đáy tròn mạnh (≥ 40% thời gian ở đáy) · đáy tay cầm ≥ MA50.

TRẠNG THÁI chỉ để hiển thị (không vào backtest, không vào sổ tín hiệu): `FORMING` (cốc đang hình thành, đã hồi ≥ 2/3 chiều sâu, chưa có tay cầm),
`POST_BREAKOUT` / `EXTENDED` / `TARGET` / `FAILED` (theo dõi 10 phiên sau phá vỡ).

Sổ tín hiệu (`SCR_CS_*`) và nhãn ngành chỉ ghi `BREAKOUT` / `SETUP`. Tín hiệu Elite `camslim_cup` GIỮ trạng thái v1 (`v1Status`) cho tới khi CH-r1 ĐẠT.

## 4. Kiểm định CH-r1 (chạy MỘT lần, trials = 1)

Cùng khung backtest của v1 (`backtestCs`: vào mở cửa T+1, T+2,5, phí 0,15% + trượt 0,1%/chiều + thuế 0,1%, cắt lỗ 8% / đáy tay cầm,
chốt 20%, thoát dưới MA50 sau 10 phiên, tối đa 90 phiên, cổng thanh khoản theo thời điểm), cùng universe, cùng mốc chia ngoài mẫu
do `evidenceFromTrades` tính.

ĐẠT khi đồng thời:

- (a) ngoài mẫu n ≥ 30 lệnh;
- (b) ngoài mẫu TB ròng > 0 và PF ≥ 1,2;
- (c) t so với nền ngoài mẫu ≥ 2;
- (d) TB ròng ngoài mẫu của v2 > của v1 trên cùng cửa sổ dữ liệu.

KHÔNG ĐẠT hoặc chưa đủ mẫu → v2 giữ nhãn EXPERIMENTAL / MÔ TẢ: vẫn hiển thị và vẽ, KHÔNG nói có lợi thế, Elite giữ v1.
Phân tích phụ (chỉ mô tả, không dùng để đổi quy tắc): lợi nhuận theo tam phân vị "độ chuẩn mẫu".

## 5. Rủi ro đã biết

- Bắt buộc KL phá vỡ làm số lệnh giảm → khả năng cao CH-r1 "chưa đủ mẫu" trong 2026.
- MA200 đòi ≥ 200 phiên; mã mới niêm yết bỏ qua điều kiện 7.
- Dữ liệu SSI giá điều chỉnh; KL không điều chỉnh theo chia tách (ảnh hưởng tiêu chí mềm về KL quanh ngày chia tách).

## 6. Đếm mẫu trước triển khai (05/12/2026 — CHỈ số lượng, KHÔNG xem lợi nhuận)

273 mã universe, nến điều chỉnh SSI 06/2023 → 04/12/2026, phiên t ≥ 259:

- Phiên phá vỡ trong lịch sử: v1 95 · v2 6 (4 trùng v1) · v2 vượt pivot thiếu KL 2.
- Hôm nay: v1 1 BREAKOUT · v2 3 FORMING (BFC, CST, HNM), 0 SETUP / BREAKOUT.
- Điều kiện loại nhiều nhất (trên 95 phá vỡ v1): đáy chữ U 83 (39 chỉ vì U), tay cầm dốc lên 18, KL < 1,5× 13, đà tăng < 30% 11, dưới MA200 3.
- Độ tròn thực tế của cốc v1: trung vị 8% phiên đóng cửa ở 1/4 dưới (chữ V thẳng = 25%, chữ U = 46%); 31/95 đáy cốc rơi vào 04/2025
  (sập rồi hồi nhanh) → phần lớn là đáy nhọn, đúng loại O'Neil loại.

Hệ quả: CH-r1 gần như chắc chắn "chưa đủ mẫu" (ngoài mẫu n < 30) → v2 giữ EXPERIMENTAL / MÔ TẢ. Quy tắc KHÔNG đổi sau khi đếm;
nếu muốn nới (VD đo độ tròn bằng thời gian dưới giữa nền), phải là bản đăng ký mới (CH-r2) với lý do ghi trước.
