<!-- T-235 · Antigravity CLI agy effort high · 2026-12-25 05:26 UTC · 172s · 1 lượt · 307349 token · cố vấn chỉ đọc; Claude kiểm lại trước khi áp dụng -->

# T-235 — Rà soát & đề xuất tái cấu trúc bảng **Tổng quan** thành **Bản tin tổng hợp**

> **Lưu ý bối cảnh ảnh đính kèm (`dinh-kem-1-59.png`):** Màn hình `VNINDEX` khung D (25/12/2026) cho thấy bảng **Tổng quan** hiện tại bị chiếm gần hết chiều cao bởi `SessionBrief` + `Order Block gần giá` + 3 thẻ thưa (`Cấu trúc MTF: Chưa bật`, `Elliott Pro: chưa rõ cấu trúc`, `Wyckoff: Chưa xác định · Tin cậy 17%`). Ba thẻ `SMC`, `VSA`, `Động lượng` bị đẩy xuống dưới màn hình; trong khi biểu đồ đang vẽ **Tam giác đối xứng · Pullback về điểm phá vỡ** (Pattern Scanner v2) nhưng **Tổng quan** không hề nhắc tới mô hình giá, dòng tiền hay setup.

---

## 1. Rà soát nguồn dữ liệu & tín hiệu hiện có

### 1.1. Bảng nguồn theo từng mục của Bản tin tổng hợp

