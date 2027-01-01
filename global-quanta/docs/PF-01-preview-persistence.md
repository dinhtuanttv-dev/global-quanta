# PF-01 · Độ bền dữ liệu qua Railway restart

## Lượt 2 · Đạt với nguồn bổ sung trực tiếp

Deployment `71765f85-ba85-4795-a932-7c2bbfbcf75f`. Nguồn bổ sung VNDirect thành công 16/16 lượt từ Railway, không có bản đối chiếu dự phòng trong container. Có thêm 10 nến hợp lệ. Kết quả vẫn là 245 mã đủ chuỗi và 3 kết quả. Mã khởi động đổi từ `bad843ec-bd0f-4fe7-839f-be2740b1f578` sang `2d876ac3-4b16-46ca-984b-4c6bf45a6d40`. Mẫu `cbc5af55-d72f-4d49-8133-6a1e7d0b40d3` giữ nguyên, tài khoản khác nhận danh sách rỗng, yêu cầu thiếu xác thực nhận 401. PASS persistence, mã thoát 0.
Ngày 30/12/2026 · [Vercel Preview được bảo vệ](https://dinhtuan-8zq0vlotx-dinhtuanttv-devs-projects.vercel.app) · [Railway staging](https://railway.com/project/fa664c46-42f8-4a81-8edb-330d0b1ee55c/service/0623f4af-a22d-4dc4-9121-01c736080f91?id=99064fef-a937-4b95-bacf-85be449b0622)

## Phạm vi

Bản Preview riêng dựng Panel.tsx và marketDataClient của dự án. Vercel CLI đã xác thực tải HTML, JS và CSS. Chrome dùng ba tệp đã đối chiếu với bản dựng tại đúng origin Preview, cho phép phần bổ sung phản hồi của Vercel ở cuối HTML. Playwright cấp phiên thử qua localSession. Browser gọi trực tiếp HTTPS đến tên miền staging, không giả lập phản hồi API. Không kiểm thử màn hình đăng nhập thật, toàn bộ điều hướng Kỹ thuật hay bước SSO Vercel bằng giao diện.

Gateway thu gọn chạy authService, mountFinder, service và Worker của dự án. SQLite dùng truy vấn tham số, synchronous FULL trên Railway Volume pf-acceptance-volume, tệp /data/pf-test.sqlite. Chỉ cho phép hai tài khoản thử mỗi lượt. Thời hạn Gateway 25 phút tính từ khi bắt đầu đóng gói. Kho lưu trữ tồn tại riêng sau khi tiến trình dừng. Không kết nối cơ sở dữ liệu production.

## Lượt 1 · Đạt độ bền và phân quyền

- Deployment Railway `e696db58-c731-473a-ade2-af4f7403ae7c`. Mã khởi động đổi từ `a8762d95-47db-4d8b-acc2-199245d6a48f` sang `b4477ab0-8f38-4185-b97f-49e60dc1df0e`.
- Bản thu 252 mã chốt 30/12/2026. Nguồn bổ sung trả trực tiếp 15 lượt, 1 lượt phải dùng dữ liệu đã đối chiếu. Quét Hồi chữ V với 245 mã đủ chuỗi, 3 kết quả.
- POST saved trả 200. Sau railway restart, mở Chrome mới, đăng nhập lại, GET saved trả 200 và so khớp toàn bộ đối tượng mẫu `6a70ec7c-b4d3-442d-868c-19b517435983`, gồm tên, ID, điều kiện quét và cờ theo dõi. Kiểm tra nhãn mẫu trên màn hình.
- Cả hai phía lần restart, GET saved không có phiên trả 401. Tài khoản khác nhận HTTP 200 với danh sách rỗng.

## Tái hiện trên staging

1. Dùng tests/patternFinderStageBuild.mjs với bản thu đã kiểm tra theo [biên bản P3](PF-01-railway-staging.md).
2. Dựng giao diện riêng bằng tests/patternFinderPreview.mjs với thư mục tests/node_modules/pf-preview-<timestamp>. Liên kết đúng dự án dinhtuan-ck, chỉ triển khai prebuilt vào Preview.
3. Chạy `node tests/patternFinderDurability.mjs <thư-mục-pf-stage> <thư-mục-pf-preview> <URL-preview>` từ global-quanta trên Windows, với Playwright, Chrome, Vercel CLI và Railway CLI đã xác thực. Lệnh này triển khai và khởi động lại riêng pf-acceptance. Không chạy khi đang có người khác nghiệm thu trên dịch vụ này.
4. Kiểm tra kết quả cuối và mã thoát. Bản kiểm thử hiện tại không đóng gói dữ liệu đối chiếu của VNDirect, chỉ dùng bản thu chính và nguồn bổ sung trực tiếp.

## Giới hạn

Kết quả chỉ chứng minh việc ghi đọc qua lần khởi động lại ở cấu hình SQLite trên volume. Cần thử riêng nếu dùng Supabase/Postgres, nhiều replica, khôi phục sao lưu hoặc phiên đăng nhập sản phẩm. Không triển khai bản thử lên production.
