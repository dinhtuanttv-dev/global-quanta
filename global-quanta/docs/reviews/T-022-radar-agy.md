<!-- T-022 · Antigravity CLI agy effort high · 2026-12-06 00:14 UTC · 207s · 1 lượt · 159708 token · cố vấn chỉ đọc; Claude kiểm lại trước khi áp dụng -->

Dưới đây là kết quả rà soát mã nguồn và 2 phương án thiết kế + triển khai nâng cấp **Elite Command Radar** ở cột phải (`InsightPanel`), tuân thủ chế độ chỉ đọc và các ràng buộc cứng của **T-022**.

---

## A. Kiểm lại D1–D7, G1–G11 và các vấn đề bổ sung

### 1. Bảng phát hiện tổng hợp (D1–D7, G1–G11 và lỗi bổ sung)

| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| **D1 (Đồng ý)**: Điểm mua Timeline hiện 6 chỗ trong cột phải (vòng quanh chấm, tooltip, nút lọc, chip F5, sự kiện F5, `BuyLayer`; kèm vòng phụ W1–W5) | Trung bình | global-quanta/src/components/InsightPanel/EliteCommandRadar.tsx:338-349, 408-412, 475-484, 516-536, 627 | Giữ mã hoá vòng SVG + nút lọc; gộp chip F5, sự kiện F5 và `BuyLayer` theo tầng thông tin (danh sách chờ vs chi tiết mã chọn). |
| **D2 (Đồng ý)**: Stealth 20 lặp ở 5 chỗ (hình thoi SVG, chú giải, chip F6, tooltip, `SignalLayer`) + sự kiện `stealth_on` | Trung bình | global-quanta/src/components/InsightPanel/EliteCommandRadar.tsx:128-136, 350-353, 474, 498, 549-558, 612 | Giữ hình thoi SVG + dải chip đầu; bỏ lặp chi tiết trong chú giải dài, đưa giải thích chi tiết về popover chú giải và khối mã chọn. |
| **D3 (Đồng ý)**: Mô hình thích ứng lặp ở 3 chỗ (F6, `SignalLayer`, `AdaptiveScoreBody` ở Action Center) | Thấp | global-quanta/src/components/InsightPanel/EliteCommandRadar.tsx:141-145, 562-564; global-quanta/src/components/InsightPanel/ActionCenter.tsx:192-197 | F6 chỉ giữ trạng thái mức danh mục (đạt kiểm định hay chưa); chi tiết xác suất T+3/T+5/T+10 của mã chọn chỉ giữ ở 1 nơi (trong `AdaptiveScoreBody` hoặc khối mã chọn hợp nhất). |
| **D4 (Đồng ý)**: Điểm hội tụ `x/6` của mã chọn lặp ở 3 chỗ (tooltip, `Evidence`/`SnapEvidence`, `stateLine` Action Center) | Thấp | global-quanta/src/components/InsightPanel/EliteCommandRadar.tsx:53, 191, 467; global-quanta/src/components/InsightPanel/ActionCenter.tsx:107-109 | Giữ ở tooltip hover và 1 header mã chọn duy nhất; tránh in lại 2 lần ở hai thẻ tách rời. |
| **D5 (Đồng ý)**: Thông tin mã chọn tách 2 thẻ (`Evidence` + `SignalLayer` + `BuyLayer` ở cuối Radar, còn hành động ở Action Center cách xa ~900px) | Cao | global-quanta/src/components/InsightPanel/EliteCommandRadar.tsx:624-630; global-quanta/src/components/InsightPanel/InsightPanel.tsx:10-11 | Đưa khối giải trình mã chọn lên ngay sát dưới vòng Radar hoặc hợp nhất vào ngăn "Mã đang chọn" đầu Action Center (lưu ý giữ tương thích test trong `RightColumn.test.tsx`). |
| **D6 (Đồng ý)**: 3 cơ chế thông báo (`notifyBuyEvents`, `notifyEvents`, `PriceAlertBox`) không có nơi quản lý chung; 2 luồng Radar dùng chung khoá `gq.radar.notified` | Thấp | global-quanta/src/components/InsightPanel/EliteCommandRadar.tsx:81-103, 259, 290; global-quanta/src/components/InsightPanel/PriceAlertBox.tsx:37-41 | Gộp cấu hình bật/tắt 3 kênh thông báo vào 1 popover cài đặt chuông duy nhất; tách rõ khoá/nhãn theo từng kênh. |
| **D7 (Đồng ý)**: Core lặp ở số liệu, chú giải, vùng vàng SVG, `digest` (và `Evidence`, `ActionCenter`) | Thấp | global-quanta/src/components/InsightPanel/EliteCommandRadar.tsx:73, 403, 421-431, 492, 641 | Gộp số đếm Core và câu tóm tắt `digest` lên dải đầu thẻ; chuyển chú giải Core `MÔ TẢ` vào nút `? Chú giải` + 1 nhãn gọn. |
| **G1 (Đồng ý)**: Chữ SVG thực tế ~4,5–6,4px (và ~3,7–5,3px nếu cột 320px ở laptop `< 1440px`) do `viewBox="-56 0 512 380"` co vào ~332px | Cao | global-quanta/src/lib/radarLayout.ts:7-11; global-quanta/src/components/InsightPanel/EliteCommandRadar.tsx:44, 359-367, 419, 431-446; global-quanta/src/components/PanelResizer.tsx:10 | Đưa khung toạ độ về `~340×340` (bỏ `PAD_X = 56` thừa), kết hợp lớp nhãn HTML phủ theo `%` hoặc `ResizeObserver` tự tính `fontSize >= 11 / scale` để chữ hiển thị luôn ≥ 11px. |
| **G2 (Đồng ý)**: Nhiều chữ HTML dùng `text-[10px]` / `text-[10.5px]` / inline `fontSize: 10.5`; `.q-ui` không chặn hết (`.text-[9px]` là `10.5px`, inline style thắng CSS) | Cao | global-quanta/src/styles/quanta-ui.css:40-44; global-quanta/src/components/InsightPanel/EliteCommandRadar.tsx:391, 399, 465; global-quanta/src/components/InsightPanel/ActionCenter.tsx:49, 119, 162; global-quanta/src/components/news/SmartNewsBody.tsx:76 | Đổi toàn bộ class `text-[10px]`/`text-[10.5px]` trong Radar & ActionCenter sang `text-[11px]`/`text-[12px]` (tính trực tiếp ở JSX, không ỷ lại patch `.q-ui`); riêng `SmartNewsBody.tsx:76` sửa inline `10.5` → `11` nếu được phép chạm phạm vi font-size. |
| **G3 (Đồng ý)**: `InsightPanel` không dùng `.q-glass`; dùng nhiều màu cứng (`AMBER` cho Core không phải cảnh báo, `CYAN`, `VIOLET`, nền rgba riêng) | Cao | global-quanta/src/components/InsightPanel/InsightPanel.tsx:8; global-quanta/src/components/InsightPanel/Card.tsx:5; global-quanta/src/components/InsightPanel/EliteCommandRadar.tsx:36, 105, 356-364, 421-431, 504, 541, 572 | Áp chuẩn `.q-glass` + biến `--ta-glass-1`/`--ta-glass-2` từ `q-glass.css`, ghim `--q-accent: #4f8ef7` cho `.insight` (vì `q-glass.css:32` đang gán `--q-accent: #f2f5f7`), chuyển Core sang `#4f8ef7` và chỉ dùng vàng `--q-warn` cho cảnh báo `caution`/`NEAR`/stale. |
| **G4 (Đồng ý)**: Cột phải rất cao (~2.345px theo đo 06/12), chú giải 9 dòng luôn mở (~160px), Lịch sử + Sự kiện + Điểm mua + Stealth trải dọc toàn phần | Cao | global-quanta/src/components/InsightPanel/EliteCommandRadar.tsx:491-643; global-quanta/src/components/InsightPanel/InsightPanel.tsx:9-16 | Thu gọn chú giải vào popover `?`, gộp/thu gọn Lịch sử + Sự kiện mặc định 1 dòng hoặc đưa vào tab phụ. |
| **G5 (Đồng ý)**: Tooltip chỉ hiện khi hover/focus; chạm cảm ứng = chọn mã nhưng phần giải trình bị đẩy xuống dưới Lịch sử + Sự kiện | Trung bình | global-quanta/src/components/InsightPanel/EliteCommandRadar.tsx:335-336, 457-488, 624-630 | Khi chọn mã (click hoặc chạm), mở ngay thẻ/ngăn giải trình gắn liền dưới vòng Radar; desktop giữ tooltip hover bổ sung. |
| **G6 (Đồng ý)**: Ô chọn nguồn `max-w-[164px]` cắt mất chữ `"◆ Danh mục Elite HL (chí…"` ở cả 1920px lẫn 390px | Trung bình | global-quanta/src/components/InsightPanel/EliteCommandRadar.tsx:390-394 | Đặt `<select>` xuống hàng riêng toàn chiều rộng (`w-full`) hoặc bỏ `max-w-[164px]` với `flex-1 min-w-0` dưới tiêu đề thẻ. |
| **G7 (Đồng ý)**: Thứ bậc ngược — Stealth 20 (`ĐÃ KIỂM ĐỊNH`) nằm dưới khối mô tả & Timeline; Core (MÔ TẢ) dùng vàng nổi bật nhất | Trung bình | global-quanta/src/components/InsightPanel/EliteCommandRadar.tsx:421-431, 503-568 | Đưa khối lợi thế đã kiểm định (Stealth 20 + Điểm mua đạt kiểm định) lên vị trí ưu tiên trên/kề đầu thẻ; bỏ màu vàng ở Core. |
| **G8 (Đồng ý một phần)**: `Core 0` hiện như số thật khi đang tải/thiếu nguồn; riêng `Tin nóng 24h 0` chỉ hiện khi `newsInfo.size > 0` (đã tải tin 72h nhưng 0 tin 24h ≥ 70), song thiếu trạng thái tải/lỗi cho tin tức | Trung bình | global-quanta/src/components/InsightPanel/EliteCommandRadar.tsx:403, 406, 512, 642 | Khi `model.loading` hoặc `missingSources.length > 0`, hiển thị `Core — (thiếu N nguồn)` thay vì `Core 0`; hiện trạng thái tải/lỗi thống nhất cho News & Signals ở đầu thẻ. |
| **G9 (Đồng ý)**: Badge `"ĐÃ KIỂM ĐỊNH"` bị bẻ dòng tách rời (`ĐÃ` / `KIỂM ĐỊNH`) ở 380px | Thấp | global-quanta/src/components/InsightPanel/EliteCommandRadar.tsx:542-547 | Thêm `whitespace-nowrap inline-flex shrink-0` cho badge và bố cục header `flex-wrap items-center gap-1.5`. |
| **G10 (Đồng ý)**: Rủi ro tập trung + `digest` nằm cuối thẻ Radar sau toàn bộ phần chi tiết | Thấp | global-quanta/src/components/InsightPanel/EliteCommandRadar.tsx:631-641 | Đưa thành dải tóm tắt nhanh 1–2 dòng ngay dưới hàng số liệu đầu thẻ. |
| **G11 (Đồng ý)**: Nhiều khoá `localStorage` (`gq.radar.source.v1`, `gq.radar.notified`, `gq.radar.buyOnly`, `gq.insight.collapsed.*`, `gq.ac.*`, `gq.priceAlerts.v1`, `gq.insightWidth`) và 2 luồng thông báo Radar không có công tắc chung | Thấp | global-quanta/src/components/InsightPanel/EliteCommandRadar.tsx:81-103; global-quanta/src/components/InsightPanel/Card.tsx:12; global-quanta/src/components/InsightPanel/ActionCenter.tsx:80-81; global-quanta/src/lib/priceAlerts.ts:60 | Gom cấu hình thông báo vào 1 UI bật/tắt chung; giữ tương thích ngược key cũ để không mất dữ liệu người dùng. |
| **[Mới — Đúng đắn dữ liệu] Lệch nguồn giữa Tiêu chí 6 (`useRadarModel`) và Lớp điểm mua (`EliteCommandRadar`)**: `useRadarModel` chấm tiêu chí 6 bằng `useGatewayBuyTimeline()` (còn W1–W5), còn `EliteCommandRadar` vẽ `buyMap`/vòng/`BuyLayer` bằng `useEliteTiming()` (đã thay W1–W5 bằng TO-v1) | Cao | global-quanta/src/hooks/useRadarModel.ts:44-50; global-quanta/src/components/InsightPanel/EliteCommandRadar.tsx:247, 252; global-quanta/src/hooks/elite10/useEliteTiming.ts:16 | Hợp nhất cả hai dùng cùng nguồn `useEliteTiming()` (hoặc nếu cố ý giữ W1–W5 cho tiêu chí 6 thì phải ghi rõ, tránh 1 mã vừa báo đạt/trượt khác với vòng điểm mua trên cùng thẻ). |
| **[Mới — Đúng đắn dữ liệu] Lọc `buyOnly` bật sẵn trong `localStorage` khi `buyMap.size === 0` gây vòng Radar trống trơn** mà không có thông báo/nút tắt lọc tại chỗ; số `Core` ở header (`403`) không đồng bộ với số chấm đang hiển thị (`shownItems`) | Trung bình | global-quanta/src/components/InsightPanel/EliteCommandRadar.tsx:257, 281, 318, 403, 419 | Khi `buyOnly && shownItems.length === 0`, hiện overlay thông báo + nút `"Hiện lại tất cả mã"` ngay giữa vùng Radar; ghi rõ `Core X (đang lọc Y)` khi bật lọc. |
| **[Mới — Đúng đắn dữ liệu] `curDate` fallback dùng UTC thay vì giờ VN (`+7h`)** khi `history.today` chưa về, lệch 1 ngày trong khung `00:00–06:59` giờ VN | Thấp | global-quanta/src/components/InsightPanel/EliteCommandRadar.tsx:277 | Dùng helper `vnToday()` sẵn có ở `global-quanta/src/lib/priceAlerts.ts:50` thay cho `new Date().toISOString().slice(0, 10)`. |
| **[Mới — Khả năng truy cập & Cảm ứng] Vùng chạm chấm Ring quá nhỏ (`r = 3.5..8.5` SVG ≈ 5–11px đường kính thực)**, kém xa chuẩn `44×44px`; giải thích `MÔ TẢ` và lý do `NEAR` chỉ để trong `title="..."` | Cao | global-quanta/src/components/InsightPanel/EliteCommandRadar.tsx:333-368, 492, 518; global-quanta/src/lib/radarLayout.ts:62 | Thêm `<circle r={22} fill="transparent" />` (hit-target vô hình) trong mỗi `<g role="button">` của node SVG (điều chỉnh vừa phải nếu gần nhau); bỏ phụ thuộc `title` cho thông tin chính trên di động. |
| **[Mới — Trạng thái tải / CLS] `ActionCenter` không có trạng thái tải/lỗi cho `getOhlcv`**, và `EliteCommandRadar` thiếu skeleton cho khối `sig` (`540`) gây nhảy bố cục mạnh khi dữ liệu về | Trung bình | global-quanta/src/components/InsightPanel/ActionCenter.tsx:70-76, 139-158; global-quanta/src/components/InsightPanel/EliteCommandRadar.tsx:540-569 | Bổ sung skeleton giữ chỗ chiều cao tối thiểu khi `ohlcv` / `signals.isLoading` đang tải và hiện thông báo lỗi nhẹ nếu tải OHLCV thất bại. |
| **[Mới — CSS & Hiệu năng] CSS chết `.radar-canvas-wrap` sai tỷ lệ `400/340` và render lại toàn thẻ Radar mỗi nhịp giá `livePrices`**; `ActionCenter` tính lại `useRadarModel()` toàn danh mục dù chỉ cần 1 mã | Thấp | global-quanta/src/styles/App.css:251-257, 326, 340-345; global-quanta/src/components/InsightPanel/EliteCommandRadar.tsx:229, 269, 289; global-quanta/src/components/InsightPanel/ActionCenter.tsx:59-64 | Dọn CSS `.radar-canvas-wrap` chết trong `App.css`; tách phần SVG/cụm tĩnh memoized theo `layoutKey` khỏi giá realtime; kiểm tra giữ `RightColumn.test.tsx` vì test đang mount `<EliteCommandRadar />` độc lập (`125, 134, 187, 201`). |

