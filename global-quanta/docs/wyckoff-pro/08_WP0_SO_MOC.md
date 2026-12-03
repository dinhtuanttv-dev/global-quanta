# 08 · Số mốc WP0: engine v2 / v3 trên bộ nhãn

> **Trạng thái 04/12/2026: tính trên BẢN NHÁP** (`wp0-gold-draft-1`, giai đoạn 1, 10 mã, 159 cấu trúc, chưa duyệt).
> Số dưới đây chỉ để kiểm đường ống và xem trước, **không dùng để kết luận**. Sau khi người dùng duyệt và khoá mã băm, chạy lại `npx vite-node scripts/wyckoff-wp0-baseline.ts` và thay bảng này.

**Cách đo:**
- Tiến theo thời gian: bước 5 phiên (Ngày) / 2 tuần (Tuần), mỗi bước engine thấy tối đa 750 nến.
- Thước đo W1–W7 như tệp 02 §4.
- Kết quả đầy đủ theo từng mã nằm ở `src/lib/quant-core/wyckoffPro/eval/wp0-baseline.json`.

| Engine · khung · mẫu | W1 độ đúng pha | W2 dương tính giả | W3 range cũ | W4 đúng hướng | W5 trùng range | W6 F1 sự kiện | W7 vẽ lại |
|---|---|---|---|---|---|---|---|
| v2 · Ngày · trong mẫu | 0,201 | 0,669 | 0,146 | 0,387 | 0,194 | 0,026 | 0,046 |
| v2 · Ngày · ngoài mẫu | 0,187 | 0,741 | **0,276** | 0,458 | 0,187 | 0,052 | 0,046 |
| v2 · Tuần · trong mẫu | 0,275 | 0,591 | 0,260 | 0,525 | 0,171 | 0,075 | 0,019 |
| v2 · Tuần · ngoài mẫu | 0,262 | 0,802 | 0,258 | 0,431 | 0,142 | 0,032 | 0,019 |
| v3 · Ngày · trong mẫu | 0,125 | 0,460 | 0,027 | 0,218 | 0,170 | 0,065 | 0,011 |
| v3 · Ngày · ngoài mẫu | 0,133 | 0,384 | 0,030 | 0,197 | 0,205 | 0,068 | 0,011 |
| v3 · Tuần · trong mẫu | 0,128 | 0,320 | 0,020 | 0,118 | 0,168 | 0,082 | 0,003 |
| v3 · Tuần · ngoài mẫu | 0,100 | 0,500 | 0,068 | 0,197 | 0,141 | 0,087 | 0,003 |

**Đọc sơ bộ (chờ bộ nhãn duyệt):**
- **v2, W3 range cũ:** khoảng 15–28% số bước có cấu trúc, v2 đang báo một range đã kết thúc **trước** khi cấu trúc hiện tại bắt đầu. Đây là đo trực tiếp lỗi L1, cùng hiện tượng trong ảnh người dùng gửi.
- **v2, W2 dương tính giả:** khoảng 60–80% số bước không có cấu trúc mà v2 vẫn báo đang hoạt động, vì v2 gần như luôn tìm được một vùng nén trong 120 nến.
- **v3:** ít range cũ và ít dương tính giả hơn v2, nhưng đúng pha và đúng hướng thấp hơn.
- **Cả hai engine:** F1 sự kiện rất thấp (< 0,1). Chưa có engine nào đạt mức mô tả tin được.