| Mục bản tin | Nguồn dữ liệu / engine | Nơi tính | Tệp:dòng / hook / route | Chi phí tải khi mở mã (mặc định lớp tắt) | Trạng thái kiểm định / ghi chú |
|---|---|---|---|---|---|
| **Cấu trúc đa khung & xu hướng** | **MTF v3** (EMA21/50/100/MA200, Dow, Stage S1–S4, `decision`, `bases`, `levels`) | Gateway (`analyze3`) hoặc Frontend (`buildStructure3` dùng khi phát lại) | `global-quanta/src/hooks/useStructure3.ts:62-66` · `GET /api/market/structure3/:symbol` (`backend/src/routes/market.js:823-830`) · `TVChartPanel.tsx:409-421` (`useStructure3(structureOn ? ticker : null)`) | **Chưa tải** khi lớp `structure` tắt; khi bật: 1 GET (cache 60s trong phiên / 10p ngoài phiên) | MTF-v3 (H1–H6) trong `Mtf3Panel.tsx:100-107,237-259`; M1 sổ tiến đang tích luỹ (`Mtf3Panel.tsx:78-98`). **Chưa đạt** -> chỉ mô tả |
| | **AI Chart Vision v2** (điểm hợp lưu D/W/M −100..+100, trend/momentum/structure/volume) | Gateway (`chartVision`) | `backend/src/routes/market.js:353-373` · `GET /api/chart-vision/:symbol` · `AIChartVisionPanel.tsx:1-90` | **Không tải** ở tab Phân tích kỹ thuật (chỉ tải khi mở tab con Bộ Lọc → AI Chart Vision) | EXPERIMENTAL, nặng thêm 1 lượt gọi nếu tự động fetch ở Tổng quan |
| | **Price Action trend** (`pa-book-2`, HH/HL/LH/LL khung D/W) | Frontend | `PriceActionPanel.tsx:113-135` (`usePriceAction`) · `TVChartPanel.tsx:1207-1208` | **0 request** (nến chart đã có; cần `/securities` để biết sàn/bước giá — cần kiểm cache) | `PA-VOL-r1`, `PA-SMC-r1` **KHÔNG ĐẠT** (`PriceActionPanel.tsx:3,241-243`) |
| **Giai đoạn / chu kỳ** | **Wyckoff Cycle v2** (`phase`, `wyckoffPhase`, `status`, `events`, `checks`, `tests`, `tranches`) | Frontend (Web Worker `AnalysisController`) | `TVChartPanel.tsx:489,527` · `MethodPanels.tsx:249-360` · `WyckoffPanelV2.tsx:52-182` | **0 request** (luôn sẵn sau khi Worker chạy) | Kiểm định 10/2024–10/2026: chưa có lợi thế dự báo nhất quán (`answers.ts:19`) |
| | **Wyckoff Pro** (`wyckoffProScreen`: SC/BC→AR→ST ngày & tuần, `dw`) | Frontend (useMemo) | `TVChartPanel.tsx:1027-1030` · `WyckoffProScreen.tsx:1-60` · `WyckoffPanelV2.tsx:55` | **0 request** (tính thẳng trên `bars` khung D, `bars.length >= 60`) | **WY-r1 & WY-r2 đều KHÔNG ĐẠT** (`answers.ts:20-21`) |
| | **Cổng 0 v0.4** (P1–P6, giai đoạn `mtf3`, vùng điều chỉnh, sự kiện Granville, cờ) | Gateway (job 15:50) | `useCong0.ts:29-43` · `GET /api/market/cong0-summary` & `/cong0/:symbol` · `Cong0Panel.tsx:64-114` | **Không tải** ở tab Phân tích kỹ thuật; `cong0-summary` tải 1 lần cho toàn universe nếu gọi (cache 10p), nhẹ | **MÔ TẢ** (chưa qua Cổng 1) |
| | **Cycle3D v1.3** (đồng thuận 5 trường phái khung W) | Gateway (job gộp khi `FEATURE_CYCLE3D=1`) | `useCycle3d.ts:23-39` · `GET /api/market/cycle3d-summary` & `/cycle3d/:symbol` · `Cycle3DPanel.tsx:1-115` | Chỉ có khi cờ bật; route chi tiết `/cycle3d/:symbol` **nặng** (tốn vài giây tính 104 tuần, `Cycle3DPanel.tsx:65`) | **MÔ TẢ**, ẩn cửa sổ thời gian khi `C3D/H-ENS-3` chưa đạt |
| | **Elliott (3 engine song song!)**: GET (`elliottMtf`), v3 (`buildWaveTree` + `v3Scenarios`), v4 (`useElliottV4` lịch sử dài), v5 (`ElliottMapPanel`) | Frontend (`elliottMtf` / `buildWaveTree` / `buildElliottMap`) + Gateway lịch sử dài (`/elliott/history`) | `TVChartPanel.tsx:392,989-1011` · `useElliottV4.ts:21-25` · `ElliottProPanelV2.tsx:96-248` · `ElliottMapPanel.tsx:161-190` | v3/GET: **0 request** (tính trên `bars`). v4/v5: **1 GET** `/api/market/elliott/history` (chỉ tải khi bật lớp hoặc mở dock Elliott) | `EW-r1` **KHÔNG ĐẠT** (`ElliottProPanelV2.tsx:194`); v5 SC-r1/PJ-r1 chưa chạy; v3 lợi thế nhỏ chưa trừ phí |
| **Mô hình giá "đúng nhất"** | **Pattern Notes** (gom 6 nguồn: `patterns`, `camslim`, `ihs`, `base-breakout`, `sepa`, `convergence`) | Gateway (đọc KV + `patternDetail` CPU pool) | `usePatternNotes.ts:41-46` · `GET /api/market/pattern-notes/:symbol` (`backend/src/routes/market.js:385-391`) · `backend/src/market/strategies/patternNotes.js:322-358` | **ĐÃ TẢI** trong `TVChartPanel` (kiểm `notePins`/`notesDaily` — cần kiểm chính xác dòng gọi `usePatternNotes(ticker)` quanh dòng ~1115; dedupe 2p, cache Gateway 10p/5p) | Pattern Scanner **không có lợi thế sau phí**; IHS-r1 KHÔNG ĐẠT; CAMSLIM/SEPA/Base/Convergence giữ nhãn `evidence` riêng |
| | **Độ chuẩn hình (`shapeScore`) & gom cụm (`clusterBy`)** | Frontend | `lib/ta-command-center/patternNotes/shapeScore.ts:36-62` · `patternClusters.ts:40-54` · `PatternNotesBlock.tsx:223-233` | **0 request** (chỉ đọc `NoteModel` đã có) | Sau cờ `FEATURE_SN_V3`. **T-233 R5: không liên quan T+20** — chỉ đo khớp sách & hình học |
| | **Pring Insight** (`geometry`, `bullTrap`/`bearTrap`/`whipsaw`, `consensus` theo nhóm phụ thuộc, `breadth`, `weekly`) | Gateway (`runCpu("pringInsight")`) | `usePringInsight.ts:53-58` · `GET /api/market/pring/insight/:symbol` (`backend/src/routes/market.js:395-431`) · `PringInsightBlock.tsx:297-335` | Chỉ tải khi `FEATURE_PRING_INSIGHT=1` **và** tab Smart Note / block được mount (`ws.inspectorTab === "notes"` — khi ở Tổng quan thì `PringInsightBlock` không mount!). Cache 10p, chạy CPU pool | `MF-r1`/Brier skill ≈ 0 (`PringInsightBlock.tsx:249`); backtest forming 2014–2024 ngang ngẫu nhiên (`PringInsightBlock.tsx:100`) |
| **Dòng tiền** | **Volume Analysis** (RVOL, GTGD TB20, CMF20, OBV, Up/Down20, ngoại 5/20p, POC/VAH/VAL) | Gateway | `useVolumeAnalysis.ts:52-59` · `GET /api/market/scanner/:symbol/volume?detail=summary` (`backend/src/routes/market.js:907-912`) · `FlowCenterV3.tsx:66` | **Không tải** khi dock Dòng tiền đóng (`fcActive = false`, `TVChartPanel.tsx:1697`) | **MÔ TẢ, chưa kiểm định** (`FlowCenterV3.tsx:125`) |
| | **Research symbol (`stealth20`, `flowSeries` FS-v1)** | Gateway | `FlowCenter.tsx:62-64` · `GET /api/market/research/:symbol` (`backend/src/routes/market.js:996-1007`) | **Không tải** khi dock Dòng tiền đóng | **Mô tả** (cần kiểm kết quả MF-r1 trên `flowSeries`) |
| | **Ta Flow / Order Flow** (tick Lee-Ready / BVC, khối ngoại theo ngày) | Gateway (`/ta-flow`) + Frontend Worker (`orderFlow`) | `useTaFlow.ts:19-28` · `GET /api/market/ta-flow` (`backend/src/routes/market.js:1192-1200`) · `TVChartPanel.tsx:480-482` | `/ta-flow`: **Không tải** khi tắt lớp `orderflow`/`foreign`. Worker `orderFlow`: có khi đã nạp nến (cần kiểm đầu vào khi `ta-flow` tắt) | Ước lượng BVC/tick; **không phải** tín hiệu mua/bán |
| | **Flow Pressure / Book Minutes** (`FEATURE_FLOW_PRESSURE`, `FEATURE_BOOK_RECORDER`) | Gateway | `backend/src/routes/market.js:1205-1231` | Chỉ tải khi mở dock Dòng tiền + khối Áp lực | Chưa kiểm định |
| | **Thị trường (`research/overview`)**: Impulse 2.0, độ rộng MA20, `zLd5`, `zFr5`, ngày phân phối | Gateway | `FlowCenter.tsx:65-67` · `GET /api/market/research/overview` | Không tải khi dock Dòng tiền đóng | Mô tả bối cảnh thị trường |
| **Động lượng & biến động** | **RSI(14), MACD(12,26,9), ADX(14)** | Frontend (useMemo) | `TVChartPanel.tsx:457-459` | **0 request** | Chỉ báo kỹ thuật mô tả |
| | **Session KPIs** (Biên độ, KL/TB20, ATR14) | Frontend | `workspace/sessionKpis.ts:24-45` · `SessionKpiStrip.tsx:24-79` | **0 request** (tính từ `displayBars`) | Mô tả nến cuối |
| | **MS-GARCH bands** | Gateway (`/ms-garch/:symbol`) | `backend/src/routes/market.js:809-821` · `TVChartPanel.tsx:860-862` | **Không tải** khi lớp `msgarch` tắt (tốn CPU + có rate limit 429) | Chưa chắc kết quả `MSG-results.md` (chưa đọc tệp đó) |
| **Setup & rủi ro / mức giá** | **SMC & OB gần giá** (`obNote`: OB active/mitigated, dist ATR, BOS/CHoCH/FVG) | Frontend (Worker `AnalysisController`) | `lib/ta-command-center/obNote.ts:19-33` · `SmcObOverlay.tsx:85-115` · `AnalysisController.ts:95-120` | **0 request** | **OBP-r1 KHÔNG ĐẠT** (~50% giữ vùng — `SmcObOverlay.tsx:107`) |
| | **VSA** (8 loại tín hiệu gần nhất) | Frontend (Worker) | `InspectorOverview.tsx:35` · `MethodPanels.tsx:52-74` | **0 request** | Mô tả, chưa kiểm định |
| | **Price Action setups** (mua/bán chờ & vừa kích hoạt, trigger/SL/target/R:R, RVOL) | Frontend (`pa-book-2`) | `PriceActionPanel.tsx:76-100,113-135` | **0 request** ngoài danh sách mã sàn | `PA-VOL-r1`, `PA-SMC-r1` **KHÔNG ĐẠT** |
| | **Thư viện 28 setup** (`FEATURE_TA_SETUP_LIBRARY`) | Frontend (`scanSetupLibrary`) | `SetupLibraryLog.tsx:1-190` | **0 request** (chỉ tính khi mở tab Nhật ký tín hiệu) | 0 chiều Đạt (`SetupLibraryLog.tsx:177`) |
| | **MTF v3 decision & levels** (4 setup, 4 gate, entry/stop/target1/R:R) | Gateway (`/structure3/:symbol`) | `mtf3/DecisionCard.tsx:15-65` | Chỉ tải khi bật lớp `structure` | H1–H5 KHÔNG ĐẠT (`DecisionCard.tsx:24,48-50`) |
| | **Plan từ Pattern Notes** (pivot/stop/target/R:R của Pring, Cốc, IHS, Base, SEPA, Hợp lưu) | Gateway (có sẵn trong `pattern-notes`) | `patternNotes.js:56-290` · `usePatternNotes.ts:19` | **Đã tải** cùng `pattern-notes` | Nhãn `evidence` riêng từng nguồn |
| | **Backtest CHoCH 1 mã** (`chochBacktest`) | Frontend (Worker) | `TVChartPanel.tsx:484,528` · `BacktestPanel.tsx:41-59` | **0 request** | Trong mẫu 1 mã, **KHÔNG phải kiểm định** |
| | **Elite HL strip** (đang giữ / hàng chờ / chờ nền / `pz.state`) | Gateway (`/api/elite/decision`, dùng chung cache SWR) | `EliteHlStrip.tsx:19-40,109-113` | **ĐÃ TẢI** ở thanh tab con cấp 1 (`TaVnIndexTab.tsx:212-215`) | Dùng chung cache `"elite-decision"`, không tốn request mới |
| | **Time Center** (`FEATURE_TIME_CENTER`) | Frontend + lịch sử dài `/elliott/history` | `TimeCenterPanel.tsx:1-100` · `TVChartPanel.tsx:1699,2249-2258` | Chỉ tải khi mở dock Thời gian | Mô tả |

