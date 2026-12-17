# Tab Vĩ mô — kế hoạch phần còn lại (T-041)

**17/12/2026 · bản đề xuất, chờ duyệt.** Tài liệu này nối tiếp:
- T-039, gồm 7 PR từ #582 đến #590; kế hoạch ở [`00_KE_HOACH.md`](00_KE_HOACH.md), nghiệm thu ở [`01_NGHIEM_THU.md`](01_NGHIEM_THU.md);
- T-040, sửa 16 lỗi rà soát ở #591.

Danh sách việc lấy từ mục 5 của tệp nghiệm thu: những phần GPT đã đề xuất nhưng nằm ngoài 7 PR.

## 1. Ràng buộc giữ nguyên

- Chỉ đổi giao diện. Không đổi API, dữ liệu hay công thức. Không thêm điểm số, xác suất hay tín hiệu mua bán. Vĩ mô chỉ mô tả bối cảnh.
- Chuẩn kính của T-039 và các luật trong `vimoUiStandard.test.ts` vẫn áp dụng:
  - chữ từ 11px trở lên, kể cả chữ trong SVG sau khi co giãn (bài học từ T-040 #15);
  - không cyan, không nút trắng, không in hoa;
  - mỗi ý nghĩa một màu.
- Mỗi PR có test lỗi trên mã cũ và E2E ở 1920px và 390px.
- Không phát thêm yêu cầu khi mở Tổng quan. PR-07 đo được 26 yêu cầu, trong đó 8 thuộc nhóm vĩ mô; mức này không được tăng.

## 2. Dữ kiện đã kiểm (17/12)

| Dữ kiện | Kết quả | Ý nghĩa cho kế hoạch |
|---|---|---|
| `/api/macro/series?tail=N` | Nhận N từ 0 đến 120 (`macro-api.ts:382`). Với `tail=120`: 51 KB, 0,46 giây; với `tail=25`: 17 KB | Bàn phân tích B lấy được 10 năm lịch sử mà không đổi API |
| Số chuỗi | 18 chuỗi. 11 chuỗi có số liệu: CPI, EX, DXY, FED, OIL, VNINDEX, VN30 (120 tháng) và 4 chỉ số VN (96 tháng). 7 biến chưa có nguồn: IR, M2, CREDIT, FDI, EXPORT, IO, PMI | B phải hiện rõ "chưa có nguồn", không ước lượng thay thế |
| Thư viện đồ thị | Đã có `lightweight-charts` 4.2 | Không cài thêm gói |
| Thanh tab con | `GlassSubtabs` dùng chung cho 5 tab. Trên điện thoại cuộn ngang và không tự đưa tab đang chọn vào tầm nhìn (`q-glass.css:190`) | Sửa ở thành phần chung thì cả 5 tab cùng được lợi; xem D2 |
| Phân tích chuyên sâu | `EventResearchWorkspace` gồm H1/H2, ESA (độ trễ 700ms), sức mạnh dẫn dắt và sự kiện vĩ mô, đang nằm trong Event Radar | Chuyển sang tab Mô hình là PR riêng; xem D1 |

## 3. Lộ trình PR

| PR | Nội dung | Nghiệm thu |
|---|---|---|
| **T41-1** Thanh tab con trên điện thoại | `GlassSubtabs` tự cuộn tab đang chọn vào tầm nhìn khi mở trang và khi đổi tab. Mép phải mờ dần để báo còn tab phía sau. Không đổi tên tab | Ở 390px, tab đang chọn hiện trọn vẹn trên cả 5 tab dùng `GlassSubtabs`. Phím mũi tên vẫn chạy. E2E cả 5 tab |
| **T41-2** Tổng quan: lỗi, trống, ⓘ chung | Khi lỗi: `GlassAlert` kèm nút **Thử lại**, gọi lại đúng khoá SWR. Gắn cho Nhịp vĩ mô, lịch xem trước, bản tin trong nước và dòng trạng thái. Khi thiếu chỉ số: vẫn giữ khung thẻ, ghi "Chưa có số liệu kỳ này" kèm độ phủ. Nút ⓘ ở dòng trạng thái giải thích "cũ" (hơn 3 tháng), "chậm công bố", "giá ngày" và "đủ kỳ" | Bấm Thử lại phát đúng 1 yêu cầu cho khoá đó. Có test cho thẻ trống và thẻ lỗi. Không tăng số yêu cầu khi mở trang |
| **T41-3** Tổng quan: đồ thị tại chỗ và các mục gập | Bấm vào một thẻ thì mở đồ thị 24 tháng ngay dưới dải thẻ: có trục, rê chuột xem giá trị và kỳ, bấm lại để đóng, mỗi lúc chỉ mở một thẻ, dùng được bằng bàn phím. Thêm 3 mục gập: **Diễn biến** (bảng 12 tháng của 6 chỉ số), **Nguồn** (nguồn từng chỉ số), **Phương pháp** (cách tính đ%, %, "cũ", giá ngày). Dùng lại dữ liệu `tail=25` đã tải | Không phát yêu cầu mới. Chữ trong đồ thị từ 11px ở 390px. Escape đóng đồ thị và trả tiêu điểm về thẻ |
| **T41-4** Sự kiện và tin: dòng thời gian (phương án C) | Đầu tab là dòng thời gian 3 nhóm: **Sắp công bố** (lịch 60 ngày), **Hôm nay** (mốc hôm nay, cảnh báo số liệu, tin trong ngày), **Tin mới** (7 ngày, từ Event Radar). Lọc theo VN / Thế giới và theo loại. Radar 2D, danh sách sự kiện và lịch engine giữ nguyên bên dưới. Nguồn dữ liệu: `catalyst-events`, `event-radar`, `domestic-events`, đều đã tải sẵn | Không tăng số yêu cầu so với hiện tại (29). Mỗi mục có nhãn nguồn và ngày đăng. Lịch đầy đủ chỉ còn một chỗ |
| **T41-5** Mô hình: bàn phân tích (phương án B) | Cột trái liệt kê 18 chuỗi theo nhóm (biến / chỉ số VN), kèm độ phủ và kỳ cuối. Chọn một chuỗi để xem đồ thị 120 tháng (`lightweight-charts`), bảng 12 kỳ gần nhất, nguồn và chất lượng dữ liệu (từ `/api/macro/source`, đã có), cùng giới hạn diễn giải. Chuỗi chưa có nguồn ghi rõ là chưa có, không vẽ. Phần định lượng cũ (nhiệt kế, ma trận, chế độ, kịch bản, báo cáo) giữ bên dưới | Chỉ thêm 1 yêu cầu (`tail=120`), và chỉ khi mở tab Mô hình. Lựa chọn lưu trên URL (`modelSeries=CPI`). Ở 390px danh sách chuỗi gập thành ô chọn |
| **T41-6** Chuyển "Phân tích chuyên sâu" sang Mô hình *(nếu D1 duyệt)* | `EventResearchWorkspace` (H1/H2, ESA, dẫn dắt) chuyển thành mục con của tab Mô hình. Nút "Phân tích chuyên sâu →" trên thẻ sự kiện chuyển sang tab Mô hình, mang theo mã và thời điểm công bố. Event Radar chỉ còn danh sách. Giá trị "research" cũ trong localStorage được bỏ qua | Độ trễ ESA vẫn 700ms (test hiện có). Từ thẻ sự kiện mở đúng mã. Các URL cũ vẫn mở đúng tab. Phần nghiên cứu chỉ tải khi mở |
| **T41-7** Hồi quy, đếm lại, rà soát độc lập | Lặp lại phương pháp của `01_NGHIEM_THU.md`: đếm trong mã nguồn, đo trên trang (có cả chữ SVG), đếm yêu cầu theo tab con. Sau đó giao một cố vấn rà soát chỉ đọc | Không luật nào lùi lại. Mọi phát hiện được xác minh và ghi vào TASKS.md |

Thứ tự đề xuất là T41-1 → 2 → 3 → 4 → 5 → 6 → 7. Ba PR đầu nhỏ và ít rủi ro. T41-4 và T41-5 là hai PR lớn nhất. T41-6 phụ thuộc D1.

## 4. Quyết định cần chủ dự án

| # | Câu hỏi | Khuyến nghị | Đánh đổi |
|---|---|---|---|
| D1 | Có chuyển H1/H2 và ESA từ Event Radar sang Mô hình không? | **Có.** H1/H2 và ESA là nghiên cứu theo mã, đúng tinh thần "Mô hình và giả thuyết"; Event Radar gọn lại chỉ còn tin | Nút trên thẻ sự kiện sẽ nhảy sang tab khác. Người quen vị trí cũ phải đổi thói quen |
| D2 | Sửa thanh tab con ở thành phần dùng chung `GlassSubtabs` (ảnh hưởng 5 tab) hay chỉ trong tab Vĩ mô? | **Dùng chung.** Cùng một lỗi, sửa một lần | Phải chạy E2E cả 5 tab trong T41-1 |
| D3 | Có cần công tắc `FEATURE_*` không? | **Không.** Làm như T-039: chỉ đổi giao diện, lên thẳng dinhtuan-ck | Không tắt nhanh được; nếu lỗi thì sửa tiếp hoặc revert PR |

## 5. Ngoài phạm vi

- Tìm nguồn mở cho 7 biến còn thiếu (IR, M2, CREDIT, FDI, EXPORT, IO, PMI). Việc này đổi dữ liệu nên cần kế hoạch riêng.
- Mọi chỉ báo, điểm số hay cảnh báo mới dựa trên vĩ mô. Những thứ này cần prereg và kiểm định trước.
- Tab Tác động: giữ nguyên bản #577–#580 đã làm, cùng các sửa của T-040.
