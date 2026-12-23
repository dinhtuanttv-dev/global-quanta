# Gỡ Project A — P2 đợt 2b: route đọc CSDL Neon trên Gateway (T-213)

Ngày: 23/12/2026. Nối tiếp 03. Mọi thứ nằm sau cờ `FEATURE_QMS_ROUTES` (đã bật) và **chỉ chạy khi có `QMS_DATABASE_URL`** trên Gateway; thiếu biến thì các route này trả 503 và **không nạp Prisma**.

## Thiết kế [đo]
- 5 route đọc: `sieu-quet-ai/{scanner,events}`, `cotuc/{events,universe-scores,cycle-stats}`.
- Dùng đúng mã Project A (Prisma 7 + adapter pg + lớp đệm KV theo phiên bản bảng), đóng gói thành **gói riêng** `vendor/qmsRoutesDb.mjs` (5,7 MB), nạp lười ở yêu cầu CSDL đầu tiên. Route thường không bị ảnh hưởng. Không thêm phụ thuộc nào vào `package.json` của Gateway: Prisma, adapter, `pg` và WASM đều nằm trong gói.
- Client Prisma được **sinh lúc dựng** từ `qms-src/prisma/schema.prisma` (không commit; `qms-src/lib/generated/` nằm trong `.gitignore`). Dựng: `QMS_NODE_MODULES=<node_modules có prisma, @prisma/adapter-pg, pg, @upstash/redis, @google/genai> node backend/scripts/bundle-qms-routes.mjs`.
- `QMS_DATABASE_URL` được ánh xạ sang `DATABASE_URL` (Gateway không dùng biến này ở chỗ khác). Khuyến nghị đặt chuỗi của **vai trò chỉ đọc**.
- Lớp đệm KV của Project A (`qc:*`) giữ nguyên, nên các lượt đọc lặp lại không đánh thức Neon (bài học hết hạn mức Neon 10/2026).

## Đo [đo]
- Nạp Prisma + adapter ở tiến trình trống: **+46 MB RSS, +12 MB heap**; truy vấn đọc thật 0,7–2,2 s (kể cả kết nối nguội).
- Đối chiếu ngược với Project A production (cùng CSDL): 5/5 route cùng trạng thái 200 (1 giống hệt, 4 cùng cấu trúc, khác ở dấu thời gian).
- Backend 2015/2015.

## Chưa làm
- Các route cần Supabase (`global/*`, `locnganh/sector-*`) và mọi route/cron **ghi** vào Neon (`dividend-*`, `sieu-quet-*`, `elite10-agm`, `refresh-*`, `catalysts/{scan,ingest-*,macro-calendar-sync}`): cần tài khoản ghi và bộ lập lịch; làm ở đợt 2c.
- Đo bộ nhớ Gateway sau khi nạp gói CSDL dưới tải.
