# T-042 · Bảng giá cập nhật chậm, không liên tục — chẩn đoán và giải pháp

18/12/2026, main 38c342e9. Nguồn bằng chứng:
- 3 tác nhân Claude độc lập (phía trình duyệt, phía Gateway, đo production);
- GPT (`T-042-gpt.md`, 32 dòng).

Claude tự mở từng File:dòng để kiểm. Số đo thật lấy trong phiên chiều 13:02–13:10; script và log để ở scratchpad `latency/`.

## 1. Số đo thật (production)

| Chỉ số | Giá trị |
|---|---|
| SSE 30 mã thanh khoản cao, 300 s | 6.052 tick. Khoảng cách giữa hai tick cùng mã: p50 209 ms, p90 4,3 s, p99 14,6 s |
| Đổi giá khớp | ≈ 1,9 lần/mã/phút. Tổng KL đổi gấp khoảng 8 lần |
| SSI (`time`) → Gateway nhận | p50 0,74 s, p99 3,1 s |
| Gateway → trình duyệt | ≈ 0,1 s (đã trừ lệch đồng hồ). Không có đệm proxy |
| **Trễ lặp đúng mỗi 30 giây** | Ở giây :03–:04 và :33–:34 của mỗi phút, độ trễ vọt lên 2,6–5,0 s. 102/6.022 tick trễ quá 3 s. Tick dồn thành cụm 17–57 tick trong 50 ms |
| Cuộn bảng trên web | 3/3 lần cuộn đều đóng EventSource cũ và mở cái mới, kèm 3 lệnh REST. Tick đầu sau 0,23–0,8 s; có lần header chậm 3,6 s |
| Ô giá khớp trên web (39 dòng, 120 s) | 31 lần đổi. Khoảng cách p50 2,5 s, max 15 s |
| REST `/quotes` 12 mã | p50 0,46 s, max 2,2 s |
| `/health` | heap 260–313/688 MB, RSS 605–661 MB |

## 2. Nguyên nhân (đã kiểm trong mã)

| # | Nguyên nhân | Bằng chứng | Kết luận |
|---|---|---|---|
| N1 | **Gateway nghẽn đều mỗi 30 s, tick đứng 3–5 s rồi dồn cục** | Số đo. Việc duy nhất chạy 30 s/lần là vòng Phòng họp AI `setInterval(refreshRoomPaced, 30_000)` (`server.js:724`). Mỗi lượt gọi `session()` + `getEliteDecision().decision()` (`researchAutonomy.js:205-210`) | Trễ **xác nhận**. Thủ phạm là **nghi vấn mạnh**, cần đo độ trễ event loop để chốt |
| N2 | Cuộn bảng → đóng SSE cũ rồi mới mở SSE mới | `useBoardQuotes.ts:21,54-80` (`key` = tập mã đang hiện). Debounce 400 ms ở `SieuQuetAiTab.tsx:78-81`. Đo được 3/3 | Xác nhận |
| N3 | Gateway tháo hoặc dựng lại kết nối SSI theo từng client | `streamHub.js:166-170,259-268`: mỗi lần đăng ký hoặc huỷ đều `#reconcileUpstream`; shard rỗng bị `conn.stop()` ngay. Lệnh đóng tới trước lệnh mở, nên cả mã còn hiện cũng bị bỏ rồi thêm lại (`SwitchChannels`) | Xác nhận (mã + kịch bản thử của tác nhân) |
| N4 | Giá cũ trong bộ đệm bị gắn nhãn LIVE | `streamHub.js:359-366` xét độ tươi theo shard, không theo `entry.at`. `:378-382` vì vậy không lấy lại giá. Phía client, `known` không bao giờ xoá (`useBoardQuotes.ts:23,39,70`) | Xác nhận. Mã cuộn ra rồi cuộn vào hiện giá cũ tới tick kế |
| N5 | Gộp tick 500 ms + cả tab vẽ lại mỗi 500 ms kể cả không có tick | `useBoardQuotes.ts:20,57-58` (`setNow` luôn chạy) | Xác nhận. Thêm 0–500 ms; tốn CPU với 264 dòng |
| N6 | Client không có watchdog, không tự nối lại khi server trả khác 200; Gateway mất 60–70 s mới phát hiện SSI treo, sau đó lấy giá dự phòng theo nấc 15 s | `useBoardQuotes.ts:75-78` chỉ truyền `onQuote`. `signalrConnection.js:60,165-167`. `config.js:33-34` | Xác nhận (mã) |
| N7 | Bộ đọc SignalR chỉ lấy broadcast đầu tiên trong một khung | `signalrConnection.js:45-51`: `return content` trong vòng `for` | Lỗi xác nhận; SSI có gộp nhiều broadcast vào một khung không thì **chưa đo** |
| N8 | Rò rỉ bộ nhớ `lastStatusKey` (mỗi phiên SSE đã đóng vẫn bị giữ, kèm `res`) | `streamHub.js:483` chỉ `set`, không bao giờ `delete`. Mỗi lần cuộn tạo một phiên mới | Xác nhận. Rủi ro OOM (heap từng 489 MB) |
| N9 | Lượt lấy giá dự phòng chồng nhau thì bị bỏ | `streamHub.js:388` | Xác nhận; mã mới chờ thêm tới 5 s |
| N10 | Gateway gửi từng tick, không có backpressure | `streamHub.js:344-347`, `market.js:1171` | Rủi ro khi nhiều client, không phải nguyên nhân hiện tại |

