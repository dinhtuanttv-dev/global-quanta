# CH-r2 — Đăng ký trước: Cốc tay cầm bậc "Mở rộng" (CAN SLIM)

Ngày đăng ký: 05/12/2026. Viết TRƯỚC khi xem bất kỳ lợi nhuận nào của bậc Mở rộng và trước khi triển khai engine `cup-handle-2.1.0`.
CH-r1 (`00_PREREG_CH-r1.md`) KHÔNG sửa: bậc "Chuẩn O'Neil" giữ nguyên quy tắc, sổ tín hiệu và bằng chứng của CH-r1.

## 1. Vì sao (quyết định của user 05/12/2026)

"Quy tắc đáy chữ U: giữ đúng sơ đồ O'Neil như hiện tại và mở rộng ra hay nới ra (đảm bảo vẫn hiệu quả và chất lượng)."

CH-r1 chạy một lần trên Gateway: EXPERIMENTAL "Ngoài mẫu mới 1 lệnh (< 30)" (toàn kỳ n = 7). Nguyên nhân chính là quy tắc chữ U:
nó loại 83/95 phá vỡ v1, và trung vị cốc thực tế chỉ có 8% phiên đóng cửa ở 1/4 dưới. Ước lượng này nhạy với nhiễu đóng cửa
và với cốc lệch (sụt nhanh, đáy dài). Như CH-r1 mục 6 đã ghi trước, hướng nới là đo độ tròn bằng thời gian dưới giữa nền.

## 2. Quy tắc (khoá tại đăng ký này)

Hai bậc, kiểm theo thứ tự: bậc Chuẩn O'Neil thử trên mọi ứng viên môi trái trước. Bậc Mở rộng CHỈ được xét khi không có cốc chuẩn.

**Bậc "Chuẩn O'Neil"**: đúng điều kiện cứng 1–9 của CH-r1, không đổi gì.

**Bậc "Mở rộng"**: điều kiện cứng 1–3 và 5–9 giữ y như CH-r1 (đà tăng ≥ 30%, sâu 12–40%, môi phải 85–105%, tay cầm 5–25 phiên ≤ 15% ở nửa trên
không dốc lên, trên MA200, phá vỡ KL ≥ 1,5× TB50). Chỉ điều kiện 4 (đáy chữ U) được thay bằng:

- 4'a. Số phiên đóng cửa ≤ giữa nền (đáy cốc + 50% chiều cao) ≥ 55% số phiên cốc (chữ V thẳng = 50%, chữ U hình sin ≈ 67%).
  Bản nháp đầu đặt 50%. Trước khi chạy bất kỳ lợi nhuận nào, test hình học cho thấy chữ V thẳng hoàn hảo lọt bậc Mở rộng
  (ngưỡng trùng đúng chữ V), nên nâng lên 55% để chữ V thẳng bị loại. Đây là chỉnh theo hình học, không theo kết quả.
- 4'b. Số phiên đóng cửa ở 1/3 dưới của cốc ≥ max(4, 15% số phiên cốc), để đáy có chỗ dừng chứ không phải mũi nhọn một phiên.
- 4'c. Đáy cốc nằm trong 15–85% thời gian cốc (chuẩn: 20–80%).
- 4'd. Bù chất lượng: độ chuẩn mẫu (checklist 10 tiêu chí mềm của CH-r1, % đạt / đo được) ≥ 50%. Đây là điều kiện CỨNG chỉ cho bậc Mở rộng.

Cốc đang hình thành (`FORMING`) dùng cùng hai bậc. Riêng điều kiện "đáy cách hiện tại ≥ 10 phiên" giữ như CH-r1.

Hiển thị: nhãn bậc ("Chuẩn O'Neil" / "Mở rộng") ở bảng Bộ lọc, phân tích chuyên sâu, Smart Note và ghi chú trên chart.

KHÔNG thay đổi:

