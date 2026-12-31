# Elliott Pro v5.1 · Bàn giao kỹ thuật EW-51

Nhánh cục bộ `feat/elliott-pro-v51` từ `a681aa0c`. Chưa phát hành. [Màn hình máy tính](study-1440.png) · [Màn hình điện thoại](study-390.png). Hai ảnh dùng thành phần React của dự án và dữ liệu SIM, không phải dữ liệu thị trường.

## Điểm truy cập

Kỹ thuật → Elliott Pro → Elliott Pro v4 → M · Bản đồ cấu trúc sóng (v5) → **Nghiên cứu v5.1**. M chỉ hiện theo cờ elliottMap cũ và ngoài khung trong ngày. Giữ nguyên các mục A–G, Thư viện, Chiếu sóng, Tới một mức, Hiển thị và cách lưu ghim, phương án, cảnh báo. Không bật cờ hoặc chỉnh quyền người dùng. Bản dựng nạp công cụ khi mở thẻ. Để về v5, chọn lại Thư viện.

## Hành vi thực tế

| Thành phần | Đầu vào, kết quả và giới hạn |
|---|---|
| WaveStudy.tsx | Nhận nến ngày và các cách đếm của bảng M. Khi lùi lịch sử, dựng lại từ tiền tố ngày và bỏ các cách đếm lưu ở hiện tại. Nếu không đủ 120 nến cho engine, không tự sinh cây. Không có dữ liệu XYZ của bản mẫu trong mã ứng dụng |
| WaveStudyChart.tsx | Vẽ SVG riêng theo khung đang chọn, thước thời gian A/B, đường sóng, vùng, kênh và đích. Trục log chỉ đổi hiển thị. Kênh được dựng tuyến tính theo chỉ số nến quan sát. Biểu đồ chính của v5 vẫn dùng các lớp cũ |
| v51/series.ts | Kiểm tra OHLC, dữ liệu trùng, nhóm theo kỳ, đối chiếu ngày với VNINDEX khi có, loại tuần và tháng hiện hành, gắn cờ giá đóng cửa, RSI và phân kỳ hai nến mỗi phía, kiểm tra phá và thử lại. Nguồn ngày không chứng minh đủ lịch sàn |
| v51/geometry.ts và review.ts | Tái sử dụng checkRules, nextWaveSpec và projectStep. Xét cực trị trong đoạn, các mức hồi và chiếu trong hai chế độ, độ nhạy từng neo, so sánh tiêu chí chung. Phần giao giá cha/con chỉ là tham khảo cùng hệ số, chưa phải hội tụ được xác nhận theo thời gian |
| v51/journal.ts | Theo dõi lần cắt ngưỡng từ nến sau khi khóa. Sổ cục bộ theo mã, lưu phiên bản, lý do, thông số, quan hệ với bản trước và dấu nhận biết thay đổi dữ liệu. Không ghi vào ledger v5. Dùng thiết bị cá nhân, không nhập thông tin nhạy cảm vào ghi chú. Không đồng bộ giữa các trình duyệt |

**Hai thay đổi nhỏ ở v5.** Ô tỷ lệ chỉ dùng trung vị khi để trống. Hàm chiếu từ chối đầu vào không hữu hạn. Không đổi các tỷ lệ hợp lệ hoặc ngưỡng vòng đời.

## Nghiệm thu trên máy

Chạy từ thư mục global-quanta trong worktree của nhánh mới.

```sh
npm run build
node node_modules/vitest/vitest.mjs run elliott --maxWorkers=3
node tests/elliott-v51/browser.cjs
```

Bài Chromium cần Playwright trong bộ công cụ .pa-tools và Chromium cục bộ. Thêm tùy chọn --capture để cập nhật ảnh. Bài kiểm thử dựng riêng ElliottMapPanel, dùng nến giả lập xác định được và chặn yêu cầu ra mạng. Không kiểm thử đăng nhập hoặc luồng toàn ứng dụng. Số bài Vitest không tương đương số ca T01–T76.

## Điều kiện còn thiếu trước vận hành

1. Bổ sung lịch sàn xác nhận, thời điểm công bố/tiếp nhận từng phiên, nguồn điều chỉnh quyền và bảng bước giá theo lịch sử. Hiện công cụ dùng giá nến nguồn, bước thử do người dùng nhập. Dấu nhận biết thay đổi chỉ giúp chặn chấm tiếp, không phục hồi bản dữ liệu cũ.
2. Cần kho snapshot có phiên bản và mã định danh người dùng để kiểm chứng theo thời điểm, thay cho nhật ký mô phỏng cục bộ. Tách nhánh gốc và nhánh sửa khi so kết quả. Không bật ghi từ mô phỏng vào sổ v5.
3. Bổ sung kiểm định cho hội tụ nhiều phép đo, khoảng thời gian dự kiến, thay đổi neo thời gian và lịch sử các phiên bản. Hiện chỉ tính gần giá cha/con, không cộng phiếu. Hai bậc ngoài bảy bậc hiện hành mới ở mức tham khảo.
4. Chạy đủ T01–T76 và kiểm định ngoài mẫu theo mục 07 bằng dữ liệu thị trường đúng thời điểm. Đo sai số, độ phủ, mức bỏ sót, độ trễ và khả năng tái hiện lịch sử. Chưa kết luận hiệu quả đầu tư từ kiểm thử phần mềm.

## Khôi phục

Bản này không yêu cầu chuyển đổi cơ sở dữ liệu. Trước phát hành, có thể tiếp tục dùng nhánh hiện hành. Nếu phải rút chức năng sau tích hợp, khôi phục điểm vào của hai panel từ bản đã phê duyệt, gỡ import lazy và không nạp module v51. Giữ nguyên dữ liệu v5 và nhật ký cục bộ. Kiểm lại A–G, bốn mục của M, lớp biểu đồ, danh sách ghim, cảnh báo và sổ Gateway.
