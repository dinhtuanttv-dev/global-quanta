# Triển khai bật cờ Dòng tiền (T-065) và kiểm ngược — 19–20/12/2026

## Đã làm (người dùng cho phép đích danh: chạy migration, đặt biến, deploy Gateway)
1. **5 migration Supabase: KHÔNG chạy, và không cần.** Tên miền dự án Supabase (`bgmargmtaxfsuwtwsryr.supabase.co`) không còn tồn tại: `nslookup` trên máy và trên DNS Google đều `Non-existent domain`; máy không có `supabase` CLI, `psql`, chuỗi kết nối hay token Management API. Gateway chạy `localFirstStore`: ghi **kho cục bộ trên ổ Railway** (không schema, khóa lấy từ tham số `"symbol,trading_date"`, `localStore.js:64,217`), Supabase chỉ là bản sao nền có ngắt mạch (`localFirstStore.js:57-66`). Cả 5 tệp là `add column if not exists` / `create table if not exists` (cộng thêm, lặp lại được). **Nếu sau này dựng lại một dự án Supabase**, chạy 5 tệp theo thứ tự trước khi bật sao lưu.
2. **Đặt biến (Railway, gateway/production):** `FEATURE_FLOW_LEDGER=1`, `FEATURE_FLOW_PRESSURE=1`, `FEATURE_FLOW_BAND=1`.
3. **Chưa bật `FEATURE_BOOK_RECORDER`** (đợt 2): tài liệu ghi "chưa kiểm được RSS Gateway khi bật" và Gateway từng hết bộ nhớ; ngoài phiên không có tick để đo. Bật đầu phiên giao dịch có người theo dõi.
4. **Deploy:** `railway up` bị Railway ghi `SKIPPED` (cùng mã với bản đang chạy) nên biến chưa hiệu lực; dùng `railway redeploy` khởi động lại đúng bản đang chạy (main `e9869a22`) với biến mới. `/api/market/features` báo `flowLedger`, `flowPressure`, `flowBand` = true; `bookRecorder` = false.

## Kiểm ngược (dữ liệu thật công khai của Gateway, chỉ đọc)
Công cụ: `docs/dong-tien/so-phien-backtest.mjs` — chạy ĐÚNG `ledgerRowsFor` / `reconSummary` của mã production trên nến phút `/ta-intraday` (20 phiên) và nến ngày `/ohlcv`.

| Phép đo | Kết quả |
|---|---|
| Mẫu | 34 mã (29 HOSE, 5 HNX) × 20 phiên = 680 phiên |
| Đối soát I1 (Σ nến phút ≈ KL khớp, ≤ 1%) | **679 OK, 0 MISMATCH, 1 thiếu dữ liệu** (mục tiêu ≥ 95%) |
| Lệch Σ phút / KL khớp | trung vị 0; |lệch| p95 = 0; lớn nhất −0,2% (HDB 30/11) |
| Tách pha (phiên OK) | ATO ≈ 1,6% · ATC ≈ 12,0% · ngoài giờ 0% KL |
| Giá bình quân thật | 679/680 có |

**Giới hạn (nói thẳng):** (a) nến phút và nến ngày cùng đi qua Gateway có thể cùng nguồn, nên "0% lệch" chứng minh đường mã nhất quán, chưa chứng minh nguồn độc lập; (b) `limit_lock` = 0 vì `/ohlcv` không có trần/sàn (cần `market_daily`); (c) **chưa kiểm được** làn Áp lực, dải sai số BVC và sổ lệnh: cần tick và dữ liệu phiên có cờ bật.

## Sau khi bật (production)
- Bộ nhớ: heap 94–125 MB, RSS 301–403 MB sau khởi động lại; đỉnh tạm 560–604 MB khi tôi gọi 4 lần `/ta-flow` (~480 KB mỗi lần) rồi về ≈ 430 MB trong chưa đầy 2 phút.
- `/flow-pressure/:mã` trả 200 (rỗng: job chưa ghi với cờ bật); `/book-minutes/:mã` trả 404 (cờ tắt, đúng); `/ta-flow` 200 cho HPG, VIC, FPT, SHS; log không có lỗi mới.
- **Lần chạy thật đầu tiên:** `flowLedgerBackfill` 21:40 mỗi ngày (kể cả cuối tuần) — Chủ nhật 20/12 21:40; `researchFlow` 16:00 ngày giao dịch (thứ Hai 21/12); job dải sai số 21:50.

## Hoàn tác
`railway variable set FEATURE_FLOW_LEDGER=0 FEATURE_FLOW_PRESSURE=0 FEATURE_FLOW_BAND=0 -p fa664c46-42f8-4a81-8edb-330d0b1ee55c -s gateway -e production --skip-deploys` rồi `railway redeploy -p … -s gateway -e production -y`. Dữ liệu đã ghi nằm trong kho cục bộ, cờ tắt thì không đọc.
