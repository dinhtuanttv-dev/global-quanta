# AI Pattern Finder Pro · PF-01

> Bản đang dùng là pf-3.0. Các phần khác với pf-2.0 ghi ở [biên bản v3.0](PF-01-v3-tiep-quan.md).

## Phiên bản pf-2.0 · P0–P3

Trong **Mẫu có sẵn**, chọn phạm vi để chạy POST /api/market/pattern-finder/catalog với Bearer token và JSON {"scope":null} hoặc danh sách mã trong scope. Kết quả trả ngày chốt và 15 nhóm. Mỗi nhóm có n, eligible và rows chứa lý do, ngày bắt đầu và giá đóng cửa. Chọn thẻ có kết quả để xem mã, căn cứ và mở biểu đồ. Từng mẫu có khoảng riêng, không áp dụng ngưỡng so khớp hoặc bộ lọc bên Tự thiết kế.

- 10 mẫu tăng gồm vai đầu vai ngược, hai đáy, ba đáy, W rộng, VCP, cốc tay cầm, cờ tăng, vượt kháng cự, nến tăng tại đáy và đáy tròn.
- 5 mẫu giảm do dự án chọn gồm vai đầu vai, hai đỉnh, ba đỉnh, M rộng và nến giảm tại đỉnh. Chưa xác nhận tên đầy đủ trong ảnh tác giả.
- Các cực trị có hai nến xác nhận mỗi phía và được gom khi cách dưới năm nến. Hai đáy cần lệch tối đa 3% và nhịp hồi ít nhất 6% so với đáy cao hơn. Các quy tắc dùng giá đóng cửa điều chỉnh, riêng mẫu nến dùng OHLC. Chi tiết từng điều kiện và khoảng thời gian nằm trong backend/src/market/patternFinder/catalog.js. Đây là định nghĩa của dự án, chưa đánh giá hiệu quả dự báo trên danh sách mã lịch sử.

Trong **Tự thiết kế**, người dùng có thể lật đường theo trục giá, chọn thanh khoản, mở chế độ 12 mã/trang hoặc chuyển giữa đường giá có nền vùng khớp và nến kèm khối lượng. Chế độ đường giá hiển thị tối đa 30 phiên liên tục trước đoạn khớp. Undo và Redo giữ nguyên bộ lọc. AI Chart Vision được gắn nhãn dữ liệu hiện tại khi xuất phát từ lịch sử.

- Giảm mẫu về 128 điểm có kiểm tra thêm sai lệch trên chuỗi gốc dài. Lấy giá trị RMSE lớn hơn trong hai phép đo. VCP tìm đỉnh trong khoảng giữa các mốc hình dạng, đo đáy thực giữa các đỉnh và kiểm tra độ sâu giảm cùng đáy tăng. Có thể thấy điểm cao ở mục gần nhất nhưng vẫn bị loại.
- Lịch kỳ vọng dùng ngày trong tuần, quy tắc ngày nghỉ và cấu hình nghỉ chính thức. Phiên VNINDEX thiếu không tự tạo ra ngày nghỉ. Nếu lịch nghỉ ngoại lệ chưa được khai báo, kết quả có thể bị thiếu cho tới khi cập nhật lịch.
- Khi lưu nguồn theo mã, freeze=true khóa ngày cuối theo ngày chốt Gateway nếu chưa đặt ngày cụ thể. Không sao lưu nguyên bộ giá, nên dữ liệu điều chỉnh lại vẫn có thể thay đổi đường giá. Bỏ chọn để dùng cửa sổ trượt. POST saved với {toggle: id, enabled: boolean} đổi theo dõi. Mẫu có chế độ đã tắt phải được người dùng chủ động chuyển sang cơ bản.
- Khi chưa đủ thông tin quyết định AND/OR, mã chưa xác định giữ kết quả cũ. attempt là lần thử, pending là số mã cần kiểm tra thêm, asOf là phiên đã hoàn thành. Phiên quét bù 17:20 dùng cùng công việc và bỏ qua các mẫu đã hoàn tất. Nạp lại cùng ngày bỏ qua bộ nhớ đệm ngày của screener. Nếu vẫn thiếu sau lần bù, trạng thái chờ được giữ cho tới lần chạy tiếp theo.

## Vị trí và triển khai

Trong Kỹ thuật → Bộ Lọc, bật thêm mục thứ tám AI Pattern Finder. Trên biểu đồ có mã hợp lệ, nút Tìm biểu đồ tương tự mở bộ lọc với mã đó. Phím Home, End và phím mũi tên hoạt động như thanh cũ. Khi tắt công tắc, giữ bảy bộ lọc và chuyển yêu cầu mở mục mới về bộ lọc mẫu cũ.

