# Elliott Pro v5 · Tích hợp và nghiệm thu

[Mục lục](README.md) · [Bài giảng](01-Bai-hoc.md) · [Thuật toán đề xuất](02-Bo-dem.md)

## 1. Bản đối chiếu

Đọc mã từ **origin/main tại a681aa0c** vì checkout gốc e6da1699 còn ở v4. Đường dẫn dưới đây tính từ global-quanta. Không cập nhật nhánh, không sửa mã và đã chạy riêng 28 phép kiểm hàm evaluateLifecycle bằng dữ liệu giả lập trong [biên bản đối soát](04-Doi-soat.md). Chưa chạy toàn bộ ứng dụng. Các nhận xét là kết quả đọc mã, chưa tái hiện lỗi giao diện trên trình duyệt.

| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| Bộ kiểm dở dang chỉ đánh giá điều đã biết, T3 chưa có bộ luật riêng | Trung bình | src/lib/quant-core/elliott/v5/rules.ts:18–55 | Trả thêm độ phủ luật trong lớp trình bày. Không gọi danh sách lỗi rỗng là đã xác minh |
| Điểm hiện có gồm thời gian và giá | Cao | src/lib/quant-core/elliott/v5/types.ts, kiểu Pt | Bổ sung sổ nguồn riêng cho knownAt, extremeId và phiên bản điều chỉnh. Không tự gán knownAt bằng ngày đỉnh |
| Hướng và gốc đo 2, 3 sẵn có | Ghi chú | src/lib/quant-core/elliott/v5/rules.ts:73–84 và project.ts:27–51 | Tái dùng waveSpec và projectStep. Tránh tạo bộ tính Fibonacci thứ hai |
| Các dải thực nghiệm VN cần phân biệt với tỷ lệ bài giảng | Trung bình | src/lib/quant-core/elliott/v5/project.ts:53–63 | Giữ projectBand. Ghi chú rõ nguồn tỷ lệ lý thuyết và phân vị thực nghiệm |
| Số 0 hoặc chữ có thể bị thay bằng trung vị hoặc 1 | Cao | src/components/MainTabs/TaVnIndex/ElliottMapPanel.tsx:279–281 | Để trống mới dùng mặc định. Kiểm hữu hạn, dương, dấu thập phân và hiển thị lỗi trước khi lưu |
| Tra ngược có thể trả kết quả kèm violations | Cao | src/lib/quant-core/elliott/v5/project.ts:66–78 | Giữ dòng sai luật để người dùng xem lý do. Loại khỏi phép hội tụ, không âm thầm xóa |
| Có sẵn đường lưu và ca kiểm thử nền | Ghi chú | backend/src/routes/market.js:1196–1208, backend/src/market/elliott/v5Ledger.js:2–14, src/lib/quant-core/elliott/v5/v5.test.ts:31–92 | Xác minh tương thích dữ liệu cũ trước khi thêm bản ghi mới. Giữ quyền truy cập hiện hành |

### Ba khác biệt cần giữ khi so sánh

- **Mốc bắt đầu.** v5/map.ts:32 và v5/scenarios.ts:24–30 mặc định tính từ điểm neo cuối. backend/src/market/elliott/v5Ledger.js:52–58 lưu loggedAt theo asOf và chấm từ đó. Nếu ngày xác nhận muộn hơn ngày pivot, trạng thái hồi cứu trên màn hình có thể khác sổ. Tách nhãn “Dựng lại theo hình” và “Theo dõi từ lúc ghi nhận”. Không tự nhận loggedAt là thời điểm thị trường thực sự biết dữ liệu.
- **Biên giá.** v3/scenarios.ts:79–85,182–198 dùng chạm cho vô hiệu kịch bản, vượt nghiêm ngặt khi kích hoạt. v5/library.ts:75–79 dùng xuyên nghiêm ngặt khi kiểm trạng thái cây. v4/panelModel.ts:63–74 chọn mốc theo vị trí. Luật hình học của điểm kết thúc kiểm riêng tại v5/rules.ts. Không dùng chung một cờ cho cả ba.
- **Kết quả.** v5Ledger.js:20–27 ghi hit khi có sự kiện target1, miss khi đã kích hoạt rồi bị vô hiệu mà chưa đạt target1, còn lại null. Sổ dừng cập nhật bản ghi đã ở trạng thái kết thúc, kể cả target1. Khi đánh giá lại nhiều nến cùng lúc, phân biệt lịch sử sự kiện với trạng thái cuối. Dùng quy tắc này làm chuẩn v5 riêng, không trộn với chỉ số giao vùng nghiên cứu.