### 1.2. Trùng lặp & mâu thuẫn giữa các engine

**Trùng lặp:**
1. **Hai khối "Động lượng / Tóm tắt" trên cùng một tab Tổng quan:** `SessionBrief.tsx` (in thẳng câu từ `dataSummary()` của `SmartNotePanel.tsx:64-78`: Wyckoff + RSI/MACD/ADX + OB + VSA) nằm ngay trên các thẻ `Wyckoff`, `SMC`, `VSA`, `Động lượng` (`InspectorOverview.tsx:30-45`). Đúng như ảnh chụp: người dùng đọc RSI 22,6 / MACD −7,52 / ADX 45,1 ở đầu rồi lại thấy đúng số đó lặp lại ở dưới.
2. **Order Block xuất hiện 3 nơi:** câu 3 của `dataSummary()` (`SmartNotePanel.tsx:76`, dùng `smc.obs[last]` — OB *chưa test* cuối cùng), khối `SmcObNote` (`SmcObOverlay.tsx:85-115`, dùng `nearestActiveOb(smc.obMap)` — OB *còn hiệu lực gần giá nhất*), và thẻ `SMC` (`InspectorOverview.tsx:34`, chỉ đếm tổng). **Nguy hiểm hơn:** câu 3 `dataSummary()` có thể nêu **một OB khác** với `SmcObNote` ngay bên dưới!
3. **Wyckoff nhân bản 3 phiên bản:** `wyckoffDetector` v2 (Worker), `wyckoffAlt` v3 (so sánh trong `WyckoffPanelV2.tsx:171`), và `wyckoffProScreen` (dòng `wyScreen`, `TVChartPanel.tsx:1027`).
4. **Elliott nhân bản 4 phiên bản:** GET (`elliottMtf`), v3 (`waveTree`), v4 (`ew-v4.2`), v5 (`ElliottMapPanel`). Trên ảnh, thẻ `Elliott Pro` lấy từ `elliottProText` (v3!) và hiện `"chưa rõ cấu trúc"` ngay cả khi người dùng đang xem v4/v5.
5. **Bối cảnh cấu trúc & hỗ trợ/kháng cự chồng 4 nơi:** `mtf3`, `PriceActionPanel` (`zones`), `patternNotes` (`levels`), `SMC` (`obs`/`fvgs`).

**Mâu thuẫn thường xuyên giữa các engine:**
1. **Cách diễn đạt Wyckoff mâu thuẫn chính nó trên cùng màn hình (`dinh-kem-1-59.png`):** `SessionBrief` ghi *"Wyckoff: chưa xác định pha hiện tại — cấu trúc gần nhất đã hết hiệu lực"*, còn thẻ `WYCKOFF` ngay bên dưới ghi *"Chưa xác định — Tin cậy 17%"* (`InspectorOverview.tsx:33`). Trong khi đó `MethodPanels.tsx:344` đã **cố ý bỏ "Tin cậy %"** vì gây hiểu nhầm thành xác suất.
2. **MTF v3 vs Wyckoff vs Pring / Pattern Notes:** MTF có thể báo `S4 (Giảm)` / `DOWN` trong khi `Wyckoff v2` hoặc `Wyckoff Pro` báo `Tích luỹ / Spring` (đang bắt đáy trong range) hoặc `pattern-notes` báo mô hình đảo chiều tăng `IHS` / `Cốc tay cầm`.
3. **Khung ngày vs khung tuần:** `wyScreen.dw === "opposite"` (`WyckoffProScreen.tsx:9`), `PriceActionPanel` D vs W (`PriceActionPanel.tsx:136`), `mtf3` D vs W vs M (`Mtf3Panel.tsx:114-120`), và `pattern-notes` có cả mô hình `D` lẫn `W`.
4. **Các bộ lọc mô hình không độc lập:** `CAMSLIM` trùng họ `cup` với Pring; `IHS` trùng họ `hs` với Pring; `SEPA` và `Base Breakout` trùng họ `trend-base` (`backend/src/market/strategies/pring/consensus.js:2-7,17-29`). Nếu đếm thô số thẻ sẽ thổi phồng đồng thuận.
5. **Độ mới dữ liệu lệch nhau:** nến trực tiếp trên chart (`displayBars`) có thể là ngày hôm nay trong khi `pattern-notes`, `cong0-summary`, `structure3` là phiên đã chốt hôm trước (`stale`).

---

## 2. Đánh giá bảng **Tổng quan** hiện tại (`InspectorOverview.tsx`)

| Thành phần hiện tại | Tệp:dòng | Quyết định | Lý do |
|---|---|---|---|
| **SessionBrief ("Tóm tắt phiên · mô tả")** | `SessionBrief.tsx:35-73` · `InspectorOverview.tsx:43` | **Gộp / Tái cấu trúc** | Đoạn văn 2–3 câu quá dài và cố định vào 1 khuôn (Wyckoff + RSI/MACD/ADX + OB/VSA), bỏ sót hoàn toàn cấu trúc MTF, mô hình giá, dòng tiền, setup. **Giữ** tinh thần kính gọn + sparkline 20 nến nếu thu nhỏ thành strip 1 dòng ở Tầng 1. |
| **Nút "Tóm tắt bằng AI" (`DataSummaryAi`)** | `DataSummaryAi.tsx:11-46` · `InspectorOverview.tsx:44` | **Gỡ khỏi vị trí chiếm chỗ đầu bảng / Chuyển xuống cuối + nâng cấp kiểm số** | Nút kim loại quá lớn nằm ngay màn hình đầu đẩy toàn bộ thông tin xuống dưới. Hơn nữa route `/pattern-notes/:symbol/narrate` (`backend/src/routes/market.js:450-481`) **CHƯA kiểm `auditNumbers` và `BANNED_RE`** như `/explain` (`patternExplain.js:88-100`)! Chỉ nên là nút nhỏ tuỳ chọn cuối bản tin, dùng chung khung `vetSentences` / `auditNumbers`. |
| **Khối "Order Block gần giá" (`SmcObNote`)** | `SmcObOverlay.tsx:85-115` · `InspectorOverview.tsx:45` | **Gộp thành 1 dòng trong mục Mức giá / Rủi ro** | Chiếm quá nhiều diện tích dọc (~1/3 màn hình) cho một vùng tham chiếu mà **OBP-r1 đã KHÔNG ĐẠT** (~50%). Chỉ giữ 1 dòng ngắn: `OB gần nhất: giảm 1.656–1.673 (+3,5 ATR)` + nút nhỏ bật lớp; đưa giải thích chi tiết vào tooltip/accordion. |
| **Thẻ `Cấu trúc MTF`** | `InspectorOverview.tsx:31` | **Nâng cấp (thay thế "Chưa bật")** | Đây là mục **trọng tâm nhất** của bản tin nhưng lại luôn hiện `"Chưa bật — Bấm để bật lớp + bảng"` vì `useStructure3` bị chặn bởi `layerState.structure`. Đổi thành hiển thị thực tế trạng thái đa khung (kể cả khi lớp chart tắt) — ít nhất fallback từ `pa-book-2`/EMA trên nến sẵn có nếu chưa fetch `structure3`. |
| **Thẻ `Elliott Pro`** | `InspectorOverview.tsx:32` | **Gộp vào mục Giai đoạn / Chu kỳ (thu gọn)** | Bản thân `Elliott Pro` rất hay trả `"chưa rõ cấu trúc"` và `EW-r1 KHÔNG ĐẠT`. Không đáng chiếm 1 thẻ riêng cấp 1 trên đầu; gộp thành 1 dòng phụ trong mục Giai đoạn (và cần thống nhất đọc v3 hay v4 theo `ELLIOTT_VIEW_KEY`, hiện đang hardcode v3). |
| **Thẻ `Wyckoff` (`Tin cậy 17%`)** | `InspectorOverview.tsx:33` | **Gỡ chữ "Tin cậy %" · Gộp vào mục Giai đoạn** | **Vi phạm quy ước dự án**: `MethodPanels.tsx:344` đã bỏ `%` vì gây hiểu nhầm thành xác suất thắng. Thay bằng nhãn trạng thái (`Đang hoạt động` / `Lịch sử` / `Chưa đủ bằng chứng`) + `Phase` + đối chiếu 1 dòng với `Wyckoff Pro`. |
| **Thẻ `SMC` (`4 OB · 12 FVG · 8 BOS`)** | `InspectorOverview.tsx:34` | **Gỡ đếm tổng toàn chuỗi** | Đếm tổng trên toàn bộ 750 nến (vd `"24 OB thủng"`, `"12 FVG"`) không giúp đọc trạng thái hiện tại. Chuyển thành 1 dòng sự kiện gần nhất (`BOS/CHoCH` gần nhất + `OB` gần giá nhất). |
| **Thẻ `VSA`** | `InspectorOverview.tsx:35` | **Gộp vào mục Dòng tiền / Khối lượng (dòng phụ)** | Tín hiệu VSA đơn lẻ dễ nhiễu và hay cũ (vd cách 10 phiên). Hiển thị kèm tuổi phiên (`n phiên trước`) cạnh KL/TB20 hoặc RVOL; nếu quá cũ thì ghi `"Không có tín hiệu gần đây"`. |
| **Thẻ `Động lượng` (RSI/MACD/ADX)** | `InspectorOverview.tsx:36` | **Gộp (thu gọn thành 1 dải 3 số)** | Thông tin hữu ích nhưng **đang trùng lặp hoàn toàn** với câu 2 của `SessionBrief`. Giữ duy nhất 1 chỗ dạng dải chip gọn (`RSI 22,6 · MACD −7,5 · ADX 45,1`). |
| **Thiếu hẳn hiện nay** | — | **Bổ sung mới** | **(1) Mô hình giá** (từ `pattern-notes`), **(2) Dòng tiền**, **(3) Setup & mức giá (vào/vô hiệu/mục tiêu)**, **(4) Mâu thuẫn giữa các engine**, **(5) Vị thế trong Elite HL** (nếu mã đang giữ/chờ), **(6) Độ mới dữ liệu từng nguồn**. |

