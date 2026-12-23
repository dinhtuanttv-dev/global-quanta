# Gỡ Project A — chuẩn bị chuyển hướng giao diện + Gateway (T-217)

Ngày: 23/12/2026. Nối tiếp 05. Mục tiêu: sau khi gộp + triển khai, **giao diện và Gateway không còn gọi Project A**, trước khi tạm dừng Project A.

## Kiểm toán những gì còn gọi Project A [đo]
- **Giao diện:** 32 route (từ kiểm kê P1). Gateway chưa phục vụ 6: `catalysts/chat` (giao diện gọi Gateway trước, Project A chỉ là dự phòng), `chat` (SmartNote đã dùng Gateway), `global/stream` (hook đã bỏ), `locnganh/sector-cycle` (404 cả ở Project A), và **2 route thật sự còn dùng Project A**: `global/housing`, `locnganh/sector-timing-signals`.
- **Gateway:** 10 chỗ mặc định gọi `LEGACY_MARKET_API_BASE` (Project A): mọi đường nó gọi (`ohlcv`, `universe`, `market-data/breadth`, `proxy/yahoo`, `cotuc/{buy-timeline,decision-states,events,annual-earnings-calendar,earnings-cycle-*}`, `catalysts/latest`, `sieu-quet-ai/{events,scanner}`) nay đều do Gateway tự phục vụ.

## Thay đổi
1. **`/api/global/housing`**: Gateway phục vụ bản chụp 9 quốc gia (BIS 2026-Q2, lấy 21/11/2026) trong `market/static/worldHousing.json`, cùng hợp đồng `{ countries }`. Dữ liệu đổi mỗi quý, thay tệp để cập nhật (Project A đọc Supabase, đang bị hạn chế).
2. **`/api/locnganh/sector-timing-signals`**: thêm vào gói CSDL; Supabase thay bằng client giả ném lỗi (mã gọi đã có nhánh dự phòng). Đối chiếu với Project A: cùng cấu trúc.
3. **Cron `sieu-quet-scan`** (30 22 * * *) thêm vào lịch (sai sót ở đợt 2c: Gateway có `scanEngine` riêng nhưng KHÔNG ghi bảng `SieuQuet*` mà `/api/sieu-quet-ai/*` đọc). Lịch giờ có 19 job.
4. **Giao diện**: `lib/projectApiBase.ts` — production mặc định là Gateway, **bỏ qua** biến cũ `VITE_API_BASE_URL` (bí mật trên Vercel, trỏ Project A), nên không cần sửa cài đặt Vercel. Ghi đè/quay lại Project A khi sự cố: đặt `VITE_QMS_API_BASE`. Dev/test giữ hành vi cũ. 16 chỗ đổi.
5. **Gateway**: `market/legacyBase.js` — `LEGACY_MARKET_API_BASE` đặt rõ thì thắng; không đặt + `FEATURE_QMS_ROUTES` bật thì tự gọi chính Gateway; cờ tắt thì Project A như main. 10 chỗ đổi.

## Kiểm tra [đo]
Backend 2040/2040. tsc 0 lỗi. vitest: chỉ 2 test `watchlistSync` + `uiLint` (có sẵn từ trước, cả ở main); lint:ui `accent-text` 182>181 có sẵn.
Đối chiếu route CSDL với Project A thật: 32/32 URL (19 giống hệt, 13 cùng cấu trúc).

## Rủi ro / chưa đo
- Dữ liệu housing là bản chụp, cập nhật thủ công mỗi quý.
- Giao diện đổi sang Gateway ngay khi Vercel dựng xong: nếu có route tôi bỏ sót, cách lùi nhanh nhất là đặt `VITE_QMS_API_BASE=https://tuan-quant-scanner-psi.vercel.app` rồi dựng lại (không cần đổi mã).
- Chưa đo bộ nhớ Gateway khi giao diện kéo hết lưu lượng sang (trước đây phần lớn qua Vercel CDN).
