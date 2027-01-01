# PF-01 · Đối soát AI Pattern Finder Pro trước phát hành

## Cập nhật sau vá pf-2.0

Các bảng dưới đây là kết quả đối soát **trước vá**. Mã sau vá và hướng dẫn nghiệm thu nằm ở [AI-Pattern-Finder-Pro.md](AI-Pattern-Finder-Pro.md).

| Hạng mục | Kiểm chứng sau vá |
|---|---|
| P0 | Ba ca phản chứng VCP, WATCH và CALENDAR đã qua. Nhịp hồi cuối đo 14,78%, loại ở cả hai chế độ. UNKNOWN không phát cảnh báo mất mẫu. Ngày thiếu không được coi là nghỉ chỉ vì VNINDEX thiếu. |
| P1 | 15 mẫu tách khỏi bảng vẽ. Mỗi mẫu được thử với chuỗi dương, thiếu phiên đầu và chuỗi phẳng. Kiểm tra riêng hai đáy lệch trên 10% có điểm hình dạng cao nhưng không đạt quy tắc. |
| P2 | Chrome 1440/390 kiểm tra đếm 15 thẻ, đảo chiều, hoàn tác giữ khung, lưu và đổi theo dõi, vùng khớp, nến, so sánh, lịch sử và xác nhận ảnh. Dữ liệu giao diện là giả lập. |
| P3 | Kiểm tra HTTP trên loopback, xác thực thật của dự án với hai tài khoản tạm, Worker, lịch 16:35 và 17:20 trên đồng hồ giả lập, khởi tạo lại dịch vụ với cùng kho PostgREST giả lập. Chưa đo đường truyền Vercel–Railway–Supabase thực. |

Mẫu đo cục bộ với 200 mã × 760 phiên cho lần đầu 198 ms, thư viện 25 ms, lịch sử 50.400 cửa sổ 1.045 ms. RSS tiến trình tại các điểm đo 194–213 MiB, không phải đỉnh bộ nhớ. Chưa đo toàn kho thật hoặc tải đồng thời. Không dùng kết quả này làm cam kết tốc độ.

Trước phát hành cần nghiệm thu môi trường thử nghiệm có dữ liệu thực, quyền Supabase, lịch giao dịch và tải thực. Cờ chính vẫn tắt. Chưa có phép đối chứng trên cùng dữ liệu tác giả.

## Báo cáo gốc trước vá
Bản làm việc feat/ai-pattern-finder-pro, nền a681aa0c và các thay đổi cục bộ. Kết luận **chưa phát hành**. Ba hướng đối soát độc lập gồm nguồn tác giả, thuật toán và giao diện. Kiểm tra bổ sung tại Gateway và bộ lưu trong bộ nhớ. Không thay đổi mã chạy hoặc cờ tính năng.

## Căn cứ và giới hạn

