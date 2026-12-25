# T-234 — Ghim mô hình Smart Note lên chart (SN-PIN)

Ngày 25/12/2026. Cờ `FEATURE_SN_PIN` (mặc định tắt; tắt thì giống hệt main).

## Rà soát trước khi làm

Bảng dưới là hai nút có sẵn trên thẻ mô hình:

| Nút | Hành vi | Thiếu gì so với yêu cầu |
|---|---|---|
| "Vẽ lên chart" | Vẽ một mô hình, chỉ giữ trong bộ nhớ tạm | Đổi mã hoặc tải lại trang là mất |
| "Lưu thành hình vẽ" | Đổi mô hình thành các hình vẽ tĩnh, có lưu lại | Mất liên kết với mô hình: không cập nhật trạng thái, không có mốc / kịch bản |

Người dùng cần nút thứ ba: chọn mô hình hợp nhất và **ghim**, để mỗi lần mở mã đó chart tự vẽ đúng mô hình, với dữ liệu mới nhất.

## Quyết định (người dùng chốt 25/12)

- Mỗi mã **1 mô hình**. Ghim mô hình khác thì thay mô hình cũ, có thông báo.
- Lưu **theo tài khoản, đồng bộ Gateway**. Bản trên máy dùng ngay, kể cả khi offline; đăng nhập thì đồng bộ, nên mở trên máy khác vẫn thấy.
- Lần quét mới không còn mô hình thì **tự bỏ ghim và báo**.
- Cờ riêng `FEATURE_SN_PIN`.

## Thiết kế

- **Chỉ lưu khoá tham chiếu:** `{ id, source, timeframe, title, pinnedAt }`, không lưu hình. Lần mở sau, chart lấy mô hình mới nhất theo id từ `/pattern-notes`, nên trạng thái, mốc và kịch bản luôn cập nhật.
- **Gateway:**
  - `GET` / `PUT /api/market/note-pins`, cờ tắt trả 404.
  - Bảng `market_user_note_pins`, chỉ ở kho cục bộ Railway.
  - Không tin dữ liệu gửi lên: chỉ nhận nguồn và khung đã biết, mã `[A-Z0-9]{2,10}`, tối đa 300 mã, 128KB.
  - Có phiên bản máy chủ: `baseUpdatedAt` lệch thì trả 409 kèm bản đang lưu.
- **Trình duyệt** (`useNotePins`):
  - Lưu trên máy theo khoá gắn tài khoản, kèm hàng đợi thao tác chưa đồng bộ.
  - Khi gặp 409: lấy bản máy chủ, áp lại thao tác của máy này (thao tác cuối của mỗi mã thắng) rồi lưu lại. Ghim của thiết bị khác không mất.
- **Mở chart** (`decidePin`):

  | Tình huống | Hành vi |
  |---|---|
  | Mô hình còn, cùng khung với chart | Tự vẽ, chip có dấu ghim |
  | Mô hình còn, khác khung | Chip "Đã ghim: … · khung tuần — xem"; bấm thì chuyển khung rồi vẽ |
  | Dữ liệu đọc đủ mà không còn mô hình | Bỏ ghim và báo |
  | Đang tải, lỗi, hoặc có nguồn báo lỗi đọc | Chờ; không bỏ ghim nhầm |

- Bấm "tắt" chỉ ẩn trong lần mở này; ghim vẫn còn.
- Ghim chỉ là lựa chọn hiển thị, không phải tín hiệu. Nhãn "Mô tả, chưa kiểm định" của mô hình giữ nguyên.

## Kiểm tra

- Backend `userNotePins.test.js` (5 test) và `featureFlags.test.js`; toàn bộ backend 2131/2131.
- Frontend:
  - `notePins.test.ts` (5 test);
  - `useNotePins.test.tsx` (5 test: cờ tắt, nạp từ máy chủ, ghim / bỏ ghim / máy mới, 409 giữ cả hai, mất mạng rồi đẩy bù);
  - test nút trên thẻ trong `PatternClusters.test.tsx`; test bật lỗi trên mã cũ.
- E2E `scripts/e2e/sn-pin.e2e.mjs` (giả hai thiết bị cùng tài khoản) trên bản build + Gateway production, với VRE và VNINDEX: ĐẠT. Các bước:
  1. cờ tắt: không nút, không gọi `/note-pins`;
  2. A ghim;
  3. B (máy mới) thấy chip khác khung → xem → vẽ;
  4. ghim khung ngày thì tự vẽ;
  5. B bỏ ghim;
  6. mô hình mất thì tự bỏ ghim + báo;
  7. 0 lỗi trang ở mọi bước.

## Để bật

Merge xong cần đặt `FEATURE_SN_PIN=1` trên Gateway và chạy `railway up`. Mỗi việc cần một câu cho phép riêng.
