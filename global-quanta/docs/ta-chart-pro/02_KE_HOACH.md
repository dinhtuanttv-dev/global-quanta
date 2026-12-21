# Chart Pro — kế hoạch chuẩn hoá theo TradingView (T-142, chốt 22/12/2026)

## Quyết định
- Phương án: **tự làm trên lightweight-charts v5**. Không dùng thư viện Advanced Charts của TradingView, vì như thế phải viết lại các lớp riêng.
- **Các lớp riêng giữ nguyên, không thay đổi:** Elliott v4, Wyckoff, Smart Note, Price Action, vùng giá và lớp phủ canvas (OverlayPrimitive / buildScene).
  Hàng rào: `node scripts/guard/chart-pro-protected.mjs` phải báo "0 tệp" trước khi mở PR; danh sách tệp cấm nằm trong script.
- Mỗi pha là một PR, tính năng mới nằm sau cờ (cờ tắt thì y như main). Màu và nét mặc định giữ đúng như hiện nay.

## Đã có sẵn (không làm lại)
Kéo đổi cao pane và nhớ tỷ lệ (SC2), 7 kiểu chart, 4 chế độ thang giá, menu chuột phải, phím tắt di chuyển và zoom,
hộp Chỉ báo (tìm, nhóm, yêu thích), 17 chỉ báo có tham số, chú giải OHLC, tiêu đề pane có ⚙ ✕.

## Các pha
| Pha | Nội dung | Cờ |
|---|---|---|
| C0 | Popover Fibonacci mở sang phải; chữ chú giải / tiêu đề pane 12 px; chữ hộp tham số 12 px | không (sửa lỗi) |
| C1 | Kiểu dáng từng đường (màu, độ dày, nét, hiện/ẩn) + tab Kiểu dáng trong hộp Chỉ báo; chú giải theo màu đã chọn | `FEATURE_TA_INDICATOR_STYLE` |
| C2 | Chú giải chỉ báo trên giá có 👁 ⚙ ✕; nhấp đúp vào chú giải để mở cài đặt | cùng cờ C1 |
| C3 | Pane: phóng to / thu gọn / lên / xuống | `FEATURE_TA_PANE_TOOLS` |
| C4 | Nhiều bản một chỉ báo (MA, RSI…), tối đa 6 | `FEATURE_TA_MULTI_STUDY` |
| C5 | Gọn thanh công cụ, thu gọn bảng phải; nhãn giá cao / thấp, đếm ngược đóng nến | `FEATURE_TA_TOOLBAR_V2` |
| C6 | Chỉ báo bổ sung: Keltner, Donchian, VWAP phiên, ROC, TRIX, Aroon, A/D, Pivot, hồi quy tuyến tính, Fractals (mỗi cái có test đối chiếu số) | `FEATURE_TA_STUDIES_V2` |

## Đo tiến độ
Bảng kiểm 100 hành vi TradingView (sẽ viết ở 03_BANG_KIEM_TV.md cùng script E2E chấm điểm). Mức 90–95% chỉ được nêu khi script chấm ra số đó.
