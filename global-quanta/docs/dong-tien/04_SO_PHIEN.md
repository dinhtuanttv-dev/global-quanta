# Sổ phiên đối soát và Áp lực dòng tiền (T-065)

Phương án đã chốt 19/12/2026: Sổ phiên đối soát PR 1–3 trước, rồi phương án đầy đủ 9 PR (áp lực dòng tiền, chu kỳ trong phiên, sổ lệnh, khoảng sai số).
Tài liệu nguồn: Doc "Bảng Dòng tiền: ba giải pháp, phản biện và phương án chung" (mục Phương án đã chốt) và mẫu giao diện đã duyệt.

Mọi thay đổi nằm sau cờ, mặc định TẮT. Cờ tắt thì mọi phản hồi API, mọi job và mọi bảng y như `main`.

| Cờ | PR | Tác dụng khi bật |
|---|---|---|
| `FEATURE_FLOW_LEDGER` | SP 1–3 | đồng hồ phiên theo sàn và ngày cho 4 engine; `defs_version`, `bvc_delta`; `method` trong flowSeries; job tách pha + đối soát |
| `FEATURE_FLOW_PRESSURE` | ĐĐ 1–5, 8 | khung theo sàn, lưu khung, API áp lực + hồ sơ, làn Áp lực, hình chu kỳ, đồng hồ sổ lệnh |
| `FEATURE_BOOK_RECORDER` | ĐĐ 6–7 | ghi sổ lệnh tóm tắt theo phút cho mã đang có tick |
| `FEATURE_FLOW_BAND` | ĐĐ 9 | khoảng sai số 80% cho tỷ lệ chủ động |

## 1. Định nghĩa chung (SP PR 1, `backend/src/market/flowDefs.js`)

Lịch phiên theo sàn (giờ VN, nến phút gắn theo phút bắt đầu, khung nửa mở):

| Sàn | ATO | Khớp liên tục | ATC | PLO | Sau phiên |
|---|---|---|---|---|---|
| HOSE | 9:00–9:15 (gồm nến 9:15) | 9:16–11:30, 13:00–14:30 | từ 14:30 | — | — |
| HNX | — | 9:00–11:30, 13:00–14:30 | 14:30–14:45 (gồm nến 14:45) | từ 14:46 | — |
| UPCoM | — | 9:00–11:30, 13:00–15:00 | — | — | từ 15:01 |

Giả định chưa đối chiếu lại quy chế sàn hiện hành (lịch lấy từ `strategies/sepa/intraday.js`, IA0 05/12/2026):
- nến 14:45 của HNX chứa lệnh khớp ATC, giống nến 9:15 của HOSE chứa lệnh khớp ATO;
- nến UPCoM đúng 15:00 vẫn là khớp liên tục.

Quy chế đổi: thêm một dòng vào `SCHEDULE_CHANGES` (sàn, ngày hiệu lực, lịch mới). Phiên trước ngày hiệu lực giữ lịch cũ.

Sàn của một mã tại một phiên: dòng `market_daily` của chính phiên đó; nếu chưa có dòng (hôm nay) thì sàn của phiên trước + lịch chuyển sàn
(`exchangeOnDate`); mã đã chuyển sàn theo `historicalExchange`. Từ 28/12/2026 mã HNX giao dịch ở HOSE: phiên cũ giữ lịch HNX.

Hằng số dùng chung: `TICK_COVERAGE_MIN = 0.6` (Lee–Ready khi tick phủ ≥ 60% KL khớp liên tục, ngược lại BVC).
Ngưỡng lệnh lớn: `priorLargeThreshold` chỉ dùng tối đa 60 phiên TRƯỚC; chưa đủ 10 phiên thì `null` (không gắn lệnh lớn).

## 2. Điểm cần kiểm trước PR đầu