---

## B. 2 Phương án thiết kế đột phá, khác hướng nhau

> **Lưu ý kỹ thuật dùng chung cho cả 2 phương án về màu sắc**: `q-glass.css:32-33, 168-169` đang ghi đè `--q-accent` thành trắng `#f2f5f7`. Để cột phải vừa có bề mặt kính `.q-glass` (`--ta-glass-1`, `--ta-glass-2`, `--ta-specular`), vừa giữ đúng ràng buộc cứng **"xanh nhấn `#4f8ef7`, vàng chỉ cho cảnh báo"**, cần đặt scope `.insight.q-glass { --q-accent: #4f8ef7; --q-accent-strong: #79a8ff; --q-accent-soft: rgba(79,142,247,0.14); --q-accent-line: rgba(79,142,247,0.5); --color-q-accent: #4f8ef7; --color-q-accent-strong: #79a8ff; }`.

---

### Phương án 1: **Signal-First Compact Glass** (Hướng tối giản · tập trung · chiều cao nén ~45%)

1. **Ý tưởng chính (1 câu)**: Sắp xếp lại cột phải theo thứ tự ưu tiên độ tin cậy thống kê — đưa **tóm tắt rủi ro + lợi thế đã kiểm định (Stealth 20, Điểm mua)** lên trên vòng Radar kính tối `.q-glass`, gắn khối giải trình mã chọn ngay dưới vòng tròn và nén chú giải/lịch sử vào popover cùng dải gập 1 dòng.

