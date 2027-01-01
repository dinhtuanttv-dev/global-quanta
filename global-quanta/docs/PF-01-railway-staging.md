# PF-01 · Biên bản nghiệm thu Railway staging ngày 30/12/2026

**Đạt bài thử phát lại dữ liệu thật trong dịch vụ riêng pf-acceptance. Chưa duyệt phát hành chính thức.**

[Railway staging](https://railway.com/project/fa664c46-42f8-4a81-8edb-330d0b1ee55c/service/0623f4af-a22d-4dc4-9121-01c736080f91?id=99064fef-a937-4b95-bacf-85be449b0622) · Deployment `8f0f616a-5936-4bbf-8501-f6da142c5711` · SUCCESS · nhật ký kết thúc bằng PASS.

## Đối chiếu sàn và nến

Dữ liệu Gateway SSI_FC_V2 gồm 252 mã theo scanner/universe, giá điều chỉnh cộng dồn. Đối chiếu sàn với VNDirect theo mã ngày 23 và 30/12. Cuối kỳ khớp 252/252, gồm 215 HOSE và 37 UPCOM. Đã xác định 33 mã từ HNX chuyển sang HOSE. Đây là tập con trong danh sách quét của dự án.

Theo [thông báo trên HNX](https://portal.hnx.vn/vi-vn/chi-tiet-su-kien-60023655-0-hnx.html?_page=1) và [danh sách VNDirect](https://www.vndirect.com.vn/tin_vndirect/299-ma-co-phieu-niem-yet-tren-san-hnx-se-chuyen-sang-giao-dich-tai-san-hose-tu-ngay-28-12-2026/), chỉ 33 mã đã xác nhận được loại 24–25/12 khỏi lịch riêng. Ngày 28/12 bắt đầu tính HOSE. Không đổi lịch toàn thị trường. Cần đối chiếu lại khi danh sách mở rộng.

| Phiên | Trước | Sau | Thiếu | Độ phủ |
|---|---:|---:|---:|---:|
| 21 | 216 | 249 | 3 | 98,81% |
| 63 | 210 | 245 | 7 | 97,22% |
| 126 | 204 | 237 | 15 | 94,05% |
| 252 | 195 | 229 | 23 | 90,87% |

Đếm độc lập theo lịch và biên OHLC khớp Worker ở cả bốn cửa sổ. Trong 252 phiên, bổ sung 10 nến trong bộ nhớ, giữ trống 164 lượt mã–phiên có khối lượng khớp bằng 0 và 58 lượt chưa đủ bằng chứng. Không sửa kho gốc. Hai nến giúp khôi phục cửa sổ 63 phiên của TIN ngày 19/11 và VGR ngày 12/10.

- AMY có 28 nến, HGI có 37 và DVV có 42 trong bản thu.
- VBB ngày 16/11, TLD ngày 15/12, TNC ngày 25/12 và GCF ngày 28/12 là ví dụ phiên không có khớp lệnh. Giữ các mã này ngoài kết quả yêu cầu chuỗi đủ 63 phiên.

## Phạm vi đã thử

Railway chạy Node 22, HTTP nội bộ, Worker, hai tài khoản thử và kho trong bộ nhớ. 15 nhóm, 10 mẫu vẽ, 18 bộ lọc, 59.621 cửa sổ lịch sử, 19 kết quả và 71 phép kiểm tra sau mẫu. Nhật ký HISTORY ghi 2.099 ms lần đầu và 12 ms khi trúng bộ nhớ đệm. Đã thử phân tách tài khoản, chuyển phiên và khởi tạo lại dịch vụ. Kiểm tra cục bộ đạt 83 bài Node, 23 bài Vitest, TypeScript, preflight và Chrome rộng 1440/390 px.

## Tái hiện bản chốt

Từ global-quanta, dùng đúng bản thu và tệp đối chiếu cùng ngày. Nếu chưa có tệp đối chiếu, chạy `node tests/patternFinderExchangeAudit.mjs $file` trước. Không thay chứng cứ cũ bằng dữ liệu ngày khác.

```powershell
$file = 'tests/pf-market-2026-12-30-1798626221143.log'
node --test backend/test/patternFinderRecovery.test.js
node tests/patternFinderMarket.mjs $file --browser
node tests/patternFinderStageBuild.mjs $file
```

Bộ đóng gói chỉ cho phép bảy tệp. Dữ liệu đầu vào nằm trong nhật ký cục bộ ngoài Git. Bài đối chiếu cố định theo đợt chuyển sàn này. Không dùng số lượng 33 làm điều kiện cho một phiên mới.

## Trước khi mở cờ chính thức

Sau lượt chạy một lần, đã [thử riêng Preview → Railway → SQLite trên volume](PF-01-preview-persistence.md) và xác nhận mẫu còn sau khi khởi động lại. Chưa đo độ trễ trình duyệt qua mạng thật. Không suy diễn hiệu quả đầu tư từ kết quả này.