**Bác bỏ (có số đo):**
- đệm ở proxy Railway (header đủ; đi ra chỉ ≈ 0,1 s);
- Gateway throttle (có cả tick trùng, p50 209 ms);
- thiếu snapshot khi mở kết nối (100% mã có snapshot trong ≈ 0,4 s);
- REST là nguyên nhân chính.

**Ý của GPT không chọn làm hướng chính:**
- WebSocket thay SSE: không bỏ được N1–N5;
- vá DOM trực tiếp: rủi ro lệch React.

Cả GPT và Claude đều xếp hai ý này sau cùng.

**Phần do thị trường:** giá khớp của mã thanh khoản cao chỉ đổi khoảng 1,9 lần/phút. Sau khi sửa, ô giá vẫn không đổi liên tục; ô KL và bước giá đổi nhiều hơn.

## 3. Giải pháp đề xuất (5 PR, theo thứ tự lợi ích / rủi ro)

| PR | Nội dung | Sửa | Công tắc |
|---|---|---|---|
| **L0** Gateway, chẩn đoán + lỗi chắc chắn | `perf_hooks.monitorEventLoopDelay` lên `/health` (p99, max, số lần chặn > 200 ms kèm việc đang chạy); ghi thời gian từng lượt Phòng họp AI. Sửa N8 (`lastStatusKey.delete`) và N7 (đọc mọi broadcast trong khung) | N7, N8, đo N1 | Không cần (sửa lỗi + số đo) |
| **L1** Gateway, gỡ nghẽn 30 s | Theo số đo L0: lượt AI chỉ đọc quyết định đã tính sẵn (bộ đệm theo phiên). Phần nặng chạy trong `worker_threads`, hoặc chia nhỏ bằng `setImmediate` để nhường event loop. Ngoài giờ phiên vẫn như cũ | N1 | `FEATURE_ROOM_OFFLOOP` |
| **L2** Gateway, phiên stream ổn định | `GET /stream?session=<id>` + `POST /stream/session/:id/symbols {add,remove}` (đổi mã không đóng kết nối). Hub gộp thay đổi trong 250 ms; mã bị bỏ giữ thêm 60 s mới gỡ khỏi SSI; shard rỗng giữ 60 s. Độ tươi theo từng mã (`entry.at` so với lúc đăng ký): mã quay lại có giá cũ thì lấy snapshot ngay. Hàng đợi snapshot không bị bỏ lượt. Watchdog SSI 25 s trong phiên | N3, N4, N6 (server), N9 | `FEATURE_STREAM_SESSION` (tắt = y như main) |
| **L3** Trình duyệt, kho giá dùng chung | `marketStreamStore` một kết nối cho cả trang (bảng giá, MarketFeed, ngôi sao), đếm tham chiếu `retain`/`release` (giữ 60 s); đăng ký trước ±2 màn hình, không debounce. Mỗi `BoardRow` tự đọc giá của mình (`useSyncExternalStore`), cập nhật theo `requestAnimationFrame` (tối đa ≈ 10 lần/giây), bỏ `setNow` 500 ms; nháy ô bằng CSS. Watchdog 45 s + nối lại có backoff khi `online` hoặc `visibilitychange`. Giá cũ quá 5 s khi cuộn vào thì lấy lại qua REST. Chỉ dùng giao thức L2 khi Gateway báo cờ bật; không thì giữ một kết nối cho cả rổ đang xem | N2, N4 (client), N5, N6 (client) | `features.streamSession` từ Gateway |
| **L4** Gateway, gửi theo lô | Gộp đầu ra SSE 100–250 ms, chỉ gửi trường đổi (sự kiện `quotes`), serialize một lần cho mọi client cùng nội dung. Backpressure qua `drain`: chỉ giữ bản mới nhất mỗi mã khi client chậm | N10 | `FEATURE_STREAM_BATCH` |

