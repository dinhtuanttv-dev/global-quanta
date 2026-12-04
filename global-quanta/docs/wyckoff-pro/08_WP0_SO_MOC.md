# 08 · Số mốc WP0: engine v2 / v3 trên bộ nhãn

> **Trạng thái 04/12/2026: CHÍNH THỨC** trên bộ nhãn đã khoá `wp0-gold-ai-2` (giai đoạn 1, 10 mã, 141 cấu trúc, SHA-256 `b93882e8…`).
> Bản 2 thay bản `wp0-gold-ai-1` sau kiểm toán GPT (tệp 09, 12). Số mốc trên bản 1 nằm trong lịch sử git của tệp này.
> **Cập nhật 04/12/2026:** bộ nhãn giai đoạn 1 nay là `wp0-gold-ai-3` (145 cấu trúc, sha `587aa06d…`, tệp 17). `wp0-baseline.json` đã chạy lại trên ai-3. Bảng dưới đây là số trên ai-2; số v2 trên ai-3 nằm ở tệp 17 §4, chênh không quá 0,03. Cổng WY-r1 (a) so với v2 trên cùng tập trong cùng lần chạy.

**Cách đo:**
- Tiến theo thời gian: bước 5 phiên (Ngày) / 2 tuần (Tuần), mỗi bước engine thấy tối đa 750 nến.
- Thước đo W1–W7 như tệp 02 §4.
- Kết quả theo từng mã nằm ở `src/lib/quant-core/wyckoffPro/eval/wp0-baseline.json`.

| Engine · khung · mẫu | W1 độ đúng pha | W2 dương tính giả | W3 range cũ | W4 đúng hướng (mô tả) | W4a đúng hướng khi đã chốt | W4b độ phủ | W5 trùng range | W6 F1 sự kiện | W7 vẽ lại |
|---|---|---|---|---|---|---|---|---|---|
| v2 · Ngày · trong mẫu | 0,291 | 0,523 | 0,171 | 0,524 | 0,723 | 0,721 | 0,294 | 0,055 | 0,046 |
| v2 · Ngày · ngoài mẫu | 0,208 | 0,480 | 0,121 | 0,467 | 0,581 | 0,766 | 0,211 | 0,059 | 0,046 |
| v2 · Tuần · trong mẫu | 0,256 | 0,573 | 0,272 | 0,448 | 0,581 | 0,739 | 0,251 | 0,067 | 0,019 |
| v2 · Tuần · ngoài mẫu | 0,221 | 0,722 | **0,371** | 0,472 | 0,611 | 0,787 | 0,252 | 0,051 | 0,019 |
| v3 · Ngày · trong mẫu | 0,093 | 0,391 | 0,017 | 0,265 | 0,512 | 0,518 | 0,157 | 0,087 | 0,011 |
| v3 · Ngày · ngoài mẫu | 0,095 | 0,490 | 0,012 | 0,296 | 0,553 | 0,534 | 0,207 | 0,057 | 0,011 |
| v3 · Tuần · trong mẫu | 0,124 | 0,414 | 0,027 | 0,252 | 0,512 | 0,421 | 0,166 | 0,057 | 0,003 |
| v3 · Tuần · ngoài mẫu | 0,151 | 0,469 | 0,084 | 0,254 | 0,610 | 0,431 | 0,219 | 0,144 | 0,003 |

**Đọc:**
- **v2, W3 range cũ:** 12–38% số bước có cấu trúc, v2 báo một range đã kết thúc **trước** khi cấu trúc hiện tại bắt đầu. Tệ nhất ở khung Tuần (31–38%). Đây là lỗi L1, cùng hiện tượng trong ảnh người dùng gửi.
- **v2, W1 độ đúng pha:** chỉ 20–29%. **W4 đúng hướng** từ Phase C trở đi khoảng 45–52%, ngang tung đồng xu.
- **v2, W2 dương tính giả:** 40–75%. Ở các đoạn không có cấu trúc, v2 vẫn thường báo "đang hoạt động".
- **v3:** ít range cũ (1–9%) nhưng đúng pha (9–14%) và đúng hướng (22–31%) còn kém hơn v2.
- **Cả hai engine:** F1 sự kiện < 0,15. Chưa engine nào đạt mức mô tả tin được.

**Mốc cổng WY-r1 (a)** cho engine mới, theo tệp 07 (sửa 04/12/2026), tính trên phần ngoài mẫu:

| Thước đo | Điều kiện (tệp 07) | Mức cần đạt · Ngày | Mức cần đạt · Tuần |
|---|---|---|---|
| W1 | ≥ v2 + 15 điểm % | ≥ 0,358 | ≥ 0,371 |
| W3 | ≤ 5% và ≤ ½ v2 | ≤ 0,050 | ≤ 0,050 |
| W2 | ≤ v2 | ≤ 0,480 | ≤ 0,722 |
| W6 | ≥ v2 + 0,10 | ≥ 0,159 | ≥ 0,151 |
| W7 | ≤ 1% | ≤ 0,010 | ≤ 0,010 |
| W4a | ≥ 75% và ≥ v2 + 15 điểm % | ≥ 0,750 | ≥ 0,761 |
| W4b | ≥ 40% | ≥ 0,40 | ≥ 0,40 |