2. **Sơ đồ bố cục ASCII ở 380px**:
```text
┌────────────────────────────────────────────────┐ 380px
│ ▾ Elite Command Radar [AI]            [🔔] [?] │
│ [ ◆ Danh mục Elite HL (chính thức · 10)    ▾ ] │ ← full width (vá G6)
│ Rủi ro tập trung: Thấp · 10 mã / 6 ngành       │ ← dải tóm tắt đầu (vá G10)
│ VPL gần Core (3/6), thiếu: Thế giới, Ngành, CT │
├────────────────────────────────────────────────┤
│ [10 Mã] [Core —/0] [6 Ngành] [Tin nóng 24h: 0] │ ← trạng thái tải rõ (vá G8)
├────────────────────────────────────────────────┤
│ ◆ STEALTH 20 · [ĐÃ KIỂM ĐỊNH]  phiên 04/12     │ ← ưu tiên cao nhất (vá G7)
│ [◆ AAS ▲+2,4] [◆ NAF ▼-2,4] [◆ VCP ▼-2,4] ...  │
│ ⏱ Điểm mua 10p: [Lọc: Tất cả | Có điểm mua (4)]│ ← gộp F5 + nút lọc
├────────────────────────────────────────────────┤
│                 XD & VL · 1                    │
│        Tài chính · 1       Tiện ích · 3        │
│             ╭─── CORE ≥4/6 ───╮                │ ← SVG 336×336 (tỷ lệ ~1:1)
│   CN·1      │    (xanh #4f8ef7) │   ...        │   + lớp nhãn HTML 11px
│             ╰─────────────────╯                │   + hit-target 44px
│                 Tiêu dùng · 3                  │
│   Core ≥4/6 (MÔ TẢ) · Tiêu chí 6 chỉ tham khảo │ ← 1 dòng + nút [? Chú giải]
├────────────────────────────────────────────────┤
│ ▶ ━━●━━━━━━━━━━━━━━━ Hiện tại · 0 sự kiện [▾]  │ ← Lịch sử + Sự kiện gộp 1 dòng
├────────────────────────────────────────────────┤
│ ◈ MÃ ĐANG CHỌN: VPL · 3/6 · Ring               │ ← dính ngay dưới Radar (vá D5/G5)
│ [Giải trình 6 tiêu chí] [Dòng tiền & Điểm mua] │   (chỉ hiện khi đã chọn mã)
├────────────────────────────────────────────────┤
│ ▾ Action Center [AI]                           │
│ [VPL]  VPL — 68.500 (+1,2%)    [☆ Quan tâm][✕] │
│ ── Sparkline 60p ──  MA20 / MA50 / Dừng lỗ     │
│ Máy tính khối lượng · Cảnh báo giá · Thích ứng │
├────────────────────────────────────────────────┤
│ ▾ Tin tức thông minh [AI]  (giữ nguyên)        │
└────────────────────────────────────────────────┘
```