| Điểm | Kiểm được từ repo? | Kết quả |
|---|---|---|
| Giờ phiên HNX, UPCoM; lịch HOSE cho mã chuyển từ HNX từ 28/12 | một phần | lịch có ở `sepa/intraday.js:21–53`, lịch chuyển sàn ở `exchangeOf.js:10–12`. Chưa đối chiếu quy chế: để thành cấu hình có kiểm thử (mục 1) |
| Độ phủ tick thực tế (mã có tick phủ ≥ 60%) | không | cần đếm trên `market_tick_flow_sessions` của Supabase thật |
| `RESEARCH_TICK_KEEP_DAYS`, `MARKET_TICK_RECORDER_SYMBOLS` trên Railway | không | mặc định trong mã: 60 ngày (`researchJobs.js:47`), 0 mã (`tickFlowService.js:57`) |
| Kích thước bảng Supabase, gói dung lượng | không | các giới hạn mới đặt nhỏ (mục từng PR) |
| RSS Gateway giờ giao dịch, lần khởi động lại gần nhất | không | giới hạn số mã ghi sổ lệnh mặc định 50, giải phóng khi sang phiên |
| SSI gắn khớp ATC vào phút 14:45 hay 14:46 | không (cần dữ liệu thật) | HOSE: mọi nến từ 14:30 là ATC nên không phụ thuộc; HNX: giả định 14:45 (mục 1) |

## 3. Nối vào 4 engine (SP PR 2)

Cờ `FEATURE_FLOW_LEDGER` bật thì phiên được gắn `exchange` (theo `market_daily`) và mọi lớp tính dùng đồng hồ của mục 1:

| Engine | Thay đổi khi bật | Khi tắt |
|---|---|---|
| `ife.js` (Siêu Quét › IFE) | `bvcMinutes`, `leeReadyMinutes`, `signedMinutes`, ngưỡng p95 theo giờ của sàn | y như main |
| `flowHistory.js` + job `researchFlow` | như trên; ngưỡng tay to chỉ từ phiên trước (thiếu 10 phiên -> không gắn); ghi `defs_version`, `exchange`, `bvc_delta` | không gửi cột mới |
| `taFlow.js` (`/ta-flow`) | phút ATO/ATC/PLO tách theo sàn; ngưỡng lệnh lớn của mỗi phiên từ ≤ 60 phiên trước; thêm `largePrintThresholds`, `exchanges`, `defsVersion` | y như main |
| `watchlistFlow.js` (ngôi sao Danh mục) | phút liên tục theo sàn hiện tại (bản đồ sàn đệm 10 phút) | y như main |
| `/research/:symbol` | `flowSeries` mang `method` từng phiên (cần cả `FEATURE_TA_FLOW_STATE`) | y như main |

Trước khi bật: chạy `supabase/migrations/20261219000000_flow_ledger_defs.sql`.
Báo cáo chênh 300 mã × 20 phiên: `node backend/scripts/flow-ledger-diff.mjs out.json --env .env` (chỉ đọc SSI, chưa chạy: cần khoá SSI).

## 4. Sổ phiên theo số sàn (SP PR 3, `research/sessionLedger.js`, bảng `market_session_ledger`)

Mỗi mã mỗi phiên một dòng. Nhãn nguồn: THẬT = số sàn (`market_daily`), ĐO = Lee–Ready trên tick, ƯỚC LƯỢNG = BVC, SUY RA = tính từ số thật.

| Trường | Nguồn | Nhãn |
|---|---|---|
| KL / GT khớp, thoả thuận, trần / sàn | `market_daily` | THẬT |
| giá bình quân `vwap` = GT khớp ÷ KL khớp | `market_daily` | THẬT |
| KL theo pha ATO / liên tục / ATC / PLO | nến phút theo giờ của sàn | THẬT nếu `recon_status = OK` |
| đối soát I1: Σ nến phút so KL khớp | | ✓ ≤ 1% · ⚠ lệch hơn (không vẽ pha) · ∅ thiếu |
| khối ngoại (null nếu thiếu, `foreign_source`) | `market_daily` | THẬT, chốt cuối ngày |
| `limit_lock` (đóng ở trần / sàn) | `market_daily` | THẬT |
| `method`, `delta`, `bvc_delta` | nến phút + tick | ĐO / ƯỚC LƯỢNG |

Ngoại thiếu: `market_daily` lưu 0 khi nguồn không trả số (cột NOT NULL default 0). Quy ước: mua = bán = 0 cả KL lẫn GT và room null thì coi là thiếu (null, nguồn `MISSING`). Giao dịch 0 thật có room nên vẫn là 0.

