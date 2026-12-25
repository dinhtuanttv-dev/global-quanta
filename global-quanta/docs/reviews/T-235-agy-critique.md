<!-- T-235 · Antigravity CLI agy effort high · 2026-12-25 05:44 UTC · 152s · 1 lượt · 204338 token · cố vấn chỉ đọc; Claude kiểm lại trước khi áp dụng -->

Dưới đây là đánh giá phản biện bản đề xuất **T-235** dựa trên mã nguồn và kết quả đo đã đọc (chỉ đọc, không chạy lệnh, không sửa tệp).

---

## 1. Ưu điểm thật sự

- **Chọn đúng hướng C bắt đầu từ A:** Nhịp 1 tốn 0 request mạng mới, không thêm job nền hay KV vào khung giờ dày đặc 15:45–16:25 trên Railway Hobby; nhịp 2 tái dùng khoá SWR sẵn có (`useStructure3`, `useVolumeAnalysis(..., "summary")`, `useResearchSym`).
- **Tôn trọng kết quả đo hơn bản nháp:** `README.md:52-60` đã chốt luật tầng 1 theo đúng luật đã đo ở `bt/measure.mjs`, bỏ ý định chấm điểm tổng/bình chọn, giữ nhãn `"Mô tả, chưa kiểm định"`.
- **Sửa đúng 3 lỗi thật của bảng cũ:** Bỏ chữ `"Tin cậy N%"` (`InspectorOverview.tsx:33`), thống nhất một nguồn OB (`obNote.ts:19-33` thay vì `smc.obs[last]` ở `SmartNotePanel.tsx:76`), và tách nút AI khỏi `/narrate` thiếu kiểm số (`backend/src/routes/market.js:493-520`).
- **Nhận diện đúng rào cản kỹ thuật trong `TVChartPanel.tsx`:** Đặt đọc cờ `taBrief` trước `return` sớm `:1669` và gom hook vào component mới; nhớ trước 3 chỗ `assert.deepEqual` trong `backend/test/featureFlags.test.js:17,18,27`.

---

## 2. Nhược điểm và rủi ro (xếp theo mức độ)

### a. Trải nghiệm người dùng & nguy cơ hiểu nhầm
- **[Cao] "Thuận tăng" rất dễ bị đọc nhầm thành tín hiệu vào lệnh dù trung vị T+20 âm:** Theo `bt/ket-qua.md:31-36,68-74`, trung vị vượt chuẩn âm ở **mọi** nhãn (`Thuận tăng` −1,56%, `Thuận giảm` −1,65%), tỷ lệ dương 42–45%, KTC tháng của riêng `Thuận tăng` chứa 0 cả 4 năm (`[−0,03; +0,83]`), và chênh +1,31% chủ yếu đến từ phía `Thuận giảm` (cơ sở VN không bán khống được). Từ **"Thuận"** in đậm ở khối sticky đầu bảng mang sắc thái khẳng định mạnh; nhãn phụ `"Mô tả, chưa kiểm định"` không đủ trung hoà hiệu ứng neo.
- **[Cao] 9 khối quá dài cho khung hẹp ~320px và mobile drawer:** Bề rộng mặc định `INSP_W_DEFAULT = 320` px (`TVChartPanel.tsx:212`, `workspace.css:36,46`; kéo xuống tới 240 px). Trên laptop phổ thông `viewportW < 1700` (`TVChartPanel.tsx:1674`), bảng là **drawer phủ đè** 320 px lên chart. Với 9 khối (`tb-headline` sticky + `tb-conflicts` + `tb-missing` + 6 khối `tb-sec-*` + `tb-evidence`), cộng nút hành động và chip nguồn mỗi khối, `tb-headline` (kèm `Spark` 96×26 từ `SessionBrief.tsx:23`, `tb-coverage`, `tb-stale`, badge) rất dễ chiếm 90–130 px cố định.
- **[Trung bình] Dòng tầng 1 nặng thuật ngữ kỹ thuật:** `S2/S4`, `EMA50`, `KL20/KL60`, `độ phủ n/4`, `Lệch giữa các nhóm` khó đọc với nhà đầu tư cá nhân nếu không chuyển sang diễn đạt đời thường.
- **[Trung bình] Mobile bottom sheet bị cuộn lồng nhau:** Ở `TVChartPanel.tsx:2513-2544`, `InspectorOverview` nằm bên dưới 4 hàng nút cài đặt và phía trên `SmartNotePanel` trong `<Modal sheet>` (`max-height: calc(86dvh - 44px)`, `workspace.css:89`). Nhét thêm bản tin 9 khối + `sticky` header vào đó sẽ rất dài và vướng.