**Nghiệm thu:** script đo `scripts/e2e/board-latency.mjs`, lấy từ bộ đo T-042, chạy trong phiên.
- Không còn đợt trễ đều 30 s (p99 SSI → Gateway < 1,5 s).
- 0 lần mở lại kết nối khi cuộn trong cùng rổ.
- Từ lúc nhận tick tới lúc hiện: p95 < 100 ms.
- Heap không tăng theo số lần cuộn: chạy 10.000 lần đăng ký/huỷ trong test.

**Chưa làm:** đăng ký sẵn toàn bộ 264 mã với SSI (7 kết nối thường trực). Lý do: chưa rõ hạn mức kết nối của gói SSI. L2 (giữ mã 60 s) lấy được phần lớn lợi ích mà không cần thêm kết nối.

**Cần câu cho phép riêng:** mỗi lần merge, mỗi lần `railway up`, và mỗi lần đặt biến `FEATURE_*`.

## Kết quả triển khai (18/12/2026)

Người dùng duyệt L0–L4 và cho phép merge, `railway up`, đặt `FEATURE_*` cho cả kế hoạch. Đã merge và chạy trên production (main 35efc95a):

| PR | Nội dung | Cờ |
|---|---|---|
| #608 | L0: đo event loop (`/health.eventLoop`), đọc mọi broadcast trong một khung SignalR, hết rò `lastStatusKey` | — |
| #609 | L0b nhãn vòng nền + GC; L1 phiên yên tĩnh (hoãn job bù / thử lại / runOnStart trong phiên) | `FEATURE_QUIET_SESSION=1` |
| #610 | L1b: `patternDetail` chạy trong worker_threads | `FEATURE_CPU_WORKER=1` |
| #611 | L1c: đo thao tác đồng bộ của kho đĩa (`/health.eventLoop.sync`) | — |
| #612 | L1d: tách `tbl/market_adjusted_series/all` thành một đoạn / mã (bản sao lưu `bak/market_adjusted_series/all-t042`) | `FEATURE_STORE_KEY_PARTS=1` |
| #613 | L2: phiên SSE lâu dài, POST đổi mã, giữ mã 60 s, gom khớp lại shard, poll không bỏ lượt, watchdog shard 25 s | `FEATURE_STREAM_SESSION=1` |
| #614 | L3: một EventSource dùng chung cho cả trang, watchdog 45 s, tự mở lại | (theo Gateway) |
| #615 | L4: gom quote 100 ms, chỉ trường đổi, backpressure; sửa lỗi bảng thứ hai không nhận bản đầy đủ | `FEATURE_STREAM_BATCH=1` |

**Nguyên nhân gốc thật** (tìm ra nhờ L0/L1c, khác giả thuyết N1 ban đầu): kho cục bộ đọc đĩa đồng bộ, và bảng `market_adjusted_series` nằm trong MỘT đoạn vài chục MB lớn hơn ngân sách RAM 64 MB. Mỗi lần đọc một mã (vòng cảnh báo, watchlistFlow, cổ tức, route chart) phải đọc + giải nén + parse cả bảng (~0,5 s) rồi đoạn bị đẩy khỏi RAM ngay → event loop chặn 2,5–6 s, tick SSI dồn cục. Vòng Phòng họp AI (N1) chỉ 5–106 ms, không phải thủ phạm; `patternDetail` cũng không phải thủ phạm chính (worker chỉ nhận 1 việc).

**Số đo cùng phương pháp, 300 s trong phiên, 30 mã:**

| Chỉ số | 13:02 (trước) | 14:10 (sau L1d) |
|---|---|---|
| Giây không có tick nào | 24 | 0 |
| Đợt dồn cục sau ≥ 1 s im lặng | 30 | 6 |
| Khoảng lặng > 3 s | 1 (4,3 s) | 0 |
| Event loop max / phút | 2,5–6 s | 109–187 ms |

**E2E trình duyệt (L3/L4):** 4 lần cuộn = 4 POST đổi mã, số EventSource giữ nguyên (trước: mỗi lần cuộn mở luồng mới), mọi dòng hiển thị có giá.

**Chưa đo:** độ mượt trong phiên sau L2–L4 (triển khai lúc 14:21–14:47, phiên đóng 14:45). Đo lại phiên tới bằng `node scripts/e2e/board-latency.mjs 300`.