Ghi: phiên mới do `researchFlow` (16:00) ghi cùng lúc với `market_flow_daily`; lỗi ghi sổ không làm hỏng job chính. Lịch sử 120 phiên do job `flowLedgerBackfill` (21:40, tối đa `FLOW_LEDGER_BACKFILL_MAX` = 30 mã/đêm) lấp. Cả hai chỉ chạy khi cờ bật. Kết quả job ghi tỷ lệ phiên đạt I1 (`ledger.okPct`, mục tiêu ≥ 95%, ghi số thật), thời gian và chênh heap.

Dung lượng (ước tính, chưa đo): ~150 B/dòng × 300 mã × 250 phiên ≈ 11 MB/năm, sát mục tiêu 10 MB/năm; nếu vượt thì bỏ `vol_other` / `defs_version` lặp hoặc giảm universe.
Trước khi bật: chạy `supabase/migrations/20261219000100_flow_session_ledger.sql`.

## 5. Khung phiên theo sàn (ĐĐ PR 1, `flowBuckets.js`)

Lưới chung 18 ô, cùng chỉ số cho mọi sàn (hồ sơ của mã chuyển sàn vẫn thẳng hàng theo giờ):

| Ô | HOSE | HNX | UPCoM |
|---|---|---|---|
| 0 | ATO (gồm nến 9:15) | 09:00 liên tục | 09:00 liên tục |
| 1–9 | 9:16/9:15 … 11:30, 15 phút | như HOSE nhưng từ 9:15 | như HNX |
| 10–15 | 13:00 … 14:30, 15 phút | như HOSE | như HOSE |
| 16 | ATC từ 14:30 tới hết ngày | ATC 14:30–14:45 | 14:30 liên tục |
| 17 | không có | PLO từ 14:46 | 14:45 liên tục, tới hết nến 15:00 |

Mã HOSE: ô 0–16 trùng đúng 17 khung cũ ở mọi phút (kiểm thử). Siêu Quét (IFE, chu kỳ KL) vẫn dùng 17 khung cũ; chỉ bảng Dòng tiền dùng lưới này.
Bước giá (đo giá bằng số bước giá): HOSE < 10.000 đ: 10 đ; 10.000–49.950 đ: 50 đ; ≥ 50.000 đ: 100 đ; HNX, UPCoM: 100 đ.

## 6. Lưu khung áp lực (ĐĐ PR 2, `flowPressure.js`, cột `market_flow_daily.slots`)

Khi bật cả `FEATURE_FLOW_LEDGER` và `FEATURE_FLOW_PRESSURE`, `researchFlow` (16:00) gắn bản khung gọn vào dòng phiên:
`{ s: 'fs-1', x: sàn, m: phương pháp, t: bước giá, v: KL 18 ô, d: delta (null ở ô khớp định kỳ), c: giá đóng ô theo bước giá so tham chiếu, l: phần KL khoá trần/sàn (chỉ khi có), r: Σ khung ÷ KL khớp − 1 }`.

- Đối soát Σ khung với KL khớp sàn: kết quả job có `slots.okPct` (mục tiêu ≥ 95% phiên lệch ≤ 1%, ghi số thật) và `slots.heapDeltaMb`.
- Trạng thái ô (mua ép / bán ép / hấp thụ / cạn) KHÔNG lưu: tính lúc đọc từ bản gọn của phiên đó và chỉ các phiên trước (mục 7), nên một phiên không bao giờ đổi khi có phiên sau, và đổi ngưỡng không cần ghi lại dữ liệu.
- Dung lượng (ước tính): ~370 B/phiên × 300 mã × 250 phiên ≈ 28 MB/năm, VƯỢT mục tiêu 15 MB/năm. Có `FLOW_PRESSURE_MAX_SYMBOLS` để chỉ lưu N mã thanh khoản cao nhất (150 mã ≈ 14 MB/năm). Quyết khi có số đo thật.
- Trước khi bật: chạy `supabase/migrations/20261219000200_flow_pressure_slots.sql`.

## 7. API áp lực (ĐĐ PR 3, `flowPressureService.js`, `GET /api/market/flow-pressure/:symbol?date=`)