### b. Đúng đắn luật & dữ liệu
- **[Cao] Đưa nhóm Mô hình (chưa đo) vào tầng 1 làm lệch hẳn số liệu ở `README.md §4`:** Phép đo `bt/ket-qua.md:12` **không có** nhóm Mô hình. Ghép thêm nhóm này vào chung công thức tầng 1 khiến thống kê 2018–2021 không còn mô tả đúng thứ hiển thị trên màn hình (mâu thuẫn chính nguyên tắc ở `README.md:52`).
- **[Cao] `consensus.js` và `top` không đồng nhất nguồn dữ liệu/vòng đời:**
  - `shapeScore.ts:27-32` coi `TARGET` là bậc 1 và có thêm `BROKEN|BUST|STOPPED` ở bậc 2; `consensus.js:14` coi `TARGET` là hết hiệu lực nhưng **không có** `BROKEN|BUST|STOPPED`. Một mã chỉ còn mô hình `TARGET` sẽ hiện `top` trong `tb-sec-pattern` nhưng tầng 1 lại trả 0 phiếu.
  - `consensus.js:39-61` đếm lẫn cả D, W và mô hình `stale`, lại có trường hợp `mixed` trong cùng nhóm phụ thuộc (chưa chốt luật ánh xạ sang tầng 1 trong `01_DAC_TA.md`), còn `top` ưu tiên ghim và khung chart (`01_DAC_TA.md` §3b).
- **[Cao] `wyScreen` biến mất ở khung W/1H/15m:** `TVChartPanel.tsx:1027-1030` trả `null` khi `timeframe !== "D"`. Nếu `InspectorBrief` lấy thẳng `wyScreen` từ `TVChartPanel`, chỉ cần đổi khung chart từ D sang W/1H là nhóm Giai đoạn rớt sang `missing`, tụt độ phủ và **đổi nhãn tầng 1** dù prop `bars` vẫn luôn là chuỗi D!
- **[Cao] `briefCloses` lệch khung với nhãn tầng 1:** `TVChartPanel.tsx:1684` lấy `currentBars.slice(-20)` (khung đang xem, chưa ghép `liveBar`), trong khi tầng 1 luôn tính trên chuỗi D (`bars`). Ở khung 1H/W, sparkline và tiêu đề sẽ nói về hai khung khác nhau.
- **[Trung bình] `analyze3` cục bộ 750 nến vs Gateway 1.300 nến có thể lệch ở ranh giới stage D (và mất cả `EMA50` tháng):**
  - `useTaSeries.ts:46` giới hạn 750 nến D (~150 tuần, ~35 tháng). Ở `mtf3/structure.ts:144-203`, `stageSeries` cần `MA200` + `slope200Len = 20` và có bộ nhớ trạng thái (`cur`, `lastS2`, `stageS3Lookback = 60`, `stageHold = 3`). Ngoài ra `ema()` gieo hạt bằng SMA đầu chuỗi (`mtf3/series.ts:11-20`). Vì vậy `D.stage` (đặc biệt `S1`↔`S3` và `stageAge`) **có thể lệch** giữa 750 và 1.300 nến khi sát ngưỡng 7/7 điều kiện `trendTemplateAt`. *(Chưa chắc dòng cấu hình 1.300 nến ở Gateway vì chưa đọc tệp dựng service.)*
  - `01_DAC_TA.md:40` chỉ nêu khung M có `stage = NA`, nhưng thực tế 35 tháng < 50 nên `mtf3/ribbon.ts:53` trả `order = NaN`, `width = NaN` cho khung M — làm cụt 1 chân của `align` (`mtf3/ribbon.ts:144`).
  - Ở nhịp 2 (PR 3), khi dữ liệu `gateway` về thay `local` (cùng lúc `local` có `liveBar` còn `gateway` cache 60s–10p), nhãn tầng 1 có thể **tự nhảy** mà giá không đổi.