## 2. Trải nghiệm đề xuất

Giữ nguyên điểm vào Kỹ thuật → Phân tích kỹ thuật → Elliott Pro, cờ elliottMap và điều hướng toàn ứng dụng. Dùng bảng chiếu hiện có làm nơi mở chi tiết.

1. **Đang ở đâu?** Hiển thị mã, khung, thời điểm biết dữ liệu, địa chỉ bậc lớn → nhỏ, phương án ưu tiên và trạng thái xác minh. Nhấn một nhãn để xem các nhịp con cùng lý do gán nhãn.
2. **Vì sao đếm như vậy?** Bảng luật liệt kê giá thực tế, phép so sánh, kết quả, điểm còn thiếu. Nhấn vào bất kỳ luật nào để đánh dấu đúng hai đầu hoặc vùng giá liên quan. Một cực trị khác điểm cuối có ký hiệu và chú giải riêng.
3. **Điều gì làm thay đổi kết luận?** Đặt phương án chính và dự phòng cạnh nhau. Mỗi phương án có điều kiện xác nhận, giới hạn cục bộ và giới hạn toàn cấu trúc. Cho ẩn một căn cứ để tính lại vùng giao trong mô phỏng. Không sửa cây đang lưu.
4. **Mục tiêu dựa vào đâu?** Ba mức hồi và ba hệ số chiếu có nút chọn. Đường tạm nét đứt, mốc đã biết nét liền. Từng vùng có số căn cứ sau gộp trùng. Nhấn để xem từng phép tính, sai số, bậc và giờ biết. Không dùng màu làm dấu hiệu duy nhất.
5. **Xem lại theo phiên.** Khi kéo về quá khứ, khóa cùng cutoff cho biểu đồ, cây và kết quả. Trở về hiện tại phải khôi phục đúng mã và lựa chọn. Khi đổi mã hoặc bậc, bỏ phản hồi cũ đến muộn. Lỗi lưu phải giữ bản nháp và cho thử lại.

Ví dụ diễn đạt trên màn hình với chuỗi tăng giả lập của bài 21, trước khi có thêm căn cứ.

> Đang xét sóng 3 từ 110. Đóng cửa cần vượt 120. Mức 142,36 dựa trên một phép đo. Chạm hoặc xuống dưới 110 làm kịch bản này mất hiệu lực. Xét riêng khả năng 2 còn kéo dài. Nếu 2 hồi đến 100, loại cách đếm này. Chưa đủ căn cứ hội tụ.

## 3. Ma trận kiểm thử đề xuất

Các ca dưới đây là tiêu chí cần triển khai. Đối với ca chỉ kiểm một luật, giữ các điều kiện còn lại hợp lệ hoặc xác nhận riêng kết quả của luật đó. Không coi đạt một luật là đạt toàn cây.