- `sessions` (≤ 60 phiên, làn Áp lực): `ratio` = Σ delta ÷ Σ KL các ô khớp liên tục không khoá (null khi đối soát lệch > 1% hoặc thiếu), `method`, `absorb`, `buyPress`, `sellPress`, `locked`, `recon`.
- `detail` (phiên chọn, mặc định mới nhất): `slots` với trạng thái mỗi ô (`BUY_PRESS` mua ép, `SELL_PRESS` bán ép, `ABSORB_SELL` / `ABSORB_BUY` hấp thụ, `DRY` cạn, `NEUTRAL`, `AUCTION` không có chiều, `UNKNOWN` khoá trần/sàn, `NA` chưa đủ 20 phiên trước, `EMPTY` không khớp), `profile` p10/p50/p90 KL của 20 phiên TRƯỚC (cùng sàn, đối soát đạt, cần ≥ 10 phiên), `cumToday` và `normal` (đường F(m) của sàn từ KV `watchlist:curves` nếu có, ngược lại trung vị 20 phiên trước của mã), `flips`, `atc` (tỷ trọng ATC hôm nay so p50/p90).
- Trạng thái ô: nỗ lực = delta ÷ KL trung vị ô, kết quả = số bước giá ô đi được; z vững (trung vị/MAD) so với ≤ 60 phiên TRƯỚC; cờ theo đúng ngưỡng `bucketFlags` của IFE.
- Đo trên dữ liệu giả 120 phiên: payload 14,4 KB, dựng p95 36 ms (chưa tính đọc Supabase; route đệm 5 phút).

## 8. Làn Áp lực và khung có ký hiệu (ĐĐ PR 4, `flowCenter/PressureViews.tsx`)

Mục "Áp lực" trong Trung tâm Dòng tiền (tab Kỹ thuật › Phân tích kỹ thuật › ngăn Dòng tiền), chỉ khi Gateway báo `taFlowCenter` và `flowPressure`:
- Làn 60 phiên dưới nến ngày (nến chỉ vẽ khi khung chart là ngày): thanh hai chiều tỷ lệ mua − bán chủ động, đặc = ĐO (Lee–Ready), gạch = ƯỚC LƯỢNG (BVC), viền tím = có hấp thụ; dòng đối soát ✓ / ! / ∅; phiên lệch số sàn không vẽ.
- Bấm một phiên: dải khung theo sàn với ký hiệu ▲ mua ép, ▼ bán ép, ◇ ◆ hấp thụ, ○ cân bằng / cạn, · không có chiều (ATO, ATC, PLO), ? khoá trần / sàn, – chưa đủ 20 phiên trước; số lần đổi chiều; khung mạnh nhất mỗi bên.
- Hàng rào: chỉ gọi `/flow-pressure` khi mục đang hiện; ≤ 1.000 phần tử SVG (kiểm thử đếm); nhãn "Mô tả, chưa kiểm định".

## 9. Hình chu kỳ trong phiên (ĐĐ PR 5, `flowCenter/CycleChart.tsx`)

Dưới dải khung của phiên chọn: cột KL từng khung hôm nay (THẬT, sáng hơn khi vượt p90) trên dải p10–p90 và vạch p50 của 20 phiên trước; vạch vàng đứt = khung chiều chủ động đổi dấu; đường KL luỹ kế hôm nay so với đường bình thường (F(m) của sàn nếu job Danh mục đã dựng, ngược lại trung vị 20 phiên trước của mã); câu "Tới 14:30 đã khớp X%, bình thường Y%" và tỷ trọng ATC so p50/p90. Phiên đối soát lệch: không vẽ cột và đường hôm nay. Chưa đủ 10 phiên trước: không vẽ dải, ghi rõ.

## 10. Ghi sổ lệnh tóm tắt theo phút (ĐĐ PR 6, `stream/bookRecorder.js`, bảng `market_book_minutes`)