- **[Trung bình] Nhóm Giá–KL đổi nhãn 20,5% gây nhảy nhãn liên tục:** `bt/ket-qua.md:39-40` ghi nhận `ĐỘNG LƯỢNG–KL` đổi 20,5%/5 phiên, kéo nhãn tầng 1 đổi 20,2% (`Mâu thuẫn` chỉ giữ trung vị 5 phiên). Nguyên nhân là ngưỡng cứng `close > EMA50` và `KL20/KL60 ≥ 1` (`bt/measure.mjs:100`) không có vùng đệm. Trong phiên, nếu tính lại mỗi 60s theo `analysisLive` (`TaCommandCenterTab.tsx:8-9`), nhãn còn có thể lật ngay giữa phiên.
- **[Trung bình] Chưa kiểm `priceBasis` / thiếu điều chỉnh quyền:** Nếu `priceBasis === "NOMINAL_UNADJUSTED"` hoặc `eventsSkipped > 0`, nhịp sụt giá do chia cổ tức/phát hành sẽ kéo sai `EMA50`, `MA200`, `S4`, `wyckoffProScreen` mà không có cảnh báo trong bản tin.
- **[Thấp] Sót tên trường đã có sẵn trong code:** `01_DAC_TA.md:71` ghi "chưa kiểm tên trường" cho `volume`/`research`, nhưng thực tế đã có `VolumeAnalysis.asOf` (`useVolumeAnalysis.ts:11`), `coverage.lastClosedSession` (`:13`), `today.rvol20` (`:16`), `today.rvolTimeAdjusted` (`:19`), `trend.cmf20` (`:23`), `foreign.net5Val` (`:31`) và `ResearchSymbol.asOf` (`useResearch.ts:104`).

### c. Trùng lặp với nơi khác
- **[Trung bình] Lặp lại Elite HL:** `EliteHlStrip` đã hiển thị ngay ở thanh tab con cấp 1 khi mở Phân tích kỹ thuật (`TaVnIndexTab.tsx:206-210`). Lặp lại cả nhóm `portfolio/queue/watch` trong `tb-sec-momentum` là thừa.
- **[Trung bình] Lặp KPI phiên & nguy cơ lệch thứ tự với Smart Note:**
  - `volRatio` và `atrPct` đã có ở `SessionKpiStrip.tsx:26-44` (dù bị thu vào popover khi `taToolbarV2` bật).
  - Nếu `taBrief` bật nhưng `snV3` tắt, `InspectorBrief` xếp hạng theo `rankByShape` + `clusterBy` trong khi tab `Smart Note` bên cạnh giữ nguyên thứ tự Gateway (`PatternNotesBlock.tsx:221-225`). Bấm "Xem thẻ" sẽ thấy mô hình nằm lệch chỗ khác.
- **[Thấp] Nhắc lại quy ước giá duy nhất:** `SessionKpiStrip.tsx:3` quy ước thanh đầu là nơi duy nhất hiện giá đóng cửa — `Spark` trong bản tin không được in kèm giá lớn.

### d. Hiệu năng trình duyệt
- **[Thấp–Trung bình] Đính chính tần suất cập nhật `bars`:** `TaCommandCenterTab.tsx:8-9,40-53` **đã** tiết lưu `bars` mỗi 60 giây (`ANALYSIS_LIVE_MS = 60_000`), không chạy lại mỗi giây theo `liveBar`. Tuy nhiên, khoá memo đề xuất `ticker|ngày cuối|số nến` (`01_DAC_TA.md:39`) bị kẹt suốt cả phiên (vì ngày cuối và độ dài không đổi khi nến hôm nay cập nhật giá) → hoặc đứng im cả ngày, hoặc nếu bỏ khoá đó thì `analyze3` + `wyckoffProScreen` chạy lại mỗi 60s trên luồng chính. *(Chưa chắc thời gian chạy thật của `analyze3` trên trình duyệt.)*
- **[Trung bình] Chi phí chạy lại Price Action khi dock đóng:** `usePriceAction.ts:72` luôn gọi `usePaInstruments()` ở `TVChartPanel.tsx:1208` nên `/universe` và `/securities` đã được tải (điểm này `01_DAC_TA.md:25` đúng), nhưng engine `analyzeMarketPriceAction` (`usePriceAction.ts:75-79`) đang tắt khi lớp `priceAction` tắt. Gọi lại trong `InspectorBrief` sẽ thêm CPU trên luồng chính mỗi 60s mà hai rule `PA-VOL-r1`/`PA-SMC-r1` đã không đạt.