| ID | Bài | Dữ kiện hoặc thao tác | Kết quả mong đợi |
|---|---|---|---|
| T01 | 1, 18 | Đổi tiêu đề tin, giữ nguyên giá và cutoff trước tin | Cùng nhãn giá. Không đưa tin tương lai vào diễn giải |
| T02 | 2, 9 | 100,110,105,125,118,130 rồi đổi 118 thành 108 | Bản đầu qua kiểm chồng lấn. Bản sau trượt xung lực chuẩn |
| T03 | 3, 5, 22 | Ngày đã đóng, tuần chưa đóng | Chưa xác nhận tuần. Không tính ngày và tuần là hai nguồn tách biệt |
| T04 | 4, 17 | Đảo chuỗi hợp lệ theo p′ = 300 − p | Vai trò và tỷ lệ giữ nguyên, hướng và bất đẳng thức đổi dấu |
| T05 | 6, 11 | Nhịp hồi 50% sau 1 hoặc sau 5, không có khung cha | Giữ hai nhánh hoặc chờ, không suy ra 3 chắc chắn |
| T06 | 7 | Chạy ba lần phép đếm từ (1,1) | Tổng lần lượt 8, 34, 144. Không sinh lịch đảo chiều |
| T07 | 8, 10 | Đổi nội dung trợ giúp lịch sử | Không đổi điểm xếp hạng hay dự phóng |
| T08 | 12 | 100 → 120 → 110, sau đó 109 rồi 100 | Đến 109 đã mất giả định 3 vì ngưỡng 110 đã bị chạm hoặc xuyên. Nhánh 2 hồi chạm gốc bị loại ở 100 |
| T09 | 13, 14, 16 | Đổi font không hỗ trợ số khoanh tròn, thu nhỏ màn hình | Đọc được bậc và đường dẫn cha con, ID không đổi |
| T10 | 15 | Nhánh sai luật đạt mọi tiêu chí phụ, nhánh còn lại thiếu bằng chứng | Không ưu tiên nhánh sai. Nhánh còn lại ghi rõ thiếu dữ kiện |
| T11 | 19 | A gồm ba nhịp đã xác minh, thử zigzag và flat | Mâu thuẫn zigzag chuẩn. Flat chờ B, C |
| T12 | 19 | W–X–Y–X–Z chưa có bộ kiểm | Không chấm luật tam giác, không mặc định đạt |
| T13 | 20 | Đỉnh 3 bằng 140, cuối 5 cụt bằng 137, gốc 100 | Hồi 50% từ 137 cho 118,5. Giữ 140 làm cực trị |
| T14 | 21 | Hai chuỗi tăng và giảm tại mục 4 tài liệu tính toán | Khớp đủ 12 mức. Chiếu ngược 142,36 và 77,64 đều ra 1,618 |
| T15 | 21 | P₂ = 111 sau 100 → 120 | Hồi 45%, chiếu 1,618 ra 143,36. Không làm tròn về hồi 50% |
| T16 | 21 | Hai phép đo cùng đoạn gốc đổi khung, hoặc hồi 2 và chiếu 3 | Không ghi hai căn cứ hội tụ |
| T17 | 21 | 142,36 và 142,40, ε = 0,05, hai đoạn độc lập đủ điều kiện | Giao 142,35–142,41. Xóa một nguồn trong mô phỏng trả về giả thuyết |
| T18 | 21 | Các khoảng [1,3], [2,4], [3,5] trên lưới 1, rồi đổi khoảng cuối thành [4,5] | Lần đầu có điểm chung 3. Lần sau không có nhóm ba |
| T19 | 21 | Giao [142,36 → 142,39] với lưới 0,05 | Không có bước giá hợp lệ trong giao |
| T20 | 21 | Rỗng, 0, chữ, vô cực, 1,618 với dấu phẩy thập phân | Chỉ rỗng được mặc định, ba đầu vào lỗi bị chặn, cuối ra 1.618 |
| T21 | 21 | Mức tra ngược có vi phạm luật | Có giải thích nhưng không tham gia hội tụ |
| T22 | 21 | Nến cao 121, đóng 119 với ngưỡng 120 | Chưa kích hoạt theo giá đóng cửa |
| T23 | 21 | Sau kích hoạt, chưa đạt đích, nến vừa xuyên mức vô hiệu vừa chạm đích, thiếu dữ liệu nhỏ hơn | V5 vô hiệu. Nghiên cứu ghi mơ hồ, không cộng thành công |
| T24 | 21 | Đã kích hoạt rồi hết hạn không chạm đích, cấu trúc hợp lệ | V5 ghi outcome null. Nghiên cứu yêu cầu kiểm lại. Giữ dự báo cũ và trạng thái luật riêng |
| T25 | 23 | L₁ = 20, L₃ = 15, L₅ lần lượt 16 và 15 | Ca đầu vi phạm luật ngắn nhất, ca sau không vi phạm riêng luật này |
| T26 | 23 | Đặt đường chéo tại 3, rồi thay bằng dữ liệu con chưa biết | Trường hợp đầu bị loại, sau chờ dữ liệu |
| T27 | 3, 22 | Pivot cần thêm hai nến, chạy lại ngay trước và sau xác nhận | Không dùng trước knownAt. Thêm dữ liệu tương lai không đổi kết quả snapshot cũ |
| T28 | 11, 18 | Thiếu nến, trùng phiên khác giá, thay hệ số điều chỉnh | Cách ly đoạn lỗi hoặc tạo phiên bản mới, không nối chuỗi sai |
| T29 | 15, 16 | Đổi mã nhanh, phản hồi mã cũ đến sau, mở lại bản đã lưu | Không trộn giá hoặc kịch bản. Khôi phục đúng nguồn và phiên bản |
| T30 | 20, 23 | Cuối 4 nằm ngoài vùng 1 nhưng râu nến bên trong 4 chạm vùng 1 | Báo mâu thuẫn kể cả khi chỉ nhìn điểm cuối thấy hợp lệ |
| T31 | 12 | Tăng 100 → 120 → 110, low = 110 đúng tại ngưỡng. Giảm 120 → 100 → 110, high = 110 | Vô hiệu cả hai kịch bản. Riêng phép kiểm xuyên P₂ của cây chưa vi phạm |
| T32 | 21 | Tăng với close = 120, giảm với close = 100, không chạm vô hiệu | Cả hai chờ. Khi vượt nghiêm ngặt mới kích hoạt. Không chấm đích trên nến kích hoạt |
| T33 | 12 | Giữa sóng 2 có low 99 khi P₀ = 100 hoặc high 121 khi P₀ = 120, cuối 2 ở 110 | Bản kiểm toàn đoạn đề xuất loại cả hai nếu thứ tự rõ. Nếu chung nến và thiếu thứ tự thì chờ |
| T34 | 15 | Ba nhánh chỉ có tiêu chí chung từng cặp theo ví dụ mục 3 của bộ đếm | Không có chu trình xếp hạng. Đồng hạng do thiếu tiêu chí chung toàn nhóm |
| T35 | 16, 21 | Mục tiêu 5 con và 3 cha giá gần nhau nhưng khác nhánh hoặc khoảng thời gian không giao | Không hội tụ. Cùng điểm cuối phải có đường dẫn và khoảng thời gian tương thích |
| T36 | 22 | Giá vượt ngưỡng sau pivot nhưng trước khi biết và lưu, rồi không vượt lại | Hiển thị chênh lệch hồi cứu. Sổ nghiên cứu không kích hoạt hồi tố |
| T37 | 21 | Chờ 60 rồi 61 nến. Sau kích hoạt theo dõi 120 rồi 121 nến chưa đạt đích | V5 hết hạn ở 61 hoặc 121 nếu không có sự kiện ưu tiên. Kích hoạt ở 61 hoặc đạt đích ở 121 vẫn được xử lý trước hết hạn |
| T38 | 13, 14 | Mở và ghi lại dữ liệu bảy bậc với lưới chín bậc | Không dịch khóa, thứ tự tương đối và nhãn lưu cũ. Không ép hai bậc mới vào kiểu cũ |
| T39 | 21 | Sau kích hoạt, nến nhảy qua cả vùng, low 143 với đích 142,36 và biên trên 142,41 | V5 đạt ngưỡng target1. Nghiên cứu báo GAP, không xác nhận giao vùng |
| T40 | 21 | Hai kịch bản có sai số tuyệt đối 2 và 3, L₁ tương ứng 10 và 30 | Trung vị của 0,2 và 0,1 là 0,15 |