Cờ `FEATURE_BOOK_RECORDER` (mặc định tắt). Khi bật, mỗi ảnh chụp sổ lệnh StreamHub ĐÃ nhận từ luồng X (không gọi thêm API nào) được gom theo phút cho các mã đang có người xem:
- `b`, `a`: dư mua / dư bán trung bình 3 bước giá tốt nhất trong phút (cp); `bl`, `al`: giá trị cuối phút; `i`: mất cân bằng trung bình (dư mua − dư bán) ÷ tổng, ×1000.
- `ae`, `be`: số lần giá dư bán (dư mua) tốt nhất bị ăn hết; `cb`: dư mua ở giá trần, `fa`: dư bán ở giá sàn (chỉ khi có); `n`: số ảnh chụp; `g`: khoảng hở dài nhất giữa hai ảnh (giây), > 20 giây được đếm trong `summary.gaps`.
- Sổ toàn 0 hoặc chưa có sổ: không ghi (không ghi 0 giả). Sang phiên mới: phiên cũ được ghi xong và giải phóng.
- Ghi Supabase mỗi `BOOK_RECORDER_FLUSH_MS` (mặc định 5 phút) khi phiên chạy; ghi lỗi thì giữ lại và thử ở lần sau, không mất phút. Dọn 03:40 hằng ngày, giữ `RESEARCH_TICK_KEEP_DAYS` ngày (mặc định 60).
- Giới hạn `BOOK_RECORDER_MAX_SYMBOLS` (mặc định 50) mã gom cùng lúc. Giả lập 50 mã × 255 phút × 20 ảnh/phút: mỗi dòng ≤ 12 KB (kiểm thử).
- Xem: `GET /api/market/book-minutes/:symbol?date=` (bộ nhớ nếu là phiên đang gom, ngược lại đọc bảng).
- Chưa kiểm được (cần Railway): số ảnh chụp thật mỗi phút của SSI, RSS Gateway khi bật, dung lượng bảng sau 10 phiên. Trước khi bật: chạy `supabase/migrations/20261219000300_book_minutes.sql`.

## 11. Đồng hồ áp lực sổ lệnh (ĐĐ PR 8, `flowCenter/BookGauge.tsx`, `bookModel.ts`)

Đầu mục "Áp lực" (cần `flowPressure`), cho mã cổ phiếu đang xem:
- Nguồn: quote đầy đủ (sổ lệnh 10 bước) mà luồng giá của chart (`useTaLive`) đã nhận. Không mở thêm kết nối, không gọi API mới.
- Kim: mất cân bằng (dư mua − dư bán) ÷ tổng trên 3 bước giá tốt nhất, TRUNG BÌNH theo phút (cùng cách đo với bản ghi `/book-minutes` nên so được với lịch sử); dòng phụ ghi số lúc này và độ sâu 10 bước.
- Chỉ "Trực tiếp" khi luồng báo phiên đang chạy (không phải CLOSED / BREAK), bản tin thuộc hôm nay, mới hơn 60 giây và sổ có lệnh. Ngoài phiên: ghi rõ, không vẽ kim từ ảnh cũ.
- Khoá trần / sàn: không vẽ kim (chỉ còn một phía), ghi "dư mua ở trần X còn N cp" hoặc "dư bán ở sàn X còn N cp".
- Đường 30 phút gần nhất: phút trình duyệt tự gom; khi Gateway bật `FEATURE_BOOK_RECORDER` thì lấy thêm `/book-minutes` (1 request mỗi 60 giây khi mục đang hiện và đang trực tiếp; ngoài phiên vẽ phút cuối đã ghi).
- Nhãn: "Mô tả, chưa kiểm định: sổ lệnh là lệnh chờ, có thể đặt rồi huỷ, không phải tiền đã khớp".

## 12. Dải sai số 80% cho tỷ lệ chủ động (ĐĐ PR 9, `research/flowBand.js`, cờ `FEATURE_FLOW_BAND`)