### e. Kỹ thuật & bảo trì
- **[Trung bình] Regex cấm từ quá thô (`01_DAC_TA.md:75`):** `/mua|bán|.../i` sẽ chặn nhầm `"quá bán"` / `"quá mua"` (từ chuẩn của RSI trong `SmartNotePanel.tsx:69`), `"cơ bản"`, `"lực bán"`, `"vùng vào"`... nên dùng cụm từ cụ thể như `BANNED_RE` ở `backend/src/market/strategies/patternExplain.js:18`.
- **[Trung bình] Đăng ký cờ `taBriefAutoload` quá sớm trong PR 1:** Chưa dùng ở PR 1–2 nhưng phải sửa cả 3 chỗ `assert.deepEqual` ở `backend/test/featureFlags.test.js:17,18,27` ngay từ đầu và dễ mở rộng phạm vi PR không cần thiết.
- **[Thấp] Sao chép `consensus.js` sang TS dễ trôi (drift):** Đặc biệt khi hiện đã có sẵn chênh từ khoá trạng thái giữa `shapeScore.ts:27` và `consensus.js:14`. Cần fixture đối chiếu bao phủ đủ `TARGET`, `FAIL`, `INVALID`, `EXPIRED`, `BROKEN`, `BUST`, `STOPPED`, `mixed`, `cup`, `hs`.
- **[Thấp] Nợ sẵn có gần điểm chèn trong `TVChartPanel.tsx`:** `useMarketFeatures()` ở `:1676` và `useEffect` ở `:1688` đang nằm sau `return` sớm `:1669`. PR 2 tuyệt đối không gọi thêm hook bên trong `inspector()` hay sau `:1669`.

---

## 3. Giải pháp tinh chỉnh cụ thể

1. **Thu gọn từ 9 khối xuống 5 khối gọn + 1 dải cảnh báo hợp nhất:**
   - Gộp `tb-conflicts` + `tb-missing` + `tb-stale` thành **1 dòng trạng thái** (bấm mở chi tiết).
   - Gộp `Cấu trúc` + `Giai đoạn` thành **1 khối Bối cảnh xu hướng & chu kỳ** (2 dòng chính + 1 dòng Elliott).
   - Gộp `Giá–KL` + `Động lượng` (chỉ 1 hàng `RSI · MACD · ADX · ATR%`).
   - Bỏ `Spark` 96×26 khỏi phần sticky (hoặc thu nhỏ 56×18 trong chế độ mở rộng); trên mobile **không dùng `sticky`** và đưa chế độ gọn (`compact`) vào trước nhóm nút cài đặt hoặc mở riêng tab.
2. **Đổi câu chữ tầng 1 — bỏ hẳn "Thuận tăng / Thuận giảm" (tuân thủ cấm từ khoá):**
   - Cũ: `Thuận tăng · 3/4` → Mới: **`Nến D: 2/3 nhóm hướng lên · 0 xuống · 1 trung tính`** *(dòng phụ: `Chưa có lợi thế T+20 đã kiểm định`)*.
   - Cũ: `Thuận giảm · 3/4` → Mới: **`Nến D: 2/3 nhóm hướng xuống · 0 lên · 1 trung tính`**.
   - Cũ: `Mâu thuẫn · 3/4` → Mới: **`Nến D: 1 lên · 1 xuống (Lệch: Cấu trúc ↑ ↔ Giá–KL ↓)`**.
   - Cũ: `Chưa rõ` → Mới: **`Nến D: Chưa rõ hướng (0–1 nhóm có hướng)`**.
   - Dịch ngắn thuật ngữ: `S2` → `GĐ 2 (tăng)`, `S4` → `GĐ 4 (giảm)`, `KL20/KL60 ≥ 1` → `KL 20p ≥ 60p`.