---

## 3. Ba giải pháp kiến trúc **ĐỘC LẬP**

Cả 3 giải pháp đều tuân thủ:
- Sau cờ `FEATURE_*` (mặc định tắt → giống hệt `main`).
- Không đổi công thức engine có sẵn.
- Luôn gắn nhãn **"Mô tả, chưa kiểm định"** — cấm từ ngữ xác suất thắng / khuyến nghị mua bán.
- **Ưu tiên tận dụng dữ liệu đã có** (`bars`, Worker `AnalysisController`, `pattern-notes`, `elite-decision`), không gây tải nặng lên Railway Hobby.

---

### Giải pháp A — **Frontend-Only Zero-Extra-Cost Composer ("Bản tin tại chỗ")**

**Triết lý:** 0 route backend mới, 0 MB thêm RAM trên Gateway. Ghép toàn bộ dữ liệu **đang có trên trình duyệt** bằng một bộ tổng hợp hàm thuần (pure reducer).

- **Kiến trúc:**
  - Nơi tính: **100% Frontend** (`src/lib/ta-command-center/brief/composeBrief.ts` — hàm thuần, có unit test).
  - Dữ liệu vào:
    1. `currentBars` / `displayBars` (EMA21/50/100/MA200 + `sessionKpis` + `rsi/macd/adx` — 0 request).
    2. `smc`, `vsa`, `wyckoffResult` từ Worker `AnalysisController` (0 request).
    3. `wyScreen` (Wyckoff Pro, đã tính ở `TVChartPanel.tsx:1027` — 0 request).
    4. `buildStructure3(bars, { elliott: false })` **chạy cục bộ** trên khung D/W/M? *Lưu ý hiệu năng*: chỉ chạy phần `ribbon` + `structure` (nhẹ, không Elliott) khi lớp `structure` tắt; nếu lớp `structure` đã bật thì đọc thẳng `structure.data` (không tính hai lần).
    5. `notesDoc` (`usePatternNotes(ticker)` — **đã có sẵn** trong `TVChartPanel.tsx`, 0 request thêm).
    6. `pa-book-2` (`usePriceAction` — 0 request mạng ngoài danh sách sàn đang dùng chung).
    7. `useEliteDecision` (cache SWR sẵn từ `EliteHlStrip.tsx:110` — 0 request thêm).
    8. `structure.data`, `flow.data`, `pringInsight` — chỉ đọc nếu đã có trong cache SWR hoặc user bấm "Nạp thêm".
  - Dạng dữ liệu bản tin:
    ```ts
    interface TaBriefV1 {
      ticker: string; tf: string; asOf: string; staleSources: string[];
      headline: { label: string; conflict: boolean; tags: string[] }; // Tầng 1
      sections: BriefSection[]; // structure | stage | pattern | flow | setup | levels | momentum
      conflicts: { a: string; b: string; detail: string }[];
      evidenceNote: string; // luôn "Mô tả, chưa kiểm định"
    }
    ```
- **Bố cục 3 tầng:**
  - **Tầng 1 (Sticky ~64px, luôn thấy không cần cuộn):** 1 dòng kết luận mô tả *khách quan* (vd: `"Đa khung: Giảm (N/T) · Giai đoạn: chưa rõ · Mô hình: Tam giác đối xứng (chờ) · 2 điểm mâu thuẫn"`) + sparkline nhỏ 20 nến + badge `"Mô tả, chưa kiểm định"` + chip cảnh báo nếu dữ liệu nguồn lệch ngày.
  - **Tầng 2 (6 khối thẻ gọn, mỗi khối 1–2 dòng, có nút mở rộng tại chỗ):**
    1. **Cấu trúc & Xu hướng:** MTF (D/W/M xếp lớp EMA + Dow/Stage) + `pa-book-2` HH/HL.
    2. **Giai đoạn / Chu kỳ:** Wyckoff v2 (bỏ `%`, ghi rõ `active/historical/insufficient`) + Wyckoff Pro (D↔W) + 1 dòng Elliott (đọc đúng chế độ v3/v4).
    3. **Mô hình giá "đúng nhất":** 1 mô hình đầu bảng từ `pattern-notes` (sử dụng `rankByShape` + `clusterBy` có sẵn của `FEATURE_SN_V3` nếu bật) + mức phá vỡ/vô hiệu + chip `"Mô tả · chuẩn hình NN/100"`.
    4. **Dòng tiền / Khối lượng:** Phần cục bộ miễn phí (`KL/TB20`, `VSA` gần nhất kèm số phiên trước, `OBV/CMF` nếu có) + nút `"Nạp dòng tiền Gateway"` (tải lười `/scanner/:symbol/volume?detail=summary` chỉ khi bấm).
    5. **Setup & Mức giá / Rủi ro:** gộp `pa-book-2` setup (chờ/kích hoạt) + `OB gần giá` (1 dòng ATR, ghi rõ `OBP-r1 KHÔNG ĐẠT`) + `plan` của mô hình đầu bảng + hỗ trợ/kháng cự `mtf3`.
    6. **Động lượng & Vị thế:** 1 hàng chip `RSI · MACD · ADX · ATR%` + chip Elite HL nếu mã đang nằm trong Danh mục / Hàng chờ / Chờ nền.
  - **Tầng 3 (Liên kết mở sâu):** mỗi khối có nút 1 chạm: `"Mở MTF"`, `"Mở Wyckoff"`, `"Mở Dòng tiền"`, `"Mở Price Action"`, `"Xem Smart Note"` (cuộn đúng thẻ `modelId` bằng `cardFocus` sẵn có ở `TVChartPanel.tsx:1915`), `"Vẽ lên chart"` (gọi `onDrawNote` / `onDrawOb` sẵn có).
