# 02. Thư viện ý tưởng: Vai đầu vai ngược

**Quy tắc:**
- Mỗi ý tưởng có một mã `IHS-Hn`.
- Trạng thái là một trong: `Đề xuất`, `Đăng ký` (đã vào prereg), `Đạt`, `Không đạt`, `Gác lại`.
- Không xoá dòng nào. Ý tưởng không đạt vẫn giữ lại, kèm lý do và số liệu.
- Mọi ngưỡng số phải chọn trên bộ phát triển (trước 2025), không dùng dữ liệu khoá.

## Giả thuyết

| Mã | Giả thuyết | Quy tắc vào / ra | Nguồn ý tưởng | Trạng thái | Kết quả |
|---|---|---|---|---|---|
| IHS-H1 | IHS chuẩn phá vỡ đường cổ +3% cho lợi suất vượt VN-Index dương sau chi phí | Vào: lệnh dừng mua tại đường cổ × 1,03. Ra: mục tiêu chiều cao, dừng lỗ loại 3, hoặc hết thời gian = độ dài mẫu | Kibar (01 §3) | Đề xuất | |
| IHS-H2 | Mẫu **tiếp diễn** (trên MA200 đi lên) tốt hơn mẫu **đáy** (dưới MA200 đi xuống) | Như H1, tách theo loại | Kibar (01 §1) | Đề xuất | |
| IHS-H3 | Dừng lỗ loại 3 (LAST FULL DAY) cho kỳ vọng R tốt hơn loại 2 (đường cổ) và loại 4 (phủ nhận) | Như H1, so ba loại dừng lỗ trên cùng tập tín hiệu | Kibar (01 §3) | Đề xuất | |
| IHS-H4 | Lọc 3% giảm tín hiệu giả so với phá vỡ đơn thuần (đóng cửa > đường cổ) | So hai mức phá vỡ | Kibar; cần đối chiếu Brandt (T-031) | Đề xuất | |
| IHS-H5 | Đường cổ ngang hoặc dốc lên tốt hơn đường cổ dốc xuống | Tách theo độ dốc | Cần nguồn (Bulkowski, T-031) | Đề xuất | |
| IHS-H6 | IHS trên đường RS (cổ phiếu / VN-Index) phá vỡ cùng lúc với giá thì tốt hơn chỉ phá vỡ trên giá | Điều kiện thêm: RS vượt đường cổ của chính nó | Kibar (EEM/SPY, NVDA/MAGS) | Đề xuất | |
| IHS-H8 | Phá vỡ có khối lượng ≥ 1,5× TB50 tốt hơn phá vỡ khối lượng thấp | Như H1, tách theo tỉ lệ khối lượng phiên phá vỡ | E&M, Bulkowski (qua T-032); Osler 1998 thấy khối lượng cao khi giao dịch H&S | Đề xuất | |
| IHS-H7 | Thủng đáy vai phải sau phá vỡ (mẫu thất bại) là tín hiệu bán có lợi thế | Bán hoặc tránh mua khi thủng đáy vai phải | Kibar (BTC "H&S failure") | Đề xuất | |

## Nhật ký thử nghiệm

| Ngày | Mã | Bộ dữ liệu | Việc | Kết quả | Ghi chú |
|---|---|---|---|---|---|
| 16/12/2026 | — | — | Lập thư viện, đọc 258 chart | — | IH0 |
| 16/12/2026 | — | Bộ phát triển 2013–2021, 267 mã | Đếm phá vỡ `ihs-1.0.0` (không tính lợi nhuận) | 871 phá vỡ (430 khi áp G7 xấp xỉ); KL ≥ 1,5× ở 79% | Đặc tả §12.2. Sửa luật phá vỡ "giá phải tăng" (§12.1) |