3. **Tách nhóm Mô hình khỏi bộ đếm tầng 1 trong PR 1–2:** Tầng 1 chỉ đếm đúng 3 nhóm đã đo (`n/3`). Khối Mô hình đứng độc lập ngay bên dưới với nhãn **`Chưa đo tầng 1`**, và tách rõ trạng thái `TARGET`/`FAIL` khỏi đồng thuận.
4. **Chống nhảy nhãn (mô tả, không tinh chỉnh tham số trên ≥ 2025):**
   - Tính tầng 1 trên **nến D đã đóng gần nhất** (loại nến `partialToday`/nến `liveBar` khi chưa đóng phiên, ghi rõ `"tính đến phiên dd/mm"` + chip `"Đang trong phiên"` nếu có giá live).
   - Hiển thị **tuổi trạng thái** cạnh nhóm (vd: `Giá–KL ↑ · giữ 1 phiên (mới đổi)` / `giữ 12 phiên`) thay vì tự chế hysteresis mới làm lệch với phép đo `bt/ket-qua.md`.
   - Ghi chú ngắn trong tooltip/mở rộng: `"Nhóm Giá–KL đổi ~20%/5 phiên (đo 2018–2021)"`.
5. **Xử lý khung không phải D (`W` / `1H` / `15m`):**
   - Gọi `wyckoffProScreen(bars)` trực tiếp trên prop `bars` (luôn là chuỗi D) trong memo của `InspectorBrief` thay vì phụ thuộc `wyScreen` (`TVChartPanel.tsx:1028`).
   - Ghi nhãn rõ ở đầu: **`Khung tính tổng hợp: D`** (nếu chart đang ở W/1H thì hiện chip `"Đang xem W · tầng 1 cố định D"`).
   - `briefCloses` dùng `bars.slice(-20)` (khung D) cho khớp tiêu đề; còn khối SMC/VSA/Wyckoff v2 từ Worker gắn rõ `[W]`/`[1H]`.
6. **Xử lý `local` vs `gateway` và `priceBasis`:**
   - Khi `origin === "local"`, ghi rõ `"750 nến · M thiếu lịch sử"` và nhắc `"có thể lệch nhẹ Gateway ở ranh giới GĐ"`. Khi nhịp 2 về mà `gateway.stage ≠ local.stage`, hiển thị một dòng nhỏ `"Gateway: GĐ 3 (local: GĐ 2)"` thay vì nhảy âm thầm.
   - Hiện cảnh báo `"Giá chưa điều chỉnh quyền"` nếu `priceBasis === "NOMINAL_UNADJUSTED"` hoặc `eventsSkipped > 0`.
7. **Thứ tự ưu tiên khối & vị trí nút AI:**
   - (1) Tóm tắt hướng 3 nhóm D → (2) Dải gộp `Lệch · Thiếu · Cũ` → (3) Cấu trúc & Giai đoạn (D/W, Wyckoff Pro, Elliott 1 dòng) → (4) Giá–KL & Động lượng (KL/TB20, VSA gần nhất kèm số phiên, dải RSI/MACD/ADX/ATR%) → (5) Mô hình giá (1 `top`, nhãn `Chưa đo tầng 1`, nút `Xem thẻ`/`Vẽ` + nút AI nhỏ `/explain` đặt **ngay cuối khối này**, chỉ hiện khi `snV3` bật + đã đăng nhập + có `top`) → (6) Mức giá & Setup (plan của `top`, OB gần giá 1 dòng + nút `Vẽ`).
   - Elite HL: **bỏ danh sách nhóm** (đã có `EliteHlStrip`); chỉ hiện 1 chip 1 dòng nếu chính **mã đang xem** đang nằm trong `portfolio`/`queue`/`watch`.
8. **Chỉnh regex cấm:** Thay `/mua|bán|.../i` bằng cụm từ có ngữ cảnh như `BANNED_RE` (`patternExplain.js:18`), cộng thêm `tin cậy|độ tin|%\s*thắng|lợi thế chắc` và test phủ định với `"quá bán"`, `"quá mua"`, `"cơ bản"`.

---

## 4. Phiên bản tối ưu cuối cùng (PR 1–2)

### Mock bố cục khung hẹp (~320px)

