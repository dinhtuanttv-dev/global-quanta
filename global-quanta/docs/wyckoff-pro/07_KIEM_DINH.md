# 07 · Kiểm định WY-r1 và sổ ghi tiến `wy-v4` (WP7)

## 1. Prereg WY-r1

Tệp `backend/src/market/wyckoff/WY-r1-prereg.md` được **commit trước khi chạy**. Script từ chối chạy nếu prereg chưa được commit hoặc mã băm không khớp, giống EW-r1.

### (a) Cổng mô tả, quyết định đổi engine mặc định

Chấm trên bộ nhãn đã duyệt (30 mã), **phần ngoài mẫu**. So engine Wyckoff Pro với v2:

| Thước đo | Điều kiện đạt |
|---|---|
| W1 độ đúng pha | ≥ v2 + 15 điểm % (tuyệt đối) |
| W3 range cũ | ≤ 5% **và** ≤ ½ của v2 |
| W2 dương tính giả | ≤ v2 |
| W6 F1 sự kiện | ≥ v2 + 0,10 |
| W7 vẽ lại | ≤ 1% |
| ~~W4 đúng hướng~~ | ~~≥ 60%~~ → thay bằng W4a + W4b (sửa 04/12/2026, xem dưới) |
| W4a đúng hướng khi đã chốt | ≥ 75% **và** ≥ v2 + 15 điểm % |
| W4b độ phủ hướng | ≥ 40% số bước nhãn chuẩn ở C/D/E có phía |

- Đạt **tất cả** thì engine mới thành mặc định, và Hợp lưu v2, Smart Note, `signalTracking` chuyển sang engine mới.
- Trượt bất kỳ điều kiện nào thì v2 vẫn là mặc định, engine mới hiển thị với nhãn "thử nghiệm".
- Engine v3 bị gỡ khi engine mới đạt (a). Nếu (a) trượt thì giữ v3.

**Sửa đổi 04/12/2026 (người dùng chọn phương án (b))**, ghi **trước** mọi lần chạy wy-pro trên phần ngoài mẫu:

- **Vì sao sửa:** W4 cũ tính bước "engine chưa chốt hướng" là sai. Như vậy W4 cũ thưởng cho engine đoán hướng sớm, kể cả đoán bừa. Ví dụ, ngoài mẫu v2 chốt hướng ở 74–79% số bước nhưng chỉ đúng 59–65% (tệp 08).
- **Thay thế:**
  - W4a: trong số bước engine đã chốt hướng, tỉ lệ đúng.
  - W4b: độ phủ, để chặn trường hợp engine né bằng cách gần như không bao giờ chốt hướng.
- **Minh bạch:** ngưỡng 75% / v2 + 15 điểm % / 40% được chọn **sau khi** thấy số trong mẫu của wy-pro (W4a 0,935 / 0,973; W4b 0,50 / 0,48; tệp 11), **trước khi** chạy ngoài mẫu.
- W4 cũ vẫn được báo cáo như thước đo mô tả. Mã: `scoreFrame` → `sideCommitted`, `sideCoverage`.

### (b) Cổng lợi suất, quyết định có được chấm điểm hay chỉ MÔ TẢ

- **Giả thuyết** (chốt trong prereg): vào Phase D phía mua (SOS hoặc LPS đã xác nhận) có lợi suất vượt VN-Index sau 20 phiên lớn hơn 0. Kèm giả thuyết đối xứng cho phía bán (giảm tỷ trọng).
- **Ngoài mẫu:** từ 2024 trên Ngày, từ 2022 trên Tuần.
- **Kiểm định:** cụm theo ngày, block bootstrap.
- **Đạt khi:** lợi suất vượt > 0 với p < 0,05, và hơn placebo (ngày ngẫu nhiên cùng mã) ≥ 1 điểm %.
- Không đạt thì toàn bộ Wyckoff Pro mang nhãn **MÔ TẢ**, không vào điểm Elite / Hợp lưu.

## 2. Sổ ghi tiến `wy-v4` (Gateway)

- **Job** `wyckoffProLedger` chạy 16:20 sau đóng cửa. Phạm vi: VNINDEX cộng tối đa 30 mã thanh khoản nhất.
- **Ghi:** mỗi lần chuyển pha đã xác nhận (Ngày và Tuần), kèm mức xác nhận và mức vô hiệu.
- **Chấm:** chỉ bằng nến **sau** ngày ghi. Đạt khi giá chạm mục tiêu thận trọng trước mức vô hiệu. Có quy đổi cơ sở giá như sổ ew-v4.
- **Bảng:** `market_wyckoff_v4_events` / `market_wyckoff_v4_ledger`, chỉ lưu ở kho cục bộ (Railway Volume).
- **Cổng sổ:** đặt trước, chỉ đánh giá khi có ≥ 60 kịch bản đã kết thúc.
