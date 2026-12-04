# 08 · Số mốc WP0: engine v2 / v3 trên bộ nhãn

> **Trạng thái 04/12/2026: CHÍNH THỨC** trên bộ nhãn đã khoá `wp0-gold-ai-1` (giai đoạn 1, 10 mã, 141 cấu trúc, SHA-256 `d989d1f0…`).
> Bộ nhãn do AI duyệt theo uỷ quyền của người dùng, xem tệp 10. Nếu có bản `wp0-gold-ai-2` sau kiểm toán GPT, chạy lại `npx vite-node scripts/wyckoff-wp0-baseline.ts` và thay bảng này.

**Cách đo:**
- Tiến theo thời gian: bước 5 phiên (Ngày) / 2 tuần (Tuần), mỗi bước engine thấy tối đa 750 nến.
- Thước đo W1–W7 như tệp 02 §4.
- Kết quả theo từng mã nằm ở `src/lib/quant-core/wyckoffPro/eval/wp0-baseline.json`.

| Engine · khung · mẫu | W1 độ đúng pha | W2 dương tính giả | W3 range cũ | W4 đúng hướng | W5 trùng range | W6 F1 sự kiện | W7 vẽ lại |
|---|---|---|---|---|---|---|---|
| v2 · Ngày · trong mẫu | 0,294 | 0,500 | 0,173 | 0,520 | 0,287 | 0,052 | 0,046 |
| v2 · Ngày · ngoài mẫu | 0,200 | 0,403 | 0,118 | 0,447 | 0,218 | 0,056 | 0,046 |
| v2 · Tuần · trong mẫu | 0,245 | 0,581 | 0,309 | 0,490 | 0,263 | 0,054 | 0,019 |
| v2 · Tuần · ngoài mẫu | 0,227 | 0,752 | **0,376** | 0,475 | 0,255 | 0,061 | 0,019 |
| v3 · Ngày · trong mẫu | 0,091 | 0,371 | 0,017 | 0,296 | 0,157 | 0,085 | 0,011 |
| v3 · Ngày · ngoài mẫu | 0,090 | 0,537 | 0,012 | 0,311 | 0,218 | 0,055 | 0,011 |
| v3 · Tuần · trong mẫu | 0,120 | 0,426 | 0,029 | 0,220 | 0,191 | 0,057 | 0,003 |
| v3 · Tuần · ngoài mẫu | 0,138 | 0,395 | 0,085 | 0,248 | 0,222 | 0,150 | 0,003 |

**Đọc:**
- **v2, W3 range cũ:** 12–38% số bước có cấu trúc, v2 báo một range đã kết thúc **trước** khi cấu trúc hiện tại bắt đầu. Tệ nhất ở khung Tuần (31–38%). Đây là lỗi L1, cùng hiện tượng trong ảnh người dùng gửi.
- **v2, W1 độ đúng pha:** chỉ 20–29%. **W4 đúng hướng** từ Phase C trở đi khoảng 45–52%, ngang tung đồng xu.
- **v2, W2 dương tính giả:** 40–75%. Ở các đoạn không có cấu trúc, v2 vẫn thường báo "đang hoạt động".
- **v3:** ít range cũ (1–9%) nhưng đúng pha (9–14%) và đúng hướng (22–31%) còn kém hơn v2.
- **Cả hai engine:** F1 sự kiện < 0,15. Chưa engine nào đạt mức mô tả tin được.

**Mốc cổng WY-r1 (a)** cho engine mới, theo tệp 07, tính trên phần ngoài mẫu:

| Thước đo | Điều kiện (tệp 07) | Mức cần đạt · Ngày | Mức cần đạt · Tuần |
|---|---|---|---|
| W1 | ≥ v2 + 15 điểm % | ≥ 0,350 | ≥ 0,377 |
| W3 | ≤ 5% và ≤ ½ v2 | ≤ 0,050 | ≤ 0,050 |
| W2 | ≤ v2 | ≤ 0,403 | ≤ 0,752 |
| W6 | ≥ v2 + 0,10 | ≥ 0,156 | ≥ 0,161 |
| W7 | ≤ 1% | ≤ 0,010 | ≤ 0,010 |
| ~~W4~~ | ~~≥ 60%~~ (thay 04/12/2026) | – | – |
| W4a | ≥ 75% và ≥ v2 + 15 điểm % | ≥ 0,750 | ≥ 0,795 |
| W4b | ≥ 40% | ≥ 0,40 | ≥ 0,40 |

**W4a / W4b của engine cũ** (chạy lại 04/12/2026; các cột W1–W7 không đổi):

| Engine · khung · mẫu | W4a đúng hướng khi đã chốt | W4b độ phủ |
|---|---|---|
| v2 · Ngày · trong / ngoài mẫu | 0,726 / 0,586 | 0,736 / 0,741 |
| v2 · Tuần · trong / ngoài mẫu | 0,640 / 0,645 | 0,756 / 0,791 |
| v3 · Ngày · trong / ngoài mẫu | 0,542 / 0,531 | 0,532 / 0,536 |
| v3 · Tuần · trong / ngoài mẫu | 0,483 / 0,577 | 0,391 / 0,446 |
