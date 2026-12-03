# Elliott Pro v4: đếm sóng chính xác khung Ngày / Tuần

*03/12/2026 · Người viết: giám đốc dự án kiêm lập trình viên cao cấp · Chỉ tài liệu: không đổi một dòng mã nào.*

## 1. Phạm vi

- **Đối tượng:** khối Elliott Pro trong tab Kỹ thuật › 1. Phân tích kỹ thuật (dock bên phải chart), gồm 6 thẻ: Tổng quan, Kịch bản, Quy tắc, Hiệu quả, Của tôi, Theo sách.
- **Mã liên quan:**
  - Lõi `src/lib/quant-core/elliott/` (engine cũ `elliottGet.js`, engine v3 `v3/*`).
  - Giao diện `ElliottProPanel.tsx`, `ElliottWavePanel.tsx`, `TVChartPanel.tsx`.
  - Bản đóng gói Gateway `backend/src/market/vendor/quantCore.mjs` và sổ kịch bản `backend/src/market/elliott/scenarioLedger.js`.
- **Mục tiêu:** đếm sóng và nhận cấu trúc sóng **đúng và nhất quán** trên khung Tuần và Ngày (khung Tháng dùng làm ràng buộc phía trên). Độ đúng phải **đo được** bằng bộ nhãn chuẩn, không chỉ dựa vào cảm nhận.
- **Không hứa:** Elliott vẫn là **THỬ NGHIỆM**. Đếm đúng hơn không có nghĩa là có lợi thế giao dịch. Các kiểm định E4 và DW4 trước đây KHÔNG ĐẠT. Phần duy nhất đã ĐẠT là sổ kịch bản (MT1 75,1% so với 68,4% ngẫu nhiên, z 3,92).

## 2. Kết luận ngắn

Engine v3 có lõi tốt: phân tích ngữ pháp sóng, luật cứng, kịch bản. Tuy vậy, nó chưa đếm đúng được trên Ngày và Tuần vì 4 lỗi gốc:

1. Dữ liệu quá ngắn.
2. Ngày và Tuần đếm tách rời.
3. Bậc sóng tương đối (gán theo độ sâu phân tích, không theo bậc chuẩn).
4. Điểm số bỏ qua các hướng dẫn trong sách.

Thêm vào đó, giao diện hiện 3 engine cùng lúc với 3 câu chuyện khác nhau. Chi tiết ở [01_RA_SOAT.md](01_RA_SOAT.md).

## 3. Quyết định đã chốt (03/12/2026)

| # | Quyết định |
|---|---|
| D1 | **Bộ nhãn chuẩn:** tôi soạn nháp nhãn VNINDEX Tuần / Ngày, anh duyệt và sửa. Bản anh duyệt là chuẩn để đo. |
| D2 | **Nguồn lịch sử dài:** tôi chọn, xem [02_DU_LIEU_VA_NHAN_CHUAN.md](02_DU_LIEU_VA_NHAN_CHUAN.md) §1. SSI chỉ có từ 02/2020; VNDirect có chỉ số từ 24/08/2017 và cổ phiếu (giá điều chỉnh) từ 2013. **Đoạn VNINDEX 2000–2017 lấy từ DNSE** (công khai, có từ 28/07/2000), ghép nối và đối chiếu chéo với VNDirect và SSI ở các đoạn chồng nhau. |
| D3 | **Engine cũ (GET):** bỏ khỏi chế độ mặc định, chỉ còn trong thẻ "Theo sách" để so sánh. |
| D4 | **Thứ tự:** làm **EW0 (thước đo) + EW1 (dữ liệu dài)** trước. Các bước sau phải cải thiện được số đo của EW0. |
| D5 | **Giao diện:** bố cục theo khuôn Pattern Scanner v2 / Golden SEPA, màu và chữ theo chuẩn QUANTA UI v2. Mẫu tham khảo Refero Styles, Scrolltide, Scroll Shaders, CTA.gallery chỉ lấy **nguyên tắc**, không chép thiết kế. Xem [03_GIAO_DIEN.md](03_GIAO_DIEN.md). |

## 4. Lộ trình tóm tắt

| Bước | Nội dung | Railway |
|---|---|---|
| EW0 | Thước đo: bộ nhãn chuẩn, bộ sinh sóng giả, công cụ chấm điểm, số mốc của engine hiện tại | Không |
| EW1 | Lịch sử dài VNINDEX (2000–nay) và cổ phiếu (2013–nay) trên Gateway; nến Tuần / Tháng thật | **Có** |
| EW2 | Pivot đa thang; neo cách đếm vào cực trị lớn; bỏ cửa sổ trượt | Không |
| EW3 | Bậc sóng tuyệt đối; phân tích lồng Tháng → Tuần → Ngày | Không |
| EW4 | Điểm theo hướng dẫn: động lượng, khối lượng, xen kẽ, kênh, sóng bằng nhau, nhịp 3-7-11 | Có (đóng gói quantCore) |
| EW5 | Giao diện mới: 1 cách đếm chính, 2 cách thay thế, mức vô hiệu, vùng mục tiêu; engine cũ chuyển vào "Theo sách" | Không |
| EW6 | Ổn định cách đếm và mở rộng sổ kịch bản sang khung Tuần | **Có** |
| EW7 | Kiểm định đặt trước EW-r1, quyết định đổi mặc định | Không |

Chi tiết, tiêu chí nghiệm thu và tệp ảnh hưởng: [04_LO_TRINH_NGHIEM_THU.md](04_LO_TRINH_NGHIEM_THU.md).

## 5. Cam kết bảo toàn (áp cho mọi bước)

1. **7 bộ lọc giữ nguyên.** Không đổi engine, tham số, API, `data-testid`, đường "chọn mã → chart". Cột Elliott trong Pattern Scanner / Golden SEPA chỉ được đổi khi EW7 đạt và có cho phép riêng.
2. **Lớp chart mặc định tắt.** Mọi lớp mới (Pinball, vùng cực, kênh, nhãn đa khung) đều tắt khi mở và ghim vào nến.
3. **Sổ kịch bản đang chạy không bị ghi đè.** Phiên bản engine mới ghi với khoá mới (`ew-v4.*`). Sổ `ew-scn-1.0` giữ nguyên để so sánh.
4. **Merge và `railway up` chỉ khi có câu cho phép đích danh.** Mỗi bước 1 PR, kiểm vitest, node test và build trước khi commit.
5. **Không đụng CoTuc / Timeline (khoá F0).**