Bộ mở rộng [T41–T60](06-Kiem-thu-kenh.md) áp dụng khi tích hợp công cụ dài hạn. Chạy lại các ca nền T01–T40 khi tắt và bật bộ mở rộng để phát hiện hồi quy.

## 4. Cách chứng minh cải tiến

**Mốc so sánh.** Đóng băng phiên bản v5, danh sách mã theo từng ngày, lịch sàn, dữ liệu điều chỉnh đúng thời điểm, quy tắc pivot và khoảng đánh giá. Chạy song song bản cũ, bản có kiểm cấu trúc và bản có thêm hội tụ. Tách nhóm tăng, giảm, đi ngang, thanh khoản và sàn. Không chỉ chọn các mã còn tồn tại hôm nay.

**Thiết kế kiểm định.** Chia thời gian thành các cửa sổ phát triển, hiệu chỉnh rồi kiểm tra sau cùng. Bỏ mẫu có kỳ đánh giá chồng ranh giới. Khóa số phiên theo dõi, dung sai, chính sách nến mơ hồ và số lần chọn tham số trước khi mở tập cuối. Đánh giá từng đích đã chọn trước, không lấy đích tốt nhất sau khi nhìn giá. Gom dự phóng lặp lại của cùng kịch bản thành một sự kiện.