- **Chọn "mô hình đúng nhất" & xử lý mâu thuẫn:**
  - **Chọn mô hình:** tái dùng luật phân tầng vòng đời xác định (không gọi là xác suất): `còn hiệu lực (FORMING/BREAKOUT/CONFIRMED/PULLBACK)` trước → cùng khung chart đang xem trước → dùng `rankByShape` (tiêu chí sách + thứ tự mức giá + độ mới dữ liệu) → gom cụm `clusterBy` để không bị 3 tam giác chồng nhau. Kèm nhãn `"Mô tả, chuẩn hình ≠ xác suất thắng"`.
  - **Xử lý mâu thuẫn:** **không cộng điểm, không bình chọn thành % mua/bán**. Chia thành **4 nhóm độc lập** (cấu trúc D/W, chu kỳ Wyckoff, nhóm mô hình theo `dependencyGroup` của `consensus.js:17-29`, dòng tiền) và liệt kê thẳng cặp mâu thuẫn dạng bảng: `Cấu trúc: Giảm (MTF) ↔ Mô hình: Tăng (IHS)`.
- **Vai trò AI & chống bịa số:**
  - **Mặc định không có AI** ở đầu bảng. Ở cuối bản tin có 1 nút nhỏ `"Diễn giải bằng AI"` → tái dùng cơ chế **server dựng dữ kiện + `vetSentences` / `auditNumbers` + `BANNED_RE`** như `patternExplain.js:88-100` (KHÔNG dùng `/narrate` hiện tại vì thiếu kiểm số).
- **Chi phí:**
  - **0 request mạng mới** khi mở mã (trừ khi user bấm `"Nạp dòng tiền"` hoặc `"Diễn giải AI"`).
  - **Gateway RAM/CPU:** +0 MB, +0% CPU.
  - **Frontend CPU:** ~5–20 ms (cần đo thực tế nếu gọi `buildStructure3` cục bộ — nên dùng `useMemo` + chỉ tính phần `ribbon`/`structure`, không chạy Elliott).
  - **Độ trễ:** tức thì với dữ liệu Worker & `bars`; phần mô hình cập nhật ngay khi `pattern-notes` về.
- **Rủi ro, cờ, test:**
  - *Cờ:* `FEATURE_TA_BRIEF` (chỉ frontend đọc qua `useMarketFeatures` + `featureFlags.js`). Tắt cờ → render `InspectorOverview` cũ y hệt `main`.
  - *Rủi ro:* (1) `buildStructure3` cục bộ có thể lệch nhẹ so với Gateway nếu lịch sử dài khác nhau (ghi chú rõ số nến `bars.length`); (2) khi người dùng không bấm `"Nạp dòng tiền"`, mục Dòng tiền chỉ có KL/TB20 + VSA (chưa có khối ngoại/CMF/stealth).
  - *Test:* Vitest unit test cho `composeBrief.ts` (mẫu mâu thuẫn, thiếu nguồn, `stale`, không có chữ `"Tin cậy %"` / `"xác suất"` / `"mua/bán"`), component test cho `InspectorBrief.tsx` khi cờ bật/tắt.
- **Backtest / đo mô tả trên dữ liệu ≤ 2021:**
  - **Đo được offline** (đủ chuỗi OHLCV ≤ 2021): toàn bộ engine chạy thuần JS trên nến ngày gồm: xếp lớp EMA + Dow/Stage (`buildStructure3` không Elliott), `Wyckoff v2` & `Wyckoff Pro`, `pa-book-2`, `RSI/MACD/ADX`, `OB/VSA`, và bộ lọc `pattern` (từ `patternScan`) → kiểm tra mô tả xem: (a) tần suất xuất hiện mâu thuẫn giữa các nhóm, (b) phân phối lợi suất T+20 vượt trội so với nền theo từng tổ hợp trạng thái (vd `Thuận chiều đa khung` vs `Mâu thuẫn` vs `Chưa rõ`), (c) độ ổn định của nhãn kết luận theo từng phiên (tỷ lệ đổi nhãn / flip rate).
  - **Không đo được trên ≤ 2021:** `stealth20` / `flowSeries` / `book-minutes` / `tick` (chỉ có dữ liệu gần đây); `pattern-notes` phần `convergence` nếu thiếu bản chụp KV lịch sử; `Elite HL` lịch sử live.

---

### Giải pháp B — **Gateway Precomputed Snapshot ("Bản tin đóng gói sau phiên")**

**Triết lý:** Thêm 1 job nền nhẹ chạy sau ATC (tái dùng chuỗi giá đã nạp trong bộ đệm của `scanStrategies` / `scanStructure`) để xuất bản tin gọn dạng JSON cho toàn universe vào KV; frontend chỉ gọi **1 GET nhỏ** (`~2–4 KB`) khi mở mã.

- **Kiến trúc:**
  - Nơi tính: **Gateway** (job sau 15:55 ngày giao dịch, sau khi `scanStrategies` + `scanStructure` + `scanCong0` + `buildSectorRotation` xong). Ghi KV **gọn** `ta-brief:<YYYY-MM-DD>` (hoặc `ta-brief:latest` chỉ chứa bản tóm tắt theo mã — ước tính 300–500 mã × ~1 KB ≈ **0,5 MB JSON**, cần kiểm kích thước thực tế trên Railway!). Route `GET /api/market/ta-brief/:symbol` chỉ đọc KV (**không tính lại CPU, không nạp chuỗi OHLCV!**).
  - Dữ liệu vào (đọc KV sẵn có, **không quét lại**):
    - `structure-summary` (MTF v3)
    - `cong0-summary` (Pha P1–P6, vùng, sự kiện)
    - `strategies:*` (`camslim`, `base-breakout`, `sepa`, `convergence`, `patterns`, `ihs`)
    - `pring-insight:breadth` (độ rộng thị trường)
    - `sectors:rrg` (trạng thái ngành RRG của mã)
    - `research` (`stealth20`, `flowSeries` nếu có)
    - Frontend ghép thêm phần live/intraday nhẹ từ `displayBars` (giá phiên hiện tại, sparkline 20 nến, `RSI/MACD/ADX` khung đang xem).
  - Dạng dữ liệu: snapshot `TaBriefSnapshotV1` (1–2 KB/mã) kèm `dataAsOf` từng nguồn + `engineVersion`.
- **Bố cục 3 tầng:** Giống 3 tầng Tổng thể → Chi tiết → Mở sâu, **nhưng giàu bối cảnh toàn thị trường hơn Giải pháp A**:
  - **Tầng 1:** 1 dòng kết luận đa nguồn (bao gồm cả **Cổng 0 P1–P6** và **ngành ICB/RRG** — thứ Giải pháp A không có sẵn!) + chip `dataAsOf` + badge `"Mô tả, chưa kiểm định"`.
  - **Tầng 2:** 6 mục đầy đủ ngay lập tức mà **không phải đợi user bấm nạp**: Cấu trúc MTF + Cổng 0, Giai đoạn (Wyckoff + Cycle3D nếu bật), Mô hình (đồng thuận nhóm độc lập `filterConsensus` + mô hình đầu bảng), Dòng tiền (`CMF/RVOL/stealth20/ngoại` + độ rộng TT), Setup & Rủi ro, Động lượng & Ngành.
  - **Tầng 3:** liên kết mở dock / Smart Note / chuyển sang tab Ngành / Bộ lọc Cổng 0.