- Sổ tín hiệu `SCR_CS_*`, nhãn ngành và chỉ mục AI Chart Vision chỉ nhận BREAKOUT / SETUP của bậc Chuẩn O'Neil.
- Tín hiệu Elite `camslim_cup` vẫn đọc `v1Signals`.
- Bằng chứng `evidence` của CAN SLIM vẫn là CH-r1 (chỉ bậc Chuẩn). Bằng chứng bậc Mở rộng nằm riêng ở `evidenceExtended`.

## 3. Kiểm định CH-r2 (chạy MỘT lần, trials = 1)

Mẫu: CHỈ các lệnh từ cốc bậc Mở rộng, tức cốc không đạt đáy chữ U chuẩn. Không gộp lệnh bậc Chuẩn.
Khung backtest y như CH-r1 (`backtestCs`: vào mở cửa T+1, T+2,5, phí / trượt / thuế, cắt lỗ 8% / đáy tay cầm, chốt 20%, MA50, tối đa 90 phiên,
cổng thanh khoản theo thời điểm, cùng universe, cùng mốc chia ngoài mẫu).

ĐẠT khi đồng thời:

- (a) ngoài mẫu n ≥ 30 lệnh;
- (b) ngoài mẫu TB ròng > 0 và PF ≥ 1,2;
- (c) t so với nền ngoài mẫu ≥ 2;
- (d) TB ròng ngoài mẫu > của v1 trên cùng cửa sổ (mốc v1 ở CH-r1 mục 2);
- (e) toàn kỳ PF ≥ 1,0. Nới quy tắc không được biến cả tập thành thua lỗ.

ĐẠT → user quyết có cho bậc Mở rộng vào sổ tín hiệu hay không (KHÔNG tự động). KHÔNG ĐẠT hoặc chưa đủ mẫu → bậc Mở rộng giữ MÔ TẢ /
EXPERIMENTAL: vẫn hiển thị và vẽ có nhãn bậc, không nói có lợi thế. Ngưỡng 4'a–4'd không chỉnh lại sau khi thấy kết quả;
muốn đổi thì phải là bản đăng ký mới.

## 4. Đếm mẫu trước triển khai (05/12/2026, CHỈ số lượng, KHÔNG xem lợi nhuận)

Cùng dữ liệu với CH-r1 mục 6 (273 mã, nến điều chỉnh SSI 06/2023 → 04/12/2026, phiên t ≥ 259):

- Phiên phá vỡ trong lịch sử (ngưỡng 55%): bậc Chuẩn 6 · bậc Mở rộng 21, trong đó 14 trùng phá vỡ v1 (v1 có 95). Bậc Mở rộng vượt pivot thiếu KL: 2.
  (Với ngưỡng nháp 50%: bậc Mở rộng 24.)
- Năm phá vỡ bậc Mở rộng: 2024: 5 · 2025: 7 · 2026: 9.
- Đáy cốc bậc Mở rộng rơi vào 04/2025 chỉ 3/21 (v1: 31/95), nên các điều kiện 4'a–4'd vẫn loại phần lớn đáy nhọn sau cú sập.
- Độ chuẩn mẫu của 21 phá vỡ bậc Mở rộng: 50–90%.
- Hôm nay: bậc Chuẩn 3 FORMING · bậc Mở rộng 1 FORMING + 1 SETUP.

Hệ quả: với mốc chia ngoài mẫu hiện tại, ngoài mẫu bậc Mở rộng nhiều khả năng vẫn < 30 lệnh, tức CH-r2 sẽ "chưa đủ mẫu".
Đây là nhận định trước khi chạy, ghi để không đổi tiêu chí sau.

## 5. Rủi ro đã biết

- Ngưỡng 55% dưới giữa nền chỉ cao hơn chữ V thẳng 5 điểm %. Phần còn lại của việc phân biệt U / V dựa vào 4'b (chỗ dừng ở đáy) và 4'd (độ chuẩn mẫu).
- Độ chuẩn mẫu có các tiêu chí KL, mà KL không điều chỉnh theo chia tách, nên 4'd có thể lệch quanh ngày chia tách.
- Bằng chứng bậc Mở rộng tính thêm một lượt backtest trên Gateway mỗi lần làm mới bộ lọc CAN SLIM (thêm CPU, không thêm RAM đáng kể).
