# Gỡ Project A (tuan-quant-scanner / quant-macro-scanner): P0 sao lưu + P1 kiểm kê

Ngày: 23/12/2026. Chỉ đọc và sao lưu; chưa đổi hệ thống nào. Mục tiêu cuối: chuyển phần còn dùng sang Gateway, rồi lưu trữ và xoá Project A khỏi GitHub và Vercel.

Nhãn: **[đo]** = đọc trực tiếp từ mã/hệ thống; **[ước]** = suy luận, chưa kiểm.

## 1. P0 — Sao lưu (xong)

Thư mục ngoài repo: `C:\Users\HP\backup-project-a-2312\` (không commit vì chứa toàn bộ lịch sử).

| Tệp | Nội dung |
|---|---|
| `quant-macro-scanner-all.bundle` | Mọi nhánh + lịch sử của repo A (2,6 MB) |
| `working-tree-chua-commit.patch` | 3 tệp sửa dở trên bản sao cục bộ |
| `heads.txt`, `remote-branches.txt`, `worktrees.txt` | Đầu nhánh, 52 nhánh remote, 7 worktree |
| `route-inventory.json` | Bảng kiểm kê 88 route (mục 3) |

Phát hiện:
- Bản sao cục bộ `main` **lùi 80 commit** so với `origin/main` (484bf38) nên thiếu `lib/jobs`. Mọi kiểm kê dưới đây dùng `origin/main`. [đo]
- 3 tệp sửa dở (`quality-score/route.ts`, `dividend-quality-score.ts`, xoá `yahoo-quotesummary.experiment.ts`) khác `origin/main` theo hướng bản cũ hơn, không phải việc mới. Đã lưu patch. [đo]
- Nhánh `perf/vercel-cpu-cache` có 1 commit (3b9c379) chưa lên origin; đã nằm trong bundle. [đo]
- Repo A không có PR mở, không có stash. [đo]
- **Chưa sao lưu CSDL**: máy không có `pg_dump`/`psql`, và `DATABASE_URL` nằm trên Vercel (không đọc giá trị). Việc này cần anh quyết định cách làm (mục 6).

## 2. Hạ tầng của Project A [đo]

- Vercel: dự án `tuan-quant-scanner` (`prj_wxTzFwJ8UGD9bXEAQhSTYNMCcAg7`), tên miền dùng trong mã: `tuan-quant-scanner-psi.vercel.app`. Hobby chỉ giữ log 1 giờ, nên không đo được lưu lượng dài hạn; mẫu 50 phút chỉ có 1 yêu cầu (`/api/sieu-quet-ai/scanner`).
- Biến môi trường (chỉ tên, 18 dòng): `DATABASE_URL`, `KV_REST_API_URL/TOKEN`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SUPABASE_URL/ANON_KEY`, `GQ_SUPABASE_URL`, `GQ_SUPABASE_PUBLISHABLE_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, `CRON_SECRET`, `INTERNAL_API_TOKEN`, `INTERNAL_API_BASE`.
- Prisma: 27 mô hình (bản cục bộ cũ chỉ có 23), PostgreSQL. KV: dùng ở khoảng 12 chỗ trong mã.
- 13 cron Vercel (mục 4) + 5 workflow GitHub Actions nằm trong repo A (mục 5).

## 3. Kiểm kê 88 route (`origin/main` của repo A) [đo, quét chuỗi đường dẫn]

Cách đếm: tìm đường dẫn route trong `global-quanta/src`, `backend/src`, `scripts`, `.github`. Khớp theo tiền tố nên **số "đang gọi" là cận trên** (ví dụ `/api/cotuc/earnings` khớp luôn `earnings-signal`).

- **41 đang được gọi** từ giao diện (FE) và/hoặc Gateway (GW).
- **12 chỉ là cron Vercel của A** (mục 4).
- **35 không thấy người gọi trong repo chính**; 9 trong số đó do workflow GitHub của A gọi (mục 5), còn lại 26 là ứng viên "đã chết" nhưng **chưa được xác nhận** (có thể do bộ lập lịch ngoài, hoặc gọi bằng chuỗi ghép động).

### 3a. Nhóm cần chuyển (đang gọi)
- Ohlcv, vũ trụ: `/api/ohlcv`, `/api/universe`, `/api/market-data` (+`/breadth`), `/api/proxy/yahoo`.
- Cổ tức / chu kỳ KQKD: `/api/cotuc/` gồm `annual-earnings-calendar`, `buy-timeline`, `cycle-paths`, `cycle-stats`, `decision-states`, `earnings`, `earnings-cycle-paths`, `earnings-cycle-stats`, `earnings-signal(s)`, `event-study`, `events`, `fundamentals`, `quality-score`, `seasonal-opportunities`, `signal-tracking`, `timing-signals`, `universe-scores`.
- Chất xúc tác: `/api/catalysts/` gồm `chat`, `domestic-events`, `latest`, `scan`, `unmapped-sectors`, `vn30-review-latest`; và `/api/chat`.
- Lọc ngành: `/api/locnganh/` gồm `sector-cycle`, `sector-timing-signals`, `signal-tracking`.
- Khác: `/api/global/housing`, `/api/global/stream`, `/api/sieu-quet-ai/scanner`, `/api/sieu-quet-ai/events`.
- Cron do Gateway gọi (qua `qmsJobs`, mặc định chạy tại chỗ): `timing-signals-scan`, `earnings-seasonality-scan`, `sector-timing-scan`, `sieu-quet-scan`.

Đã kiểm trên production: Gateway trả 404 cho hầu hết đường dẫn trên, Project A trả 200. Chỉ `/api/market/universe` có sẵn trên Gateway.

### 3b. Ứng viên "đã chết" (cần xác nhận trước khi bỏ)
`ai/analyze`, `black-swan`, `cotuc/ai-analysis`, `cotuc/cycle-stats-v3`, `cron/macro-news`, `cycle-fingerprint/analyze`, `elite-score/watchlist`, `global/impact-table`, `global/macro-daily-change`, `global/macro-history`, `market-data/{indices-compare,latest,liquidity-1030,vnindex-value-estimate}`, `ops/read-cache`, `pins`, `quant-funnel`, `recommendations/test-cafef`, `scored-stocks`, `sector-filter/{ping,top20}`, `sieu-quet-ai/candidates` (+`[id]/confirm`, `[id]/skip`), `tang1`, `world-data`.

## 4. Cron Vercel của A (13) [đo]
| Lịch (UTC) | Route |
|---|---|
| 0 23 * * 1-5 | refresh-macro |
| 0 18 / 19 / 20 / 21 * * * | dividend-universe-scan / dividend-events-scan / dividend-universe-score / dividend-ai-analysis |
| 0 23 * * 0 | dividend-cycle-scan |
| 30 22 * * * | sieu-quet-scan |
| 35 22 * * * | sector-top20-scan |
| 0 0 * * 0 | elite10-agm-cycle-scan |
| 0 1 * * * | sieu-quet-event-discover |
| 30 23 * * 0 | sieu-quet-universe-sync |
| 15 23 * * * | resolve-insight-outcomes |
| 0 3 * * 1 | refresh-lowfreq |

Chỉ `sieu-quet-scan` có Gateway gọi trực tiếp. 11 cron còn lại [ước] ghi dữ liệu vào CSDL của A (chưa truy vết từng cron). Chưa rõ giao diện nào đọc kết quả của chúng: đây là việc P1 còn nợ (mục 7).

## 5. Phụ thuộc ẩn: workflow GitHub Actions nằm trong repo A [đo]
Xoá hoặc lưu trữ repo A **tắt luôn các lịch này** (và các bí mật Actions của repo, trong đó có `CRON_SECRET`, nếu có):

| Workflow | Lịch (UTC) | Route gọi |
|---|---|---|
| catalyst-scan-pipeline | 0 8 * * 1-5 | catalysts/ingest-hnx, ingest-hose, scan |
| catalyst-backtest | 30 8 * * 1-5 | catalysts/fill-signal-prices, evaluate-signals |
| macro-calendar-sync | 0 1 * * * | catalysts/macro-calendar-sync |
| market-data-scan | */15 2-8 * * 1-5 | market-data/scan |
| vn30-review-watch | 0 2 * * 1 | catalysts/vn30-review-watch, msci-upgrade-watch, sbv-rate-watch |

Các route này nạp dữ liệu cho `catalysts/latest`, `vn30-review-latest` mà giao diện và Gateway đang đọc.

## 6. Rủi ro / việc cần quyết định
1. **CSDL**: chưa biết nhà cung cấp, kích thước, và bảng nào còn dùng. Cần sao lưu trước khi đụng tới. Cách làm: anh cho phép dùng `DATABASE_URL` trong một lần chạy `vercel env pull` hoặc tự chạy `pg_dump` (Claude không đọc khoá).
2. **Bundle `vendor/qmsJobs.mjs`** sinh từ `quant-macro-scanner/lib/jobs` (commit ec2b127). Phải đưa mã nguồn vào repo chính trước khi xoá repo A.
3. **Bộ nhớ Gateway**: đo 17:18 23/12 RSS 740–763 MB, heap 340–394 MB; từng OOM 11 lần ngày 23/10. Chuyển 41 route + job cần đo từng đợt.
4. Xoá GitHub/Vercel không hoàn tác: dùng "lưu trữ" + `pause_project` trước, xoá sau.

## 7. Việc P1 còn nợ
- Xác nhận 26 route "đã chết" (đối chiếu log 1 giờ là chưa đủ: cần thêm nhật ký trong 1–2 tuần, ví dụ ghi đếm yêu cầu từng route trên A).
- Truy vết từng cron `dividend-*`, `refresh-*`, `sector-top20-scan` tới bảng CSDL và tới nơi đọc kết quả.
- Kiểm KV (Upstash/Vercel KV) và `INTERNAL_API_*`: ai dùng.
- Đếm kích thước từng bảng trong 27 mô hình.
