# Elliott Pro v5.1 · Wave School và Channel Investor

**Hồ sơ nghiên cứu ngày 31/12/2026** · Kỹ thuật → Phân tích kỹ thuật → Elliott Pro. [Kỹ thuật và vận hành](08-Tich-hop.md) · [Nghiệm thu T01–T76 và kết quả ngoài mẫu](09-Nghiem-thu-EW-51.md) · [Ảnh thành phần React](study-1440.png).

[Mở bản mẫu tương tác v5.1](preview/index.html) · [Hướng dẫn và giới hạn](preview/README.md) · [Máy tính](preview/1440.png) · [Điện thoại](preview/390.png)

## Đọc theo mục đích

1. [Học và thực hành đếm sóng, bài 1–23](01-Bai-hoc.md). Mỗi bài có diễn giải, bài tập hoặc phản ví dụ và yêu cầu áp dụng. Tên tiếng Việt do người biên soạn đặt.
2. [Đặc tả bộ đếm, phép chiếu và hội tụ](02-Bo-dem.md). Từ dữ liệu tại thời điểm phân tích đến điều kiện xét lại kịch bản.
3. [Đối chiếu mã v5, giao diện và nghiệm thu](03-Nghiem-thu.md). Điểm tích hợp, rủi ro và 40 ca kiểm thử có đáp án.
4. [Biên bản đối soát và phép kiểm tái lập](04-Doi-soat.md). Phân biệt bằng chứng nguồn, hành vi v5 đã chạy thử và đề xuất chưa kiểm định.

5. [Công cụ dài hạn theo nghiên cứu Channel Investor](05-Channel-Investor.md). Bối cảnh tháng, đo thời gian, hai thang giá, kiểm tra lại vùng, kênh và phân kỳ, phát lại giả thuyết.
6. [Tích hợp và kiểm thử công cụ dài hạn](06-Kiem-thu-kenh.md). Bổ sung T41–T60 và 50 phép kiểm tham chiếu độc lập.
7. [Độ bền phép đo và lịch sử giả thuyết](07-Do-ben.md). Bổ sung T61–T76, 23 phép kiểm tham chiếu và tiêu chí đánh giá ngoài mẫu.

**Phạm vi v5.1 sau bổ sung.** T01–T40 là bộ nền, T41–T60 kiểm phần mở rộng, T61–T76 kiểm độ bền và tính trung thực theo thời điểm. Các biên bản đã chạy chỉ bao phủ các phép kiểm riêng ghi trong từng tệp. Bảng nghiệm thu trên ứng dụng ở tệp 09. Channel Investor là nguồn nghiên cứu riêng, tách khỏi danh mục bài Wave School bên dưới.

**Kết luận thiết kế.** Trước khi hỏi sóng 3 đi được bao xa, người dùng phải biết vì sao đoạn hiện tại có thể là sóng 3, phương án khác là gì và mức nào bác bỏ từng cách đọc. Nếu chưa phân biệt được sóng 1 với C, hiển thị cả hai nhánh. Không cộng thêm độ tin cậy chỉ vì cùng một đoạn giá xuất hiện ở hai khung.

## Sổ nguồn