3. **Cách gộp từng trùng lặp D1–D7**:
   - **D1 (Điểm mua Timeline)**: Giữ vòng quanh chấm SVG (`338-344`) + nút lọc `⏱ Chỉ mã có điểm mua` gắn chung hàng tiêu đề khối `Điểm mua 10 phiên tới`; chỉ hiện danh sách sự kiện vào vùng mua bên trong khối này khi có sự kiện; chi tiết thống kê (`winRate`, `nEvents`, `netExpectancy`, `missing`) chỉ hiện trong `BuyLayer` khi chọn mã (tooltip desktop chỉ hiện 1 dòng rút gọn ngày + `winRate`).
   - **D2 (Stealth 20)**: Giữ hình thoi SVG + dải chip `◆ Stealth 20` đầu khối lợi thế; bỏ dòng giải thích dài trong chú giải thường trực (đưa vào popover `? Chú giải`); `SignalLayer` khi chọn mã chỉ hiện z-score và hướng của riêng mã đó (không lặp lại câu `stealthProof` toàn thị trường đã có ở dải trên).
   - **D3 (Mô hình thích ứng)**: Ở F6 chỉ giữ 1 badge trạng thái toàn cục (`✦ Mô hình thích ứng: chưa đạt kiểm định ngoài mẫu` hoặc `đang dùng T+…`); bỏ dòng lặp trong `SignalLayer` của Radar nếu đã chọn mã và để nguyên `AdaptiveScoreBody` ở Action Center (vẫn giữ nhắc ngắn trong `SignalLayer` khi `RightColumn.test.tsx` mount `EliteCommandRadar` độc lập, hoặc tách qua prop/flag hiển thị gọn).
   - **D4 (Điểm hội tụ `x/6`)**: Hiển thị trong tooltip khi hover và ở header của khối `Mã đang chọn` (`Evidence`); trong `ActionCenter` chỉ giữ dòng trạng thái ngắn (`Ổn định` / `Bứt phá` / `Cảnh báo`) + tên danh mục, bỏ lặp `x/6` và câu `"còn thiếu N để vào Core"` vì `Evidence` ngay phía trên đã hiển thị.
   - **D5 (Thông tin mã chọn tách xa ~900px)**: Chuyển `Evidence` + `SignalLayer` + `BuyLayer` lên **ngay dưới vòng Radar** (phía trên cả Lịch sử khi đang chọn mã, hoặc đặt ngay trên dòng Lịch sử). Nhờ thu gọn Chú giải (từ 9 dòng → 1 dòng), Lịch sử + Sự kiện (thành 1 dòng gập), khoảng cách từ khối giải trình tới `Action Center` chỉ còn ~40–80px thay vì ~900px, đồng thời `EliteCommandRadar` vẫn tự chứa đủ `Evidence` + `SignalLayer` để không làm gãy `RightColumn.test.tsx`.
   - **D6 (3 luồng thông báo)**: Nút `[🔔]` ở góc phải tiêu đề Radar mở popover `.ta-float` quản lý cả 3 công tắc (`Sự kiện Radar`, `Điểm mua Timeline`, `Cảnh báo giá`) + nút cấp quyền `Notification` của trình duyệt.
   - **D7 (Core)**: Gộp số đếm Core vào dải KPI 4 ô đầu thẻ; bỏ mảng nền vàng Core trong SVG thay bằng vòng nét đứt xanh nhấn `#4f8ef7` (`rgba(79,142,247,0.35)`), giữ chữ `CORE ≥4/6` và badge `MÔ TẢ` cạnh nút `? Chú giải`.