```text
┌────────────────────────────────────┐
│ Nến D · 2/3 nhóm lên · 0 xuống     │ ◄ sticky (desktop only)
│ 1 trung tính · đến 24/12  [Mô tả]  │   ~50px, không Spark
├────────────────────────────────────┤
│ ⚠ Cũ: Mô hình (23/12) · M thiếu   │ ◄ 1 dòng gộp Lệch/Thiếu/Cũ
│   [Xem chi tiết ▾]                 │   (ẩn nếu rỗng)
├────────────────────────────────────┤
│ 1. CẤU TRÚC & GIAI ĐOẠN  [D·750n]  │
│ Cấu trúc  ↑ GĐ 2 · giữ 18p  [MTF]  │
│   Dow D↑ · W↑ · M thiếu lịch sử    │
│ Giai đoạn — Chưa rõ · D↔W lệch     │
│   WyPro: null · EW v3: —    [Wyk]  │
├────────────────────────────────────┤
│ 2. GIÁ–KL & ĐỘNG LƯỢNG      [D]    │
│ Giá–KL    ↑ Trên EMA50 · KL20≥60   │
│   giữ 1p (mới đổi) · VSA: ND (4p)  │
│ RSI 58,2 · MACD +0,4 · ADX 24 [DT] │
├────────────────────────────────────┤
│ 3. MÔ HÌNH GIÁ    [Chưa đo tầng 1] │
│ ★ Tam giác đối xứng · D · ghim     │
│   Chuẩn hình 72/100 (≠ xác suất)   │
│   [Xem thẻ] [Vẽ]  [Diễn giải AI*]  │
├────────────────────────────────────┤
│ 4. MỨC GIÁ & SETUP                 │
│ Plan: Vào 24.5 · SL 22.8 · MT 27.9 │
│ OB↓ 26.2–26.8 (+1,4 ATR) [OBP✗][Vẽ]│
│ *(Chỉ hiện Elite nếu mã ở DM/chờ)  │
├────────────────────────────────────┤
│ Mô tả, chưa kiểm định · không phải │
│ tín hiệu hay khuyến nghị.          │
└────────────────────────────────────┘
```
*(Ghi chú: `*Diễn giải AI` chỉ hiện khi `snV3` bật, đã đăng nhập, có `top` và gọi `/explain`.)*

### Luật tầng 1 tối ưu
- Đầu vào: **chỉ nến D đã đóng gần nhất** (`bars` loại `partialToday`), **3 nhóm đã đo** (`Cấu trúc`: `D.stage`; `Giai đoạn`: `wyckoffProScreen(bars).D`; `Giá–KL`: `close > EMA50` & `KL20/KL60 ≥ 1`).
- Đầu ra: đếm thẳng `{ up, down, neutral, coverage: n/3 }`, liệt kê cặp lệch nếu `up > 0 && down > 0`, kèm tuổi trạng thái từng nhóm. **Không** gán nhãn `"Thuận tăng / Thuận giảm"`, **không** điểm tổng, **không** đưa nhóm Mô hình vào đếm cho tới khi đo bổ sung ≤ 2021.

### Cắt bỏ khỏi PR 1–2 để gọn & an toàn
- Bỏ `FEATURE_TA_BRIEF_AUTOLOAD` khỏi PR 1 (đẩy sang PR 3).
- Bỏ `Price Action` engine khỏi PR 1–2 (giữ nút `"Mở Price Action"` trong khối 4).
- Bỏ lặp `Elite HL` 3 nhóm (đã có ở `EliteHlStrip`).
- Bỏ `Spark` 96×26 khỏi khối sticky (cần thì chuyển vào bản mở rộng).
- Bỏ tách rời 2 khối `tb-conflicts` / `tb-missing` và tách rời `tb-sec-momentum`.
- Bỏ nhóm Mô hình khỏi phép đếm tầng 1.
- Bỏ tính năng nạp lười `/structure3`, `/volume`, `/research` (chờ PR 3).

---

## 5. Bảng tổng hợp phát hiện

| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| Nhãn "Thuận tăng" dễ bị hiểu nhầm là tín hiệu vào lệnh dù trung vị T+20 âm (−1,56%), KTC chứa 0 cả 4 năm | Cao | `global-quanta/docs/ta-brief-t235/README.md:35-46`; `global-quanta/docs/ta-brief-t235/bt/ket-qua.md:31-36,68-74` | Bỏ từ "Thuận tăng/Thuận giảm"; dùng câu đếm hướng trung tính (`2/3 nhóm lên · 0 xuống · 1 trung tính`) kèm ghi chú chưa có lợi thế T+20 đã kiểm định |
| Nhóm Mô hình chưa đo nhưng vẫn đưa vào tầng 1 làm mất khớp với kết quả đo | Cao | `global-quanta/docs/ta-brief-t235/README.md:52-61`; `global-quanta/docs/ta-brief-t235/bt/ket-qua.md:12` | Tách nhóm Mô hình khỏi đếm tầng 1 ở PR 1–2 (tầng 1 `n/3`), hiển thị khối riêng gắn nhãn `"Chưa đo tầng 1"` |
| `wyScreen` trả `null` khi chart khác khung D làm rơi nhóm Giai đoạn và đổi nhãn khi đổi khung | Cao | `global-quanta/src/components/MainTabs/TaVnIndex/TVChartPanel.tsx:1027-1030` | Tính `wyckoffProScreen(bars)` trực tiếp trên prop `bars` (chuỗi D) trong memo riêng và ghi rõ nhãn khung tính `D` |
| `lifeTier` và `consensus.js` lệch định nghĩa trạng thái (`TARGET`, `BROKEN\|BUST\|STOPPED`); `consensus` trộn D/W/`stale`/`mixed` | Cao | `global-quanta/src/lib/ta-command-center/patternNotes/shapeScore.ts:27-32`; `global-quanta/backend/src/market/strategies/pring/consensus.js:14,39-61` | Chốt xử lý `mixed`, `stale` và `TARGET` trong đặc tả; viết fixture test đối chiếu đủ từ khoá `TARGET/FAIL/INVALID/EXPIRED/BROKEN/BUST/STOPPED` |
| `briefCloses` lấy từ `currentBars` (khung chart) lệch với nhãn tầng 1 (khung D) | Cao | `global-quanta/src/components/MainTabs/TaVnIndex/TVChartPanel.tsx:1684` | Đổi sang `bars.slice(-20)` hoặc bỏ `Spark` khỏi khối sticky |
| Bố cục 9 khối + sticky header kèm `Spark` quá chật cho khung 320px, drawer laptop (<1700px) và mobile bottom sheet | Cao | `global-quanta/docs/ta-brief-t235/01_DAC_TA.md:80-96`; `global-quanta/src/components/MainTabs/TaVnIndex/TVChartPanel.tsx:212,1674,2513-2544`; `global-quanta/src/components/MainTabs/TaVnIndex/workspace/workspace.css:36,46,89` | Thu gọn còn 4 khối nội dung + 1 dòng cảnh báo gộp + footer; tắt `sticky` trên mobile; rút `Spark` khỏi header |
| `analyze3` cục bộ 750 nến có thể lệch Gateway 1.300 nến ở ranh giới stage D; khung M thiếu cả `EMA50` nên `align` cụt chân | Trung bình | `global-quanta/src/hooks/useTaSeries.ts:46`; `global-quanta/src/lib/quant-core/mtf3/series.ts:11-20`; `global-quanta/src/lib/quant-core/mtf3/ribbon.ts:53,144`; `global-quanta/src/lib/quant-core/mtf3/structure.ts:144-203`; `global-quanta/docs/ta-brief-t235/01_DAC_TA.md:40` | Ghi rõ `local · 750 nến`, M `"thiếu lịch sử"`, hiện diff nếu `gateway ≠ local` ở PR 3; dòng cấu hình 1.300 nến phía Gateway chưa chắc vị trí chính xác |
| Nhóm Giá–KL đổi nhãn 20,5%/5 phiên (`Mâu thuẫn` giữ trung vị 5 phiên) do ngưỡng cứng không vùng đệm | Trung bình | `global-quanta/docs/ta-brief-t235/bt/ket-qua.md:39-40`; `global-quanta/docs/ta-brief-t235/bt/measure.mjs:100` | Tính tầng 1 theo nến D đã đóng; hiện tuổi trạng thái (`giữ N phiên`, `mới đổi` khi `N=1`) thay vì tự chỉnh tham số |
| Khoá memo `ticker\|ngày cuối\|số nến` đứng yên cả phiên khi nến live cập nhật mỗi 60s | Trung bình | `global-quanta/docs/ta-brief-t235/01_DAC_TA.md:39`; `global-quanta/src/components/MainTabs/TaVnIndex/TaCommandCenterTab.tsx:8-9,40-53` | Chốt rõ tầng 1 chỉ dùng nến D đã đóng (loại `partialToday`), hiện chip `"Đang trong phiên"` nếu có `liveBar`; hiệu năng `analyze3` thật trên trình duyệt chưa chắc |
| Chạy thêm engine `Price Action` khi lớp PA tắt tốn CPU mỗi 60s cho 2 rule đã không đạt | Trung bình | `global-quanta/src/hooks/usePriceAction.ts:72-79`; `global-quanta/src/components/MainTabs/TaVnIndex/TVChartPanel.tsx:1208` | Bỏ `Price Action` khỏi PR 1–2, chỉ giữ nút mở dock `"Mở Price Action"` |
| Chưa cảnh báo `priceBasis === "NOMINAL_UNADJUSTED"` hoặc `eventsSkipped > 0` | Trung bình | `global-quanta/docs/ta-brief-t235/01_DAC_TA.md:62-71`; `global-quanta/src/components/MainTabs/TaVnIndex/TVChartPanel.tsx:177` | Thêm kiểm tra `priceBasis` / `eventsSkipped` vào dải nguồn/cảnh báo bản tin |
| Lặp `Elite HL` đã có ở thanh tab con; lệch thứ tự mô hình với tab `Smart Note` khi `snV3` tắt | Trung bình | `global-quanta/src/components/MainTabs/TaVnIndex/TaVnIndexTab.tsx:206-210`; `global-quanta/src/components/MainTabs/TaVnIndex/smartnote/PatternNotesBlock.tsx:221-225` | Bỏ danh sách nhóm Elite HL (tối đa 1 chip nếu mã hiện tại đang giữ/chờ); ghi chú rõ khi `snV3` tắt hoặc dùng chung nguồn sắp xếp |
| Regex cấm `/mua\|bán\|.../i` quá rộng, chặn nhầm `"quá bán"` / `"quá mua"` / `"cơ bản"` | Trung bình | `global-quanta/docs/ta-brief-t235/01_DAC_TA.md:75`; `global-quanta/src/components/MainTabs/TaVnIndex/SmartNotePanel.tsx:69`; `global-quanta/backend/src/market/strategies/patternExplain.js:18` | Dùng regex theo cụm từ cụ thể tương tự `BANNED_RE` ở `patternExplain.js:18` và thêm test tránh dương tính giả |
| Đăng ký sẵn `taBriefAutoload` ở PR 1 làm phình phạm vi `featureFlags.test.js` | Trung bình | `global-quanta/docs/ta-brief-t235/README.md:67`; `global-quanta/backend/test/featureFlags.test.js:17,18,27` | PR 1–2 chỉ đăng ký `FEATURE_TA_BRIEF`; để `FEATURE_TA_BRIEF_AUTOLOAD` sang PR 3 |
| Tên trường `volume`/`research` bị ghi "chưa kiểm" dù đã định nghĩa rõ trong hook | Thấp | `global-quanta/docs/ta-brief-t235/01_DAC_TA.md:71`; `global-quanta/src/hooks/useVolumeAnalysis.ts:11,13,16,19,23,31`; `global-quanta/src/hooks/useResearch.ts:104` | Cập nhật đặc tả PR 3 dùng thẳng `asOf`, `coverage.lastClosedSession`, `trend.cmf20`, `foreign.net5Val`, `today.rvol20`/`rvolTimeAdjusted` |
| Lặp `KL/TB20` và `ATR%` với dải `SessionKpiStrip` | Thấp | `global-quanta/src/components/MainTabs/TaVnIndex/workspace/SessionKpiStrip.tsx:26-44` | Gọn thành 1 hàng chỉ số trong khối `Giá–KL & Động lượng`, không lặp nhãn phụ |
| Nợ sẵn có: hook sau `return` sớm `:1669` trong `TVChartPanel.tsx` | Ghi chú | `global-quanta/src/components/MainTabs/TaVnIndex/TVChartPanel.tsx:1669,1676,1688` | Đặt `taBrief` trước `:1669`; không thêm hook mới trong `inspector()` hay sau `:1669` |
| Chưa tách `noteClusterKey` sang `lib/` | Ghi chú | `global-quanta/src/components/MainTabs/TaVnIndex/smartnote/PatternNotesBlock.tsx:44` | Chuyển hàm 1 dòng vào `lib/ta-command-center/patternNotes/` và re-export lại để tránh vòng import |
