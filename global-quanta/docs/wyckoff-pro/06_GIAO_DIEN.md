# 06 · Giao diện (WP6)

Theo chuẩn QUANTA UI v2. Chữ ≥ 11px; không dùng màu vàng ngoài cảnh báo. Các lớp vẽ **mặc định tắt** và luôn bám đúng nến.

## 1. Thẻ Wyckoff (cột phải của tab "SMC · VSA · Wyckoff")

1. **Hai dòng tiêu đề:**
   - **Tuần:** pha, kiểu, từ ngày …
   - **Ngày:** pha, kiểu, từ ngày …
   - Ô **đồng thuận / xung đột** (tệp 04).
2. **Thang pha A–E.** Mỗi pha liệt kê sự kiện theo sơ đồ: ✓ đã có, kèm ngày xảy ra và ngày xác nhận; ○ chưa có; ✕ thất bại.
3. **"Chờ gì tiếp theo":** sự kiện kế tiếp theo sơ đồ.
   - Mức **xác nhận**. Ví dụ: "đóng cửa trên Creek 21.304 với KL ≥ …".
   - Mức **vô hiệu**. Ví dụ: "đóng cửa dưới đáy Spring 18.250".
4. **Sơ đồ vẽ từ sự kiện thật** của mã (thay sơ đồ mẫu cố định): đường giá rút gọn, range, các mốc sự kiện, dải pha.
5. **Cấu trúc lịch sử:** danh sách thu gọn gồm ngày, kiểu và kết cục; hiện mờ. Không lẫn với pha hiện tại.
6. **Nhãn nguồn gốc:** `INFERRED`, kèm phiên bản engine. Nhãn **MÔ TẢ** khi chưa đạt WY-r1. Không có chữ "tín hiệu mua/bán".
7. Engine v3 vẫn mở được dưới dạng so sánh (thu gọn) cho tới khi có quyết định gỡ.

## 2. Lớp vẽ trên chart (mặc định tắt)

| Lớp | Nội dung |
|---|---|
| `wyckoffPro.range` | Khung range theo vùng biên (AR/SC), độ dốc |
| `wyckoffPro.events` | Dấu sự kiện tại nến xảy ra, viền đậm khi đã xác nhận |
| `wyckoffPro.lines` | Creek / ICE |
| `wyckoffPro.phases` | Dải pha A–E dưới range |
| `wyckoffPro.weekly` | Range Tuần (nét mảnh) trên chart Ngày |

## 3. Kiểm thử

- Test thành phần cho thẻ.
- E2E trên bản build thật: chuyển mã, chuyển khung, bật/tắt lớp.
- Ảnh chụp ở màn hình máy tính và 390px.
