# Gỡ Project A — P2 đợt 1: 18 route chạy trên Gateway (T-210)

Ngày: 23/12/2026. Nối tiếp [00_P0_P1_KIEM_KE.md](00_P0_P1_KIEM_KE.md). Tất cả nằm sau công tắc **FEATURE_QMS_ROUTES** (mặc định tắt: Gateway y như cũ). Chưa bật, chưa deploy.

## Cách làm
Không viết lại thuật toán. Mã nguồn route + thư viện của Project A được chép vào `backend/qms-src/` (75 tệp, commit 484bf38 của quant-macro-scanner) để **dựng lại được sau khi repo A bị xoá**, rồi đóng gói bằng esbuild thành `backend/src/market/vendor/qmsRoutes.mjs` (137 KB, dựng tất định).
- `next/server` được giả lập bằng `qms-src/_shim/next-server.js` (chỉ `NextResponse.json` và `instanceof NextResponse` được dùng).
- Bộ chuyển đổi Express `backend/src/routes/qmsRoutes.js` đổi yêu cầu thành `Request` chuẩn web, gọi đúng hàm `GET` của route, trả `Response`. Gắn **sau cùng**, ngay trước handler 404: không đè route nào Gateway đã có. Chỉ GET, chỉ khớp đúng đường dẫn đã đóng gói.
- `QMS_ROUTES_ALLOW` (tuỳ chọn) cho phép bật từng route một khi chuyển dần.
- Các route gọi lại kho Cổ tức/Chất xúc tác của Gateway: tự trỏ về `127.0.0.1` và dùng `PROJECT_A_CRON_SECRET` có sẵn, **không cần đặt biến mới**.
- Dựng lại gói: `node backend/scripts/bundle-qms-routes.mjs` (từ `global-quanta`). Gói không chứa Prisma/Supabase/KV/next (có kiểm).

## 18 route đợt 1 (chỉ gọi mạng công khai, không CSDL/KV/Supabase)
`catalysts/{domestic-events,latest}`, `cotuc/{annual-earnings-calendar,cycle-paths,earnings,earnings-cycle-paths,earnings-cycle-stats,earnings-signal,earnings-signals,fundamentals,quality-score,seasonal-opportunities}`, `locnganh/signal-tracking`, `market-data`, `market-data/breadth`, `ohlcv`, `proxy/yahoo`, `universe`.

Ghi chú: `catalysts/latest` đã có sẵn trên Gateway (router Chất xúc tác gắn trước nên thắng); bản trong gói chỉ là dự phòng.

## Đối chiếu ngược (backtest) với Project A production [đo]
`node backend/scripts/qms-routes-parity.mjs` (qua `railway run`, bí mật không in) gọi cùng 19 URL mẫu vào Project A và vào bản chạy qua bộ chuyển đổi, rồi so trạng thái + JSON.

| Lần | Kết quả |
|---|---|
| 1 | 16/19 khớp; **3 lỗi 502**: `earnings-cycle-stats`, `earnings-cycle-paths`, `annual-earnings-calendar` |
| sửa | Lỗi thật: bản giả lập `NextResponse` là đối tượng thường, mã A dùng `x instanceof NextResponse` → TypeError. Sửa thành class. Test mới **lỗi trên gói cũ** (2 test) rồi đạt sau sửa |
| 2 | **19/19 cùng trạng thái 200**: 12 giống hệt từng byte; 7 cùng cấu trúc, chỉ khác dấu thời gian (`generatedAt`), tuổi bộ nhớ đệm (`ageMinutes` 117 so với 120) và `volume` nến cuối / `volumeSpikeRatio` (dữ liệu nguồn đổi giữa hai lần gọi) |

Phát hiện phụ: `cotuc/earnings` lệch 1 ngày (`quarterEndDate` 12-31 so với 12-30) khi tiến trình chạy ở múi giờ UTC+7; ở `TZ=UTC` thì giống hệt. Vercel và Railway (không đặt `TZ`) đều chạy UTC nên Gateway khớp; bộ chuyển đổi in cảnh báo nếu múi giờ lệch UTC.

Chưa đo: tải thật (yêu cầu/giây), bộ nhớ Gateway khi bật cờ, độ trễ so với Vercel. Cần đo sau khi deploy, trước khi bật trên production.

## Kiểm tra
- `backend` toàn bộ: 2005/2005 (tăng 12 test: cờ 1, bộ chuyển đổi/gói 11), 0 lỗi, 0 huỷ.
- `npm run bundle:gateway`: không đổi nội dung (chỉ khác kiểu xuống dòng của `quantCore.mjs`, đã khôi phục).

## Các bước còn lại và cần câu cho phép đích danh
1. Gộp PR này (`merge #N`) và `railway up` từ gốc repo.
2. Đặt `FEATURE_QMS_ROUTES=1` (và tuỳ chọn `QMS_ROUTES_ALLOW`) trên Gateway; đo heap/RSS vài lần.
3. Đổi `VITE_API_BASE_URL`/`VITE_COTUC_API_BASE`/`LEGACY_MARKET_API_BASE` trên Vercel/Railway về Gateway.
4. Đợt 2 (chưa làm, cần quyết định CSDL): 9 route chỉ dùng KV (không CSDL), và nhóm cần Prisma/Supabase (xem 00_P0_P1_KIEM_KE.md mục 3): `sieu-quet-ai/*`, `cotuc/{events,universe-scores,cycle-stats}`, cron `dividend-*`, `elite10-agm`, `resolve-insight-outcomes`, `refresh-*`, `sector-top20-scan`.
5. 5 workflow GitHub Actions của repo A (nạp chất xúc tác): chuyển sang bộ lập lịch của Gateway trước khi lưu trữ repo A.

## Cập nhật 23/12 19:45 — cờ đã bật; bộ đệm (T-211)
- **FEATURE_QMS_ROUTES=1 đã bật trên Gateway production** (19:41, user cho phép đích danh). `railway up` bị Railway bỏ qua ("no changes detected in watch paths") nên dùng `railway redeploy` cùng image để biến có hiệu lực.
- Đối chiếu route thật trên Gateway production so với Project A (`node backend/scripts/qms-live-parity.mjs`): 19 URL cùng trạng thái 200; 11 giống hệt, 7 cùng cấu trúc (chỉ dấu thời gian/dữ liệu sống), 1 do router Chất xúc tác sẵn có của Gateway phục vụ.
- **Lỗi đo được:** Project A trả 50–100 ms nhờ CDN Vercel (`Vercel-CDN-Cache-Control: s-maxage`), Gateway không có CDN nên tính lại mỗi lượt: `cotuc/fundamentals` 7,6 s, `cotuc/earnings` 5,0 s, `cotuc/quality-score` 2,3 s. Chưa chuyển giao diện sang Gateway cho tới khi sửa.
- **Sửa:** bộ chuyển đổi tự đệm trong bộ nhớ theo đúng `s-maxage`/`stale-while-revalidate` mà route đặt (stale tối đa 1 giờ), chỉ đệm 200, tối đa 300 mục / 12 MB (đẩy mục cũ nhất), gộp yêu cầu đồng thời; tiêu đề `X-QMS-Cache: HIT|STALE|MISS`. 5 test mới (4 lỗi trên mã cũ). Backend 2010/2010.
- Bộ nhớ Gateway sau khi bật cờ (3 lần đo ngay sau khởi động): heap 203–275 MB, RSS 456–564 MB. Chưa đo dưới tải kéo dài.
