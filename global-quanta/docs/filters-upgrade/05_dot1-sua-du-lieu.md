# Đợt 1 bộ lọc: sửa dữ liệu (T-346, 02/01/2027)

Công tắc `FEATURE_FILTERS_D1`, mặc định tắt (tắt thì y như `main`). Có hiệu lực từ lần quét kế tiếp sau khi bật. Nhãn "Mô tả, chưa kiểm định" giữ nguyên.

| Sửa | Trước | Sau khi bật |
|---|---|---|
| ROE của CAN SLIM | Luôn trống: kho hợp nhất bỏ vốn chủ | Lấy vốn chủ; với VNDirect trừ lợi ích cổ đông thiểu số để khớp LNST công ty mẹ. Điểm và hạng CAN SLIM sẽ đổi |
| Nhãn quý mới nhất | Trống | "Q4/2026"… |
| Phá vỡ đóng cửa quá pivot +5% | Không ghi | Ghi trạng thái `EXTENDED` (quá vùng mua) khi quét; không phải tín hiệu mua, không vào sổ |
| Cờ "tuần chưa trọn" của Pattern Scanner | Bật mỗi khi phiên cuối không phải thứ Sáu | Chỉ bật khi trong tuần còn ngày giao dịch theo lịch nghỉ |

Không đổi: đầu vào Elite (đọc `v1Signals`), luật nhận dạng khi backtest, cờ tuần của Xoay ngành và Chart Vision (riêng nhãn mô hình tuần trong Chart Vision đi theo Pattern Scanner).

Bằng chứng lịch sử CAN SLIM do job quét tính cũng dùng ROE mới, nên con số hiển thị có thể đổi.

Chưa kiểm: mã chỉ tiêu vốn chủ của ngân hàng / chứng khoán / bảo hiểm trên dữ liệu thật; số mã đổi hạng; tần suất phá vỡ quá vùng mua.