- **Chọn "mô hình đúng nhất" & xử lý mâu thuẫn:**
  - Chọn mô hình đại diện theo **cùng pipeline `patternNotes` + `rankByShape`** ở Gateway, bổ sung thêm cột `"Số nhóm độc lập"` từ `filterConsensus` (`consensus.js:39-61`).
  - Mâu thuẫn hiển thị theo **ma trận 4 cột** (Cấu trúc / Giai đoạn / Mô hình / Dòng tiền), chỉ gắn cờ `LỆCH` (ví dụ `Cấu trúc ↓` vs `Dòng tiền ↑`), tuyệt đối không quy đổi thành điểm tổng hay xác suất.
- **Vai trò AI & chống bịa số:**
  - Có thể hỗ trợ **AI diễn giải theo yêu cầu** bằng route mới `/api/market/ta-brief/:symbol/explain` (tái dùng `explainModels` pattern: trình duyệt **chỉ gửi `symbol`**, Gateway tự đọc snapshot KV, LRU cache, trần lượt/ngày, `auditNumbers` + `BANNED_RE`).
- **Chi phí:**
  - **Request khi mở mã:** **+1 GET cực nhẹ** (`~1–2 KB`, cache `Cache-Control: private, max-age=120`, không tính CPU).
  - **Gateway RAM/CPU (điểm nhạy cảm):** đọc thêm vài doc KV khi dựng snapshot lúc 15:55. Nếu chỉ gom từ KV (không chạy lại engine OHLCV) thì **heap tăng nhẹ (~5–15 MB thoáng qua)**; nhưng **rủi ro** là làm phình tổng số key KV và thêm một bước trong lịch job dày đặc 15:45–16:25 trên Railway Hobby (từng OOM!). **Bắt buộc không** chạy `analyze3` hay `patternDetail` cho cả universe trong job này.
  - **Độ trễ:** mở mã rất nhanh (chỉ đọc Map/KV), nhưng **chỉ đúng cho khung Ngày sau ATC** (khung W/1H/15m hoặc trong phiên thì lệch).
- **Rủi ro, cờ, test:**
  - *Cờ:* `FEATURE_TA_BRIEF_GATEWAY` (tắt → route 404, không đăng ký job, UI giữ nguyên `main`).
  - *Rủi ro:* (1) Lệch giữa `ta-brief` (khung D sau ATC) và nến `W`/`1H` đang xem trên chart; (2) Nếu một job nguồn (15:47 hoặc 15:50) lỗi thì bản tin bị khuyết/cũ âm thầm nếu không gắn `staleSources`; (3) Thêm 1 job nền làm tăng độ phức tạp vận hành Gateway.
  - *Test:* test hàm ghép KV trên dữ liệu giả (thiếu nguồn, khác ngày, mã không có trong universe), test `404` khi cờ tắt, test kiểm trần dung lượng snapshot + test `auditNumbers`/`BANNED_RE`.
- **Backtest / đo mô tả trên dữ liệu ≤ 2021:**
  - **Đo được:** dựng lại snapshot *chỉ bằng các trường tính được từ OHLCV ≤ 2021* (MTF v3, Cổng 0, Wyckoff, Pring, CAN SLIM/IHS/Base/SEPA nếu chạy script batch PC). Có thể đo: (a) độ liên hệ giữa **mức đồng thuận giữa các nhóm độc lập** và kết cục T+20 vượt trội, (b) tỷ lệ đổi kết luận theo tuần.
  - **Không đo được:** dòng tiền `stealth20`/tick/khối ngoại (không có lịch sử đầy đủ ≤ 2021 trong kho — cần kiểm), ngành RRG nếu thiếu lịch sử phân ngành quá khứ (thiên lệch sống sót theo phân ngành hiện tại — tương tự lưu ý ở `backend/src/routes/market.js:181`).

---

### Giải pháp C — **Hybrid Progressive Brief ("Bản tin 2 nhịp: tức thì + nạp theo yêu cầu / từng khối")**

**Triết lý:** Tách bản tin thành **Khung xương tức thì** (frontend, 0 request thêm) và **Lớp làm giàu theo tầng** (lazy SWR **tái dùng 100% route có sẵn** như `/structure3`, `/scanner/:symbol/volume?detail=summary`, `/research/:symbol`, `/pring/insight` — **không thêm route đọc nặng mới, không thêm job nền**).

- **Kiến trúc:**
  - Nơi tính: **Kết hợp** (Frontend điều phối + tái dùng trực tiếp cache SWR của các dock).
  - Lớp 1 (**Tức thì, 0 request mới**): mọi thứ sẵn có trong `TVChartPanel` (`bars`, Worker `smc/vsa/wyckoff`, `wyScreen`, `rsi/macd/adx`, `pa-book-2`, `pattern-notes` đang có, `elite-decision`).
  - Lớp 2 (**Làm giàu có kiểm soát, không tự gọi ồ ạt**):
    - Chỉ gọi **tối đa 1–2 route nhẹ đang có sẵn** khi user **giữ tab Tổng quan mở** (debounced 400–600ms để lướt danh sách mã nhanh không bắn request bão!) HOẶC khi user bấm nút `"Cập nhật đầy đủ"` (hoặc bật công tắc nhớ trên máy `"Tự nạp MTF & Dòng tiền"`):
      - `useStructure3(ticker)` (đã cache 60s–10p, dùng chung key với dock MTF v3).
      - `useVolumeAnalysis(ticker, true, "summary")` (đã cache 60s, dùng chung key với dock Dòng tiền).
      - `useResearchSym(ticker)` (chỉ cho cổ phiếu, đã cache 60s, dùng chung key với dock Dòng tiền).
    - **KHÔNG** tự gọi `/cycle3d/:symbol`, `/ms-garch/:symbol`, `/ta-flow`, `/chart-vision/:symbol`, `/pring/insight/:symbol` (trừ khi đã bật & có trong cache SWR hoặc user bấm xem).
  - Dạng dữ liệu: trạng thái hợp nhất `BriefSlot<T> = { state: "local" | "loading" | "ready" | "error" | "idle"; asOf: string | null; source: string; data: T | null }` — mỗi khối hiển thị độc lập trạng thái nguồn (không khoá cả bảng chờ route chậm nhất).