4. **Cách vá từng lỗ hổng G1–G11**:
   - **G1**: Đưa SVG về `viewBox="0 0 336 336"`, chuyển toàn bộ nhãn chữ (nhãn ngành, `CORE ≥4/6`, `6/6..0/6`, tên mã) sang **lớp HTML overlay định vị theo `%`** (`font-size: 11px` hoặc `12px`, `pointer-events-none`) hoặc dùng `ResizeObserver` nâng `fontSize` SVG ≥ `11 / scale`.
   - **G2**: Thay toàn bộ `text-[10px]` và `text-[10.5px]` trong `EliteCommandRadar.tsx`, `ActionCenter.tsx`, `PriceAlertBox.tsx` bằng `text-[11px]` / `text-[12px]`; nâng cỡ chữ inline `fontSize: 10.5` ở `SmartNewsBody.tsx:76` lên `11` (nếu nằm trong phạm vi cho phép chỉnh font-size cột phải).
   - **G3**: Gắn class `q-glass` vào `InsightPanel.tsx` (`className="insight tw-scope q-ui q-glass"`), dùng `.ta-card` cho `Card`, `.ta-card-2` cho khung lồng, `.ta-pill-seg` cho bộ lọc, `.ta-float` cho tooltip & popover chú giải; bỏ `AMBER`, `CYAN`, `VIOLET` trang trí.
   - **G4**: Thu chú giải 9 dòng vào popover `? Chú giải` (giữ 1 dòng tóm tắt `MÔ TẢ` + ghi chú tiêu chí 6 ở dạng rút gọn có nút xem thêm); gộp Lịch sử + Sự kiện thành 1 thanh 1 dòng gập mặc định, giảm chiều cao cột từ ~2.345px xuống ước tính ~1.250–1.400px.
   - **G5**: Chạm hoặc click vào mã mở trực tiếp ngăn `Mã đang chọn` ngay dưới vòng Radar; giữ tooltip hover trên chuột.
   - **G6**: Đưa `<select data-testid="radar-source">` ra hàng riêng `w-full` ngay dưới header thẻ (hết cắt chữ `"◆ Danh mục Elite HL (chính thức · 10)"`).
   - **G7**: Đưa khối `Stealth 20 (ĐÃ KIỂM ĐỊNH)` + `Điểm mua 10 phiên` lên trên hoặc ngay kề vòng Radar trước khối mô tả; Core đổi sang xanh nhấn `#4f8ef7`.
   - **G8**: Khi `model.loading` hoặc `missingSources.length > 0`, KPI `Core` hiện `—` kèm badge `Đang tải` / `Thiếu N nguồn` ngay ở dải KPI đầu thẻ; thêm trạng thái tải/lỗi cho News & Signals.
   - **G9**: Badge `ĐÃ KIỂM ĐỊNH` dùng `whitespace-nowrap inline-flex shrink-0`.
   - **G10**: `risk` và `digest` đưa lên ngay dưới `<select>` đầu thẻ.
   - **G11**: Popover `[🔔]` quản lý chung trạng thái bật/tắt của `notifyEvents`, `notifyBuyEvents` (lưu `gq.radar.notifyPrefs.v1`) và liên kết `PriceAlertBox`.

5. **Thứ bậc thông tin**:
   1) Nguồn danh mục + Tóm tắt rủi ro & `digest` → 2) KPI 4 ô (Tổng mã / Core / Ngành / Tin nóng) → 3) Lợi thế đã kiểm định (Stealth 20 + Điểm mua 10 phiên + nút lọc) → 4) Vòng tròn Radar (nút `? Chú giải` + 1 dòng ghi chú kiểm định) → 5) Ngăn `Mã đang chọn` (`Evidence` + `SignalLayer` + `BuyLayer`) → 6) Thanh gập `Lịch sử & Sự kiện` → 7) `Action Center` → 8) `Tin tức thông minh`.

6. **Tương tác chuột + cảm ứng**:
   - Chuột: hover chấm hiện tooltip `.ta-float` nhanh; click chọn mã cập nhật ngăn `Mã đang chọn` ngay dưới Radar + `Action Center`; rê chuột qua nút `?` hoặc click để ghim popover chú giải.
   - Cảm ứng (390px): mỗi node SVG có vùng chạm vô hình `r=22` (`~44px`); chạm 1 lần chọn mã và mở ngay ngăn `Mã đang chọn` ngay dưới Radar (không cần hover); các nút chip/bộ lọc/nút tua tối thiểu cao `32–36px` (`min-h-[32px]`).

7. **Phần chữ trong SVG đạt ≥ 11px bằng cách nào**:
   - Đưa khung toạ độ SVG về `VIEW_W = 336, VIEW_H = 336, CX = 168, CY = 168, R_MAX = 128` (bỏ `PAD_X = 56`), nên ở cột 380px / 390px tỷ lệ scale ≈ `1:1`.
   - **Cơ chế bảo chứng tuyệt đối ≥ 11px ở cả 280px–390px**: toàn bộ text (`ticker` Core/Ring, nhãn nhóm ngành, `CORE ≥4/6`, `6/6..0/6`) không render bằng `<text>` trong SVG mà render ở **lớp `<div className="pointer-events-none absolute inset-0">` phủ khớp lên `<svg>`**, định vị theo `(x / VIEW_W) * 100%` và `(y / VIEW_H) * 100%` bằng `text-[11px]` (`11px` CSS thật, không co theo SVG!). Trong SVG chỉ giữ hình học (vòng tròn, cung lát, vệt chuyển động, hình thoi Stealth, vòng điểm mua, vạch quét). Nhãn ngành đặt quanh chu vi bằng CSS `transform: translate(-50%, -50%)` tại bán kính `R_MAX + 22`.

8. **Các tệp phải sửa**:
   - `global-quanta/src/components/InsightPanel/InsightPanel.tsx`
   - `global-quanta/src/components/InsightPanel/Card.tsx`
   - `global-quanta/src/components/InsightPanel/EliteCommandRadar.tsx`
   - `global-quanta/src/components/InsightPanel/ActionCenter.tsx`
   - `global-quanta/src/components/InsightPanel/PriceAlertBox.tsx`
   - `global-quanta/src/components/InsightPanel/NewsFeed.tsx` (chỉ chỉnh class/typography nếu cần)
   - `global-quanta/src/components/news/SmartNewsBody.tsx` (chỉ nâng `fontSize: 10.5` → `11` và `text-[10px]` → `text-[11px]`)
   - `global-quanta/src/lib/radarLayout.ts` (tham số `VIEW_W/H/CX/CY/R_MAX` và toạ độ nhãn ngành)
   - `global-quanta/src/hooks/useRadarModel.ts` (hợp nhất nguồn `useEliteTiming` cho tiêu chí 6)
   - `global-quanta/src/styles/App.css` (dọn CSS chết `.radar-canvas-wrap`, thêm scope `.insight.q-glass` giữ `--q-accent: #4f8ef7`)
   - `global-quanta/src/components/InsightPanel/RightColumn.test.tsx` (bổ sung test mới, giữ nguyên các test hiện có)

9. **Rủi ro**:
   - Nếu tách chữ ra HTML overlay, vị trí nhãn mã trên lát đông có thể hơi lệch vài px nếu font chữ hệ thống khác nhau → khắc phục bằng `font-mono` cố định chiều rộng + tính khoảng cách đẩy lấn trong `radarLayout.ts` với bề rộng nhãn tính theo `11px` thật.
   - Gắn `q-glass` lên `InsightPanel` có thể làm `backdrop-filter` nặng nếu lồng nhiều thẻ → tuân thủ đúng hàng rào `q-glass.css:15` (blur chỉ ở `.ta-card` cấp 1, tắt dưới 760px).
   - Thay đổi `useRadarModel` dùng `useEliteTiming` làm đổi danh sách nguồn phụ thuộc của tiêu chí 6 → cần test kỹ case `toRows` rỗng/lỗi vẫn fallback an toàn.

