# 05 · Lộ trình, nghiệm thu và kiểm định PJ-r1

Mỗi bước là 1 PR, sau cờ `FEATURE_ELLIOTT_MAP` (tắt).
- **Trước khi commit:** chạy `tsc`, `vitest`, `node --test` backend và `lint:ui` (không nâng trần).
- **Mỗi lỗi sửa phải có test lỗi trên mã cũ.**

| Bước | Nội dung | Railway | Nghiệm thu |
|---|---|---|---|
| **EV0** | Dữ liệu tham chiếu: (a) `bands-v1.json` từ VNINDEX + cổ phiếu bậc Lõi, chỉ dữ liệu **< 2025**, có băm; (b) `citations-v1.json` từ tài liệu dd422e; (c) OCR "SongElliot" nếu D5 cho phép | Không | Băm ghi trong PR; mỗi trích dẫn khớp chuỗi; mỗi loại tỷ lệ n ≥ 30 (nếu không đủ: ghi "mẫu nhỏ" và hiện n) |
| **EV1** | Engine v5 thuần: `syncLibrary`, `lifecycle`, `hardInvalidation`, `checkRules`, `projectStep`, `reverseProject`, `scenariosForCount`, `scoreTwoBaselines` (tệp 07 I-1, I-3) | Không | Test từng luật tr. 10–33; tái hiện P3: cách đếm ghim chỉ đổi khi bị vô hiệu thật; không đổi kết quả `buildV4Model` (so băm trên VNINDEX); `scenariosForCount` cho cùng kịch bản như `scenariosFromTree` trên cùng nút; tái lập số §4.1 của tệp 07 bằng script vòng 3 |
| **EV2** | Thẻ "Bản đồ": Thư viện + Cây cấu trúc + Sơ đồ mẫu hình (13 mẫu SVG) + đường vô hiệu cứng | Không | Cờ tắt: ảnh chụp các thẻ A–G giống main; e2e: chọn cách đếm → cây và sơ đồ đổi đúng |
| **EV3** | Thẻ "Chiếu sóng" + "Tới một mức" + lớp chart đứt nét / dải / vô hiệu cứng (mặc định tắt) | Không | Bộ chiếu từ chối mọi phương án sai luật (test); lớp tắt khi mở; ghim theo nến khi cuộn/thu phóng |
| **EV4** | Gateway: `library` GET/PUT, `bands`, cờ `FEATURE_ELLIOTT_MAP` | **Có** | Cờ tắt → 404; khoá 409; tối đa 20 cách đếm mỗi mã; heap Gateway không tăng quá 10 MB (đo 3 lần) |
| **EV5** | Sổ chiếu sóng ghi tiến `ew-proj-1` (job sau 15:45) + sổ kịch bản theo cách đếm `ew-scn-v5` + nút "Theo dõi" nối Smart Note | **Có** | Không ghi đè `ew-v4` hay sổ `ew-scn-1.0` của v3; mỗi phương án / kịch bản ghi một lần; vòng đời có kích hoạt theo giá đóng cửa (I-2); chấm đúng quy ước (nến chạm cả hai = vô hiệu, như v3) |
| **EV6** | Kiểm định đặt trước **PJ-r1** khi đủ mẫu | Không | Theo §1; tệp đặt trước commit trước lần chạy |
| **EG1** | Nhãn chuẩn **gold-2** (D7): nháp nhãn 8 mã lớn khung Tuần + VNINDEX Ngày 2008–2019; anh duyệt; băm | Không | Mỗi mã ≥ 2 xung lực hoàn chỉnh có nhãn; tách trong mẫu / ngoài mẫu theo ngày TRƯỚC khi chấm |
| **EG2** | Kiểm định đặt trước **EW-r2** (D8): thêm tiêu chí `extension` + luân phiên họ mô hình vào điểm hướng dẫn | Không | Cổng ở §1b |

## 1. Kiểm định đặt trước PJ-r1 (nháp)

