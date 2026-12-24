# Elliott Pro v5 · Bản đồ cấu trúc sóng: tổng quan đặc tả

*24/12/2026 · T-220 · Chỉ tài liệu và một script nghiên cứu: chưa đổi mã chạy thật.*

## 1. Yêu cầu

Thêm vào bảng Elliott Pro (tab Kỹ thuật › Phân tích kỹ thuật) một **biểu đồ cấu trúc sóng**, có cấu trúc giống các ảnh mẫu anh gửi (danh sách cách đếm có vòng đời, cây cấu trúc theo bậc, sơ đồ "cách hoạt động", bộ chiếu sóng kế tiếp, đường vô hiệu cứng). Tham khảo tài liệu dự án ở Phòng chat AI, đưa ra ý tưởng sáng tạo, kiểm chứng rồi viết đặc tả.

Ảnh mẫu chỉ dùng để lấy **nguyên tắc tương tác**. Giao diện theo chuẩn QUANTA UI v2 của dự án, không sao chép bố cục, tên gọi hay màu của sản phẩm trong ảnh.

## 2. Kết luận ngắn

1. **Ý tưởng mạnh nhất có bằng chứng: "thư viện cách đếm có vòng đời".**
   - Khi đi tiến 2 năm gần nhất (101 bước, mỗi bước 5 phiên), cách đếm chính của engine v4.2 lật **1,2 lần mỗi 20 bước**.
   - Nhưng **96% số lần**, cách đếm mới đã nằm sẵn trong bộ 3 cách đếm của bước trước.
   - Vì vậy giao diện nên giữ ổn định cách đếm anh đang theo dõi (ghim), còn thứ hạng chỉ là thông tin phụ. Không nên đổi câu chuyện mỗi khi engine xếp lại.
   - Đây là lời giải trực tiếp cho cổng G5 (độ lật) mà EW-r1 đã trượt.
2. **Mục tiêu Fibonacci "theo sách" đúng về tâm nhưng quá kém chính xác để làm một mức giá** (vòng 2, [06](06_VONG2_ANH_SACH_KIEM_CHUNG.md); vòng 1 chỉ có 15 cấu trúc nên kết luận sai "không dồn cụm").
   - Trên 31 mã, dữ liệu trước 2025, mức sách **có dồn cụm nhẹ**: zigzag thuần chỉ hơn ngẫu nhiên khoảng 2 điểm %.
   - Kiểm ngược (học trước 2020, thử 2020–2024): dự báo một mức lệch khoảng **khoảng 25–70% (sai số |ln| 0,26–0,52, tức thấp hơn 23–41% hoặc cao hơn 30–68%)**, sách và trung vị VN ngang nhau.
   - Trái lại, **dải 25–75% phủ đúng 45–51%**, tức đã hiệu chỉnh tốt.
   - Vì vậy bộ chiếu sóng hiện **dải đã kiểm độ phủ**; mức sách chỉ là tâm tham chiếu có số trang.
3. **Điểm mạnh nhất của Elliott Pro v3 beta là lớp kịch bản có kích hoạt, không phải cây v3** (vòng 3, [07](07_TICH_HOP_V3.md); 31 mã, đi tiến 2016–2024, dữ liệu trước 2025).
   - Tái lập được: kịch bản v3 đã kích hoạt đạt MT1 **69,9%** so với chuẩn ngẫu nhiên 66,7% (z = 5,38), cả hai giai đoạn đều dương.
   - Lợi thế nằm ở **bước chờ kích hoạt bằng giá đóng cửa**: vào ngay không chờ thì lợi thế mất (z = −0,18 so với chuẩn giả).
   - Gắn cùng lớp đó lên **cây v4.2** vẫn hơn chuẩn ngẫu nhiên (52,4% so với 48,5%, z = 3,79), nhưng **chưa** hơn chuẩn giả cùng hình học (z = 1,10). Riêng v3 cũng chỉ z = 1,79, thấp hơn EP5.
   - Vì vậy v5 tích hợp lớp kịch bản (I-1, I-2), bắt buộc hai chuẩn so sánh (I-3), giữ v3 beta làm engine thứ hai (I-4). Lớp mới phải qua kiểm định đặt trước **SC-r1**.
   - **Không** dùng "đồng thuận v3 × v4.2" làm tín hiệu: chênh lệch không có ý nghĩa.
4. **Mọi thứ vẫn là MÔ TẢ.**
   - EW-r1 đã KHÔNG ĐẠT nên nhãn "MÔ TẢ · chưa kiểm định" giữ nguyên.
   - Bộ chiếu sóng mới phải qua một kiểm định đặt trước riêng (PJ-r1) trên sổ ghi tiến mới được bỏ nhãn.