1. Phát hành đồng bộ Gateway và frontend với cờ chính tắt. Kiểm tra kho scanner:universe, VNINDEX, giá điều chỉnh cộng dồn, xác thực và nơi lưu KV bền vững. Không cần đổi schema.
2. Bật `FEATURE_AI_PATTERN_FINDER=1` trên Gateway thử nghiệm rồi khởi động lại. Bốn công tắc con mặc định bật khi cờ chính bật. Đặt từng cờ bằng 0 để tắt.
   - `FEATURE_PATTERN_IMAGE_IMPORT` ẩn chức năng tải và dán ảnh. API vẫn nhận đường số.
   - `FEATURE_PATTERN_ADVANCED_MATCH` cho phép DTW.
   - `FEATURE_PATTERN_HISTORY` cho phép tìm trong 252 phiên gần nhất.
   - `FEATURE_PATTERN_WATCH` cho phép quét lại lúc 16:35 ngày giao dịch.
3. Kiểm tra GET /api/market/features và /api/market/pattern-finder/status. target là phiên đích. asOf trống trước lần nạp thành công đầu tiên. Đăng nhập, quét mẫu, đối chiếu mã với nến ngày đã đóng, mở biểu đồ và quay lại. Dùng hai tài khoản thử nghiệm để xác nhận cách ly mẫu đã lưu.
4. Đối chiếu log lần chạy refreshFinder và dữ liệu phiên sau. Theo dõi thời gian nạp, RSS, tỷ lệ thiếu chuỗi, lỗi 429 và 503 trước khi bật diện rộng. Chỉ chạy một lịch ghi nếu dùng nhiều Gateway. Khóa cập nhật theo tài khoản nằm trong từng tiến trình.
5. Khôi phục bằng cách đặt cờ chính bằng 0 rồi khởi động lại Gateway và làm mới trang. Mẫu đã lưu vẫn còn.

## Hợp đồng

POST /api/market/pattern-finder/search yêu cầu Bearer token. Ví dụ nội dung

```json
{"preset":"vcp","window":63,"mode":"advanced","where":"now","min":65,"filters":["C20"],"logic":"all","scope":null}
```

Chọn đúng một trong preset, series (3–512 giá trị trong [0,1]) hoặc symbol với from/to tùy chọn. Khung 21, 63, 126 hoặc 252 phiên. Scope trống dạng null quét cả kho, mảng nhận tối đa 500 mã. Mẫu theo danh mục lưu danh sách tại thời điểm lưu. Khi chia sẻ, công cụ bỏ scope nhưng vẫn giữ mã gốc nếu chọn nguồn theo mã.

GET và POST /api/market/pattern-finder/saved đọc, thêm hoặc xóa theo tài khoản. Gửi {name, query, watch} để thêm hoặc {remove: id} để xóa. Tối đa 20 mẫu. Theo dõi chỉ chạy với where=now, ghi tối đa 100 thay đổi gần nhất mỗi mẫu trong lần chạy. Nếu thiếu chuỗi, giữ điểm đã biết để tránh thông báo mất mẫu sai. Memory store mất dữ liệu khi khởi động lại.

## Phương pháp và giới hạn

- Mẫu có sẵn, nét vẽ, ảnh đã duyệt và đoạn giá đều trở thành đường giá. Ảnh PNG, WebP, JPEG xử lý trong trình duyệt. Cắt bỏ chỉ báo, chữ, khối lượng. Đối chiếu màu nến, đứt đoạn, sửa nét và xác nhận. Phân đoạn RGB có thể nhầm nến sát nhau, râu nến hoặc đường EMA. Không gửi tệp ảnh qua API quét.
- Dùng tối đa 760 phiên VNINDEX, loại chuỗi thiếu phiên trong cửa sổ. Mẫu theo mã loại chính mã nguồn khỏi kết quả. Chuẩn hóa min–max trên 128 điểm nội suy. Bỏ cửa sổ có tỷ số đỉnh/đáy dưới 1,03. Điểm cơ bản bằng 100 × (1 − RMSE). Điều kiện bổ sung gồm tương quan Pearson ≥ 0,75, cùng hướng các nhịp chính và độ sâu hồi giảm dần cho VCP.
- Điểm nâng cao gồm 35% hình dạng, 20% DTW có giới hạn, 15% tương quan, 15% biên độ nhịp, 10% thời lượng và 5% độ cong. Đây là so khớp định lượng theo quy tắc. Chưa có mô hình học máy huấn luyện riêng hoặc đối chứng đồng nhất thuật toán Market Strength.
- Giữ cửa sổ hợp lệ tốt nhất mỗi mã, ưu tiên phiên mới khi bằng điểm. Chỉ hiển thị 60 mã đầu, phân trang 6 hoặc 12 mã. Khi không có kết quả, hiển thị tối đa 6 trường hợp gần nhất kèm nguyên nhân. Độ khớp không đo xác suất sinh lời.
- Lịch sử tính biến động sau mẫu 5/10/20/60 phiên khi đủ nến liên tục. Chọn mẫu tốt nhất trong quá khứ và dùng danh sách mã hiện tại có thể gây thiên lệch. Không dùng thay kiểm định ngoài mẫu.
- Một Worker cho mỗi Gateway, giới hạn bốn yêu cầu đang xử lý hoặc chờ, 45 giây cho từng thông điệp Worker. Bộ nhớ đệm tối đa 12 truy vấn trên cùng phiên và lần nạp 30 phút. Hủy trên trình duyệt dừng chờ phản hồi. Worker có thể tiếp tục tính. Thời gian đọc kho chưa nằm trong giới hạn Worker.