Phiên chỉ có BVC là ƯỚC LƯỢNG; dải cho biết tỷ lệ thật (đo bằng Lee–Ready) thường rơi trong khoảng nào.
- Mẫu hiệu chuẩn: phiên `LEE_READY` có tick phủ ≥ 90% KL khớp liên tục (cột mới `market_flow_daily.tick_coverage`, chỉ ghi khi cờ bật) và có `bvc_delta` của chính phiên đó. Sai số e = tỷ lệ Lee–Ready − tỷ lệ BVC.
- Ô: sàn × độ lớn |tỷ lệ BVC| (< 10%, 10–25%, ≥ 25%), gộp mọi mã. Dải = [BVC + q10(e), BVC + q90(e)], cắt trong [−100%, 100%]. Cửa sổ ≤ 2.000 mẫu gần nhất mỗi ô, ~400 ngày (`FLOW_BAND_LOOKBACK_DAYS`).
- Walk-forward: mẫu của ngày d chỉ được kiểm bằng dải dựng từ các ngày TRƯỚC d (không nhìn trước, kiểm thử). Ô đạt khi ≥ 30 mẫu, ≥ 30 lần kiểm và tỷ lệ phủ thực tế trong 75–85%. Không đạt: "chưa hiệu chuẩn" kèm lý do, làn không vẽ dải.
- Job `flowBandCalibrate` 21:50 (sau Sổ phiên 21:40) lưu KV `flow:band`. API `/flow-pressure` thêm `sessions[].band` (`MEASURED` cho Lee–Ready, `OK` có dải, `UNCALIBRATED`) và `bandInfo`. Giao diện: râu dải trên thanh BVC + một câu tóm tắt.
- Cần: `FEATURE_FLOW_LEDGER` + `FEATURE_FLOW_PRESSURE`, migration `20261219000400_flow_band.sql`. Phiên lưu trước khi bật cờ không có độ phủ tick nên không vào mẫu; số mẫu phụ thuộc số mã có tick (`MARKET_TICK_RECORDER_SYMBOLS`, mặc định trong mã là 0). Chưa kiểm được trên dữ liệu thật.

## 13. Thử ghi nền 20–30 mã × 10 phiên (ĐĐ PR 7) — CHƯA BẬT, chờ người dùng quyết

Mục đích: đo độ phủ tick thật, đủ mẫu cho dải sai số (mục 12) ở cả 3 sàn, cỡ dòng sổ lệnh và tải Gateway, trước khi bật rộng.

Mã đã có sẵn (PR này): `MARKET_TICK_RECORDER_MIX="HOSE:15,HNX:6,UPCOM:4"` = 25 mã thanh khoản cao nhất chia theo sàn (≤ 50 mã = 1 kết nối SSI); bộ ghi sổ lệnh (mục 10) tự gom mọi mã được đăng ký, kể cả mã ghi nền. `/api/market/status` có `tickRecorder.watched` và `bookRecorder`. Báo cáo: `node scripts/flow-trial-report.mjs out.json --sessions 10` (chỉ đọc kho).

Các bước, mỗi bước cần người dùng cho phép riêng:
1. Chạy migration trên Supabase: `20261219000000`, `…000100`, `…000200`, `…000300`, `…000400` (cột / bảng mới, không xoá gì).
2. Đặt biến trên Railway (dịch vụ Gateway): `MARKET_TICK_RECORDER_MIX=HOSE:15,HNX:6,UPCOM:4`, `FEATURE_BOOK_RECORDER=1`; muốn có cả số phủ tick cho dải sai số thì thêm `FEATURE_FLOW_LEDGER=1`, `FEATURE_FLOW_PRESSURE=1`, `FEATURE_FLOW_BAND=1`. Giữ nguyên `RESEARCH_TICK_KEEP_DAYS` (mặc định 60).
3. Theo dõi 10 phiên: Railway Metrics (RAM, số lần khởi động lại), `/api/market/status` (`bookRecorder.errors`, `skippedCap`, `tickRecorder.errors`).
4. Sau 10 phiên: chạy báo cáo, đối chiếu tiêu chí đề xuất: trung vị độ phủ tick ≥ 90%; mỗi sàn ≥ 30 phiên phủ ≥ 90%; dòng sổ lệnh ≤ 12 KB; sổ lệnh giữ 60 phiên ≤ 15 MB.

Dừng sớm (đề xuất): RAM Gateway tăng > 80 MB so với trước khi thử, có khởi động lại do hết bộ nhớ, hoặc lỗi ghi lặp lại nhiều phiên. Hoàn tác: xoá hai biến ở bước 2 và khởi động lại; dữ liệu đã ghi vẫn giữ, bảng sổ lệnh tự dọn sau 60 ngày.
Chưa kiểm được ở đây: mọi con số của bước 3–4 (cần Railway và Supabase thật).
