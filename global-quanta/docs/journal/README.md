# Tab Nhật ký (T-027, 13/12/2026)

Tab con **Nhật ký** thay tab **Rủi ro danh mục** trong tab Quyết định khi Gateway bật công tắc `FEATURE_JOURNAL`.
Tắt công tắc (mặc định) thì giao diện giống main, trừ phần sửa J0 (xem cuối trang).

## 1. Bật trên Railway (Gateway)

Cần hai biến môi trường. Người dùng tự đặt — không ghi vào repo, không dán vào chat.

| Biến | Giá trị | Ghi chú |
|---|---|---|
| `JOURNAL_KEK` | 32 byte ngẫu nhiên, base64 | Khoá chủ bọc khoá dữ liệu của từng người. Tạo: `openssl rand -base64 32`. **Lưu một bản ngoại tuyến** (trình quản lý mật khẩu). Mất khoá này = mất toàn bộ Nhật ký, không ai khôi phục được. Đổi khoá: dữ liệu cũ không giải mã được (giao diện báo "khoá chủ khác"). |
| `FEATURE_JOURNAL` | `true` | Hiện tab. `false` hoặc không đặt = ẩn tab, mọi đường `/api/elite/journal/*` trả 404. |

Thiếu `JOURNAL_KEK` mà bật `FEATURE_JOURNAL`: tab hiện thông báo "chưa sẵn sàng", API trả 503, không lưu gì.

Dữ liệu nằm trong các bảng `journal_*` của kho cục bộ Gateway (ổ đĩa Railway), **không** đẩy lên Supabase.

## 2. Bảo mật

- Mật khẩu Nhật ký **tách khỏi** mật khẩu đăng nhập, tối thiểu 10 ký tự, băm bằng cùng hàm băm của phần đăng nhập.
- Mỗi người có một khoá dữ liệu riêng (AES-256-GCM), bọc bằng `JOURNAL_KEK`. Lệnh, cài đặt, báo cáo cuối ngày đều mã hoá trước khi ghi.
  Đây là mã hoá **trên Gateway**, không phải đầu-cuối: Gateway giải mã khi bạn mở khoá; quản trị đặt lại mật khẩu thì dữ liệu vẫn đọc được.
- Mở khoá cấp một mã phiên giữ **chỉ trong bộ nhớ trang** (không localStorage, không cookie): tự hết sau 10 phút không dùng, tối đa 2 giờ, khoá khi tab bị ẩn quá 5 phút, khoá khi tải lại trang.
- Sai 5 lần: tạm khoá 15 phút, mỗi lần tiếp theo gấp đôi, tối đa 24 giờ. Giới hạn 30 lần thử mỗi 15 phút mỗi IP.
- 10 mã dự phòng (dạng `XXXX-XXXX-XXXX`, mỗi mã dùng một lần) hiện một lần khi đặt mật khẩu. Khôi phục bằng mã: tắt mã 6 số, đăng xuất Nhật ký ở thiết bị khác.
- Tuỳ chọn mã 6 số (TOTP, ứng dụng xác thực) khi mở khoá.
- Quên cả mật khẩu và mã dự phòng: quản trị đặt lại mật khẩu (dữ liệu giữ nguyên):
  `POST /api/elite/journal/admin/reset` với `Authorization: Bearer <MARKET_ADMIN_TOKEN>` và thân `{"email": "..."}`.
- Hoạt động bảo mật (mở khoá, sai mật khẩu, đổi mật khẩu…) giữ 500 dòng gần nhất, Cài đặt hiện 100 dòng mới nhất.
- Đăng xuất tài khoản trên trang cũng khoá Nhật ký ngay. Trang tự khoá đúng lúc phiên hết hạn (không chờ lần bấm kế tiếp).

## 3. Nhập lệnh

- **CSV**: xuất "Sổ lệnh" / "Lịch sử khớp lệnh" từ công ty chứng khoán, mở bằng Excel, *Lưu thành CSV UTF-8*. Chưa đọc trực tiếp `.xlsx`.
  Dấu phân cách `,` `;` hoặc tab tự nhận theo cả bảng (kể cả khi đầu file có vài dòng thông tin). Tự nhận cột theo tên tiếng Việt / tiếng Anh
  thường gặp; chọn lại cột nếu sai. Ngày tháng/ngày/năm (Excel tiếng Anh) tự nhận khi trong cột có ngày > 12; `yyyy-mm-dd`, `yyyy/mm/dd` đều đọc được.
  Giá dạng nghìn đồng (27,5) tự nhân 1.000 khi trung vị giá < 1.000 — chỉ nhân các dòng có giá < 1.000, dòng đã ghi đủ đồng (27.500) giữ nguyên.
  Lệnh trùng tự bỏ qua. Tối đa 5.000 lệnh mỗi lần.
