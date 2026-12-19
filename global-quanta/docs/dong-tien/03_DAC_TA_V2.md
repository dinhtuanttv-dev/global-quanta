# Trung tâm Dòng tiền v2 — đặc tả (T-058, 19/12/2026)

Từ 3 điểm yếu của T-057: (1) không có lớp diễn giải hành vi; (2) bỏ phí dữ liệu "ai / mục đích" (MBB: zLarge −4, HMM phân phối nhưng ngăn ghi "trung tính"); (3) không có chiều thời gian và không có hình.

## Hàng rào
- Cờ mới `FEATURE_TA_FLOW_STATE` (`taFlowState`, mặc định **tắt**). Chỉ có tác dụng khi `taFlowCenter` cũng bật.
  - Tắt: Gateway trả `/research/:symbol` y như main, ngăn Dòng tiền y như #629.
- **Không thêm truy vấn kho:** `/research/:symbol` vốn đã đọc 30 dòng `market_flow_daily`; v2 chỉ trả thêm tối đa 20 dòng đó (`flowSeries`), có khoá đệm riêng.
- **Không tự gọi IFE** (`/scanner/:sym/intent` nạp các phiên phút huấn luyện → nặng). IFE vẫn chỉ chạy khi bấm.
- **Luật FS-v1 cố định trước khi xem kết quả,** không chỉnh bằng dữ liệu 2025+. Nhãn "Mô tả, chưa kiểm định". Luật không đổi màu thành tín hiệu mua / bán.

## 1. Trạng thái dòng tiền theo luật (FS-v1)
**Đầu vào:** mỗi phiên lấy từ `market_flow_daily.features` (đã chốt):
- E = `zEffort`: z của delta chủ động / KL TB20;
- R = `zResult`: z của lợi suất phiên;
- L = `zLarge`: z của delta lệnh lớn / KL TB20;
- V = `logRvol` = ln(KL / TB20).

Tất cả là z trượt theo lịch sử chính mã đó.

**Thứ tự xét luật** (luật đầu tiên khớp là kết quả):

| # | Trạng thái | Điều kiện | Nghiêng | Đọc |
|---|---|---|---|---|
| 1 | Kéo | R ≥ 1 và (E ≥ 1 hoặc L ≥ 1) | + | giá tăng mạnh nhờ mua chủ động / lệnh lớn mua |
| 2 | Đè | R ≤ −1 và (E ≤ −1 hoặc L ≤ −1) | − | giá giảm mạnh do bán chủ động / lệnh lớn bán |
| 3 | Hấp thụ bán | (E ≤ −1 và R ≥ −0,25) hoặc (L ≥ 1 và R ≤ −0,5) | + | bán chủ động mạnh nhưng giá không giảm tương xứng / lệnh lớn đỡ khi giá giảm |
| 4 | Chặn mua | (E ≥ 1 và R ≤ 0,25) hoặc (L ≤ −1 và R ≥ 0,5) | − | mua chủ động mạnh nhưng giá không tăng / lệnh lớn bán vào nhịp tăng |
| 5 | Gom âm thầm | L ≥ 1 và \|R\| < 1 | + | lệnh lớn mua ròng, giá chưa chạy |
| 6 | Xả âm thầm | L ≤ −1 và \|R\| < 1 | − | lệnh lớn bán ròng, giá chưa rơi |
| 7 | Cạn KL | V ≤ ln 0,7 và \|E\| < 1 và \|L\| < 1 | 0 | KL thấp, không bên nào chủ động |
| 8 | Lẫn lộn | còn lại | 0 | — |

**Bối cảnh** (ghi kèm, không đổi trạng thái):
- vị trí so với vùng giá trị và OB chứa giá;
- khối ngoại 5 phiên cùng chiều / ngược chiều;
- HMM (`netIntent` ≥ 0,5 → tích luỹ; ≤ −0,5 → phân phối), luôn kèm câu "IFE_INTENT không có lợi thế trong sổ".

**Độ bền:** số phiên liên tiếp (tính tới phiên mới nhất) có cùng dấu nghiêng ≠ 0, và ngày đổi chiều gần nhất.

## 2. "Ai" trong Tổng hợp
- Dòng mới **"Lệnh lớn hôm nay (zLarge)":** ▲ khi L ≥ 1, ▼ khi L ≤ −1, ngược lại trung tính. Đây là dòng mô tả hành vi.
- Dòng Stealth 20 đổi tên thành "Stealth 20 (sổ)", nhãn **Mô tả** (MF-r1 KHÔNG ĐẠT).
- **Lũy kế 20 phiên:** delta lệnh lớn và lệnh nhỏ tính theo % KL khớp liên tục; ghi rõ khi hai bên ngược dấu.
- **Tín hiệu đang bật** của mã trong phiên mới nhất (sổ `recentSignals`), ví dụ Hợp lưu bán.

## 3. Dải nhịp 20 phiên (SVG, không thư viện mới)
Các hàng dùng chung trục ngày:
1. trạng thái FS-v1 (ô theo nghiêng);
2. lợi suất phiên;
3. delta chủ động % KL;
4. lệnh lớn vs nhỏ % KL;
5. khối ngoại ròng (`netSeries20`, ghép theo ngày).

Có chú giải kỳ cho từng hàng. Thiếu dữ liệu thì ô để trống, không vẽ 0.

## 4. Sửa kèm (từ T-057 B)
- **Biến động giá phiên và vị trí đóng cửa trong nến** (CLV từ nến chart) vào thanh KPI.
- **Ghi cửa sổ cạnh POC** ("POC 60 nến D"), để không nhầm với POC research 20 phiên.
- **Độ phủ tick:** hiện tỷ số thật; nếu > 105% thì ghi "tick vượt KL nến — kiểm dữ liệu".
- **Bảng bằng chứng:** Stealth 20 → Mô tả (MF-r1); IFE_INTENT không lợi thế (n 12.585, T+10 50,2% vs 49,5%).

## 5. Kiểm
- Test luật trên ca MBB (E −3,22, R −1,73, L −4 → Đè), test từng biên, test độ bền.
- Test cờ tắt = #629 (không có `flowSeries`, không có thẻ trạng thái).
- Backtest ngược FS-v1 (mô tả, không chỉnh): trên `market_flow_daily` của kho (≈ 10/2025 → 18/12/2026), đo lợi suất vượt trội T+1 / T+5 / T+10 theo trạng thái. Kết quả chỉ là mô tả, không có cổng ĐẠT, không đổi luật.