10. **Ước lượng khối lượng**: **3 PR**
   - **PR 1**: Đồng bộ nguồn `useEliteTiming` trong `useRadarModel`, vá lỗi dữ liệu (`buyOnly` empty state, `vnToday()`, trạng thái tải/lỗi `Core —`), thêm `ResizeObserver`/layout `336×336` + lớp nhãn HTML 11px + hit-target 44px.
   - **PR 2**: Áp `.q-glass` + `#4f8ef7`, nâng toàn bộ HTML typography ≥ 11px, tái bố cục thứ bậc (tóm tắt đầu thẻ, Stealth 20 lên trên, `? Chú giải` popover, `[🔔]` thông báo chung, gộp Lịch sử/Sự kiện, đẩy `Mã đang chọn` lên sát Radar).
   - **PR 3**: Nâng cấp `ActionCenter` (skeleton `ohlcv`, bỏ lặp `D3/D4`, tối ưu re-render tách `livePrices`), cập nhật và thêm test Vitest + Playwright E2E 1920 & 390.

---

### Phương án 2: **Interactive Spatial Command Dock** (Hướng tương tác · không gian · chia 3 tab tác vụ trong Radar)

1. **Ý tưởng chính (1 câu)**: Biến `EliteCommandRadar` thành **bảng điều khiển không gian 3 phân khu (Bản đồ · Tín hiệu & Điểm mua · Lịch sử & Sự kiện)** có chế độ **Zoom lát ngành** trên vòng tròn SVG và ngăn trượt gắn liền để tương tác chạm/chuột đều xem đủ dữ liệu mà không cuộn dài.

2. **Sơ đồ bố cục ASCII ở 380px**:
```text
┌────────────────────────────────────────────────┐ 380px
│ ▾ Elite Command Radar [AI]            [🔔] [?] │
│ [ ◆ Danh mục Elite HL (chính thức · 10)    ▾ ] │
│ Rủi ro: Thấp (6 ngành) · VPL gần Core (3/6)    │
├────────────────────────────────────────────────┤
│ [◆ Stealth: AAS ▲+2,4 · NAF ▼-2,4 · +3] [⏱ 4]  │ ← dải chip nóng luôn ghim
├────────────────────────────────────────────────┤
│ ( Bản đồ )  ( Dòng tiền & Mua )  ( Lịch sử 0 ) │ ← .ta-pill-seg 3 tab con
├────────────────────────────────────────────────┤
│ [10 mã · Core — · 6 ngành]  [⏱ Chỉ điểm mua]   │
│               ╭─ XD&VL·1 ─╮                    │
│     Tài chính │  CORE ≥4/6 │ Tiện ích · 3      │ ← SVG 344×344
│     (bấm lát  │  (zoom lát │ (vào/ra lát khi   │   Zoom lát ngành khi
│      để zoom) │   ngành!)  │  bấm tên ngành)   │   nhiều mã chồng chéo
│               ╰─ Tiêu dùng ╯                   │
│  MÔ TẢ: Core ≥4/6 · Tiêu chí 6 tham khảo       │ ← 1 dòng + nút [? Chú giải]
├────────────────────────────────────────────────┤
│ ◈ INSPECTOR: VPL · 3/6 · 68.500 (+1,2%)  [✕]   │ ← Ngăn dính ngay dưới Radar
│ [Vì sao tin (6/6 + Stealth + Mua)] [Lệnh & Giá]│   mở khi chạm/click mã
│  ✓ Siêu quét AI: Smart 72.0 ≥ 60               │
│  ✗ Kết nối thế giới · …                        │
│  ◆ Stealth 20: chưa bật · ⏱ Điểm mua: …        │
├────────────────────────────────────────────────┤
│ ▾ Action Center [AI] (giữ các máy tính/cảnh báo│ ← Gọn vì đã chia ngăn ở trên
│   hoặc thu gọn khi đang xem ở Inspector)       │
├────────────────────────────────────────────────┤
│ ▾ Tin tức thông minh [AI]  (giữ nguyên)        │
└────────────────────────────────────────────────┘
```

3. **Cách gộp từng trùng lặp D1–D7**:
   - **D1 (Điểm mua Timeline)**: Ở tab `Bản đồ` chỉ giữ vòng quanh chấm + nút lọc `⏱ Chỉ điểm mua` + 1 chip đếm `[⏱ 4]` ở dải trên (bấm vào nhảy thẳng sang tab `Dòng tiền & Mua`!). Toàn bộ danh sách `buyChips`, `buyEvents` và bảng điểm mua dồn vào tab `Dòng tiền & Mua`. Chi tiết mã chọn ở Inspector.
   - **D2 (Stealth 20)**: Trên vòng tròn giữ hình thoi; ở dải ghim trên chỉ giữ các chip `◆ Stealth 20` đang bật; ở tab `Dòng tiền & Mua` gộp thành 1 cột trong bảng từng mã cùng câu bằng chứng `stealthProof`.
   - **D3 (Mô hình thích ứng)**: Gộp chung vào 1 dòng trong `Dòng tiền & Mua` (trạng thái toàn mô hình) + tab `Lệnh & Giá` / `Action Center` (xác suất riêng mã nếu mô hình active); không lặp ở 3 nơi.
   - **D4 (Điểm hội tụ `x/6`)**: Chỉ hiện ở tooltip hover, header Inspector và tiêu đề bảng `Dòng tiền & Mua`.
   - **D5 (Thông tin mã chọn)**: Hợp nhất vào **Inspector gắn liền ngay dưới vòng Radar** với 2 tab con (`Vì sao tin` = `Evidence` + `SignalLayer` + `BuyLayer`; `Lệnh & Giá` = `ActionCenter` compact: Quan tâm/Loại bỏ, Sparkline, Mức giá, Khối lượng, Cảnh báo giá), hoặc đồng bộ nút chuyển tới `ActionCenter` ngay bên dưới (chỉ cao ~120px khoảng cách vì Radar chỉ còn 1 tab đang mở!).
   - **D6 (3 luồng thông báo)**: Gom vào popover `[🔔]` ở header thẻ Radar (công tắc bật/tắt 3 luồng + xin quyền trình duyệt).
   - **D7 (Core)**: Số đếm nằm ở thanh trạng thái 1 dòng ngay trên Radar; vòng SVG dùng nét đứt `#4f8ef7` + nhãn `CORE ≥4/6`; chữ `MÔ TẢ` giữ ở 1 dòng chú thích dưới vòng Radar và trong `? Chú giải`.

