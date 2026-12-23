# Kiểm kho dữ liệu cho các phương án B1, C2, C5 (22/12/2026, chỉ đọc)

Mục đích: biết dữ liệu hiện có có đủ để viết prereg cho ba phương án chưa đo trong `30_PHUONG_AN_HIEU_QUA.md` hay không. **Không đo kết quả dự báo nào**, chỉ đếm có hay không và đủ dài hay không. Việc đọc: vài lệnh GET vào Gateway production (một mã mỗi route) và đọc tệp dữ liệu giá đã tải ở `C:\Users\HP\gq-data\risk-r1` (ngoài repo). Không ghi vào Gateway, không đổi biến, không tốn phí.

## B1. ANOM trong ngày (nến phút) — **không backfill được; chỉ có thể ghi nền từ nay**

| Mục | Kết quả |
|---|---|
| Route | `GET /api/market/ta-intraday?symbol=<mã>&days=<n>` (`routes/market.js:1252`, `adjusted/taIntraday.js`) |
| Giới hạn | `days` tối đa **30 phiên** (`MAX_INTRADAY_SESSIONS`), luôn tính **lùi từ phiên đã đóng gần nhất**; không có tham số `from` / `end` |
| Thử thật (VNM, mặc định) | 4.252 nến 1 phút, từ 25/11/2026 tới 22/12/2026 (khoảng 20 phiên) |
| Chú thích trong mã | nguồn SSI "≥ 6 tháng lịch sử", nhưng route không cho lấy xa hơn 30 phiên gần nhất |

**Kết luận:** muốn có lịch sử nến phút dài hơn 30 phiên phải **tự ghi nền hằng ngày** (job lưu nến phút trên volume), tức tích luỹ từ ngày bật. Vậy B1 **không tăng tốc bằng chứng** so với sổ tiến ngày trong những tháng đầu; chỉ có lợi sau khi đã ghi nhiều phiên. Chưa làm: cần công tắc riêng, job ghi nền và câu cho phép đặt biến / `railway up`.

## C5. Chạm trần / sàn — **suy ra được từ dữ liệu hiện có (xấp xỉ), không cần nguồn mới**

| Mục | Kết quả |
|---|---|
| Nến ngày `/ta-series` | chỉ có `date, open, high, low, close, value, volume` (không có giá tham chiếu, trần, sàn) |
| Sàn niêm yết | có trong `universe.json`: HOSE 186, HNX 34, UPCoM 38 |
| Xấp xỉ | |lợi suất đóng cửa| ≥ biên − 0,4 điểm phần trăm, với biên giả định HOSE 7 %, HNX 10 %, UPCoM 15 % |

Tỷ lệ mã–ngày chạm biên (xấp xỉ): 2022 **9,2 %** (5.281/57.186), 2023 3,0 %, 2024 1,7 %, 2025 3,9 %, 2026 2,9 %. Mẫu đủ lớn để làm thước đo.

**Giới hạn phải ghi:** (i) biên giả định đúng cho cả giai đoạn là điều **chưa kiểm** (biên độ HOSE / HNX / UPCoM có thể đã đổi); (ii) chuỗi giá điều chỉnh có thể tạo dương tính giả ở ngày giao dịch không hưởng quyền; (iii) chưa phân biệt "dư mua trần" với "giá chạm trần rồi bán". C5 làm được nhưng cần prereg riêng và kiểm biên độ lịch sử trước.

## C2. Giải thích cờ bằng sự kiện — **đủ cho sự kiện quyền (cổ tức, GDKHQ), chưa kiểm được ngày công bố KQKD**

| Mục | Kết quả |
|---|---|
| Sự kiện quyền | `GET /api/corp-events/ticker/<mã>`: VNM 26 sự kiện (06/07/2022 → 17/12/2026), HPG 22 (17/03/2022 → 15/07/2026), FPT 40 (02/03/2022 → 24/06/2036, có kế hoạch tương lai). Phủ trọn cửa sổ DEV (từ 01/07/2022) |
| Ngày công bố KQKD | đã thử `/api/market/kqkd/event-study` và `/api/kqkd/event-study`: cả hai trả "Không tìm thấy route". Chưa xác định đường dẫn công khai nên **chưa kiểm được độ phủ** |
| Mới thử 3 mã | độ phủ trên cả universe 258 mã chưa kiểm |

**Kết luận:** C2 với sự kiện quyền khả thi về dữ liệu; phần KQKD cần tìm đúng route trước. Cần kiểm độ phủ cả universe trước khi viết prereg.

## Việc không làm ở đây

Không đo xem cờ có "trúng" hơn khi có / không có sự kiện, không đo trần/sàn dự báo gì, không đo nến phút. Đó là các lần nhìn DEV mới và phải thuộc prereg riêng.
