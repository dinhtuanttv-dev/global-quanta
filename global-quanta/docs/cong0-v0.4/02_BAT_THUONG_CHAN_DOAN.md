# Cổng 0 v0.4: chẩn đoán tỷ lệ BẤT THƯỜNG và đề xuất v0.5

Trạng thái: **Mô tả, chưa kiểm định.** Tài liệu này không đổi luật v0.4 và không đổi khoá TẠM nào.

## 1. Hiện tượng

Sau lần chạy thật trên Railway ngày 12/12/2026, `batThuong.tyLe` là **10,7%**, vượt ngưỡng cảnh báo 5% ở đặc tả.
Đặc tả định nghĩa tỷ lệ này là số nến W1 có chuyển pha nằm trong ô cấm, chia cho tổng số nến W1.

## 2. Đo trên 273 mã thật (dữ liệu ngày đến 04/12/2026, khoảng 877 nến ngày mỗi mã)

| Chỉ số | Giá trị |
|---|---|
| Tỷ lệ theo nến W1 (cách tính v0.4) | 10,7% |
| Tỷ lệ theo nến W1 khi chỉ tính nến đang trong pha | 12,3% |
| Tỷ lệ theo nến W1, chỉ phần trước 2025 (phần phát triển) | 7,6% |
| Số đợt bất thường chia cho số lần chuyển pha | 27,4% |
| Độ dài một đợt bất thường (số tuần) | trung vị 2, p90 8 |

Các ô cấm gặp nhiều nhất (tỷ trọng trong tổng số nến bất thường):

| Ô | Tỷ trọng |
|---|---|
| P1 > P4 | 24,7% |
| P4 > P6 | 23,9% |
| P4 > P1 | 17,7% |
| P1 > P5 | 16,0% |
| P1 > P3 | 14,1% |

## 3. Nguyên nhân

1. **Đếm theo tuần, không đếm theo đợt.** Một đợt kéo dài 8 tuần được tính 8 lần. Đây là lý do chính khiến tỷ lệ cao.
2. **Nến ngang trong P1/P4.** Với nến biên độ hẹp, `barCharacter` lấy chiều của nến không ngang gần nhất (`prevNonFlat`). Trong pha tích luỹ (P1) và phân phối (P4), nến ngang chiếm nhiều. Vì vậy các ô P1>P4 và P4>P1 bị kích hoạt dù giá gần như không đi đâu.
3. **Bản thân pha không bị ảnh hưởng.** BẤT THƯỜNG chỉ là nhãn cảnh báo. Phân loại pha, cột "Pha v0.4", Đồng thuận và buyCap không dùng tỷ lệ này.

## 4. Quyết định cho v0.4 (12/12/2026)

- **Giữ nguyên luật v0.4.** Để sửa ma trận ô cấm, cần bộ dữ liệu phát triển 546 mã từ 2012. Nếu sửa bằng dữ liệu 2023–2026 thì sẽ chỉnh tham số trên chính giai đoạn khoá (từ 2025), trái với prereg.
- **Bổ sung phân rã vào bản tóm tắt** để theo dõi mà không đổi nghĩa của `tyLe`. Các trường mới trong `batThuong`:

| Trường | Ý nghĩa |
|---|---|
| `tyLe` | Không đổi: số nến bất thường chia cho số nến W1 |
| `dot`, `chuyen`, `tyLeDot` | Số đợt, số lần chuyển pha không phải INIT, và tỷ lệ đợt trên lần chuyển |
| `oCam` | Số nến bất thường theo từng ô cấm |
| `truocMocKhoa` | Cùng các số đếm trên, nhưng chỉ cho nến trước `mocKhoa` = 2025-01-01. Chỉ dùng cho phát triển |

- `scanCong0` và `scanPhaseStack` dùng chung `newAnomalyAcc` và `addAnomalies`, nên hai đường cho ra cùng con số.

## 5. Đề xuất v0.5 (chưa áp dụng)

1. Thêm thước đo chính tính theo đợt: số đợt bất thường chia cho số lần chuyển pha. Giữ tỷ lệ theo nến làm số phụ.
2. Coi nến NGANG trong P1/P4 là trung tính, không mượn chiều của nến trước.
3. Chỉ đánh giá trên bộ phát triển 546 mã (2012–2024). Chỉ chấp nhận nếu không làm thay đổi phân loại pha ở hơn 1% số nến. Giai đoạn từ 2025 chỉ dùng để kiểm tra sau khi khoá.

Đề xuất này cần chủ dự án duyệt trước khi viết prereg riêng.