4. **Cách vá từng lỗ hổng G1–G11**:
   - **G1**: Dùng `viewBox="0 0 344 344"` + **`ResizeObserver` đo `clientWidth` thực của `<svg>`** và gán `svgFont(basePx) = Math.max(basePx, Math.ceil(11 / (width / 344)))` cho mọi `<text>` trong SVG; cộng thêm tính năng **bấm vào cung/nhãn nhóm ngành để Zoom `viewBox` vào riêng lát ngành đó** (khi `viewBox` thu gọn còn `~180×180`, chữ trong SVG phóng to `~1.8×` tự nhiên, đọc cực kỳ rõ trên 390px mà không cần HTML overlay!).
   - **G2**: Toàn bộ HTML chuyển tối thiểu `text-[11px]` (`11px–13px`), bỏ hoàn toàn `text-[10px]`/`text-[10.5px]` và sửa inline `fontSize: 10.5` ở `SmartNewsBody.tsx:76`.
   - **G3**: Áp `.q-glass` + `.ta-card` + `.ta-pill-seg` + `.ta-float`, ghim `--q-accent: #4f8ef7`, loại bỏ `AMBER` cho Core và mọi màu nền cứng riêng lẻ.
   - **G4**: Nhờ 3 tab `.ta-pill-seg` (`Bản đồ` | `Dòng tiền & Mua` | `Lịch sử`), tab mặc định `Bản đồ` chỉ cao ~520–600px (giảm ~45% chiều cao Radar, tổng cột phải còn ~1.300px), hết ngợp ở màn hình 390px.
   - **G5**: Chạm mã trên điện thoại mở ngay Inspector dưới vòng tròn; desktop giữ tooltip hover.
   - **G6**: `<select>` nguồn chiếm trọn hàng riêng (`w-full`).
   - **G7**: Dải chip ghim trên cùng ưu tiên `◆ Stealth 20 (ĐÃ KIỂM ĐỊNH)` và `⏱ Điểm mua`; Core chuyển sang `#4f8ef7`.
   - **G8**: Thanh trạng thái có skeleton & nhãn rõ khi thiếu nguồn (`Core — · thiếu N nguồn`), tách biệt trạng thái loading/error của News, Signals, Timeline.
   - **G9**: Badge `ĐÃ KIỂM ĐỊNH` dùng `whitespace-nowrap shrink-0` trong tab `Dòng tiền & Mua`.
   - **G10**: `risk` + `digest` đưa lên ngay dưới `<select>` đầu thẻ.
   - **G11**: Popover `[🔔]` hợp nhất quản lý thông báo & giải thích các tuỳ chọn đã lưu.

5. **Thứ bậc thông tin**:
   1) Nguồn danh mục + Tóm tắt rủi ro & `digest` → 2) Dải chip ghim `Stealth 20` & `Điểm mua` → 3) Thanh phân đoạn 3 tab (`Bản đồ` · `Dòng tiền & Mua` · `Lịch sử`) → 4) Nội dung tab đang mở (mặc định là Vòng Radar + nút `? Chú giải`) → 5) Inspector mã đang chọn ngay dưới Radar → 6) `Action Center` → 7) `Tin tức thông minh`.

6. **Tương tác chuột + cảm ứng**:
   - **Zoom lát ngành**: Chuột hoặc ngón tay chạm vào tên nhóm ngành / cung viền ngoài → `viewBox` chuyển sang khung bao của lát ngành đó (`Nút "Toàn cảnh ⟲"` hiện ở góc trên trái SVG để thoát zoom).
   - **Tua lịch sử trực tiếp trên Radar**: Ở tab `Lịch sử`, khi bấm `▶ Tua`, tự động giữ vòng Radar thu gọn hoặc chuyển sang `Bản đồ` kèm thanh tua mini nổi ngay dưới vòng tròn để người dùng nhìn thấy vệt chuyển động 5 ngày và chấm thay đổi theo ngày.
   - **Vùng chạm 44px**: `<circle r={22} fill="transparent" />` quanh từng node; thanh tab `.ta-pill-seg` cao `32–36px` dễ bấm bằng ngón tay cái.

7. **Phần chữ trong SVG đạt ≥ 11px bằng cách nào**:
   - Kết hợp 2 lớp:
     1) **Toán học `ResizeObserver`**: `VIEW_W = 344, VIEW_H = 344` (`R_MAX = 132`), đo `width` thực của SVG → `scale = width / 344`, đặt `minSvgFont = Math.ceil(11 / scale)` (ở `332px` là `12px`, ở `272px` laptop là `14px`).
     2) **Chống chồng chữ khi tăng `minSvgFont`**: ở chế độ Toàn cảnh, chỉ hiện tối đa `maxLabels` nhãn mã không chồng nhau (ưu tiên Core + Top Smart); khi người dùng **bấm Zoom vào 1 lát ngành**, diện tích lát tăng 3–5× nên toàn bộ mã trong lát đó hiện đủ nhãn rõ ràng ≥ 11px.

8. **Các tệp phải sửa**:
   - Giống danh sách tệp của Phương án 1, cộng thêm cấu trúc helper tính `sectorViewBox(slice)` trong `global-quanta/src/lib/radarLayout.ts` (thuần tuý, không đổi thuật toán xếp node).

9. **Rủi ro**:
   - **Rủi ro phá vỡ test cũ / thói quen người dùng cao hơn Phương án 1**: Vì `RightColumn.test.tsx:149-162, 190-200` tìm trực tiếp text của Khối Lịch sử (`"Chờ đủ 6 nguồn dữ liệu"`, `input[type="range"]`) và Khối Tín hiệu (`[aria-label="Tín hiệu dòng tiền"]`) ngay khi `<EliteCommandRadar />` mount lần đầu! Nếu giấu Khối Tín hiệu và Khối Lịch sử sau 2 tab con chưa kích hoạt, các test Vitest và E2E hiện có sẽ không tìm thấy DOM nếu không mở tab hoặc không cập nhật test.
   - **Zoom `viewBox` SVG**: Nếu không chặn `pointer-events` hoặc tính toạ độ tooltip theo `viewBox` đang zoom (`vb.x, vb.y, vb.w, vb.h`), tooltip desktop (`EliteCommandRadar.tsx:463`) sẽ đặt sai vị trí.