Đối chiếu [hồ sơ X](https://x.com/TheMacroWhale) qua [bản lưu công khai](https://www.xitter.gq/TheMacroWhale) và [chỉ mục đối chiếu](https://teapawt.net/TheMacroWhale). X trực tiếp không trả đủ dòng thời gian trong môi trường nghiên cứu. Đường dẫn X bên dưới dựng từ ID bài đăng trong bản lưu. Hai chỉ mục có thể dùng chung hạ tầng. Ảnh người dùng cung cấp khớp bài 21.

Đã rà qua 24 trang dòng thời gian, lùi đến tháng 9/2026, trước bài đầu. Có 25 bản ghi mở đầu bằng tên chuỗi và số bài, đủ 23 số liên tiếp. Ngày dưới đây theo UTC năm 2026. Bài 3 ngày 26/10 mở rộng bản ngày 23/10. Hai bản bài 9 trùng phần chữ. Bài 23 ngày 29/12 là bài mới nhất tìm thấy trong dòng thời gian có bài đăng đến 30/12. Đã kiểm tra riêng 25 trang lưu theo ID và đối chiếu ID video. [Video 23](https://www.xitter.gq/TheMacroWhale/status/2137950773908758923) còn giới thiệu các phần tiếp theo. Chưa có tuyên bố kết thúc khóa. Bài trích dẫn lại hoặc phân tích mã riêng không tự tạo số bài mới.

| Bài | Chủ đề | Bài gốc và bản lưu |
|---|---|---|
| 1 | Tâm lý đám đông | [X · Oct 20](https://x.com/TheMacroWhale/status/2112619635938086952) ([bản lưu](https://www.xitter.gq/TheMacroWhale/status/2112619635938086952)) |
| 2 | Nhịp đẩy và nhịp nghỉ | [X · Oct 22](https://x.com/TheMacroWhale/status/2113307980393295949) ([bản lưu](https://www.xitter.gq/TheMacroWhale/status/2113307980393295949)) |
| 3 | Cấu trúc lồng nhau | [X · Oct 23](https://x.com/TheMacroWhale/status/2113709562490486852) ([bản lưu](https://www.xitter.gq/TheMacroWhale/status/2113709562490486852)) · [X · Oct 26](https://x.com/TheMacroWhale/status/2114743303576912071) ([bản lưu](https://www.xitter.gq/TheMacroWhale/status/2114743303576912071)) |
| 4 | Chu kỳ 5 + 3 | [X · Oct 29](https://x.com/TheMacroWhale/status/2115822783305240748) ([bản lưu](https://www.xitter.gq/TheMacroWhale/status/2115822783305240748)) |
| 5 | Đếm sóng con và đối chiếu khung lớn | [X · Oct 30](https://x.com/TheMacroWhale/status/2116248097575579866) ([bản lưu](https://www.xitter.gq/TheMacroWhale/status/2116248097575579866)) |
| 6 | Cùng tín hiệu, khác vị trí | [X · Nov 1](https://x.com/TheMacroWhale/status/2116972290818834804) ([bản lưu](https://www.xitter.gq/TheMacroWhale/status/2116972290818834804)) |
| 7 | Phép đếm Fibonacci | [X · Nov 3](https://x.com/TheMacroWhale/status/2117655831118336162) ([bản lưu](https://www.xitter.gq/TheMacroWhale/status/2117655831118336162)) |
| 8 | Nguồn gốc phương pháp | [X · Nov 5](https://x.com/TheMacroWhale/status/2118409259730059587) ([bản lưu](https://www.xitter.gq/TheMacroWhale/status/2118409259730059587)) |
| 9 | Phân biệt nhịp đẩy và điều chỉnh | [X · Nov 6](https://x.com/TheMacroWhale/status/2118780585468682463) ([bản lưu](https://www.xitter.gq/TheMacroWhale/status/2118780585468682463)) · [X · Nov 8](https://x.com/TheMacroWhale/status/2119415246611751350) ([bản lưu](https://www.xitter.gq/TheMacroWhale/status/2119415246611751350)) |
| 10 | Lịch sử hệ thống hóa | [X · Nov 11](https://x.com/TheMacroWhale/status/2120531241980063840) ([bản lưu](https://www.xitter.gq/TheMacroWhale/status/2120531241980063840)) |
| 11 | Giới hạn suy luận | [X · Nov 14](https://x.com/TheMacroWhale/status/2121681892584181969) ([bản lưu](https://www.xitter.gq/TheMacroWhale/status/2121681892584181969)) |
| 12 | Hai tầng vô hiệu | [X · Nov 17](https://x.com/TheMacroWhale/status/2122684933374189895) ([bản lưu](https://www.xitter.gq/TheMacroWhale/status/2122684933374189895)) |
| 13 | Chín bậc sóng | [X · Nov 21](https://x.com/TheMacroWhale/status/2124194389064810890) ([bản lưu](https://www.xitter.gq/TheMacroWhale/status/2124194389064810890)) |
| 14 | Quy ước nhãn | [X · Nov 25](https://x.com/TheMacroWhale/status/2125645500741235162) ([bản lưu](https://www.xitter.gq/TheMacroWhale/status/2125645500741235162)) |
| 15 | Luật và xếp hạng | [X · Nov 28](https://x.com/TheMacroWhale/status/2126709545615372540) ([bản lưu](https://www.xitter.gq/TheMacroWhale/status/2126709545615372540)) |
| 16 | Địa chỉ của sóng | [X · Dec 1](https://x.com/TheMacroWhale/status/2127853238087233948) ([bản lưu](https://www.xitter.gq/TheMacroWhale/status/2127853238087233948)) |
| 17 | Hướng tương đối và dạng sóng | [X · Dec 4](https://x.com/TheMacroWhale/status/2128921960071446657) ([bản lưu](https://www.xitter.gq/TheMacroWhale/status/2128921960071446657)) |
| 18 | Tin tức và giá | [X · Dec 8](https://x.com/TheMacroWhale/status/2130409204603048333) ([bản lưu](https://www.xitter.gq/TheMacroWhale/status/2130409204603048333)) |
| 19 | Ngoại lệ theo mẫu cha | [X · Dec 15](https://x.com/TheMacroWhale/status/2132887158851527162) ([bản lưu](https://www.xitter.gq/TheMacroWhale/status/2132887158851527162)) |
| 20 | Điểm kết thúc chuẩn | [X · Dec 18](https://x.com/TheMacroWhale/status/2133963128887009540) ([bản lưu](https://www.xitter.gq/TheMacroWhale/status/2133963128887009540)) |
| 21 | Giả thuyết và vùng hội tụ | [X · Dec 22](https://x.com/TheMacroWhale/status/2135416324163551308) ([bản lưu](https://www.xitter.gq/TheMacroWhale/status/2135416324163551308)) |
| 22 | Kiểm tra chéo khung thời gian | [X · Dec 25](https://x.com/TheMacroWhale/status/2136492168109769134) ([bản lưu](https://www.xitter.gq/TheMacroWhale/status/2136492168109769134)) |
| 23 | Cấu trúc xung lực và đường chéo | [X · Dec 29](https://x.com/TheMacroWhale/status/2137950773908758923) ([bản lưu](https://www.xitter.gq/TheMacroWhale/status/2137950773908758923)) |

## Tiêu chuẩn cập nhật

Khi có bài mới, đối chiếu tên tài khoản, số bài trong nội dung chính, ngày UTC, ID và tệp minh họa. Nếu trùng số hãy giữ cả hai liên kết và ghi phần khác biệt. Khi bài sau thu hẹp ví dụ bài trước, giữ cả hai và ghi điều kiện áp dụng. Tách lời giảng, ví dụ tự tạo và quyết định triển khai. Chỉ sửa luật khi có ca đúng, ca sai và ca thiếu dữ liệu. Bài giảng mô tả một phương pháp phân tích, chưa chứng minh hiệu quả trên cổ phiếu Việt Nam.
