# Gỡ Project A — P2 đợt 2c: lịch chạy nền trên Gateway (T-216)

Ngày: 23/12/2026. Nối tiếp 04. Mọi thứ nằm sau cờ **`FEATURE_QMS_CRONS` (mặc định TẮT)**; cờ tắt = Gateway y như cũ. Chưa bật, chưa triển khai.

## Gì được thêm [đo]
- `vendor/qmsCronsDb.mjs` (9,7 MB): 18 route cron/ghi của Project A, **KHÔNG gắn vào HTTP**; chỉ được nạp trong worker_thread khi tới giờ.
- `market/cotuc/qmsCrons.js`: bộ lập lịch (giờ UTC, cú pháp cron 5 trường) chạy **tuần tự** từng job trong worker riêng (heap có trần 384 MB, hết giờ 290 s), không bù lượt lỡ, không chồng lượt cùng job; hàng đợi tối đa 40. `GET /api/health/qms-crons` xem trạng thái.
- `market/cotuc/qmsCronWorker.mjs`: worker gọi đúng hàm `GET` của route với `Authorization: Bearer <PROJECT_A_CRON_SECRET>`.
- Bảng lịch `CRON_JOBS` (`routes/qmsRoutesList.js`): 9 cron `vercel.json` + 9 job từ 5 workflow GitHub của repo A (chất xúc tác, `market-data/scan` mỗi 15 phút, `vn30/msci/sbv-watch` hằng tuần).
- Job cần CSDL ghi (`db:true`) dùng biến **`QMS_DATABASE_RW_URL`** (vai trò ghi hẹp, chưa tạo); thiếu biến thì bỏ job và ghi log.
- KHÔNG gồm: `sieu-quet-scan`, `timing-signals-scan`, `earnings-seasonality-scan`, `sector-timing-scan`, `catalysts/scan` (Gateway đã tự lập lịch); `refresh-macro`, `refresh-lowfreq`, `sector-top20-scan` (cần Supabase, đang bị hạn chế) — để đợt sau.

## Phát hiện bảo mật về Project A [đo]
**9 route `/api/cron/*` của Project A KHÔNG kiểm bí mật** (`export async function GET()` không nhận request): `dividend-universe-scan`, `dividend-events-scan`, `dividend-universe-score`, `dividend-ai-analysis`, `dividend-cycle-scan`, `elite10-agm-cycle-scan`, `sieu-quet-event-discover`, `sieu-quet-universe-sync`, `resolve-insight-outcomes`. Trên Vercel ai cũng gọi được để kích hoạt quét và ghi CSDL (hai cái trong số đó gọi Gemini). Chưa có bằng chứng bị lạm dụng, nhưng đây là rủi ro đang tồn tại cho tới khi Project A bị tạm dừng.
Trên Gateway chúng chỉ chạy trong worker theo lịch, **không có đường HTTP nào** (có test chặn: route không kiểm quyền không được nằm trong danh sách HTTP). Phát hiện này cũng làm lộ một lỗi trong test của tôi (đã gọi thật một job với CSDL giả): test nay ép `DATABASE_URL` giả và chỉ gọi route có kiểm quyền.

## Đo / kiểm [đo]
- Cron tick đúng giờ UTC (khớp `vercel.json`/workflow), mọi job chạy ≥ 1 lần/tuần, tuần tự không song song, lỗi một job không chặn job sau.
- Chạy đầu-cuối thật qua worker: `market-data/scan` → HTTP 200, khoá KV `market-data:latest` được ghi (generatedAt cách 10 s). Đây là job duy nhất đã chạy thật (không cần CSDL; cùng việc Project A làm mỗi 15 phút). **Các job ghi CSDL và job gọi Gemini chưa chạy thử** để không ghi vào CSDL thật khi Project A còn chạy.
- Backend 2030/2030.

## Quy trình chuyển giao (mỗi bước cần câu cho phép đích danh)
1. Gộp + `railway up` (cờ còn tắt, không đổi hành vi).
2. Tạo vai trò Neon `gateway_rw` (DML trên các bảng, không DDL/CREATE), đặt `QMS_DATABASE_RW_URL` (`--skip-deploys`).
3. **Cùng lúc**: tạm dừng dự án Vercel `tuan-quant-scanner` (tắt cron Vercel) + vô hiệu hoá 5 workflow GitHub của repo A, rồi đặt `FEATURE_QMS_CRONS=1` + triển khai. Không được để hai bên cùng chạy (job AI chạy đôi tốn lượt Gemini, ghi đôi vào CSDL).
4. Theo dõi `/api/health/qms-crons`, log `[qms-crons]`, so sánh bảng `DividendUniverseEntry`/`MacroNewsRecord`… có được ghi mới (mốc thời gian) trong 24–48 giờ.
5. Có sự cố: đặt `FEATURE_QMS_CRONS=0` và bật lại cron Vercel/workflow (phương án lùi).