## Kiểm tra tại global-quanta

```text
node --test backend/test/patternFinderCatalog.test.js backend/test/patternFinderGateway.test.js backend/test/schedulerRetry.test.js backend/test/screenerSeriesFallback.test.js backend/test/tradingCalendar.test.js backend/test/patternFinder.test.js backend/test/featureFlags.test.js backend/test/localStore.test.js
npx vitest run tests/patternFinderGeometry.test.ts src/components/MainTabs/TaVnIndex/TaVnIndexTab.test.tsx src/hooks/useMarketFeatures.refresh.test.tsx
npx tsc --noEmit
node tests/patternFinderPreflight.mjs
node tests/patternFinderLoad.mjs
node tests/patternFinderBrowser.mjs
```

Bài Chrome cần Chrome và Playwright, có thể trỏ PF_PLAYWRIGHT_PATH tới module Playwright cục bộ. Bài này dùng bộ quét thực trên chuỗi giả lập và thay dịch vụ phiên đăng nhập bằng dữ liệu kiểm thử. Cần nghiệm thu thêm Gateway, Supabase và lịch sau phiên thật trước khi phát hành.
## Nghiệm thu P3 với dữ liệu công khai

Thực hiện tại thư mục global-quanta của nhánh đang kiểm tra. Lệnh đầu chỉ gọi GET vào Gateway dự án. Mỗi mã được tải tuần tự, ghi trường giá, khối lượng, nguồn và số cảnh báo vào nhật ký cục bộ đã được Git bỏ qua. Không đưa nhật ký vào commit.

```text
node tests/patternFinderMarketCapture.mjs
node tests/patternFinderExchangeAudit.mjs tests/pf-market-2026-12-30-TIMESTAMP.log
node tests/patternFinderMarket.mjs tests/pf-market-2026-12-30-TIMESTAMP.log --browser
```

Dùng tên tệp thực tế mà lệnh đầu in ra. Khi có yêu cầu hết thời gian, truyền nhật ký đó cho lệnh đầu như đối số để thử lại những mã thiếu trong cùng phiên và cùng danh sách. Không dùng chế độ --preview để ký nghiệm thu. Thêm --evidence khi cần lưu ảnh cửa sổ trình duyệt. Bài thử dùng Chrome và Playwright như bài kiểm tra giao diện. Mở HTTP cục bộ với hai tài khoản thử nghiệm trong bộ nhớ. Nguồn đầu vào là /scanner/universe và /ta-series trên Railway, không phải kho lưu trữ của một Gateway đã phát hành PF-2.0. Đối chiếu đóng cửa và khối lượng cuối phiên với /ohlcv chỉ là đối chiếu hai API của cùng hệ thống.

Lịch ngoại lệ và kết quả chi tiết ở [báo cáo P3](PF-01-market-acceptance.md). Nến sai quan hệ OHLC bị cách ly, không tự sửa giá. Không tính xuyên phiên thiếu, EMA khởi tạo lại sau gián đoạn.

## Đối chiếu sàn và khôi phục chuỗi

Xem [nghiệm thu Railway staging](PF-01-railway-staging.md) cho bản chốt ngày 30/12/2026. Hai lệnh đối chiếu và phát lại ở trên áp dụng cho bản chốt này. listing.js dùng lịch riêng với 33 mã chuyển sàn đã xác nhận. recovery.js chỉ lấy mã công khai, tối đa 24 yêu cầu mỗi lượt, chạy đồng thời tối đa ba yêu cầu trong 15 giây. Bổ sung trong bộ nhớ khi sàn khớp, OHLC điều chỉnh hợp lệ, khối lượng khớp dương và ba giá đóng cửa trước đó khớp trong sai số 0,1% sau quy đổi. Không thay nến gốc. Kết quả tìm kiếm có fallbackDates để hiển thị nguồn VNDirect.
