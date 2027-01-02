# T-328 — Phản biện chéo chỉ báo khối lượng

Thang 1–5, điểm cao hơn là tốt hơn. Trực quan ưu tiên màn 390 px. Hiệu quả tính cả khả năng kiểm chứng bằng dữ liệu hiện có.

| Ý | Tinh vi | Trực quan | Hiệu quả | Lý do mạnh nhất để LOẠI |
|---|---:|---:|---:|---|
| A. Cột KL trung thực | 4 | 3 | 4 | Chưa đồng nhất KL điều chỉnh với KL thoả thuận danh nghĩa, dễ tách sai thành phần. |
| B. Độ bất thường | 5 | 5 | 4 | Ngoặc dự báo 5 phiên dễ khiến người dùng coi kết quả DEV là xác suất đã kiểm chứng. |
| C. KL riêng | 5 | 2 | 2 | Biên độ giá và KL cùng hình thành trong phiên, hồi quy không xác định được phần nào thực sự do nến rộng. |
| D. Một cú hay cả tuần | 4 | 4 | 3 | N bất biến theo độ lớn, năm phiên vượt nền 1% và 200% đều cho N = 5. |
| E. Nhịp cùng giờ | 4 | 5 | 5 | Tối đa 30 phiên phút, nền cùng giờ dễ thiếu tin cậy ở mã giao dịch thưa. |
| F. Vết KL lớn | 3 | 2 | 2 | Vùng H–L chồng lấn nhanh, tỷ số 0,6× chưa chứng minh giá sẽ phản ứng khi quay lại. |
| G. Giá vốn theo vòng quay | 5 | 3 | 1 | Một cổ phiếu có thể sang tay nhiều lần, không suy được giá vốn người còn nắm giữ. |
| H. Thước thoát hàng | 4 | 5 | 4 | P20 và giới hạn 10% không bảo đảm có bên mua khi cần bán nhất. |
| I. Vân tay phiên | 4 | 3 | 3 | Cờ đấu giá hiện suy theo giờ, có thể gán nhầm giao dịch liên tục thành ATO/ATC. |
| J. Cạn trong biên hẹp | 3 | 4 | 2 | Chưa chứng minh KL thấp bổ sung thông tin ngoài ATR co hẹp. |

## Gộp

- **B + D + J** dùng chung nền KL. D và J chỉ hiện khi chạm cột.
- **E + I** dùng chung dữ liệu phút, tách đấu giá trong phần chi tiết.
- **A + H** dùng chung dữ liệu khớp lệnh và phiên khoá sàn.

## Chọn ba ý

1. **B làm trước.** DEV ghi nhận biến động vượt chỉ số trên 2σ trong 5 phiên sau ở 56,06% mẫu có cờ so với 23,11% mẫu không cờ, nhưng chỉ có 462 cờ (`12_DEV_KET_QUA_ANOM.md:21–28`). Tô phần vượt nền khi phiên đã đóng. Hoãn ngoặc dự báo tới khi kiểm định ngoài mẫu.
2. **E.** Giúp tránh kết luận cạn KL giữa phiên. Tận dụng `intradayVolumeCurve.js:43–55`, ẩn vạch khi thiếu mẫu.
3. **H.** Giúp điều chỉnh quy mô vị thế. Ghi “ước tính N phiên theo thanh khoản lịch sử”, chỉ bật sau khi xác minh KL khớp.

**390 px:** B và E dùng chung cột, H mở khi chạm. **1440 px:** đặt H trong bảng bên phải. Không dùng màu mua/bán cho bất thường KL.