# 05 · Nhân quả: đếm P&F ngang (WP5)

Theo StockCharts ChartSchool, phần P&F của bài "The Wyckoff Method: A Tutorial". Phần này của bài được đọc qua bản tóm tắt, nên từng bước phải đối chiếu lại với nguồn trước khi viết mã.

## 1. Dựng biểu đồ P&F

- Dựng từ giá đóng cửa của khung đang phân tích.
- **Kích thước hộp:** theo bậc giá. Mặc định 1% giá giữa range, làm tròn theo bước giá HOSE. Có thể đổi thành 0,5×ATR.
- **Đảo chiều:** 3 hộp.

## 2. Đếm nguyên nhân

**Đường đếm:**
- Tích luỹ: mức LPS cuối, hoặc Spring/Test nếu chưa có LPS.
- Phân phối: mức LPSY.

**Cách đếm:**
- Đếm số cột P&F nằm trên đường đếm, từ phải sang trái.
- **Chỉ cộng nguyên một pha P&F** ("Never add only part of a P&F phase"). Các pha P&F này **khác** pha A–E.
- Đếm chia theo các mốc pha A–E: từ Phase E lùi về Phase D, D về C…, để có các mức đếm tăng dần.

## 3. Mục tiêu

- **Thận trọng:** đường đếm + số cột × hộp × 3.
- **Mở rộng:** đáy range + số cột × hộp × 3.

Ghi rõ trên giao diện: đây là các điểm "dừng, nhìn, nghe", không phải giá chốt.

## 4. Kiểm tra

- Ví dụ trong bài DJIA được dựng lại thành test có số cố định.
- Mục tiêu P&F **không** vào kế hoạch hay điểm số khi chưa có kiểm định. Chỉ hiển thị cạnh mục tiêu cũ (chiều cao range) để so.

## 5. 9 phép thử

Chạy lại trên range mới (WP1). Giữ nguyên chỉ báo hiện có, chỉ đổi nguồn range và sự kiện.