- **Bố cục 3 tầng:**
  - **Tầng 1 (1 dòng kết luận mô tả + thanh độ phủ nguồn):** Ví dụ: `"Đa khung: Giảm (MTF) · Wyckoff: Chưa rõ · Mô hình: Tam giác đối xứng · Dòng tiền: RVOL 0,8× · [3/4 nguồn]"`. Kèm nút toggle nhỏ `"Tự nạp"` + sparkline 20 nến + badge `"Mô tả, chưa kiểm định"`.
  - **Tầng 2 (Các khối xếp theo thứ tự từ Tổng thể → Chi tiết, mỗi khối có chip nguồn & `asOf`):**
    1. **Cấu trúc đa khung (D/W/M)** — có ngay từ `EMA/pa-book-2`, nâng cấp mượt lên `MTF v3` khi dữ liệu về (hoặc khi bật lớp MTF).
    2. **Giai đoạn / Chu kỳ** — `Wyckoff v2` + `Wyckoff Pro (D↔W)` + dòng phụ `Elliott` (theo đúng view v3/v4).
    3. **Mô hình giá "đúng nhất"** — `pattern-notes` (gom cụm + Độ chuẩn hình) + **thẻ mâu thuẫn mô hình** từ `filterConsensus` (tính **ngay ở frontend** bằng cùng logic `dependencyGroup` của `consensus.js` — không cần gọi `/pring/insight`!).
    4. **Dòng tiền** — mặc định hiện `KL/TB20 + VSA`, nâng cấp lên `RVOL · CMF20 · Ngoại 5p · Stealth20` khi `/volume?detail=summary` & `/research/:symbol` về.
    5. **Setup & Mức giá / Rủi ro** — `pa-book-2` setup + `mtf3` plan/gate (nếu có) + `OB gần giá` (1 dòng ATR) + `plan` mô hình đầu bảng.
    6. **Động lượng & Vị thế** — `RSI · MACD · ADX · ATR%` + `Elite HL`.
  - **Tầng 3 (Đi sâu):** mỗi khối mở đúng tab dock hoặc đúng thẻ Smart Note (`cardFocus`), cộng nút `"Vẽ lên chart"` cho mô hình đầu bảng / OB.
- **Chọn "mô hình đúng nhất" & xử lý mâu thuẫn:**
  - Chọn mô hình bằng **cùng bộ lọc thuần** (ưu tiên vòng đời còn hiệu lực → khớp khung chart → `rankByShape` → gom `clusterBy`).
  - **Điểm mạnh về mâu thuẫn:** phân biệt rõ **"Mâu thuẫn thật"** (2 nhóm độc lập ngược chiều: vd `MTF D: Giảm` vs `Mô hình Cốc: Tăng`) và **"Thiếu dữ liệu"** (chưa nạp MTF/Dòng tiền). Không gộp thành % hay điểm "mua/bán".
- **Vai trò AI & chống bịa số:**
  - Tuỳ chọn, đặt ở cuối bản tin. **Điều kiện tiên quyết:** hợp nhất thành 1 endpoint diễn giải có `auditNumbers` + `BANNED_RE` + rate limit + LRU cache (theo mẫu `patternExplain.js`), nhận `ids`/khóa dữ kiện chứ không tin văn bản tự do từ client. (Hoặc **đơn giản nhất ở PR đầu**: tái dùng đúng nút AI của `patternExplain.js` chỉ cho mô hình đầu bảng, giữ text mô tả xác định cho các mục khác).
- **Chi phí:**
  - **Khi user lướt nhanh nhiều mã:** **0 request thêm** nhờ debounce 500ms + mặc định `Tự nạp` có thể tắt/bật (khi tắt giống hệt Giải pháp A!).
  - **Khi user dừng xem 1 mã (có bật Tự nạp):** tối đa **+2–3 GET nhẹ đã có cache** (`/structure3`, `/volume?detail=summary`, `/research/:symbol`) — **đáng chú ý**: nếu sau đó user mở dock MTF hoặc Dòng tiền thì **0 request thêm** vì dùng chung key SWR!
  - **Gateway RAM/CPU:** **không thêm job, không thêm KV, không thêm route tính toán mới**; chỉ có tải `analyze3` nếu user bật Tự nạp trên mã chưa nằm trong cache 10p. *Cần kiểm*: `analyze3` khi cache miss tốn bao nhiêu ms/MB trên Railway Hobby trước khi bật mặc định `Tự nạp = true`.
- **Rủi ro, cờ, test:**
  - *Cờ:* `FEATURE_TA_BRIEF` (tắt → `InspectorOverview` cũ) + cờ con `FEATURE_TA_BRIEF_AUTOLOAD` (mặc định tắt lúc rollout để kiểm soát RAM Railway; bật dần sau khi xem metric).
  - *Rủi ro:* (1) Khi lướt mã nhanh nếu debounce không tốt sẽ gây burst request `/structure3` (dễ làm tăng đỉnh RAM Gateway); (2) Màn hình có thể "nhảy nhẹ" (layout shift) khi slot chuyển từ `local` → `ready` nếu không cố định chiều cao tối thiểu; (3) Logic `consensus` cần tách/chia sẻ hoặc tái viết gọn bên TS có test đối chiếu với `consensus.js`.
  - *Test:* test `composeBrief` + test debounced loading (mock SWR) + test layout shift/skeleton + test fallback khi 1 trong 3 route lỗi (502/timeout không làm sập cả bản tin) + test tắt cờ.
- **Backtest / đo mô tả trên dữ liệu ≤ 2021:**
  - **Đo được đầy đủ nhất ở mức thực tế mà không cần giả lập backend phức tạp:** Chạy batch trên PC (dữ liệu ≤ 2021) toàn bộ các hàm JS/TS dùng trong bản tin (`structure3`, `wyckoff`, `pa-book-2`, `patternScan`, `shapeScore`, `dependencyGroup`) để kiểm tra 3 câu hỏi mô tả:
    1. Kết luận tầng 1 (`Thuận tăng` / `Thuận giảm` / `Mâu thuẫn` / `Chưa rõ`) có khác biệt về phân phối lợi suất T+20 so với nền không?
    2. Số nhóm độc lập đồng thuận (1, 2, ≥3) có liên quan gì tới biến động hay lợi suất T+20 không? *(Đối chiếu kết quả cũ T-047: hợp lưu ≥ 2 engine +0,14%, KTC chứa 0).*
    3. Tốc độ thay đổi (turnover/flip rate) của nhãn tầng 1 — nếu mỗi 2 phiên đổi 1 lần thì chỉ gây nhiễu mắt.
  - **Không đo được trên ≤ 2021:** các trường dòng tiền hiện đại (`stealth20`, `flowSeries`, `book-minutes`, `tick` Lee-Ready/BVC) và kết quả sống của `Elite HL`.

---

## 4. So sánh 3 giải pháp & Đề xuất

### 4.1. Bảng so sánh

| Tiêu chí | **A. Frontend-Only Composer** | **B. Gateway Precomputed Snapshot** | **C. Hybrid Progressive Brief** |
|---|---|---|---|
| **Nơi tính chính** | 100% Frontend | Gateway (job sau ATC → KV) | Frontend (tức thì) + tái dùng GET sẵn có (lười) |
| **Route / job backend mới** | Không | **Có** (1 job nền + 1 GET route + 1 KV) | Không (tùy chọn nâng cấp AI ở PR sau) |
| **Request thêm khi mở mã** | **0** | +1 GET rất nhẹ (~1–2 KB) | **0** (mặc định tắt Tự nạp) / +2–3 GET chung cache SWR (khi bật) |
| **Áp lực RAM Railway Hobby** | **Không đổi (0 MB)** | Trung bình (thêm job & đọc nhiều KV) | Thấp nếu debounce + cờ `AUTOLOAD` riêng |
| **Độ khớp khung thời gian (W / 1H / 15m)** | **Tốt** (tính trên `currentBars`) | **Kém** (snapshot chỉ là khung D sau ATC) | **Tốt** (tầng local theo khung chart + tầng D ghi rõ ngày) |
| **Độ phủ thông tin (mặc định)** | ~75% (thiếu Cổng 0, RRG, CMF/stealth nếu chưa nạp) | **~95%** (có cả Cổng 0, RRG, breadth, stealth20) | **~90%** khi bật Tự nạp (thiếu Cổng 0/RRG nếu chưa nạp) |
| **Xử lý mâu thuẫn & chọn mô hình** | Hàm thuần cục bộ (`rankByShape` + `clusterBy` + 4 nhóm) | Như A + thêm `filterConsensus` / Cổng 0 | Hàm thuần cục bộ, tách rõ `"Mâu thuẫn"` vs `"Chưa nạp"` |
| **Độ trễ hiển thị đầu tiên** | Tức thì | Chờ 1 GET (nhanh nếu KV ấm) | Tức thì (local) → làm giàu dần |
| **Độ phức tạp triển khai & rủi ro** | **Thấp nhất** | Cao nhất (lịch job, KV stale, OOM) | Trung bình (cần quản lý debounce & layout ổn định) |
| **Khả năng backtest ≤ 2021** | Rất tốt (toàn bộ chạy thuần offline) | Tốt (phải bỏ phần không có lịch sử) | Rất tốt (tái dùng cùng hàm thuần của A) |