## 3. Bộ tài liệu

| Tệp | Nội dung |
|---|---|
| [01_RA_SOAT.md](01_RA_SOAT.md) | Rà soát bảng Elliott Pro hiện tại (mã + giao diện) |
| [02_Y_TUONG.md](02_Y_TUONG.md) | Phân tích ảnh mẫu, tài liệu dự án và 9 ý tưởng |
| [03_KIEM_CHUNG.md](03_KIEM_CHUNG.md) | Ba phép kiểm chứng trên dữ liệu thật, số liệu và giới hạn |
| [04_DAC_TA.md](04_DAC_TA.md) | Đặc tả giao diện, dữ liệu, engine, API, cờ |
| [05_LO_TRINH.md](05_LO_TRINH.md) | Lộ trình EV0–EV6, tiêu chí nghiệm thu, kiểm định PJ-r1 |
| [06_VONG2_ANH_SACH_KIEM_CHUNG.md](06_VONG2_ANH_SACH_KIEM_CHUNG.md) | Vòng 2: 13 ảnh mẫu mới, toàn bộ sách trong kho, kiểm chứng trên 31 mã (đính chính vòng 1) |
| [07_TICH_HOP_V3.md](07_TICH_HOP_V3.md) | Vòng 3: rà soát Elliott Pro v3 beta, điểm mạnh, kiểm ngược khi tích hợp lên v4.2, thay đổi I-1..I-6 |

Script tái lập số liệu: `scripts/elliott-v5-research.ts` (vòng 1), `scripts/elliott-v5-research2.ts` (vòng 2) và `scripts/elliott-v5-research3.ts` (vòng 3, khoảng 8 phút), chạy bằng `npx vite-node`.

## 4. Quyết định cần anh chốt

| # | Câu hỏi | Đề xuất |
|---|---|---|
| D1 | Vị trí bảng mới | Thẻ con mới **"Bản đồ"** trong Elliott Pro (cạnh A–G), không thay các thẻ hiện có |
| D2 | Mục tiêu chiếu sóng | Dải theo dữ liệu VN là chính; mức sách là vạch tham chiếu có số trang |
| D3 | Bộ mẫu để tính dải | VNINDEX + cổ phiếu bậc Lõi, **chỉ dữ liệu trước 2025** (giai đoạn khoá theo CLAUDE.md) |
| D4 | Cách đếm ghim | Mỗi tài khoản lưu riêng trên Gateway (bảng `elliott/counts` có sẵn), tối đa 20 cách đếm mỗi mã |
| D5 | OCR tài liệu "SongElliot" (34 trang bản chụp) | Làm ở EV0 nếu anh cho phép dùng công cụ OCR miễn phí chạy cục bộ; nếu không, bỏ qua |
| D6 | Phản biện bằng AI (Hội đồng phương pháp) | Để sau, giữ cờ `FEATURE_BRAIN_COUNCIL` tắt |
| D7 | Mở rộng nhãn chuẩn **gold-2** (8 mã lớn khung Tuần + VNINDEX Ngày 2008–2019) để chứng minh tăng độ đúng của cách đếm | Tôi soạn nháp, anh duyệt (giống D1 của v4) |
| D8 | Thử tiêu chí "sóng mở rộng" và "luân phiên họ mô hình" trong kiểm định đặt trước **EW-r2** | Chỉ sau khi gold-2 được duyệt |
| D9 | Tích hợp lớp kịch bản v3 vào v5 (I-1..I-6, tệp 07) và kiểm định **SC-r1** | Theo chỉ đạo 24/12 "quyết theo ý tưởng mới": đã đưa vào đặc tả; SC-r1 chạy khi sổ `ew-scn-v5` đủ mẫu |

## 5. Cam kết bảo toàn

1. **Sau cờ riêng.** Toàn bộ chạy sau `FEATURE_ELLIOTT_MAP`, mặc định tắt. Khi cờ tắt, mọi thứ y như main hiện tại.
2. **Lớp chart tắt mặc định.** Mọi lớp chart mới mặc định tắt và ghim theo nến.
3. **Không đổi engine.** Không đổi engine v4.2, `GUIDE_WEIGHTS_V1`, sổ `ew-v4`, 7 bộ lọc, hay các tệp `*Defs.js` khoá băm.
4. **Không đụng tab khác.** Không chạm CoTuc/Timeline (khoá F0) và không ảnh hưởng tab khác.
5. **Câu cho phép riêng.** Merge, `railway up` và bật cờ, mỗi việc cần câu cho phép đích danh.