10. **Ước lượng khối lượng**: **4 PR**
    - **PR 1**: Sửa đúng đắn dữ liệu (`useRadarModel` + `useEliteTiming`, `buyOnly` empty state, `vnToday()`, loading states) + `radarLayout.ts` (`344×344` + `sectorViewBox`).
    - **PR 2**: Áp `.q-glass` + `#4f8ef7`, font ≥ 11px toàn phần, 3 tab `.ta-pill-seg`, dải ghim Stealth/Điểm mua, popover `? Chú giải` & `[🔔]`.
    - **PR 3**: Inspector gắn liền + Zoom lát ngành + thanh tua mini đồng bộ bản đồ + tối ưu `ActionCenter`.
    - **PR 4**: Cập nhật & mở rộng Vitest (`RightColumn.test.tsx`) + bộ E2E Playwright 1920 & 390.

---

## C. Tiêu chí kiểm thử chấp nhận (Vitest + E2E 1920 & 390)

### 1. Kiểm thử đơn vị & tích hợp (Vitest — `npx vitest run`)
- **Giữ nguyên hành vi & `data-testid` cũ**: toàn bộ `data-testid` (`radar-source`, `radar-buy-only`, `radar-hl-empty`, `radar-core-desc`, `radar-timeline-note`, `radar-buy-strip`, `radar-buy-source`, `radar-buy-error`, `radar-buy-chip`, `radar-buy-layer`, `action-list-note`, `esa-news-badge`, `esa-news-detail`) và `aria-label="Tín hiệu dòng tiền"` hoạt động đúng.
- **Đúng đắn dữ liệu**:
  - `useRadarModel` và `EliteCommandRadar` dùng cùng dữ liệu `useEliteTiming()` cho tiêu chí 6 và `buyMap`.
  - Khi `missingSources.length > 0` hoặc `model.loading === true`, header không in `Core 0` như số thật.
  - Khi `buyOnly === true` và `buyMap.size === 0`, Radar hiển thị thông báo rỗng kèm nút tắt lọc.
  - `curDate` khớp ngày VN theo `vnToday()`.
  - Nội dung nhãn `MÔ TẢ` và ghi chú tiêu chí 6 (`"tỷ lệ đạt ngang dữ liệu giả"`) vẫn có mặt đầy đủ.

### 2. Kiểm thử E2E Playwright ở 2 khung hình (`1920×1080` với cột `.insight` 380px, và `390×844` di động)
- **Kiểm tra cỡ chữ tự động**:
  - Mọi phần tử HTML hiển thị trong `.insight` (trừ phần được miễn trừ nếu có, mục tiêu là 0 ngoại lệ trong Radar & Action Center) có `parseFloat(getComputedStyle(el).fontSize) >= 11`.
  - Mọi nhãn chữ trên Radar (dù render bằng HTML overlay hay `<text>` SVG) có chiều cao hiển thị quy đổi `>= 11px` (với `<text>` SVG: đo bằng `fontSize * svg.getBoundingClientRect().width / viewBox.width >= 11`).
- **Kiểm tra màu & chuẩn `.q-glass`**:
  - Không còn phần tử nào trong Radar dùng màu vàng (`#f59e0b` / `rgb(245, 158, 11)`) cho Core; màu nhấn chính khớp `#4f8ef7` (`rgb(79, 142, 247)`).
  - Ô `<select data-testid="radar-source">` hiển thị đầy đủ chuỗi `"Danh mục Elite HL"` không bị cắt chữ (`scrollWidth <= clientWidth` hoặc đủ độ rộng hàng).
  - Badge `"ĐÃ KIỂM ĐỊNH"` nằm trên cùng 1 dòng (`getClientRects().length === 1`).
- **Kiểm tra không gian & responsive 390px**:
  - Không tràn ngang (`document.documentElement.scrollWidth <= window.innerWidth`).
  - Tổng chiều cao Radar giảm rõ rệt (mục tiêu `< 700px` trước khi mở rộng lịch sử/chú giải).
  - Vùng bấm mỗi node Radar đạt kích thước chạm an toàn (hoặc không có lỗi chồng che ở `390×844`), chạm/Enter chọn mã mở ngay giải trình ngay dưới vòng Radar.
- **Kiểm tra hiệu năng & mạng**:
  - Số lượng API Gateway gọi khi mở cột phải không tăng so với baseline hiện tại.
  - Khi cuộn `InsightPanel` sao cho Radar ra ngoài viewport (hoặc khi `document.visibilityState === 'hidden'`), class `.radar-paused` được bật và animation quét dừng (`animationPlayState === 'paused'`).

---

## D. Khuyến nghị lựa chọn phương án

**Khuyến nghị chọn Phương án 1 (*Signal-First Compact Glass*)**, có thể lấy thêm **1 điểm sáng của Phương án 2** là nút bấm/vùng chạm `44px` và (nếu cần ở giai đoạn sau) tuỳ chọn zoom lát ngành.

**Lý do**:
1. **Bảo toàn 100% tính năng nhìn thấy ngay & test hiện có**: Khối `Stealth 20`, `Điểm mua`, `Lịch sử` (dạng 1 dòng gập nhưng luôn có `input[type="range"]` trong DOM hoặc mở nhanh), và `Evidence` + `SignalLayer` đều nằm trực tiếp trong `EliteCommandRadar` mà không giấu sau các tab con ẩn DOM — giảm tối đa nguy cơ gãy `RightColumn.test.tsx` và giữ thói quen liếc mắt một lượt của nhà đầu tư.
2. **Giải quyết triệt để G1 ở mọi độ rộng (280px–390px)**: Việc đưa nhãn chữ Radar ra lớp HTML overlay định vị theo `%` trên khung SVG `336×336` đảm bảo chữ luôn `>= 11px` bằng CSS thuần (kể cả khi người dùng kéo `PanelResizer` xuống `320px` trên laptop `< 1440px` hay `280px`), không bị phụ thuộc ngưỡng co giãn hay phải ẩn bớt nhãn khi cột hẹp.
3. **Chi phí triển khai & rủi ro thấp hơn (3 PR vs 4 PR)**: Ít trạng thái cục bộ phức tạp (không phải tính toán `viewBox` động khi zoom + đồng bộ toạ độ tooltip + đồng bộ tab khi bấm ▶ tua), tập trung nguồn lực vào thứ bậc thông tin, chuẩn kính `.q-glass` và vá triệt để các lỗi đúng đắn dữ liệu đã phát hiện.
