# Elliott Pro v5.1 · Kỹ thuật và vận hành (EW-51)

Codex nghiên cứu, đặc tả và viết bản đầu trên `feat/elliott-pro-v51`. Claude rà lại, sửa, bổ sung phần máy chủ và nghiệm thu. [Bảng T01–T76, lỗi đã sửa và kết quả ngoài mẫu](09-Nghiem-thu-EW-51.md) · [Máy tính](study-1440.png) · [Điện thoại](study-390.png). Hai ảnh dùng dữ liệu SIM, không phải giá thị trường.

## Điểm truy cập và cờ

Kỹ thuật → Elliott Pro → M · Bản đồ cấu trúc sóng (v5) → **Nghiên cứu v5.1**. Thẻ chỉ hiện khi `FEATURE_ELLIOTT_STUDY=1` và `FEATURE_ELLIOTT_MAP=1`. Mặc định tắt: giao diện như trước, bốn đường API trả 404, không có job. Các mục A–G, Thư viện, Chiếu sóng, Tới một mức, Hiển thị không đổi vị trí.

## Thành phần

| Thành phần | Việc |
|---|---|
| `v51/series.ts` | Kiểm OHLC, gộp kỳ, đối chiếu lịch VNINDEX, RSI, phân kỳ, phá và kiểm tra lại vùng |
| `v51/geometry.ts`, `review.ts` | Luật theo họ và vị trí, phép chiếu hai thang, độ bền neo, kênh, so các cách đếm |
| `v51/confluence.ts` | Hội tụ giá và thời gian từ các đoạn tham chiếu rời nhau |
| `v51/ledger.ts` | Chấm giả thuyết chỉ bằng phiên đóng sau lúc khoá; dùng chung cho web và Gateway |
| `v51/ticks.ts` | Bước giá theo sàn và theo ngày |
| `v51/evaluate.ts` | Chấm vùng, độ phủ, tiêu chí đổi thông số |
| `backend/.../elliott/studyStore.js` | Snapshot có phiên bản (chỉ ghi thêm) và sổ giả thuyết theo tài khoản |

## Máy chủ

- `GET /api/market/elliott/study/snapshots?symbol=` và `/snapshot?symbol=&at=`: dữ liệu đúng như đã nhận tại thời điểm `at`. Mỗi lần nguồn đổi có một bản mới kèm lý do: nến mới, sửa giá, đổi gốc giá.
- `GET`, `POST /api/market/elliott/study/journal`: cần đăng nhập. Chỉ thêm, không sửa, không xoá. Gửi lại cùng nội dung chỉ có một dòng; sửa từ bản đã cũ trả 409.
- Job `elliottStudy` 16:45 ngày giao dịch: chụp mã trong danh mục và mã có sổ, rồi chấm. Kết quả đã chốt không tính lại.
- Ổ còn dưới 25 MB thì ngừng ghi snapshot. Tệp hỏng thì báo lỗi, không ghi đè.
- Hai bảng `market_user_elliott_study`, `market_user_elliott_study_events` chỉ ở kho cục bộ trên volume.
- Chưa đăng nhập hoặc đang phát lại quá khứ: chỉ có sổ mô phỏng trên thiết bị, ghi rõ như vậy.

## Thay đổi chạm mã cũ

- v5: ô tỷ lệ chỉ lấy trung vị khi để trống; từ chối số không hữu hạn; sóng E của tam giác chiếu được; cây mang cờ `provisional`.
- v4: bỏ mốc vô hiệu sai ở tam giác mở rộng và tam giác chạy.
- `elliott/history.js`: tải lại sau 15:30 và tự hết cờ "cũ". Các thay đổi trong mục này có hiệu lực cả khi cờ tắt.

## Kiểm lại

```sh
npx tsc --noEmit -p . && npm run lint:ui && npx vitest run
node tests/elliott-v51/browser.cjs     # cần Playwright trong .pa-tools
cd backend && npm test
```

## Giới hạn còn lại

1. Không có giờ công bố của nến trước lần chụp đầu. Snapshot chỉ đúng thời điểm từ ngày bật cờ.
2. Cách đếm phát lại là dựng lại từ giá điều chỉnh hiện nay, chưa phải ảnh chụp lúc đó.
3. Sổ `ew-scn-v5` cũ chưa quy đổi khi đổi gốc giá. Không sửa ở đây vì đang chạy đăng ký SC-r1.
4. Kho cục bộ dùng chung có thể ghi đè bảng khi một tệp phân đoạn không đọc được, và chưa có bản sao ngoài volume. Lỗi có sẵn, cần việc riêng.
5. Chưa có lịch sàn độc lập; dùng VNINDEX làm lịch chuẩn.

## Khôi phục

Đặt `FEATURE_ELLIOTT_STUDY=0` rồi triển khai lại Gateway: thẻ, API và job biến mất, dữ liệu giữ nguyên. Muốn bỏ cả các sửa đổi v4, v5 thì revert commit gộp của PR. Không có chuyển đổi cơ sở dữ liệu.
