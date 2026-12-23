# Gỡ Project A — kho dữ liệu cần sao lưu và chuyển (Neon, KV, Supabase, GitHub)

> **Cập nhật 23/12 tối:** sao lưu Neon (17 MB, 28 bảng) và KV (225 khoá) ĐÃ làm bằng thông tin kết nối có sẵn trên máy, chỉ đọc (xem 03_SAO_LUU_VA_DOT_2A.md, ở PR #770). Các mục "Việc anh làm" bên dưới nay chỉ còn là lựa chọn dự phòng (nhánh sao lưu trên chính Neon). **Lưu ý mới: Upstash của Project A là cùng cơ sở với bản sao lưu sổ của Gateway; không được xoá.**


Ngày: 23/12/2026. Chỉ đọc mã; Claude không đăng nhập tài khoản Neon/Supabase/Upstash của chủ dự án nên **chưa đo dung lượng, chưa sao lưu**. Tài liệu này nói rõ cần làm gì, ở đâu, và để lại việc gì.

Nhãn: **[đo]** = đọc từ mã/hệ thống; **[ước]** = suy luận chưa kiểm.

## 1. Neon (PostgreSQL của Prisma) [đo từ schema + mã]
- Prisma 7 + `@prisma/adapter-pg`; biến `DATABASE_URL` nằm trên Vercel (loại *sensitive*, `vercel env pull` không xuất giá trị). Gateway **không** có `DATABASE_URL`.
- 27 mô hình trong `prisma/schema.prisma`. 11 bảng được route đang dùng/cron đọc-ghi:
  `DividendUniverseEntry`, `DividendCycleWindow`, `DividendEventCache`, `DividendAiAnalysis`, `AgmCycleWindow`, `SieuQuetEvent`, `SieuQuetIndexState`, `SieuQuetStockItem`, `SieuQuetUniverseTicker`, `SieuQuetEventCandidate`, `InsightOutcome`.
- 16 bảng còn lại không route nào trong nhóm "đang dùng" chạm tới: `MacroNewsRecord`, `CatalystSource`, `SourceReference`, `ImpactEdge`, `SieuQuetRateState`, `ConfluenceSignalCache`, `ConfluenceAuditLog`, `ConfluenceScoreHistory`, `DebateSession`, `SectorTop20Entry`, `hose_foreign_net_buy`, `TimingSignalCache`, `EarningsSeasonalityCache`, `CotucDecisionState`, `CotucSignalTrack`, `SectorSignalTrack`. Năm bảng Cổ tức/mùa vụ (`TimingSignalCache`…`SectorSignalTrack`) **[ước]** đã chuyển sang kho Cổ tức trên Gateway (B0–B4, 24/10); cần xác nhận trước khi bỏ. **Vẫn phải sao lưu đủ cả 27 bảng.**

### Việc anh làm trên console Neon (Claude không làm thay được)
1. Mở dự án chứa CSDL của Project A (dự án có các bảng `Dividend*`, `SieuQuet*`). Ghi lại: tên dự án, vùng, dung lượng (Storage), số nhánh.
2. **Tạo nhánh sao lưu**: Branches → Create branch từ nhánh chính, đặt tên `backup-2026-12-23` (copy-on-write, không tốn thêm nhiều dung lượng). Nếu gói có Snapshots thì tạo thêm một bản chụp cùng tên.
3. Trong Settings → Roles: tạo vai trò **chỉ đọc** (ví dụ `readonly_migrate`) và lấy chuỗi kết nối **pooled** của vai trò đó. **Không dán chuỗi này vào chat.** Đặt nó làm biến Railway của Gateway (tên đề xuất `QMS_DATABASE_URL`) bằng cách tự chạy `railway variable set` hoặc dashboard; hoặc nói tôi rồi cho phép đích danh việc đặt biến, anh dán giá trị trực tiếp ở dashboard.
4. Báo lại cho Claude: tên dự án, dung lượng, và "đã tạo nhánh sao lưu".

Sau đó Claude làm (đợt 2): thêm bộ đọc `pg` vào Gateway (cần anh cho phép thêm phụ thuộc), chuyển route cần CSDL sau cờ riêng, đối chiếu ngược với Project A như đợt 1, rồi mới tính tới việc ngừng ghi vào Neon.

## 2. KV (Upstash / Vercel KV) [đo từ mã]
`KV_REST_API_URL/TOKEN` cũng là biến *sensitive*. KV có **hai vai trò**:

| Vai trò | Nơi dùng | Hệ quả khi gỡ |
|---|---|---|
| Bộ đệm thuần | `lib/read-model/query-cache.ts` (đệm kết quả Prisma), `lib/cotuc/data-version.ts` | Bỏ được; mã tự rơi về đọc thẳng CSDL. Không cần sao lưu |
| **Dữ liệu thật** | `catalyst:signal-ledger`, `catalyst:calibration` (SignalLedger), snapshot chất xúc tác (SnapshotStore), khoá `vn30/msci/sbv` (`catalysts/vn30-review-latest`), `pins`, `ScanCircuitBreaker` | **Phải xuất trước khi xoá.** Sổ tín hiệu tích luỹ theo thời gian, mất là không dựng lại được |

Việc anh làm: trong console Upstash (hoặc Vercel → Storage), xuất (Export/Backup) toàn bộ khoá, hoặc cho Claude biết loại KV để hướng dẫn. Ghi chú: Gateway đã có snapshot chất xúc tác riêng trên Railway Volume (31/10) nên **[ước]** một phần khoá KV đã lỗi thời; cần kiểm khoá nào còn được ghi.

## 3. Supabase [đo từ mã]
Project A dùng `SUPABASE_SERVICE_ROLE_KEY` cho các cron `refresh-macro`, `refresh-lowfreq`, `sector-timing-scan`, `sector-top20-scan`, `locnganh/*`, `global/*`. Dự án đã ở trạng thái hạn chế băng thông từ 18/10 (xem ghi nhớ Supabase egress), và Gateway từng dùng cách trung lập 50 khi thiếu Supabase. Cần anh xác nhận: các bảng Supabase nào còn là **nguồn** của giao diện (ví dụ Risk-On, macro). Không cần sao lưu ngay nếu chỉ là dữ liệu dẫn xuất.

## 4. GitHub (repo `quant-macro-scanner`) [đo]
- Đã sao lưu bundle toàn bộ nhánh + lịch sử ở `C:\Users\HP\backup-project-a-2312\` (ngoài repo).
- 5 workflow Actions của repo A (nạp chất xúc tác, mỗi 15 phút `market-data-scan`, v.v.) **phải được thay** bằng lịch chạy trên Gateway trước khi lưu trữ repo; các route đích đều cần CSDL/KV nên nằm trong đợt 2.
- Bí mật Actions (`CRON_SECRET`…) mất theo repo; Gateway đã giữ bản `PROJECT_A_CRON_SECRET`.

## 5. Thứ tự tới đích (mỗi bước đều cần câu cho phép đích danh khi chạm production)
1. Anh: nhánh sao lưu Neon + vai trò chỉ đọc + xuất KV (mục 1–2).
2. Đợt 2: route CSDL/KV trên Gateway + đối chiếu ngược; chuyển 5 workflow sang lịch Gateway.
3. Đổi `VITE_API_BASE_URL`, `VITE_COTUC_API_BASE`, `LEGACY_MARKET_API_BASE` về Gateway; theo dõi ≥ 10 phiên giao dịch.
4. Tạm dừng dự án Vercel `tuan-quant-scanner` (không xoá), theo dõi lỗi ẩn.
5. Lưu trữ repo GitHub (archive), giữ 30 ngày, rồi xoá repo + dự án Vercel + (nếu muốn) dự án Neon.