- **Nhập tay** một lệnh. Số nhập theo cùng quy tắc với CSV (`95.500`, `95,5`). Hai lệnh giống hệt trong cùng ngày: nhập **giờ khớp** để không bị coi là trùng.
  Lệnh mua nên có giá cắt lỗ (định nghĩa 1R). Nếu mã đang có trong danh mục Elite HL hôm nay, giao diện gợi ý cắt lỗ của Elite HL.
- Bộ nhận cột chưa kiểm trên file thật của VPS. **Cần một file mẫu** (đã xoá số tài khoản) để chỉnh tên cột.

## 4. Thống kê và quy tắc

- Ghép lệnh theo FIFO thành vòng giao dịch; lãi lỗ sau phí và thuế (phí thiếu thì ước theo % đã nhập và đánh dấu "ước").
- Dưới **30 vòng đã đóng**: chỉ hiện số vòng, không hiện tỷ lệ thắng, kỳ vọng, hệ số lợi nhuận.
- Mức bằng chứng của mọi thống kê Nhật ký là **Mô tả** (lệnh của chính bạn, không phải kiểm định).
- Quy tắc tự đặt: bắt buộc cắt lỗ, rủi ro tối đa mỗi lệnh (% vốn), số vị thế tối đa, không bình quân giá xuống; kiểm thêm cắt lỗ muộn (bán thấp hơn cắt lỗ quá 2%).
- Tín hiệu: đối chiếu lệnh mua với sổ tín hiệu Siêu quét trong 30 ngày trước ngày mua (không tính tín hiệu cùng ngày).
- Rủi ro: vị thế đang mở, tỷ trọng theo giá vốn (chia cho vốn nếu đã nhập), cùng bộ tính rủi ro với danh mục Elite.

## 5. Nhận báo cáo cuối ngày VPS (J9)

1. Trong Nhật ký › Cài đặt › *Tạo khoá nhận*. Khoá `jk_…` chỉ hiện một lần, chỉ **ghi** được (không đọc dữ liệu).
2. Mở <https://script.google.com> bằng tài khoản Gmail nhận thư VPS, tạo dự án mới, dán `docs/journal/vps-intake.gs`.
3. *Cài đặt dự án › Thuộc tính tập lệnh*: `JOURNAL_INTAKE_KEY` = khoá vừa tạo, `JOURNAL_INTAKE_URL` = `https://<gateway>/api/elite/journal/intake/eod`.
4. Sửa `QUERY` cho đúng người gửi / tiêu đề thư VPS. Chạy `processVpsReports` một lần để cấp quyền, rồi tạo trình kích hoạt theo giờ (ví dụ 18:00–19:00 hằng ngày).
5. Thư đã gửi được gắn nhãn `journal/sent`. Gateway bỏ thư trùng theo Message-ID. Tối đa 60 thư mỗi giờ.

Số đọc từ thư là **gợi ý, chưa đối chiếu** và không tự thêm vào sổ lệnh. Bộ đọc `vps-eod-v0` chưa kiểm trên thư thật: **cần một thư mẫu** (đã xoá số tài khoản).
Apps Script chạy trong tài khoản Google của bạn; nội dung thư chỉ đi tới Gateway của bạn.

## 6. Thay đổi không nằm sau công tắc (J0)

- Tab Rủi ro danh mục và Command Deck dùng chung bộ đệm `elite-risk`. Trước đây nếu Deck tải trước mà Gateway lỗi, tab treo "Đang tính…". Nay báo lỗi kèm nút *Thử lại*.
- Huy hiệu đổi thành **MÔ TẢ** trung tính, thêm dòng "Giả định giữ tỷ trọng hiện tại suốt cửa sổ tính", chữ tối thiểu 11px, bỏ chữ in hoa.

## 7. Kiểm thử

- Backend: `node --test test/journal.test.js test/featureFlags.test.js` (trong `backend/`).
- Lõi tính: `npx vitest run src/lib/quant-core/journal`.
- Giao diện: `npx vitest run src/components/elite10/journal src/components/elite10/center`.
