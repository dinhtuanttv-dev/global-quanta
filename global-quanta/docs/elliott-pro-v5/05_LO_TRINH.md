# 05 · Lộ trình, nghiệm thu và kiểm định PJ-r1

Mỗi bước là 1 PR, sau cờ `FEATURE_ELLIOTT_MAP` (tắt).
- **Trước khi commit:** chạy `tsc`, `vitest`, `node --test` backend và `lint:ui` (không nâng trần).
- **Mỗi lỗi sửa phải có test lỗi trên mã cũ.**

| Bước | Nội dung | Railway | Nghiệm thu |
|---|---|---|---|
| **EV0** | Dữ liệu tham chiếu: (a) `bands-v1.json` từ VNINDEX + cổ phiếu bậc Lõi, chỉ dữ liệu **< 2025**, có băm; (b) `citations-v1.json` từ tài liệu dd422e; (c) OCR "SongElliot" nếu D5 cho phép | Không | Băm ghi trong PR; mỗi trích dẫn khớp chuỗi; mỗi loại tỷ lệ n ≥ 30 (nếu không đủ: ghi "mẫu nhỏ" và hiện n) |
| **EV1** | Engine v5 thuần: `syncLibrary`, `lifecycle`, `hardInvalidation`, `checkRules`, `projectStep`, `reverseProject` | Không | Test từng luật tr. 10–33; tái hiện P3: cách đếm ghim chỉ đổi khi bị vô hiệu thật; không đổi kết quả `buildV4Model` (so băm trên VNINDEX) |
| **EV2** | Thẻ "Bản đồ": Thư viện + Cây cấu trúc + Sơ đồ mẫu hình (13 mẫu SVG) + đường vô hiệu cứng | Không | Cờ tắt: ảnh chụp các thẻ A–G giống main; e2e: chọn cách đếm → cây và sơ đồ đổi đúng |
| **EV3** | Thẻ "Chiếu sóng" + "Tới một mức" + lớp chart đứt nét / dải / vô hiệu cứng (mặc định tắt) | Không | Bộ chiếu từ chối mọi phương án sai luật (test); lớp tắt khi mở; ghim theo nến khi cuộn/thu phóng |
| **EV4** | Gateway: `library` GET/PUT, `bands`, cờ `FEATURE_ELLIOTT_MAP` | **Có** | Cờ tắt → 404; khoá 409; tối đa 20 cách đếm mỗi mã; heap Gateway không tăng quá 10 MB (đo 3 lần) |
| **EV5** | Sổ chiếu sóng ghi tiến `ew-proj-1` (job sau 15:45) + nút "Theo dõi" nối Smart Note | **Có** | Không ghi đè `ew-v4`; mỗi phương án ghi một lần; chấm đúng quy ước (nến chạm cả hai = "cả hai cùng phiên") |
| **EV6** | Kiểm định đặt trước **PJ-r1** khi đủ mẫu | Không | Theo §1; tệp đặt trước commit trước lần chạy |

## 1. Kiểm định đặt trước PJ-r1 (nháp)

- **Câu hỏi:** dải chiếu theo dữ liệu VN có chứa điểm kết thúc thật của sóng chiếu tốt hơn mức Fibonacci của sách không?
- **Dữ liệu:** chỉ sổ ghi tiến `ew-proj-1`, gồm các phương án được ghi **sau** ngày commit tệp đặt trước.
- **Điều kiện chạy:** ≥ 60 phương án đã đóng, từ ≥ 15 mã.
- **Cổng:**
  - **Q1 — độ phủ:** điểm kết thúc thật nằm trong dải 25–75% ở **40–60%** số phương án (dải được hiệu chỉnh đúng).
  - **Q2 — so với sách:** sai số tuyệt đối trung vị (theo %) của trung vị dải nhỏ hơn của mức sách gần nhất, khoảng tin cậy 95% bootstrap không chứa 0.
  - **Q3 — vô hiệu trước:** tỷ lệ phương án bị vô hiệu cứng trước khi chạm điểm kết thúc được công bố, không có cổng (chỉ mô tả).
- **Quy tắc dừng:**
  - Trượt Q1 hoặc Q2 → giữ nhãn MÔ TẢ vĩnh viễn cho bộ chiếu, không chỉnh rồi chạy lại dưới tên PJ-r1.
  - Lần thử mới phải đặt tên mới và đặt trước lại.

## 2. Rủi ro và cách giảm

| Rủi ro | Giảm thiểu |
|---|---|
| Người dùng đọc dải chiếu như dự báo | Nhãn MÔ TẢ cố định; dải hiện cùng n và giai đoạn dữ liệu; không có nút giao dịch |
| Thư viện phình to | Tối đa 20 cách đếm mỗi mã; cách đếm vô hiệu quá 90 ngày tự lưu trữ |
| Gateway nặng thêm (ổ đĩa 82%, heap từng OOM 23/10) | Thư viện tính phía trình duyệt; Gateway chỉ lưu tài liệu nhỏ; đo heap ở EV4 |
| Mẫu nhỏ cho dải (n = 15–16 trên VNINDEX) | EV0 mở rộng sang cổ phiếu; hiện n bên cạnh mỗi dải |
| Trích dẫn sai trang | Test khớp chuỗi tự động với thẻ tài liệu |

## 3. Ước lượng

Đây là ước lượng, chưa phải cam kết: EV0–EV3 khoảng 4–6 PR phía giao diện và dữ liệu; EV4–EV5 cần 2 lần `railway up`. PJ-r1 có thể chạy sớm nhất sau khi sổ ghi tiến có đủ 60 phương án đã đóng; với nhịp hiện tại, việc đó có thể mất nhiều tháng.
