# PF-02 · Phương án viết "Diễn tập phiên mai" (PR đầu)

Ngày 02/01/2027. Đầu vào: THIET-KE.md (Phần A), ba tác tử rà (tính và dữ liệu; Gateway và sổ chấm; giao diện và test), GPT (T-325-gpt.md). Mã đối chiếu: main 9297bad3.

## Chốt
1. **Tính** (`patternFinder/rehearsal.js`, thuần, đơn vị đồng): `nextSession` (scheduledOpen(asOf+15 ngày)); chỉ 13 luật; đoạn liền mạch theo `pos`, tối đa 259 nến + nến thử; cần ≥121 phiên và đủ `rule.n`; sàn lấy `exchangeAt(session)`, sàn lạ thì bỏ.
2. **Quyền:** hệ số qua `adjustOhlcSeries` (nến giả ở phiên kế), lọc asOf < ex <= session; tiền ≥50% giá hoặc có RIGHTS (từ `corpEvents`, getter vì tạo sau finder) thì bỏ mã.
3. **Tham chiếu:** HOSE/HNX = (P − tiền)/(1+tỷ lệ); UPCoM = (bình quân − tiền)/(1+tỷ lệ), bình quân = value/volume nến chốt, ngoài [low, high] thì lùi về close. Sửa chỗ sai của thiết kế (avg × f).
4. **Cơ sở giá:** so giá đóng cuối của chuỗi điều chỉnh với giá danh nghĩa `getMarketDailyByDate(asOf)`; lệch quá một bước giá thì bỏ mã (lý do BASIS).
5. **Số chính thức:** chỉ ĐỌC kho `store.getPriceLimits(session)` (do syncPriceLimits 08:45 ghi); dòng có date đúng phiên thì dùng ref/floor/ceil, nhãn OFFICIAL. Không gọi service.getPriceLimits (hàm đó ghi kho). Không cần việc theo lịch riêng buổi sáng.
6. **Chỉ NEW và KEEP tính cùng lượt**; giao diện chỉ hiện NEW. SPECIFIC áp khi hiển thị (ẩn mẫu chung nếu mẫu cụ thể có p không thấp hơn, không phân biệt kind, vì catalog ngày mai cũng ẩn như vậy); sổ giữ kết quả thô. "Trở lại" và mã đối chứng lấy từ detect trên 10 phiên trước.
7. **Gateway:** nhánh `tomorrow` trong worker (đứng trước), `service.tomorrow()` chạy lô 25 mã nối vào hàng đợi sẵn có, một promise dùng chung, nhớ theo (live.id, session, limits.updatedAt, phiên bản dữ liệu quyền); chỉ mục đổi giữa chừng thì tính lại một lần. Route GET /pattern-finder/tomorrow: cờ tắt 404 trước khi xác thực. Cờ `FEATURE_PATTERN_NEXT` (finderNext), mặc định tắt.
8. **Sổ** (`nextLedger.js`): job patternNextClose 17:30, độc lập finderWatch; chỉ ghi khi kho là local-first; bắt asOf == ngày đích (không thì awaitingData); đọc lỗi thì không ghi đè; phiên đã ghi không sửa; chấm phiên trước ghi vào trường riêng; còn dưới 40 MB thì không ghi; ghi đồng bộ.
9. **Giao diện:** `Tomorrow.tsx`, tab đứng đầu và là tab mở đầu khi cờ bật; ngưỡng 30%; thanh khoản 5 tỷ, nút 1,5 tỷ; API trả thêm name, bear, start; không tô xanh đỏ khả năng; 390 px thẻ hai dòng.

## Hoãn
- Mẫu sống, life.js, touchTable.js, prereg và bộ kiểm: chờ gói pattern-finder-ban-tham-chieu.zip (chưa có trên máy).
- Dòng thống kê "20 phiên qua" (track = null tới khi có dữ liệu), thông báo, sao lưu sổ sang ledgerBackup.

## Loại
- Tự gọi getPriceLimits từ tối trước (ghi số sai vào kho). Dùng ví dụ REE 48,57–50,04 làm đáp án test (không nằm trên bước giá). Đi qua enqueue/run của lượt quét (kéo theo dựng kho và cache 12 mục).

## Sau phản biện chéo (T-326 và tác tử tính toán)
**Nhận:** UPCoM = (bình quân − tiền)/(1+tỷ lệ); chưa có dữ liệu quyền thì bỏ mã (NO_EVENTS), không coi là "không có quyền"; ngày bắt đầu của cốc tay cầm lấy từ hit.n; chặn ghi sổ khi giá ngày của thị trường chưa phủ đủ; sổ bền và không ghi đè khi đọc lỗi; tính lại khi chỉ mục đổi giữa chừng.

**Không nhận:** thêm kind vào khóa SPECIFIC (catalog ngày mai ẩn mẫu chung dù kind nào); mép một bước giá của phép kiểm cơ sở tại mốc 50.000 (ảnh hưởng không đáng kể); đường đọc limits riêng và nạp lại bắt buộc lúc 08:45 (dùng getter sẵn có, dòng phải đúng ngày phiên).

**Giới hạn còn lại:** phép kiểm BASIS chỉ bắt được nến lấy từ nguồn dự phòng hoặc nguồn khác, không bắt được hệ số điều chỉnh lịch sử sai (screenerSeries đè nến cùng ngày bằng market_daily). Thời gian tính khoảng 1,25 giây cho 230 mã trên máy phát triển với dữ liệu giả; chưa đo trên Railway.

## Hai lựa chọn làm theo đề xuất, chờ người dùng quyết
- Thanh khoản mặc định 5 tỷ/phiên, có nút 1,5 tỷ.
- "Ngày mai" đứng đầu và là tab mở đầu khi cờ bật.
