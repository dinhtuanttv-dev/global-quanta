# FS-v1 — backtest ngược (MÔ TẢ, không cổng) — 19/12/2026

- Luật: `docs/dong-tien/03_DAC_TA_V2.md` §1, SHA-256 `cdb738c17355bdd9b9bb879bcb54cccefa282736cfc62f8d76e742f6e400249a`, ghi **trước** khi chạy. Hàm chấm là chính `flowCenter/flowState.ts` (đóng gói bằng esbuild), không chép tay.
- Dữ liệu (chỉ đọc volume Gateway qua `railway ssh`):
  - `tbl/market_flow_daily`: 87.678 dòng, 81.274 dòng có đặc trưng; SHA-256 `a42dc426…`.
  - Giá ngày lấy từ ảnh chụp MF-r1 (`6ea4420b…`).
- Điều kiện mã như MF-r1: ≥ 60 phiên trong ảnh chụp, GTGD TB20 ≥ 5 tỷ, giá ≥ 5.000đ → **43.013 cặp mã-phiên**.
- Đo: vào lệnh mở cửa T+1, ra đóng cửa T+h. Chuẩn so sánh = trung bình đều các mã đủ điều kiện cùng ngày; **chưa trừ phí**. KTC 95% bootstrap theo cụm tuần (2.000 lần, hạt giống 20261219).
- Giai đoạn khoá (2025+): chỉ mô tả, **không chỉnh luật**.

| Trạng thái | Nghiêng | n (T+10) | T+1 | T+5 | T+10 |
|---|---|---|---|---|---|
| Kéo | + | 4.774 | −0,10% [−0,18; −0,02] | +0,10% [−0,22; +0,44] | +0,15% [−0,25; +0,56] |
| Gom âm thầm | + | 2.325 | −0,05% | +0,01% | +0,20% [−0,17; +0,59] |
| Hấp thụ bán | + | 3.015 | −0,04% | −0,10% | −0,02% |
| Lẫn lộn | 0 | 10.314 | +0,02% | −0,01% | −0,07% |
| Cạn KL | 0 | 12.127 | 0,00% | 0,00% | −0,09% |
| Chặn mua | − | 1.602 | +0,05% | +0,18% | +0,19% [−0,12; +0,51] |
| Xả âm thầm | − | 2.995 | +0,02% | −0,02% | +0,08% |
| Đè | − | 4.277 | +0,12% [+0,02; +0,23] | +0,03% | +0,27% [−0,09; +0,65] |

**Đọc:**
- Không trạng thái nào có vượt trội T+5 / T+10 khác 0. Nhóm nghiêng − (Chặn mua, Đè) còn hơi dương. Riêng T+1 có đảo chiều nhỏ: sau Kéo −0,10%, sau Đè +0,12%; mức này nhỏ hơn phí giao dịch.
- FS-v1 **mô tả đúng điều đã xảy ra** (định nghĩa theo chính phiên đó) nhưng **không dự báo**.

**Sửa theo kết quả:**
- Bảng bằng chứng và chú thích thẻ trạng thái ghi rõ "không dự báo giá, backtest không thấy vượt trội".
- Màu nghiêng chỉ mô tả phía chủ động. Không thêm tín hiệu, không đổi ngưỡng.
