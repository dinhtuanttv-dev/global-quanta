# T-141 · Rà soát chart tab con "Phân tích kỹ thuật" (22/12/2026)

Người làm: Claude (GPT hết hạn mức đến 9:15 22/12, lệnh bị từ chối). Chỉ đọc, chưa sửa mã chart. Số đo lấy từ production (MBB, D, 1920×1080, Playwright, chỉ GET).

## 1. Hiện trạng đã đo (đính chính so với nhận định ban đầu)
- Đã có: 17 chỉ báo có tham số (`indicatorSettings.ts`), hộp Chỉ báo kiểu TradingView (tìm, nhóm, yêu thích, công tắc), chú giải OHLC + tiêu đề pane có ⚙ ✕, lưu theo tài khoản.
- Hiệu năng KHÔNG phải nguyên nhân: bật/tắt 8 chỉ báo, 0 longtask >50 ms, 100–210 ms tới 2 khung hình, 0 lỗi trang.
- Hộp Chỉ báo hiện đúng, nhưng cột phải trống "Chọn một chỉ báo…" và tham số nằm ở dòng khác (icon ⚙ nhỏ).

## 2. Vì sao chart "kém chuyên nghiệp" (nguyên nhân gốc)
1. **Không có mô hình kiểu dáng (style).** Tham số có, nhưng màu, độ dày, kiểu nét, hiện/ẩn từng đường, mức 70/30, nền dải đều viết cứng trong mã vẽ. Không có hộp thoại "Cài đặt chỉ báo" có tab Đầu vào / Kiểu dáng / Hiển thị như TradingView. Đây là thiếu sót người dùng nêu.
2. **Không cho thêm nhiều bản của một chỉ báo** (EMA 20 và EMA 50 riêng, hai RSI): khoá lớp là cố định.
3. **Cài đặt chỉ báo bị tách khỏi chart:** chỉ chỉnh được qua hộp/menu ⚙; không nhấp đúp vào đường để mở; chú giải chỉ báo trên giá (EMA/BB) không có ⚙ ✕ như pane.
4. **Pane phụ nhỏ, không quản lý được:** mỗi pane ~105 px khi bật 3 chỉ báo; không kéo đổi cao, không phóng to/thu nhỏ, không đổi thứ tự. Pane cuối sát trục thời gian; chữ tiêu đề 11 px; giá trị tại con trỏ của Stoch hiện 0,0.
5. **Thanh công cụ dày:** 7+ nút (Chỉ báo, Lớp & pane, Confluence, Cấu trúc MTF, Đối tượng, Tuỳ chỉnh, Cảnh báo) cạnh nhau, nhãn cắt ("Đối mã… (Ent").
6. **Bảng phải ~420 px, dài** (Tổng quan, Đối tượng, Smart Note) lấn diện tích chart.
7. **Lỗi giao diện Fib:** `fibGroup` trong `TVChartPanel.tsx` (~dòng 1580) thiếu `side="right"` trong thanh vẽ dọc. Đã tái hiện: panel mở tại x=42, trùng thanh dọc (x 38–78), nút ở y=377 còn panel y=415, che chart. Nhóm hình khác (~dòng 2040) đã có `side="right"`.
8. **Tệp `TVChartPanel.tsx` ~2500 dòng** trộn thanh công cụ, chỉ báo, pane, popover: khó thêm tính năng đúng chỗ (nợ kiến trúc, chưa đo ảnh hưởng).

## 3. Thiếu chỉ báo cơ bản?
Đủ: MA/EMA/SMA/WMA, Bollinger, Ichimoku, SuperTrend, PSAR, ADX, RSI, MACD, Stoch, StochRSI, CCI, Williams %R, ATR, MFI, Volume MA, AVWAP, Volume Profile, OBV (có công tắc). Còn thiếu so với bộ cơ bản TradingView: Keltner, Donchian, VWAP phiên, ROC/Momentum, TRIX, Aroon, Chaikin/A-D, Pivot Points, Linear Regression Channel, Williams Fractals. Ưu tiên thấp so với mục 2.

## 4. Kế hoạch đề xuất (mỗi PR sau cờ, cờ tắt = y như main)
- **C0** Sửa Fib `side="right"` + chữ pane/chú giải ≥12 px (không cờ, lỗi rõ). Test: panel không đè thanh dọc.
- **C1** Mô hình style: `IndicatorStyle {color, width, dash, visible}` theo từng đường, lưu theo tài khoản cùng nhóm `indicatorSettings`, mặc định = màu hiện tại (không đổi hình khi chưa chỉnh). Hộp "Cài đặt" 3 tab Đầu vào / Kiểu dáng / Hiển thị. Cờ `FEATURE_TA_INDICATOR_STYLE`.
- **C2** Nhấp đúp đường hoặc chú giải mở hộp; chú giải chỉ báo trên giá có ⚙ 👁 ✕; chú giải gọn ẩn/hiện.
- **C3** Quản lý pane: kéo đổi cao, phóng to/thu nhỏ, lên/xuống, chiều cao tối thiểu, cuộn khi >3 pane.
- **C4** Đa bản chỉ báo (khoá `ema#2`), tối đa 6/biểu đồ.
- **C5** Gọn thanh công cụ (gộp Confluence/MTF/Đối tượng vào 1 menu "Lớp"), bảng phải thu gọn được.
- **C6** Chỉ báo bổ sung (mục 3), mỗi cái có test đối chiếu số.
- Tách `TVChartPanel.tsx` làm dần ở C2–C5, không PR riêng.
Hàng rào: chỉ chạm `components/MainTabs/TaVnIndex/chart` và `workspace`; kiểm trước/sau bằng E2E cùng kịch bản đã dùng ở đây; lint:ui không nâng trần; hình ảnh mặc định không đổi.

## 5. Chưa làm / chưa đo
- GPT chưa phân tích (hết hạn mức). Có thể chạy lại sau 9:15 để lấy ý kiến thứ hai.
- Chưa so các ref sao lưu `feat/ta-t1..t5` với main.
- Chưa đo mức dùng bộ nhớ chart khi >8 pane.
- Ảnh bằng chứng: `C:\Users\HP\AppData\Local\Temp\chart141\` (01–06).