### 4.2. Đề xuất: Chọn **Giải pháp C** (bắt đầu từ lõi của **Giải pháp A**)

**Lý do chọn:**
1. **An toàn tuyệt đối cho Railway Hobby:** không thêm job nền, không thêm KV, không tạo thêm route tính toán nặng. Nhịp 1 của Giải pháp C chính là Giải pháp A (0 request mới, hiển thị tức thì), nên có thể bật ngay mà không lo OOM.
2. **Không lãng phí tài nguyên sẵn có:** mọi dữ liệu giàu hơn (`MTF v3`, `Volume summary`, `Research stealth20`) đều **đã có route, đã có cache SWR ở dock**. Tái dùng chung khoá SWR còn giúp chuyển sang dock MTF / Dòng tiền mượt hơn.
3. **Sửa đúng ngay mọi khuyết điểm nhìn thấy trên `dinh-kem-1-59.png`:** bỏ chữ `"Tin cậy 17%"`, hết trùng lặp giữa `SessionBrief` và thẻ `Động lượng`, thu gọn `Order Block gần giá` thành 1 dòng, đưa **Mô hình giá**, **Setup & mức giá**, **Mâu thuẫn**, **Dòng tiền** lên trên và không chiếm chỗ bởi nút AI khổng lồ.
4. **Dễ kiểm định mô tả trước khi mở rộng:** lõi `composeBrief` là hàm thuần nên chạy lại dễ dàng trên dữ liệu ≤ 2021; nếu muốn đưa thêm `Cổng 0` / `RRG` (lợi thế của Giải pháp B) thì có thể bổ sung sau thành 1 PR nhỏ khi cần, không phải viết lại kiến trúc.

*(Gợi ý nhỏ kèm theo: trong tương lai có thể cân nhắc bổ sung `cong0-summary` — vốn là 1 GET dùng chung toàn universe, không nặng theo mã — nhưng không cần ở đợt đầu.)*

### 4.3. Lộ trình chia PR nhỏ (mỗi PR độc lập, an toàn)

| PR | Nội dung | Phạm vi tệp chính (dự kiến) | Cờ & kiểm chứng |
|---|---|---|---|
| **PR 1 — Lõi hàm thuần `composeBrief` + đo mô tả ≤ 2021** | Viết `composeBrief.ts` (tầng 1 headline mô tả, chọn mô hình đại diện tái dùng `rankByShape` + `clusterBy`, ma trận mâu thuẫn theo nhóm độc lập `dependencyGroup`, chuẩn hoá nhãn `Mô tả, chưa kiểm định`, tuyệt đối không có `"Tin cậy %"`). Kèm bộ unit test và (tuỳ chọn) script nghiên cứu đo mô tả trên dữ liệu ≤ 2021 (flip rate + phân phối T+20 theo trạng thái & mâu thuẫn). | `src/lib/ta-command-center/brief/*` + `tests/` | Không ảnh hưởng UI. `npx vitest run` xanh. |
| **PR 2 — Giao diện Bản tin tầng 1–3 (chế độ 0 request mới = Giải pháp A)** | Tạo `InspectorBrief.tsx` gồm: Tầng 1 sticky (1 dòng kết luận + sparkline 20 nến thu gọn + nhãn `Mô tả, chưa kiểm định`), Tầng 2 gồm 6 khối gọn (Cấu trúc, Giai đoạn/Wyckoff không %, Mô hình giá + mâu thuẫn, Dòng tiền KL/VSA, Setup/Mức giá/OB 1 dòng, Động lượng/Elite HL), Tầng 3 nút mở dock / mở đúng thẻ Smart Note / vẽ lên chart. Gỡ trùng lặp SessionBrief ↔ Động lượng, thu gọn nút AI xuống cuối. | `workspace/InspectorBrief.tsx`, `TVChartPanel.tsx`, `featureFlags.js`, `useMarketFeatures.ts` | Sau cờ `FEATURE_TA_BRIEF` (tắt = `InspectorOverview` cũ y hệt `main`). `tsc --noEmit` + test UI cờ bật/tắt. |
| **PR 3 — Nạp làm giàu theo tầng (mở rộng sang Giải pháp C)** | Thêm slot SWR debounced 500ms tái dùng chung khoá `useStructure3`, `useVolumeAnalysis(..., "summary")`, `useResearchSym` (có `Abort`/timeout, skeleton không nhảy bố cục, lỗi từng khối không ảnh hưởng khối khác). | `workspace/useBriefSources.ts`, `InspectorBrief.tsx`, `featureFlags.js` | Sau cờ con `FEATURE_TA_BRIEF_AUTOLOAD` (mặc định **tắt**; bật thử trên vài mã / theo dõi RAM Gateway trước khi bật rộng). |
| **PR 4 — AI diễn giải an toàn (thay `/narrate` thiếu kiểm số)** | Thay lời gọi `narratePatternNotes` ở bảng Tổng quan bằng endpoint/khung kiểm số `auditNumbers` + `BANNED_RE` + LRU cache + rate limit (theo mẫu `patternExplain.js:88-149`), **chỉ gửi `symbol` + khóa trạng thái**, Gateway tự dựng dữ kiện và báo số câu bị bỏ. | `backend/src/market/strategies/*`, `backend/src/routes/market.js`, `workspace/InspectorBrief.tsx` | Test riêng `vetSentences` / `auditNumbers` / `BANNED_RE` / 429 / 404 khi cờ tắt. |
| **PR 5 — Dọn dẹp & kiểm tra giao diện thực tế** | Kiểm thử mobile / drawer / classic layout, đo thời gian render trên máy yếu, rà soát accessibility (`aria-label`, contrast). Chỉ mở đề xuất gỡ code cũ (`SessionBrief` / `InspectorOverview` cũ) sau khi cờ `FEATURE_TA_BRIEF` ổn định ngoài thực tế và được người dùng duyệt. | `workspace/*` | E2E/Playwright hoặc test tay desktop + mobile + bật/tắt cờ. |

---

### Ghi chú nhỏ cần kiểm thêm trước khi triển khai
- Dòng gọi `usePatternNotes(ticker)` trực tiếp trong `TVChartPanel.tsx` (tôi thấy `notesDoc = usePatternNotes(ticker).data` ở đoạn giữa dòng 1061–1149 chưa đọc nguyên văn — **chưa chắc số dòng chính xác**).
- Chi phí CPU/RAM thực tế của `GET /api/market/structure3/:symbol` khi cache miss trên Railway Hobby (cần xem log vận hành trước khi bật `FEATURE_TA_BRIEF_AUTOLOAD`).
- Nội dung chi tiết của `MSG-results.md` (MS-GARCH) và dữ liệu lịch sử dòng tiền có sẵn trước 2021 trong kho hay không (**chưa kiểm**).