[Market Strength](https://getmarketstrength.com/about) xác nhận Jaynesh Kasliwal và tài khoản trong ảnh. [Hướng dẫn](https://getmarketstrength.com/chart-pattern-finder) và [AI Stock Screener](https://getmarketstrength.com/ai-stock-screener) xác nhận cơ chế hình dạng. Đã xem trực tiếp [ảnh vẽ và kết quả](https://getmarketstrength.com/tool-pattern-finder-uptrend.webp) và [ảnh thư viện](https://getmarketstrength.com/blog-tvalt-ms-pattern.webp) từ [bài giới thiệu](https://getmarketstrength.com/tradingview-alternatives-india). [Ứng dụng](https://getmarketstrength.com/login?next=%2F%23india%2Fpat) yêu cầu đăng nhập. Chưa chạy so sánh cùng tập dữ liệu. Giao diện công khai và ảnh người dùng có khác biệt phiên bản.

| Khả năng | Đối chiếu | Khoảng cách cần xử lý |
|---|---|---|
| Vẽ và tìm hình | Có 10 mẫu nhanh, vẽ tay, làm mượt, hoàn tác, 4 khung, quét cuối chuỗi hoặc trong năm, chồng nét và gợi ý gần nhất | Ảnh chính thức có Flip. Undo hiện khôi phục cả thiết lập truy vấn. 21/63/126/252 phiên là quy ước nội bộ. |
| Mẫu có sẵn | Ảnh chính thức tách 10 mẫu tăng và 5 mẫu giảm. Từng thẻ có mô tả, loại và số mã đạt. Phần dưới ảnh bị cắt. | Panel dùng chung các hình vẽ nhanh. Thiếu bộ quy tắc độc lập, số đếm, vai đầu vai ngược, ba đáy, Big W, nến tăng tại đáy. Không suy diễn tên đầy đủ nhóm giảm. |
| Thẻ kết quả | Ảnh chính thức có bốn cột ở kích thước chụp, tên công ty, huy hiệu số, giá trước đoạn khớp, nền tô vùng và lọc thanh khoản nhanh. | Bản Việt dùng 3 cột, nến và khối lượng. Thêm chế độ đường giá gọn với ngữ cảnh, giữ chế độ nến. Khung lịch sử có 20 phiên sau trong phần căn cứ. Nêu rõ kết quả lọc ngành chỉ trong 60 mã đầu. |
| Thang điểm | Cùng nguyên lý chuẩn hóa, độ lệch, tương quan, hướng, biên độ, nhịp VCP. | 128 điểm, Pearson 0,75, biên độ 3%, RMSE và trọng số DTW là lựa chọn dự án. 65% trong ảnh là ví dụ. Chưa có bằng chứng khớp thuật toán hay độ chính xác dự báo. |
| Upload và EMA | Ảnh người dùng có Upload, Indicator, Save & watch, Share, Similar charts. | Phiên bản cục bộ tách màu có duyệt tay, dùng bộ lọc EMA, sao chép JSON và theo dõi sau phiên. Chưa xác minh cơ chế trích ảnh hay chia sẻ của tác giả. Thêm đếm mã mới, bật/tắt theo dõi khi mở mẫu. |
| Phạm vi | Đã chuyển sang kho giá điều chỉnh Việt Nam, danh mục và danh sách theo dõi. | Không dùng số lượng mã NSE hoặc Mỹ trong ảnh làm chuẩn nghiệm thu Việt Nam. |

## Các thử nghiệm chặn phát hành

Chạy `node tests/patternFinderPreflight.mjs` tại global-quanta. Exit 1 là còn lỗi. Các ca dùng dữ liệu tổng hợp, Worker thật cho theo dõi và kho nhớ tạm. Không cần tài khoản. Đường dẫn dưới đây tính từ backend/src/market/patternFinder.

| Ca | Kết quả tái hiện | Sửa và tiêu chí đạt |
|---|---|---|
| VCP | Trong 63 phiên, nhịp giảm cuối 14,77% bị đo 2,77%. Hệ thống vẫn cho 90,40 cơ bản và 91,81 nâng cao. engine.js dòng 197–218 đo tại mốc mẫu. | Căn chỉnh pivot theo thứ tự, đo lại đỉnh đáy trên giá gốc, kiểm tra đáy sau và từng độ sâu. Cả hai chế độ phải loại ca này, vẫn nhận chuỗi co hẹp chuẩn. |
| WATCH | RVOL trả UNKNOWN nhưng AAA từng đạt bị ghi NO_LONGER_MATCHED. search.js dòng 74–79 và 98–100, service.js dòng 143–153. strategies/screenerSeries.js dòng 59 còn đổi volume thiếu thành 0. | Bảo toàn trạng thái thiếu từ đầu vào. Với AND, FAIL quyết định. Với OR, PASS quyết định. Nếu chưa quyết định và còn UNKNOWN, giữ kết quả cũ và quét bù. Không đánh dấu đã hoàn tất trước khi đủ. |
| CALENDAR | Bỏ 06/06/2025 ở cả mã và VNINDEX sau mẫu 02/06/2025. Vẫn trả đủ 5/10/20/60 phiên dù đích bị trượt. transfer.js dòng 5, search.js dòng 2–4 và 115–116. | Xác minh lịch giao dịch độc lập gồm ngày nghỉ và nghỉ bất thường. Không công bố kỳ hạn thiếu phiên. Kiểm thử thêm ngày nghỉ thật, mã dừng giao dịch và thiếu trong chính cửa sổ tìm. |

Ca thông tin riêng cho hai đáy 100,77 và 111 cho độ khớp hình 91,89. Hai đáy lệch hơn 10% trong khi thẻ quy tắc tác giả giới hạn 3% và yêu cầu hồi ít nhất 6%. Điểm hình dạng vẫn hữu ích ở chế độ tự vẽ. Không gắn nhãn đạt quy tắc từ điểm này.

## Các điểm cần kiểm tra tiếp

Các dòng Panel.tsx thuộc src/components/MainTabs/TaVnIndex/AIPatternFinder. Đây là nhận xét đọc mã, chưa chạy trên dịch vụ thật.

| Ưu tiên | Vị trí | Cách nghiệm thu |
|---|---|---|
| Cao | Panel.tsx 368–379, 558, 742–751, backend/src/routes/market.js 1062–1065, service.js 129–133 | Sau khi tắt DTW hoặc lịch sử, mẫu đã lưu phải báo rõ và cho đổi sang chế độ hợp lệ. Lịch nền phải tôn trọng cùng cờ, không tự hạ chế độ. |
| Cao | Panel.tsx 305, TaVnIndexTab.tsx 165–169 | Khi mở AI Chart Vision từ mẫu lịch sử, truyền ngày chốt xuyên suốt hoặc ghi rõ phân tích hiện tại. Không diễn giải thông tin sau phiên như đã biết trước. |
| Trung bình | engine.js 104–109 và 165–177 | So sánh thêm sai lệch trên chuỗi gốc khi nén 252 điểm còn 128. Đo khả năng bỏ sót cú giảm ngắn. |
| Trung bình | search.js 37–50, service.js 116–139 | Chọn cố định hay trượt cho mẫu nguồn theo mã, lưu ngày chốt và phiên bản để giải thích thay đổi. |
| Trung bình | Panel.tsx 363–366, 485–496, 527–531, 685–700 | Đổi tab khi tải thư viện chậm không bị kéo về Đã lưu. Undo chỉ thay nét vẽ, giữ EMA và khung quét. |
| Thấp | TaVnIndexTab.tsx 208 | Số bộ lọc theo cấu hình thực tế, bật 8 và tắt 7. |

## Kết quả kiểm tra cũ và điều kiện nghiệm thu

Đã chạy lại 41 bài Node, 23 Vitest và Chrome 1440/390 px đều đạt. Có cảnh báo TimeoutNaNWarning trong Vitest. tests/patternFinderBrowser.mjs thay thế dịch vụ đăng nhập, Gateway và danh mục. Kết quả chưa chứng minh đường truyền thật hoặc độ bền dữ liệu.

Thứ tự đề xuất là sửa ba ca chặn và hai lỗi ngữ cảnh mức cao, tách thư viện khỏi bảng vẽ, rồi nghiệm thu Gateway thử nghiệm với hai tài khoản, hai phiên, một lần khởi động lại và một lần đổi cờ. Kiểm tra lưu, xóa, phân quyền, quét 16:35, phiên chậm, cảnh báo lặp, thời gian đọc kho, bộ nhớ, quay lại biểu đồ và hồi quy bảy bộ lọc. Chỉ đánh giá tương đương công cụ tác giả sau khi có tập đầu vào chung và kết quả đối chứng hợp lệ.
