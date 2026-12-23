# Gỡ Project A — sao lưu Neon + KV (đã làm) và P2 đợt 2a (T-212)

Ngày: 23/12/2026. Nối tiếp 01 (đợt 1) và 02 (kho dữ liệu, ở PR #767). Chủ dự án đã cho phép truy cập; Claude dùng thông tin kết nối có sẵn trên máy (`quant-macro-scanner/.env.local`) **trong tiến trình, không in giá trị**, chỉ chạy truy vấn đọc (`BEGIN READ ONLY`).

## 1. Sao lưu — xong [đo]
Thư mục ngoài repo: `C:\Users\HP\backup-project-a-2312\` (không commit).

| Kho | Kết quả |
|---|---|
| Neon (PostgreSQL 18.7, Singapore, pooler) | **17 MB**, 28 bảng, 4.228 hàng → `neon/*.ndjson` (9,3 MB) + `_columns.json` + `_manifest.json` (số hàng, hash từng bảng). Mọi bảng khớp số đếm. Xuất trong một giao dịch `REPEATABLE READ` chỉ đọc |
| KV (Upstash) | 225 khoá, 0 lỗi → `kv/kv-all.ndjson` (44 MB; kèm loại, TTL). 103 khoá dữ liệu thật + 122 khoá bộ đệm (`qc:`, `cotuc:rt:`) |
| Mã nguồn repo A | `quant-macro-scanner-all.bundle` (2,6 MB, mọi nhánh) |

Đây là CSDL đang chạy thật: tin vĩ mô mới nhất 21/12.

## 2. Bảng nào còn sống [đo, từ mốc thời gian ghi mới nhất]
- **Còn được ghi (trong tuần qua):** `SieuQuetStockItem`/`SieuQuetIndexState` (22/12), `hose_foreign_net_buy` (22/12), `MacroNewsRecord` (21/12), `DividendAiAnalysis` (20/12), `AgmCycleWindow` (19/12), `DividendCycleWindow`/`DividendEventCache`/`DividendUniverseEntry`/`CatalystSource` (quét hằng ngày; mốc thời gian lẫn ngày chia tương lai nên chưa tách được).
- **Dừng từ 10/10 hoặc sớm hơn** (đúng thời điểm việc chuyển sang kho Cổ tức Gateway): `TimingSignalCache`, `CotucDecisionState`, `EarningsSeasonalityCache`, `Confluence*`, `ImpactEdge`, `DebateSession`, `SieuQuetUniverseTicker` (4/10), `SieuQuetEvent` (13/9); `InsightOutcome` 31/10; `SectorTop20Entry` 20/11.
- **Rỗng:** `ConfluenceSignalCache`, `CotucSignalTrack`, `SectorSignalTrack`, `SieuQuetEventCandidate`, `SieuQuetRateState`, `SourceReference`.

→ Chỉ khoảng 8 bảng thật sự cần chuyển ghi/đọc; CSDL nhỏ (17 MB) nên chuyển hẳn vào kho của Gateway là khả thi (xem mục 5).

## 3. Phát hiện quan trọng về KV [đo]
**Cơ sở Upstash của Project A là CÙNG cơ sở mà Gateway dùng để sao lưu sổ** (`LEDGER_BACKUP_REDIS_URL`; 93 khoá `gq:ledger:*`). Khi gỡ Project A **không được xoá cơ sở Upstash này** (nếu không Gateway mất bản sao lưu sổ). Chỉ xoá/ngừng phần của Project A.
Dữ liệu thật trong KV: `gq:ledger:*` (của Gateway), `catalyst:signal-ledger`, `catalyst:calibration`, `catalyst:snapshot:history`, `catalyst:ranks:previous`, `fund:inv_history`, `fund:tcrc_history`, `market-data:latest`, `cotuc:lastgood:*`, `cotuc:data-version`.

## 4. P2 đợt 2a — 10 route nữa chạy trên Gateway (T-212)
Cùng cơ chế đợt 1 (qms-src → esbuild → `vendor/qmsRoutes.mjs`, cờ `FEATURE_QMS_ROUTES`), tổng **28 route**.
- 7 route đọc (được giao diện dùng): `catalysts/{vn30-review-latest,unmapped-sectors}`, `cotuc/{signal-tracking,timing-signals,event-study,decision-states,buy-timeline}`.
- 3 route ghi khoá `vn30/msci/sbv` trong KV (`catalysts/{vn30-review-watch,msci-upgrade-watch,sbv-rate-watch}`), thay workflow GitHub `vn30-review-watch` của repo A. Yêu cầu Bearer `CRON_SECRET`: kiểm không bí mật/sai bí mật → 401 cả ba (không tốn lượt Gemini). **Chưa có lịch gọi chúng trên Gateway**: cần thêm vào bộ lập lịch Gateway (hằng tuần) trước khi lưu trữ repo A.
- KV: bộ nạp tự ánh xạ `KV_REST_API_*` từ `LEDGER_BACKUP_REDIS_*` có sẵn (không đặt biến mới). Gói nhúng thêm `@upstash/redis` và `@google/genai`: **2,0 MB** (trước 137 KB), nạp lười ở yêu cầu đầu tiên. Dựng lại cần `QMS_NODE_MODULES` trỏ tới `node_modules` có hai gói này.
- **Đối chiếu ngược với Project A production: 26/26 URL cùng trạng thái 200** (19 giống hệt, 7 cùng cấu trúc: chỉ khác dấu thời gian/dữ liệu sống). 7 route mới đều giống hệt.
- Kiểm tra: backend 2011/2011, 0 lỗi, 0 huỷ.

Chưa đo: bộ nhớ Gateway sau khi nạp gói 2 MB dưới tải; chưa kiểm giá trị của các route ghi (không gọi để tránh tốn Gemini).

## 5. Còn lại để đến đích
1. Gộp + triển khai đợt 2a (cần câu cho phép đích danh).
2. **Đợt 2b — route cần CSDL** (`sieu-quet-ai/*`, `cotuc/{events,universe-scores,cycle-stats}`, `global/*`, `locnganh/{sector-cycle,sector-timing-signals}`) và các cron ghi (`dividend-*`, `sieu-quet-*`, `elite10-agm`, `refresh-*`, `sector-top20-scan`, `catalysts/{scan,ingest-hnx,ingest-hose,macro-calendar-sync}`). Hai hướng: (A) Gateway nối thẳng Neon (cần biến `DATABASE_URL` trên Gateway và thư viện `pg`/Prisma — cần cho phép); (B) chuyển ~8 bảng sống vào kho Gateway (bỏ hẳn Neon, nhiều việc hơn). Khuyến nghị A trước, B sau nếu muốn tắt Neon.
3. Chuyển lịch 5 workflow GitHub (repo A) sang bộ lập lịch Gateway.
4. Đổi `VITE_API_BASE_URL`, `VITE_COTUC_API_BASE`, `LEGACY_MARKET_API_BASE` về Gateway; theo dõi ≥ 10 phiên.
5. Tạm dừng Vercel → lưu trữ repo → xoá repo + dự án Vercel (không xoá Upstash/Neon cho tới khi xác nhận).
