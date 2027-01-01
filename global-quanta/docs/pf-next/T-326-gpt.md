<!-- T-326 · GPT (Codex CLI) · 2027-01-01 23:26 UTC -->

| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| 4. Thiếu quy ước đơn vị và khóa | Cao | `scanner/marketDaily.js:26-32`, `elite/adjustedCloses.js:16`, `store/localStore.js:146` | `getMarketDailyByDate(asOf)` trả mảng. Lập `Map` theo `symbol`, lấy `close` danh nghĩa bằng **đồng**, không nhân 1.000 hay dùng `closeAdj`. Thiếu dòng thì bỏ mã. |
| 4. Sai số một bước tại ranh giới HOSE | Trung bình | `patternFinder/rehearsal.js:83`, `elite/executionVN.js:19-21` | Từ 50.000 xuống 49.900 là hai bước nhưng vẫn được nhận. Kiểm tra bước liền kề theo chiều lệch và sàn tại `asOf`. |
| 5. Đọc kho vẫn có thể ghi | Cao | `store/localFirstStore.js:192-196` | Khi thiếu dữ liệu, getter hỏi Supabase rồi ghi lại cục bộ. Thêm getter chỉ đọc cục bộ. |
| 5. Nhãn OFFICIAL có thể sai | Cao | `store/supabaseStore.js:456-465`, `patternFinder/rehearsal.js:87-96` | Supabase dựng lại `date` từ ngày yêu cầu. Lọc ngày nguồn trước khi lưu. Đọc `.rows` theo `symbol`, bắt buộc đúng phiên và `0 < floor ≤ refPrice ≤ ceiling`. |
| 5. Đồng bộ 08:45 chưa chắc làm mới | Cao | `jobs.js:49-53`, `marketDataService.js:502-506` | Job chỉ xóa cache RAM, vẫn nhận kho cũ. Buộc tải lại khi kho sai phiên hoặc thiếu dữ liệu. |
| 7. Worker có thể bị đóng giữa các lô | Cao | `patternFinder/service.js:149-153,174-185` | Khóa một `live.id` suốt lượt, giữ worker tới lô cuối hoặc hủy và tính lại khi đổi kho. |
| 7. Khóa cache thiếu phiên bản dữ liệu quyền | Cao | `runtime.js:305`, `events/corpEventsService.js:51-53` | Thêm phiên bản quyền và nội dung limits vào khóa cache lẫn promise chung. |
| 8. Local-first chưa bảo đảm ghi bền | Cao | `store/localFirstStore.js:84-85`, `store/localStore.js:184-192`, `store/diskSegments.js:25-27` | Kiểm tra `store.localFirst` và `localInfo().local.disk`. Mở rộng bảo vệ đọc lỗi, ghi đồng bộ cho khóa sổ riêng. |
| 8. Có thể chốt vĩnh viễn dữ liệu thiếu | Cao | `patternFinder/sessions.js:45`, `patternFinder/service.js:178` | VNINDEX đủ để đạt `asOf`. Kiểm tra thêm độ phủ market_daily, ép nạp lại khi thiếu rồi trả `awaitingData`. |
| 6. KEEP ẩn nhầm NEW | Cao | `patternFinder/rehearsal.js:149-151` | Thêm `kind` vào khóa SPECIFIC. |
| 9. Sai ngày bắt đầu mẫu cốc | Trung bình | `patternFinder/rehearsal.js:114-124`, `patternFinder/catalog.js:82-108` | Giữ `hit.n` theo từng vùng giá. Đã tái hiện cốc 170 phiên bị tính thành 50. |
