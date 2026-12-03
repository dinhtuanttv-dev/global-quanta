# Wyckoff Pro — Tổng quan (WP0–WP7)

**Ngày duyệt:** 04/12/2026, người dùng gõ "duyệt WP0–WP7" và dùng các phương án đề xuất:
- máy gợi ý nhãn, người dùng duyệt;
- chỉ khung Ngày và Tuần;
- giữ engine v3 đến khi engine mới đạt cổng;
- lưu tài liệu tại `docs/wyckoff-pro/`.

**Phạm vi:** thẻ Wyckoff Cycle trong tab Kỹ thuật → 1. Phân tích kỹ thuật (Super Chart, tab dưới "SMC · VSA · Wyckoff").

## Mục tiêu

1. Mô tả **đúng cấu trúc hiện tại**: range đang chạy, sự kiện không mâu thuẫn, pha A–E theo máy trạng thái, có cả hai chiều (tích luỹ, phân phối, tái tích luỹ, tái phân phối).
2. Có **cấu trúc Tuần** và đặt cấu trúc Ngày trong bối cảnh Tuần.
3. Thích ứng thị trường VN: biên độ trần/sàn, T+2.5, giá điều chỉnh.
4. **Đo được:** mọi thay đổi chấm trên bộ nhãn chuẩn đã khoá mã băm, theo dõi thêm bằng sổ ghi tiến.

**Không hứa lợi thế giao dịch.** Mọi giả thuyết Wyckoff trước đây (W1–W4, 14 giả thuyết) đều không đạt kiểm định ngoài mẫu. Lợi thế chỉ được công nhận khi prereg WY-r1 đạt (tệp 07).

## Lộ trình

| Bước | Nội dung | Tệp |
|---|---|---|
| WP0 | Bộ nhãn chuẩn (10 mã giai đoạn 1, rồi 20 mã) + đo hiện trạng v2/v3 | 02, 08 |
| WP1 | Range theo cấu trúc (SC → AR → ST), ưu tiên cấu trúc đang hoạt động gần nhất | 03 |
| WP2 | Máy trạng thái A→E hai chiều, sự kiện thất bại, sơ đồ #1/#2, tái tích luỹ / tái phân phối | 03 |
| WP3 | Thích ứng VN (trần/sàn, climax nhiều phiên, T+2.5, giá điều chỉnh, thanh khoản) | 03 |
| WP4 | Cấu trúc Tuần + ma trận đồng thuận Tuần × Ngày | 04 |
| WP5 | Đếm P&F ngang (nhân quả) + 9 phép thử theo range mới | 05 |
| WP6 | Giao diện: thang pha, "Chờ gì tiếp theo", sơ đồ từ sự kiện thật, lớp vẽ | 06 |
| WP7 | Prereg WY-r1 (cổng mô tả + cổng lợi suất) + sổ ghi tiến `wy-v4` trên Gateway | 07 |

Mỗi bước một PR. Merge và `railway up` chỉ làm khi người dùng nói câu cho phép đích danh.

Engine mới chạy **song song** với v2. Hợp lưu v2, Smart Note và bộ theo dõi tín hiệu (`signalTracking`) đang đọc kết quả Wyckoff, nên chỉ chuyển sang engine mới khi đạt cổng mô tả (a) của WY-r1.

## Danh mục tệp

- 00 Tổng quan (tệp này)
- 01 Rà soát hiện trạng + nguồn tham khảo
- 02 Bộ nhãn chuẩn, bảng tiêu chí, thước đo
- 03 Engine (WP1–WP3)
- 04 Đa khung (WP4)
- 05 P&F, nhân quả (WP5)
- 06 Giao diện (WP6)
- 07 Kiểm định, sổ ghi tiến (WP7)
- 08 Số mốc WP0 (cập nhật sau khi bộ nhãn được duyệt)