| Chỉ tiêu | Cách đọc |
|---|---|
| Độ phủ | Số lần đủ căn cứ công bố chia số lần có dữ liệu hợp lệ. Báo riêng tỷ lệ dữ liệu lỗi |
| Mức từ chối | Tách không đủ dữ liệu, chưa phân giải và vi phạm luật. Không gộp vào dự báo đúng |
| Giao vùng trước vô hiệu | H / (H + V + E) với H giao vùng trước vô hiệu, V vô hiệu trước giao, E hết hạn chưa giao. Chỉ xét từ nến sau kích hoạt. Tách riêng mơ hồ, nhảy qua vùng, chưa đáo hạn và chưa kích hoạt. Công bố cả số lượng bị tách và chỉ số thận trọng H / (H + V + E + mơ hồ + nhảy qua vùng), mỗi sự kiện chỉ thuộc một nhóm. Mẫu số 0 ghi chưa đủ mẫu |
| Sai số điểm kết thúc | Tính eᵢ = abs(giá cuối chuẩnᵢ − tâm vùngᵢ) / L₁ᵢ cho từng mẫu có L₁ᵢ > 0 và điểm cuối xác minh được, rồi lấy trung vị của eᵢ. Báo số bị loại |
| Độ ổn định | Tỷ lệ đổi nhánh ưu tiên khi có nến mới. Số lần sửa ngược snapshot cũ phải bằng 0 |
| Giá trị tăng thêm | So sánh từng cặp trên cùng mã và mốc thời gian, đồng thời công bố độ phủ và bề rộng vùng. Ước lượng khoảng bất định theo khối thời gian để hạn chế đếm trùng |

**Điều kiện bàn giao.** Phải qua các ca chức năng và hồi quy v5, không rò dữ liệu tương lai, không tạo hội tụ giả, đọc được bản cũ và có thể tắt phần mở rộng mà không mất dữ liệu. Chỉ thay thứ tự mặc định sau khi có kết quả ngoài mẫu và tiêu chí chấp nhận đã khóa. Nếu chưa chứng minh cải thiện, giữ phần mới ở chế độ diễn giải.

**Trình tự triển khai sau khi duyệt.** P0 khóa dữ liệu và xử lý đầu vào. P1 bổ sung luật vị trí, địa chỉ bậc và điểm kết thúc chuẩn. P2 thêm bảng phép đo, vùng hội tụ và mô phỏng. P3 chạy phát lại theo phiên, kiểm tra trực quan trên máy tính và điện thoại, đối chiếu ngoài mẫu và diễn tập quay lại v5. Mỗi bước có thể dừng độc lập. Không tự đưa lên môi trường chính thức.