- **Câu hỏi:** dải chiếu theo dữ liệu VN có chứa điểm kết thúc thật của sóng chiếu tốt hơn mức Fibonacci của sách không?
- **Dữ liệu:** chỉ sổ ghi tiến `ew-proj-1`, gồm các phương án được ghi **sau** ngày commit tệp đặt trước.
- **Điều kiện chạy:** ≥ 60 phương án đã đóng, từ ≥ 15 mã.
- **Cổng:**
  - **Q1 — độ phủ:** điểm kết thúc thật nằm trong dải 25–75% ở **40–60%** số phương án (dải được hiệu chỉnh đúng).
  - **Q2 — so với sách:** sai số tuyệt đối trung vị (theo %) của trung vị dải nhỏ hơn của mức sách gần nhất, khoảng tin cậy 95% bootstrap không chứa 0.
  - **Q3 — vô hiệu trước:** tỷ lệ phương án bị vô hiệu cứng trước khi chạm điểm kết thúc được công bố, không có cổng (chỉ mô tả).
  - **Q4 — hai chuẩn so sánh (tệp 07, I-3):** tỉ lệ đạt của phương án ĐÃ KÍCH HOẠT phải hơn **cả** chuẩn ngẫu nhiên **và** chuẩn giả cùng hình học, mỗi phép z ≥ 1,96. Chỉ để báo cáo, không thay Q1 / Q2.
- **Quy tắc dừng:**
  - Trượt Q1 hoặc Q2 → giữ nhãn MÔ TẢ vĩnh viễn cho bộ chiếu, không chỉnh rồi chạy lại dưới tên PJ-r1.
  - Lần thử mới phải đặt tên mới và đặt trước lại.

## 1b. Kiểm định đặt trước EW-r2 (nháp, chỉ sau gold-2)

- **Câu hỏi:** thêm hai tiêu chí "có sóng mở rộng" và "luân phiên họ mô hình" có làm cách đếm đúng hơn không?
- **Cấu hình:** trọng số chốt trên phần trong mẫu của gold-2 và dữ liệu giả, **trước** khi chấm ngoài mẫu. Ghi mã băm cấu hình vào tệp đặt trước.
- **Cổng:**
  - **R1:** M2 nhãn đúng ngoài mẫu tăng ≥ 10 điểm % so với ew-v4.2 trên cùng gold-2.
  - **R2:** M5 lật mỗi 20 bước không tăng.
  - **R3:** M7 vi phạm luật cứng = 0.
  - **R4:** 7 bộ lọc không đổi kết quả.
- **Quy tắc dừng:** trượt → giữ ew-v4.2 làm mặc định, không chỉnh rồi chạy lại dưới tên EW-r2.

## 1c. Kiểm định đặt trước SC-r1 (nháp): lớp kịch bản trên cây v4.2

- **Câu hỏi:** kịch bản `ew-scn-1.0` sinh trên cây v4.2 (I-1) có đạt MT1 trước vô hiệu nhiều hơn cả hai chuẩn so sánh không?
- **Vì sao cần:** kiểm ngược vòng 3 (tệp 07 §4.1) cho z = 3,79 so với chuẩn ngẫu nhiên nhưng chỉ z = 1,10 so với chuẩn giả, và giai đoạn 2016–2019 yếu. Chưa đủ để bỏ nhãn.
- **Dữ liệu:** chỉ sổ ghi tiến `ew-scn-v5`, kịch bản ghi **sau** ngày commit tệp đặt trước. Toàn bộ universe Siêu Quét + VNINDEX.
- **Điều kiện chạy:** ≥ 300 kịch bản đã kích hoạt và đã đóng, từ ≥ 30 mã.
- **Cổng:**
  - **S1:** z ≥ 1,96 so với chuẩn ngẫu nhiên.
  - **S2:** z ≥ 1,96 so với chuẩn giả cùng hình học (5 điểm giả mỗi kịch bản, hạt giống ghi trong tệp đặt trước).
  - **S3:** t cụm theo mã × tháng ≥ 1,96.
- **Không thuộc phép thử:** lọc theo mẫu, huy hiệu đồng thuận v3 × v4.2 (tệp 07 §4.3), đổi thời hạn 60 / 120 phiên.
- **Quy tắc dừng:** trượt → lớp kịch bản v5 giữ nhãn MÔ TẢ; chế độ v3 beta giữ nguyên làm nguồn kịch bản có sổ; không chỉnh rồi chạy lại dưới tên SC-r1.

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
