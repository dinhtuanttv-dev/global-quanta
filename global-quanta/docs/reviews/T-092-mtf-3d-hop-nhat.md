<!-- T-092 · Antigravity CLI agy effort high · 2026-12-20 07:23 UTC · 223s · 1 lượt · 290142 token · cố vấn chỉ đọc; Claude kiểm lại trước khi áp dụng -->

> [!NOTE]
> Báo cáo **chỉ đọc** cho việc **T-092** (không sửa/tạo/xoá tệp, không chạy lệnh shell). Toàn bộ nhận định mã được kiểm trực tiếp từ tệp nguồn trong `global-quanta/`; số liệu kiểm định đối chiếu trực tiếp từ `global-quanta/backend/src/market/structure/validation3.js:3`; quy tắc sách đối chiếu trực tiếp từ các ảnh trang in đính kèm.

---

# PHẦN 1 — PHẢN BIỆN NGHIÊM KHẮC HAI KẾ HOẠCH T-091

## 1.1. Kiểm chứng nhận định về mã nguồn (`T-091` vs mã thật)

| Mục | Nhận định trong `T-091` | Thực tế mã nguồn (`File:dòng`) | Đánh giá / Tác động |
|---|---|---|---|
| **Lỗi nghiêm trọng: `doc.ribbon.lines` có giá `close` và `atr`?** | A.1–A.2 bảo vẽ *"Đường giá đóng cửa mỗi khung"* từ `doc.ribbon.lines.{D,W,M}` và hỗ trợ `yMode: "dev50Atr"` = `(price - ema50_D) / atr_D` dùng 100% `Structure3Doc` (`T-091`, A.1–A.2). | `global-quanta/src/lib/quant-core/mtf3/ribbon.ts:155-164` (`compactRibbon3`) **chỉ trả về** `{ dates, ema21, ema50, ema100, ma200 }`. **KHÔNG có** `close`, `open/high/low`, `volume`, `atr`, `dev50[]`, `widthPct[]`, `phase[]`, `expand[]`, `over[]`. `global-quanta/src/hooks/useStructure3.ts:15` xác nhận `RibbonLines` không có các trường này. | **Sai nghiêm trọng.** Không thể dựng đường giá đóng cửa hay trục `dev50Atr` cho cả 3 khung chỉ từ `Structure3Doc`! Bắt buộc phải truyền `dailyBars` từ cha (rồi gộp `W/M` bằng `aggregate`) hoặc bổ sung trường ở Gateway. |
| **Lỗi đường dẫn trường `doc.ribbon.context`** | A.2 ghi `doc.ribbon.context.{D,W,M}` có `nested` bên trong từng khung. | `global-quanta/src/lib/quant-core/mtf3/ribbon.ts:138-142` và `useStructure3.ts:14`: `RibbonContext` là `{ D, W, M, align, nested }` — `nested: "up" \| "down" \| null` và `align: number` nằm ở **cấp ngoài**, không nằm trong `D/W/M`. | **Sai hợp đồng kiểu.** |
| **`bases.ts` · `baseCount` (dòng ~132–140)** | T-091 bảng §0.2 đã ghi nhận `baseCount` đếm đỉnh `H`, nhưng ở Kế hoạch B vẫn dùng nhãn *"Nền thứ N của GĐ2"* như đếm nền thực thụ. | `global-quanta/src/lib/quant-core/mtf3/bases.ts:132-139`: **Chú thích dòng 132 nói một đằng** (*"số lần phá vỡ nền kể từ đầu chuỗi S2 hiện tại + 1"*), **mã dòng 136–138 làm một nẻo**: `for (const h of f.minor) if (h.kind === "H" && h.confirmedIndex <= t && h.index >= s2 && h.index < start) n++; baseCount = Math.min(n, 9) + 1;`. Nó đếm **mọi đỉnh sóng nhỏ `H` đã xác nhận** từ lúc vào `S2` (kể cả đỉnh nhỏ chưa từng tạo nền/phá vỡ nền), rồi kẹp tối đa `10` (`9 + 1`). | **Sai lệch giữa chú thích và code.** Có thể thổi phồng `baseCount` (làm cổng `maxDepth` siết từ `0.5` xuống `0.35` sớm ở `bases.ts:141`, và chặn thiết lập `breakout` khi `baseCount > 3` ở `decision3.ts:47`). Giao diện **phải** ghi rõ *"ước lượng theo đỉnh sóng H"* nếu dùng trường này. |
| **`bases.ts` · bất nhất `volAvgAt` giữa `dryUp` và `breakout`** | B.2 đề xuất `volRatio[i] = volume[i] / SMA50(volume)[i-1]` và đòi **parity** với engine. | `global-quanta/src/lib/quant-core/mtf3/bases.ts:38-41,112-113`: `dryUp` dùng `volAvgAt(bars, end, BASE.volAvg)` (**BAO GỒM** chính phiên `end`!). Trong khi `breakout` ở `bases.ts:150-153` dùng `volAvgAt(bars, i - 1, BASE.volAvg)` (**LOẠI TRỪ** phiên `i`). Ngoài ra vòng lặp `breakout` dòng 150 `break` ngay ở phiên phá vỡ **đầu tiên** trong cửa sổ `breakoutLookback = 10`, không phải mới nhất. | **Cẩn thận parity.** Phải ghi rõ công thức `volRatio` từng cột ở Phễu VCP (khuyến nghị `i - 1` để chống tự bao gồm/nhìn trước) tách biệt với `dryUp` gốc của engine. |
| **`bases.ts` · tên trường `compactBase`** | A.2 ghi `doc.bases.{D,W}` gồm `from, to, leftHigh, low, pivot, pivotDate, contractions, footprint, vcp, dry, valid`. | `global-quanta/src/lib/quant-core/mtf3/bases.ts:160-172` và `useStructure3.ts:74-79`: trường thật là `depthPct` (không phải `depth`), `lowDate` (không phải `lowIndex`), `contractions: { hiDate, hi, loDate, lo, depthPct }[]`, `undercuts: string[]`, `dryUp: number \| null`, `breakout: { date, volRatio } \| null`, `pattern`, `patternLabel`, `reasons`, `baseCount`. **KHÔNG có** chuỗi nến hay KL từng phiên trong nền. | **Thiếu chi tiết & sai tên trường cũ.** B.1 phải lấy `dailyBars` mới vẽ được cột KL từng phiên. |
| **`bases.ts` · `undercuts`** | Mô tả chung *"rũ bỏ dưới đáy cũ"*. | `global-quanta/src/lib/quant-core/mtf3/bases.ts:115-123`: chỉ quét `i = L.confirmedIndex + 1 .. end`, đòi `bars[j].close > L.price` trong `≤ 3` phiên (`undercutBars: 3`), và **`break` ngay ở lần undercut đầu tiên** của mỗi đáy sóng `L`. Không phát hiện được nhiều lần rũ bỏ lặp lại quanh cùng một đáy. | Cần ghi chú giới hạn khi hiển thị số lần rũ bỏ. |
| **`structure.ts` · `trendTemplateAt` & `stageSeries`** | Trích `structure.ts:138-158` và `166-191`. | Thực tế: `trendTemplateAt` ở `global-quanta/src/lib/quant-core/mtf3/structure.ts:143-161`; `stageSeries` ở `structure.ts:169-197`. Chi tiết quan trọng T-091 bỏ sót: (1) `enough = t - from + 1 >= 120` (dòng `149`), **không phải 252**; (2) `c1, c2, c4, c5` dùng `EMA21 / EMA50 / EMA100 / MA200` (dòng `153-157`), không có `MA150`, và `c4` kiểm cả `e21 > e50 > e100 > m200`; (3) chuyển `S2 → S3/S4` khi `c < m200` diễn ra **ngay lập tức** (`immediate`, dòng `189`), bỏ qua trễ `stageHold: 3`; (4) `templateScore` giữ `0` khi chưa đủ `ma200/ma200p/ema100` (dòng `176`). | **Lệch số dòng & thiếu ràng buộc biên.** |
| **`doc.ts` · crash mảng rỗng & thiếu trường `Structure3Doc`** | A.5 bảo test biên `n = 0, 1, 19...` với `doc = buildStructure3(...)`. | `global-quanta/src/lib/quant-core/mtf3/doc.ts:11-26`: mặc định `window = 260`. Dòng **`18`** ghi `asOf: daily[t].date` với `t = daily.length - 1` → **`n = 0` sẽ ném `TypeError`**! Ngoài ra `Structure3Doc` (`useStructure3.ts:32-45`) **KHÔNG có**: chuỗi `close[]`, `volume[]`, `atr[]`, `high52`/`low52`, `stage[]` từng phiên (chỉ có `segments[]`), `templateScore[]` từng phiên (chỉ có snapshot cuối), `RS` (0–99). | **Cần guard `daily.length === 0`** ở tầng scene/model (và không gọi `buildStructure3([])`). |
| **`version.ts` vs `validation3.js`** | T-091 không nhắc chênh lệch phiên bản engine giữa mã chạy hiện tại và bản đã kiểm định! | `global-quanta/src/lib/quant-core/mtf3/version.ts:1` là **`3.1.0-s6`** (sau bản vá đối xứng `CHoCH↓` ở `structure.ts:110-120` ngày 26/11/2026), trong khi `global-quanta/backend/src/market/structure/validation3.js:3` chạy trên engine **`3.0.0-s6`** (`2026-10-30`)! | **Phát hiện quan trọng.** Phải ghi chú trên tab kiểm định / tooltip 3D: số liệu H1–H6 chạy trên `3.0.0-s6`, mã đang chạy là `3.1.0-s6` (khác logic `CHoCH↓`, chưa chạy kiểm định lại). |
| **Lệch xử lý nến chưa đóng (`!b.partial`) giữa `analyze3` và `scanStructure`** | T-091 khẳng định chắc nịch *"Gateway chỉ ghép kỳ đã đóng"*. | `global-quanta/backend/src/market/structure/structureService.js:56-59` (`dailyBars` dùng cho route `/structure3/:symbol` dòng `101`): chỉ lọc `.filter((b) => b.close > 0)` — **KHÔNG lọc `!b.partial`**! Trong khi `scanStructure` dòng `126` lại lọc `!b.partial && b.close > 0`. (Còn `closedIndex` ở `series.ts:67-76` chỉ đảm bảo *khung W/M* dùng kỳ đã đóng, **không** loại nến ngày `D` đang hình thành!) | **Lỗi chống nhìn trước/độ ổn định trong phiên.** Khi dựng 3D từ `dailyBars` trên client, cần lọc `!b.partial` (tránh nhảy số khi phiên chưa đóng) hoặc nêu rõ trạng thái phiên đang chạy. |
| **Cha của `Mtf3Panel.tsx` & cờ tính năng (T-091 bỏ sót)** | T-091 ghi *"chưa đọc được tệp cấu hình cờ tính năng frontend và tệp parent mount Mtf3Panel"*. | Đã tìm và đọc đủ: **(1) Cha là `global-quanta/src/components/MainTabs/TaVnIndex/TVChartPanel.tsx:2052-2067`** (`dockPanels.structure`, chỉ mount khi `structureOn`). Cha **có sẵn** `bars: OhlcvBar[]` (dòng `146,206`), `dataContext?.priceBasis` (dòng `158`), **`jumpToDate(date)`** (dòng `2013-2016`), **`timeEventBarDate` / `jumpToTimeEvent`** (dòng `2021-2049`, map đúng D/W/M!), và đã tự gọi `buildStructure3(bars.slice(0, replayIdxDeferred + 1), { elliott: false })` (dòng `419-424`). **(2) Cờ tính năng chuẩn repo**: `backend/src/market/featureFlags.js:64-74`, `backend/src/routes/market.js:663-666` (`GET /api/market/features`), `src/hooks/useMarketFeatures.ts:20-28`, test `backend/test/featureFlags.test.js:7-26`. | **Đã lấp khoảng trống của T-091.** Không phải đoán nữa — có sẵn đầy đủ cơ chế cờ và callback nhảy ngày từ `TVChartPanel.tsx`! |
| **Số dòng lệch ở `TimeSpace3D.tsx`, `TimeSpaceLayers.tsx`, `package.json`** | Trích `TimeSpace3D.tsx:28-32`, `34-39`, `41`, `314-316`, `417-420`, `501-553`; `TimeSpaceLayers.tsx:591-621`; `package.json:19,25`. | Thực tế: `FRAME_COLOR` (`TimeSpace3D.tsx:34-38`), `STAGE_COLOR` (`40-45`), `RANGE_OPTIONS` (`47`), `useReducedMotion` (`332-349`), `wheel` (`466-483`), `keyboard` (`560-619`); SVG của `TimeSpaceLayers.tsx` ở dòng **`631-658`** (bộ chiếu khác hệ ở dòng **`52-71`**, không có phối cảnh `CAM = 5`, dấu `pitch` ngược `canvas3d.ts`); `three` ở `package.json:22`, `@types/three` ở `package.json:32`. | Cần cập nhật đúng `File:dòng` để GPT không bám sai dòng. |
| **`Mtf3Panel.tsx` và `lint:ui`** | A.4 cấm `accent-text`, `text-10px`... | `global-quanta/src/components/MainTabs/TaVnIndex/mtf3/Mtf3Panel.tsx` hiện đang có nhiều nợ cũ (`text-[10px]`, `text-cyan-300`, `text-q-accent-strong`, `bg-slate-900/50`, `linear-gradient`). Trần hiện tại ở `scripts/ui-lint-budget.json:4-13`: `accent-text: 181`, `text-10px: 1642`, `tiny-text: 14`, `uppercase: 327`, `gradient: 55`, `slate-surface: 77`, `legacy-surface-hex: 29`, `legacy-gold: 10`. | Mọi tệp 3D mới phải đạt **0 vi phạm** trên cả 10 quy tắc của `scripts/ui-lint.mjs:17-31`. |

---

## 1.2. Đối chiếu quy tắc sách với ảnh trang in thật

> Quy ước lệch trang in thật đã kiểm lại trực tiếp: **Ch.3 = `in + 2`** (vd. `in044` → tr. 46), **Ch.5 = `in + 3`** (vd. `in099` → tr. 102), **Ch.10 = `in + 6`** (vd. `in241` → tr. 247).

| Quy tắc T-091 trích | Kết quả đối chiếu trực tiếp trang in thật | Trạng thái |
|---|---|---|
| SEPA *"Năm thành phần"* liệt kê 4 mục | `dinh-kem-36` (tr. **46**), `dinh-kem-37` (tr. **47**): đúng thật tiêu đề *"NĂM THÀNH PHẦN THEN CHỐT CỦA SEPA"* nhưng chỉ có 4 mục đánh số (1. Xu hướng, 2. Nền tảng cơ bản tốt [in sai *"Fundemental"*], 3. Chất xúc tác, 4. Điểm mua hợp lý). | **Đúng** |
| 6 tiêu chí chuyển tiếp GĐ1→GĐ2 + thoát đáy 25%–30% | `dinh-kem-51..53` (tr. **90–92**): đúng. Lưu ý tiêu chí #5 và #6 là **khối lượng tuần** (tăng KL lớn / chỉnh KL thấp, số tuần KL tăng > giảm) — `mtf3` hiện không tính. | **Đúng** |
| Trend Template 8 tiêu chí, mục #7 dịch ngược | `dinh-kem-62..63` (tr. **101–102**): đúng. Mục #7 in *"ít nhất là 25% (càng gần với đỉnh mới càng tốt)"* — dịch ngược nghĩa `within 25%` (≤ 25%). Mục #3 ghi *"ít nhất 1 tháng (trong nhiều trường hợp tối thiểu là 4-5 tháng)"*. Mục #1, #2, #4, #5 dùng **MA50 (10w), MA150 (30w), MA200 (40w)** — khác hẳn `EMA21/50/100/MA200` của `mtf3`. | **Đúng (chưa chắc câu chữ gốc mục #7 nếu không có bản tiếng Anh)** |
| Đếm nền giá GĐ2 (1–2 tốt, 3 ít rõ, 4–5 lỏng lẻo) | `dinh-kem-64..65` (tr. **103–104**): đúng. Sách ghi rõ *"bản thân việc đếm nền giá không cho bạn biết cổ phiếu đã đạt đỉnh hay chưa"*. Thời gian nền: 4–5w (ngắn), 5–26w (thông thường), >1 năm (có thể). | **Đúng** |
| Cảnh báo *"ngày/tuần giảm mạnh nhất **kèm KL lớn nhất**"* (T-091 B.2 `downClimax`) | `dinh-kem-75` (tr. **114**): sách viết *"xuất hiện các ngày hoặc tuần giảm giá mạnh nhất kể từ lúc bắt đầu giai đoạn 2 tăng giá"* và nói *"thường xảy ra với khối lượng lớn áp đảo"* (Hình 5.21 Crocs đánh dấu 2 mũi tên riêng). **T-091 tự suy diễn thành điều kiện `AND` đồng thời cả hai kỷ lục** — dễ bỏ sót phiên giảm mạnh nhất có KL cao nhưng chưa phá kỷ lục KL. | **Suy diễn một phần** → hạ thành cờ mô tả riêng: *giảm mạnh nhất GĐ2* và *KL giảm cao bất thường* (≥ ngưỡng mô tả). |
| Độ dài nền Ch.10: `3–60` vs `3–65` tuần | `dinh-kem-5` (tr. **241**): in *"3 tuần đến 60 tuần"*; `dinh-kem-21` (tr. **257**): in *"3 tuần cho đến 65 tuần"*. (Ngoài ra tr. **241** có **lỗi biên tập bỏ trống số**: *"có mức điều chỉnh từ đỉnh xuống đáy ít nhất [trống]."*). | **Đúng** (cần ghi rõ lỗi khuyết số tr. 241) |
| Quy tắc VCP `~0,5×` vs `≤ 0.55` (oracle Plan B) | `dinh-kem-8` (tr. **244**): sách nói *"giảm đi khoảng một nửa (có thể lệch một vài phần trăm)"*, thường 2–4T (rất ít 5–6T). **Ngưỡng cứng `0.55` là tham số mô tả bổ sung do T-091 đặt**, không phải hằng số sách! Hộp Darvas / nền phẳng O'Neil: 4–7w, 10%–15%, không cần co thắt. | **Suy diễn ngưỡng cứng `0.55`** → gắn nhãn *"tham số mô tả bổ sung"*. |
| Ví dụ VIVO `40W 31/3 4T` | `dinh-kem-10..11` (tr. **246–247**): đúng `31% → 17% → 8% → 3%`, `40W 31/3 4T` (chú ý bản in tr. 247 gõ nhầm *"Median Bioscience"*, và ghi `+118%` trong khi tr. 246 ghi *"hơn 100%"*). Tỷ số: `17/31 = 0,548`, `8/17 = 0,471`, `3/8 = 0,375`. | **Đúng** (chú ý làm tròn `0,548` sát ranh `0,55`!) |
| Ngưỡng `dryUp ≤ 0.75`, `breakoutVol ≥ 1.4` | `dinh-kem-12` (tr. **248**), `dinh-kem-15` (tr. **251**): sách chỉ mô tả **định tính** (*"sụt giảm mạnh"*, *"cạn đến mức thấp nhất"*). **Không có con số `0,75` hay `1,4`.** | **Xác nhận tham số engine (`bases.ts:10`)**, không phải sách. |
| Độ sâu nền `10%–35%`, cảnh báo `> 50%` (Plan B) | `dinh-kem-19` (tr. **255**): sách ghi nền kiến tạo **10%–35%**, và *"hiếm khi mua vào những cổ phiếu giảm hơn **60%**"* (tr. **256** Hình 10.14 Travelzoo giảm 50% so Nasdaq -10% là ví dụ cá biệt). **Mốc `> 50%` của Plan B là suy diễn** (hoặc mượn từ `bases.ts:10 maxDepthFirst: 0.5`), không phải mốc cấm tuyệt đối 50% của sách. | **Cần phân biệt**: `10%–35%` (sách tr. 255), `> 50%` (`bases.ts:10`), `> 60%` (sách tr. 255). |
| Nén chữ V `> 80%` trong `< 25%` thời gian | `dinh-kem-20` (tr. **256**): chỉ mô tả **định tính**. | **Tham số engine (`bases.ts:10`)**, loại khỏi danh sách "quy tắc cứng sách". |
| Rũ bỏ `1–3 lần`, lấy lại trong `≤ 3 phiên` | `dinh-kem-24` (tr. **260**): đúng sách ghi *"một, hai hoặc là ba phiên rũ bỏ"* ở đáy nền/bên phải/tay cầm/pivot. **Không có `≤ 3 phiên` hồi lại**. | **`≤ 3 phiên` là tham số `bases.ts:10`**. |
| Cầu lớn *vài trăm % tới 1.000% TB* | `dinh-kem-26, 28, 29, 30` (tr. **262, 264, 265, 266**): đúng tr. **265** ghi *"vài trăm phần trăm hoặc thậm chí đến cả 1,000% so với khối lượng giao dịch bình quân"*. *(Lưu ý lỗi biên tập sách: tr. **264** dưới Hình 10.20 VIVO lại in nhầm tên Dick's Sporting Goods).* | **Đúng** |

---

## 1.3. Mâu thuẫn nội bộ, rủi ro gây hiểu nhầm & dữ liệu không có sẵn

1. **Mâu thuẫn nội bộ trong T-091**:
   - A.2 hứa *"100% từ `Structure3Doc`"*, nhưng A.1 lại đòi đường giá đóng cửa 3 khung và `dev50Atr` — hai thứ **không tồn tại** trong `Structure3Doc` (`ribbon.ts:155-164`).
   - A.4 gắn tab thứ 6 `Mô phỏng 3D` vào `Mtf3Panel`, nhưng không giải quyết mâu thuẫn UX khi `Mtf3Panel` đã có thanh `Lớp vẽ trên biểu đồ` (`Tổng quan / Giao dịch / Chuyên sâu`) — đồng bộ 1 chiều ban đầu dễ gây hiểu nhầm rằng bấm `Lớp vẽ` sẽ đổi cảnh 3D hoặc ngược lại.
   - B.2 đặt `volRatio` dùng `i - 1`, nhưng B.5 đòi parity với `dryUp` của `bases.ts` (vốn dùng `end`, có bao gồm phiên `end`).
   - B khuyến nghị `three` ở đầu kế hoạch nhưng ở cuối §7 lại tự khuyên quay về Canvas 2D nếu làm ghép — chưa chốt một kiến trúc duy nhất.
2. **Rủi ro trình bày như tín hiệu khi MTF-v3 H1–H6 đều `KHÔNG ĐẠT` (`validation3.js:3`)**:
   - Số liệu thật (VNDirect 2013→2026, 546 mã kể cả 12 mã huỷ niêm yết, IS ≤ 2020, OOS ≥ 2021, phí 0,6%, BH-FDR q = 0,10, engine **`3.0.0-s6`**):
     - **H1** (Vào GĐ2, 40p): OOS `+1,03% [-0,47%; +2,64%]`, n 845, placebo `+2,18%` → **KHÔNG ĐẠT**.
     - **H2** (Chân dưới đổi theo chân trên, 20p): OOS `-1,81% [-5,42%; +1,49%]`, n 47 → **KHÔNG ĐẠT**.
     - **H3** (Phá vỡ nền GĐ2 ≤ 3, 20p): OOS **`-2,80% [-5,31%; -0,46%]`**, n 76, p = 0,989 → **ÂM CÓ Ý NGHĨA THỐNG KÊ / KHÔNG ĐẠT**.
     - **H4** (Nén → mở rộng, 20p): OOS `+0,08% [-0,71%; +0,86%]`, n 1058 → **KHÔNG ĐẠT**.
     - **H5** (Cổng cấm vào): OOS **`+0,86% [-0,40%; +2,16%]`**, n 565/672 (nhóm bị cấm còn cao hơn nhóm được phép!) → **KHÔNG ĐẠT**.
     - **H6** (Elliott × EMA, 20p): OOS `-2,61% [-5,24%; +0,22%]`, n 45 → **KHÔNG ĐẠT**.
   - **Hệ quả trực quan**: Không được tô nền xanh rực rỡ cho *"Phễu VCP"* hay vùng GĐ2 kiểu "đèn xanh mua"; không dùng icon mũi tên mua/bán, không gắn nhãn "tín hiệu chuẩn" hay "đủ điều kiện mua". Riêng góc nhìn **Phễu VCP** phải hiện trực diện con số **`H3 ngoài mẫu: −2,80% [−5,31%; −0,46%] · KHÔNG ĐẠT`**.
3. **Chi phí / rủi ro bị đánh giá thấp ở T-091**:
   - Đưa `three` vào một dock tab Kỹ thuật (thay vì Canvas 2D) kéo theo: chunk ~170–190 KB gzip, quản lý WebGL context limit trên mobile (có thể đã có chart khác/KQKD), raycast + DPR + resize + context-lost + fallback SVG 2D riêng + test mock WebGL → bảo trì 2 renderer song song quá đắt cho tính năng mô tả chưa đạt kiểm định.
   - Chênh lệch `priceBasis` & `partial`: `structureService.js:58` giữ nến `partial` khi gọi `/structure3/:symbol`, còn `TVChartPanel.tsx` truyền `bars` (có thể khác `limit` 1300 hoặc khác trạng thái làm mới so với `structure.data`). Dựng 3D mà không kiểm `priceBasis` + cắt đúng `asOf` sẽ làm **số liệu 3D lệch bảng số `Mtf3Panel` ngay bên cạnh**.
   - **Nhầm lẫn đơn vị `asOf` khi bấm điểm từ khung `W` / `M`**: `structure3` trả ngày phiên cuối kỳ cho nến `W/M` (`series.ts:50`), còn `TVChartPanel.tsx:2013-2016` (`jumpToDate`) so khớp **chính xác `b.date === date`** (với khung `W`, chart dùng **thứ Hai** `mondayOf(d)`!). Bắt buộc dùng bộ quy đổi giống `timeEventBarDate` (`TVChartPanel.tsx:2021-2038`).
4. **Dữ liệu hiện KHÔNG có sẵn**:
   - **RS xếp hạng tương đối (0–99, tiêu chí #8 Trend Template tr. 102)** → không vẽ giả, hiển thị rõ *"thiếu RS (#8)"*.
   - **Cơ bản / chất xúc tác (SEPA mục 2–3, tr. 46–47)** → ngoài phạm vi kỹ thuật 3D.
   - **Độ rộng / thị trường chung cho cảnh 3D** → không nhúng giả vào VCP/Quỹ đạo (nếu không truyền `benchmarkBars`).
   - **Elliott khi Phát lại** → `buildStructure3(..., { elliott: false })` (`TVChartPanel.tsx:421`).
   - **Nền giá ở khung `M`** → `compactBases3` (`bases.ts:175-182`) chỉ tính `D` và `W`.

---

# PHẦN 2 — KẾ HOẠCH HỢP NHẤT (ĐỦ ĐỂ GPT VIẾT MÃ)

## 2.1. Quyết định công nghệ vẽ: **MỘT khung Canvas 2D dùng chung `lib/kqkd/canvas3d.ts` (KHÔNG sửa)**

**Chốt phương án:** Dùng **Canvas 2D thuần** dựa trên `global-quanta/src/lib/kqkd/canvas3d.ts` (**không sửa một dòng nào**) cho **CẢ 3 góc nhìn**:
1. **`Đường hầm D/W/M`** (`tunnel`)
2. **`Phễu VCP`** (`vcp`)
3. **`Quỹ đạo chu kỳ`** (`trajectory`)

### Lý do chọn Canvas 2D thay vì `three.js`
- **Nhất quán tuyệt đối (sửa luôn lỗi của `TimeSpaceLayers.tsx:52-71`)**: cả 3 góc nhìn dùng **cùng một** hàm chiếu `project()`, cùng `DEFAULT_ROT`, cùng camera yaw/pitch/zoom, cùng hành vi chuột/bàn phím/tooltip.
- **Không thêm chi phí bundle & không có rủi ro WebGL**: 0 KB thư viện tải thêm (giữ nguyên triết lý `canvas3d.ts:2`), miễn nhiễm `webglcontextlost` trên mobile và giới hạn WebGL context khi mở nhiều tab nền.
- **Đủ dư ngân sách hiệu năng**: số phần tử thực tế mỗi cảnh nhỏ:
  - `Đường hầm D/W/M`: ≤ 260 nến × 3 khung (thực tế `W` ≈ 52, `M` ≈ 12 trong 252 phiên) → ~900–1.800 drawables.
  - `Phễu VCP`: ≤ 325 nến (`BASE.maxBars`, `bases.ts:11`) + ≤ 6 cung co → ~700–1.100 drawables.
  - `Quỹ đạo chu kỳ`: ≤ 500 điểm nối ống → ~600–1.000 drawables.
  - Thời gian vẽ Canvas 2D desktop `< 6 ms`/khung, mobile `< 14 ms`/khung; **0** vòng `requestAnimationFrame` thường trực.
- **Dễ kiểm thử & fallback**: không cần mock WebGL2; khi `getContext("2d") === null`, bảng số liệu tương đương bên phải vẫn đọc được đầy đủ.

### Giới hạn của `canvas3d.ts` (không sửa) và cách vượt cụ thể

| Giới hạn cứng của `canvas3d.ts` | Vị trí | Cách vượt (nằm trong module cảnh/UI mới, KHÔNG sửa `canvas3d.ts`) |
|---|---|---|
| Painter's algorithm chỉ sort theo trung bình độ sâu điểm (`depthOf`) | `canvas3d.ts:44-47` | (1) Chia các mặt/dải dài (thảm giai đoạn, mặt phẳng S/R, tường ngưỡng 52w) thành đoạn nhỏ theo trục X hoặc vẽ ở lớp nền riêng trước `renderScene()` với độ mờ thấp (`alpha ≤ 0.08`); (2) Mặc định tắt các mặt phẳng dễ cắt nhau (`S/R`, `swings`, `elliott`). |
| Không có thuộc tính `opacity` riêng, không hỗ trợ gradient | `canvas3d.ts:35-38,76-89` | Truyền màu dạng `rgba(r,g,b,a)` hoặc hex8; với cột KL mờ theo khoảng cách hoặc vệt đuôi quỹ đạo mờ dần theo tuổi, vẽ từng đoạn màu `rgba(...)` theo tỷ lệ `t ∈ [0,1]` (hoặc vẽ lớp phụ bằng `project()` sau `renderScene()`). |
| `Hit` chỉ có `{ x, y, id?, tip? }`, không có bán kính `r` riêng và không có callback `onClick` | `canvas3d.ts:42,87` | Dựng kèm `hitTargets: Record<string, SpaceHitTarget>` ở view-model. Sau khi `renderScene()` trả `hits: Hit[]`, giữ lại trong `hitsRef`. Trên `pointerMove` (hover) và `pointerUp` (nếu quãng kéo `< 5px`), tự tìm hit gần nhất thoả `dist ≤ target.radius` (mặc định `12px`, cảm ứng `18px`), rồi gọi tooltip / `onJumpDate`. |
| `fit()` cố định theo khối `[-1.22, 1.22] × [-1.05, 1.2] × [-1.22, 1.22]`; `fitMemo` không giới hạn kích thước | `canvas3d.ts:18-28` | Chuẩn hoá mọi toạ độ hình học vào đúng `[-1, 1]^3` (`floorY = -1`); làm tròn số nguyên `width/height` (và bước tối thiểu 1px qua `ResizeObserver`) để `fitMemo` không phình vô hạn. |
| Nhãn trục neo cứng (`x` ở `z=1.14`, `z` ở `x=1.08`, `y` ở `x=-1.06, z=-1`) và chữ cố định `10px`/`11px`; để sót `ctx.textBaseline = "middle"` | `canvas3d.ts:61-71,85` | Giữ `scene.axes.*.ticks` ngắn gọn (tối đa 2–5 nhãn/trục để không chồng); mọi vòng highlight điểm đang chọn/hover, mũi tên phá vỡ, nhãn ngưỡng pivot/52w vẽ ở **lớp overlay `drawSpaceOverlay(ctx, view, rot, W, H, selectedId)` gọi ngay sau `renderScene()`** dùng `project()` (luôn tự đặt lại `ctx.textBaseline` và `ctx.textAlign`). *(Chữ vẽ bên trong Canvas được miễn `lint:ui` CSS; mọi chữ DOM phải ≥ `11px`.)* |

**Kiến trúc 2 pass trong 1 `<canvas>`:**
1. `const hits = renderScene(ctx, scene, rot, W, H, theme);` (lõi `canvas3d.ts`)
2. `drawSpaceOverlay(ctx, overlay, rot, W, H, { hoverId, selectedId, font });` (dùng `project()` từ `canvas3d.ts` — vẽ dải mờ bóng, vòng tròn highlight điểm đang chọn/hover, đường dẫn nhãn ngưỡng không chồng nhau).

---

## 2.2. Nguồn dữ liệu chung & điều kiện khớp cơ sở giá (`dailyBars`)

Để **cả 3 góc nhìn** hoạt động chính xác (khắc phục lỗi thiếu `close`/`volume`/`atr` của `Structure3Doc` ở T-091):
- Cha (`TVChartPanel.tsx`) truyền thêm prop tuỳ chọn vào `Mtf3Panel`:
  - `dailyBars?: OhlcvBar[]` (nguồn `bars` sẵn có ở `TVChartPanel.tsx:146,206`).
  - `dailyPriceBasis?: PriceBasis | null` (nguồn `dataContext?.priceBasis` sẵn có ở `TVChartPanel.tsx:158`).
  - `onJumpDate?: (date: string) => void` (dùng bộ quy đổi `timeEventBarDate` / `jumpToDate` ở `TVChartPanel.tsx:2013-2049`).
- **Quy tắc làm sạch & khớp cơ sở giá (hàm thuần `prepareMtf3Bars`)**:
  1. **Loại nến chưa đóng**: lọc `!b.partial && b.close > 0 && b.high > 0 && b.low > 0` (để đồng nhất chống nhìn trước; ghi rõ cảnh báo nếu nến cuối của `bars` bị loại là nến đang hình thành).
  2. **Chống nhìn trước khi Phát lại**: nếu `replayDate != null`, cắt cứng `date <= replayDate` **trước** khi gọi `analyze3` / tính view-model.
  3. **Kiểm tra khớp `priceBasis`**:
     - `basisMatch = !doc.priceBasis || !dailyPriceBasis || doc.priceBasis === dailyPriceBasis`.
     - **Nếu `dailyBars` thiếu hoặc `!basisMatch`**:
       - **Đường hầm D/W/M**: chạy **chế độ suy giảm** từ `Structure3Doc` thuần (chỉ vẽ dải `EMA21/50/100/MA200`, thảm `S1–S4`, `Dow events` (có `close`!), `Nền/Pivot`, `S/R`, `Elliott waveEnd`; **ẩn** đường nối giá liên tục & tắt `yMode: "dev50Atr"`, hiện chú thích lý do *"Chưa có chuỗi ngày cùng cơ sở giá"*).
       - **Phễu VCP**: chạy **chế độ phác khung** từ `doc.bases.{D,W}` (`contractions`, `pivot`, `leftHigh`, `low`, `undercuts`, `breakout`), **ẩn** cột KL từng phiên trục Z và cờ phân phối `downClimax`, kèm chú thích.
       - **Quỹ đạo chu kỳ**: **vô hiệu** (hiện trạng thái trống + nút chuyển sang `Đường hầm D/W/M`), giải thích cần `dailyBars` cùng cơ sở giá ≥ 200 phiên.
  4. **Kiểm tra lệch `asOf`**: nếu `closedBars.at(-1).date !== doc.asOf` (ví dụ trong phiên `/structure3` có nến `partial` còn client đã bỏ), hiện dải thông báo nhỏ *"Nến ngày cuối: {closedLast} · Tài liệu cấu trúc: {doc.asOf}"* và cắt `asOf = min(closedLast, doc.asOf)` khi đối chiếu bảng.

---

## 2.3. Đặc tả chính xác từng góc nhìn

> **Nhãn bắt buộc trên thanh toolbar ở CẢ 3 góc nhìn**: **`MÔ TẢ · kiểm định MTF-v3 KHÔNG ĐẠT (H1–H6, 3.0.0-s6)`** (tooltip nêu ngắn gọn kết quả OOS từ `validation3.js:3`). Không dùng từ "MUA / BÁN / TÍN HIỆU ĐẠT".

---

### Góc nhìn 1 — `Đường hầm D/W/M` (`tunnel`)

- **Nguồn dữ liệu**:
  - Có `dailyBars` hợp lệ cùng `priceBasis`: chạy `analyze3(closedBars)` (reuse `frame.ts:19`), gộp `W/M` bằng `aggregate` (`series.ts:51`) và `closedIndex` (`series.ts:67-76`); kết hợp `doc.bases.levels` và `doc.elliott?.waveEnd` (nếu không Phát lại).
  - Fallback khi không có `dailyBars` hoặc lệch `priceBasis`: chỉ lấy `doc.ribbon.lines.{D,W,M}`, `doc.structure.frames.{D,W,M}`, `doc.bases`, `doc.elliott?.waveEnd`.
- **Công thức**:
  - *Có sẵn ở `mtf3/*`*: `EMA21/50/100/MA200`, `ATR14` (`ribbon.ts:43-44`), `dev50 = (close - ema50) / atr` (`ribbon.ts:60`), `over = ±3 ATR` (`ribbon.ts:7,86`), `swings`, `events` Dow (`structure.ts:16-140`), `stage` S1–S4 (`structure.ts:169-197`), `bases` (`bases.ts:81-172`), `levels` (`levels.ts:30-62`).
  - *Tham số mô tả bổ sung*:
    - `index100(p) = 100 * p / firstClose_D` (chuẩn hoá chung gốc `D` giống `TimeSpace3D.tsx:100`).
    - `dev50Atr(p) = (p - ema50_D_at(d)) / atr_D_at(d)` (chỉ bật khi có `dailyBars`; với `W/M` lấy `ema50/atr` của chính khung đó để tránh trộn thang ATR, ghi rõ *"so EMA50/ATR cùng khung"*).
    - Nối đường đứt đoạn khi gặp `null`/`NaN` (tuyệt đối **không nội suy** `MA200` khi thiếu).
- **Thang trục & chuẩn hoá**:
  - `X`: ngày lịch tuyến tính `[lo, hi]` → `[-1, 1]` theo phạm vi **`63 | 126 | 252`** phiên (mặc định `252`, đệm phải 3% cho nhãn `D/W/M`; bỏ +90 ngày lịch của `TimeSpace3D.tsx:83-89`).
  - `Y`: chế độ **`index100`** (mặc định) hoặc **`dev50Atr`** (`[-5, +5]` kẹp `clamp`) → `[-0.72, 0.88]`. Thảm giai đoạn đặt tại `y = -0.96`.
  - `Z`: `D = -0.78`, `W = 0`, `M = +0.78` (`TimeSpace3D.tsx:98`).
- **Màu & kích thước**:
  - Đường giá: `#79a8ff` (D), `#57d8c3` (W), `#c4a7ff` (M), dày `2.0px` (W/M `2.2px`) — khớp `TimeSpace3D.tsx:34-38`.
  - Ruy-băng MA: `EMA21 #3b82f6`, `EMA50 #facc15`, `EMA100 #a855f7`, `MA200 #fca5a5`, dày `1.1px` — khớp `RibbonStrip.tsx:6`.
  - Thảm sàn S1–S4: `S1 #94a3b8`, `S2 #34d399`, `S3 #fbbf24`, `S4 #fb7185` (alpha `0.45`).
  - Dải hỗ trợ/kháng cự (`levels`): `support rgba(52,211,153,0.14)`, `resistance rgba(251,113,133,0.14)`; độ dày theo `strength` (tắt mặc định để tránh painter's algorithm chồng lấp).
  - Sự kiện Dow: `CHOCH_UP/DOWN` chấm `r = 4`, `BOS_UP/DOWN` chấm `r = 3`, `BREAK_PROTECTED_LOW/PULLBACK_HIGH` hình vuông/chấm viền trắng.
  - Đường neo thẳng đứng tại `T` (hoặc `R` khi Phát lại): nét đứt `#f8fafc`.
- **Nhãn & chú thích**: Gắn nhãn ngắn `D / W / M` ở cạnh phải, `T` / `R` ở mốc cuối; ghi chú cạnh công thức: *"MTF-v3 dùng EMA21/50/100/MA200 (7 tiêu chí giá, thiếu RS #8 tr. 102)"*.
- **Bảng số liệu tương đương (cột)**:
  `Khung | Nến | Đóng cửa | Chỉ số | GĐ (tuổi) | Dow | Dải EMA (τ) | TT (x/7)`
  + danh sách `dl`: `Gốc = 100 (ngày)`, `AsOf / Phát lại`, `Đồng thuận 3 khung (align)`, `Mở rộng lồng khung (nested)`, `Nền D/W (footprint)`, `Cảnh báo thiếu MA200`.
- **Tooltip, hit-test & `onJumpDate`**:
  - Hover trên nến cuối/đỉnh đáy sóng/sự kiện Dow/điểm `waveEnd`: hiện `Khung · Ngày`, `Xác nhận` (nếu là swing), `Giá đóng cửa`, `Chỉ số / lệch EMA50 (ATR)`, `Loại sự kiện`.
  - Hit bán kính `12px` (chạm `18px`); **click** (không kéo `< 5px`) → khoá điểm đang chọn ở overlay + gọi `onJumpDate?.(date)`.
- **Thiếu dữ liệu (`n` nến)**:
  - `D < 20`: hiện trạng thái rỗng *"Chưa đủ nến ngày (cần ≥ 20)"*.
  - Khung nào `< 200` kỳ: bỏ đường `MA200`, ghi *"Chưa đủ 200 kỳ"* ở bảng số liệu.
  - `W` hoặc `M` `< 2` nến trong cửa sổ: vẽ chấm rời, không nối giả.
- **Phát lại & chống nhìn trước**: Cắt `bars` tới `replayDate`; dùng `closedIndex` cho `W/M`; lọc `confirmedDate <= asOf` cho mọi swing; **ẩn Elliott** khi `replaying === true`.
- **Test oracle cụ thể**:
  1. *Fixture tay 30 nến*: có `S2`, 1 sự kiện `CHOCH_UP`, 1 mức hỗ trợ; kiểm `firstClose_D → index100 === 100`, mọi toạ độ trong `[-1, 1]^3`, `MA200` toàn `null` → không sinh segment `MA200` (0 nội suy).
  2. *Biên `n`*: `n = 0, 1, 19, 63, 252, 260`; `elliott = { error: "x" }` và `null`; `dailyBars = undefined` (fallback) → không throw.
  3. *Prefix-invariance*: cắt `bars[0..k]` so với `bars[0..n]` lọc `asOf = bars[k].date` (chỉ phần không gồm Elliott) → mọi điểm đường giá, EMA, giai đoạn, sự kiện và swing có `confirmedDate <= asOf` khớp 100%.
  4. *Parity*: số liệu bảng tương đương khớp `doc.structure.context`, `doc.ribbon.context`, `doc.bases` trên snapshot 3 mã.

---

### Góc nhìn 2 — `Phễu VCP` (`vcp`)

- **Nguồn dữ liệu**:
  - Ưu tiên `dailyBars` hợp lệ cùng `priceBasis` (tính `analyze3(closedBars)` → `baseAt(frame, t)` ở `bases.ts:81-94`, chọn `tf: "D" | "W"`).
  - Fallback khi không có `dailyBars`: dựng phác khung từ `doc.bases.{D,W}` (không có cột KL từng phiên và không có `downClimax`).
- **Công thức**:
  - *Có sẵn ở `mtf3/*`*: `leftHigh`, `low`, `depth`, `contractions`, `vcp` (`vcpRatio: 0.75`, `bases.ts:10,109`), `pivot`, `dryUp` (10/50 **gồm `end`**, `bases.ts:112-113`), `breakout` (`≥ 1.4 × TB50[i-1]`, `bases.ts:150-153`), `undercuts` (`≤ 3` phiên, `bases.ts:115-123`), `vShape` (`>80% / <25%`, `bases.ts:125-126`), `baseCount` (đếm đỉnh `H` — `bases.ts:136-138`), `footprint` (`bases.ts:127-129`).
  - *Tham số mô tả bổ sung* (ghi rõ trên UI & code):
    - `volRatio[i] = volume[i] / SMA50(volume)[i-1]` (tránh tự bao gồm `i`; nếu `i < 50` dùng trung bình tối thiểu 20 phiên trước và đánh dấu `partial`; `< 20` hoặc `SMA === 0` → `null`).
    - `ratioToPrev[k] = depth[k] / depth[k-1]`; `meetsBookHalf = ratioToPrev[k] <= 0.55` *(tham số mô tả bổ sung cho ý định "~0,5×, lệch vài %", sách tr. **244** — không phải hằng số cứng trong sách)*.
    - `downClimaxBar[i]` *(tách khỏi việc suy diễn `AND` của T-091)*: đánh dấu 2 loại mô tả từ đầu `S2` hiện tại: (a) `"max-down"` = phiên/tuần có `(close - prevClose)/prevClose` âm nhất kể từ đầu `S2` (sách tr. **114**); (b) `"high-vol-down"` = giảm `≤ -2%` kèm `volRatio >= 2.0` *(tham số mô tả bổ sung)*.
    - `bigDemandBar[i]`: tăng `≥ +2%` (hoặc gap tăng) kèm `volRatio >= 3.0` *(tham số mô tả bổ sung, minh hoạ ý định "vài trăm % tới 1.000% TB", sách tr. **265**)*.
    - Mốc vùng sâu trên trục Y: **vùng kiến tạo sách `10%–35%`** (tr. **255**), **vạch `50%`** (`bases.ts:10 maxDepthFirst`), **vạch `60%`** (sách tr. **255**: hiếm khi mua mã giảm > 60%).
- **Thang trục & chuẩn hoá**:
  - `X`: chỉ số phiên/tuần trong nền `[start, end_or_breakout]` (giới hạn `BASE.maxBars = 325` phiên / `65` tuần) → `[-1, 1]`.
  - `Y`: `% so với đỉnh trái`: `(price / leftHigh - 1) * 100` (0% ở đỉnh, kẹp `[-max(40, ceil(|min|/10)*10), +15]`) → `[-1, 1]`.
  - `Z`: `volRatio` kẹp `[0, 4]` (chuẩn hoá `[-1, +1]`, hoặc cột vươn từ sàn `z = -1` tới `z = -1 + 2 * min(volRatio, 4) / 4`; giá trị `> 4` giữ trần và ghi nhãn thật ở tooltip).
- **Màu & kích thước**:
  - Mặt phẳng nền giá `z = -0.3` (hoặc `z = -1` sau cột KL để ít che khuất hơn trong painter's algorithm!): đường giá `#e2e8f0` (`2.0px`), tấm chắn vùng `10%–35%` màu `rgba(148,163,184,0.08)` (tránh tô xanh rực rỡ như tín hiệu mua!), vạch pivot đứt `#fbbf24`.
  - Cung nhịp co `T1…Tn`: nét cong/gãy nối `hi → lo` từng nhịp; màu `#94a3b8` nếu chưa thu hẹp, `#57d8c3` nếu đạt engine `≤ 0.75×`, viền nhấn `#f8fafc` nếu đạt `≤ 0.55×`.
  - Cột khối lượng 3D (`z` vươn lên hoặc dựng bằng đường/đoạn hộp mảnh ở lớp overlay): tăng thường `rgba(148,163,184,0.45)`, cạn cung (`volRatio ≤ 0.75`) `rgba(148,163,184,0.22)`, `bigDemand` `#38bdf8`, `max-down` / `high-vol-down` `#fb7185`.
  - Điểm `undercut`: hình thoi `#fbbf24` dưới đáy bị móc; cờ `vShape`: dải sọc cảnh báo cạnh phải nền + chữ *"Chữ V"*.
- **Nhãn bắt buộc riêng cho VCP**: Huy hiệu ngay đầu bảng số liệu bên phải: **`H3 ngoài mẫu: −2,80% [−5,31%; −0,46%] · KHÔNG ĐẠT`**.
- **Bảng số liệu tương đương (cột)**:
  - Thẻ tóm tắt: `Dấu chân (footprint)` · `Loại nền` · `Chiều dài` · `Độ sâu` · `KL 10/50 (gồm cuối)` · `Nền thứ N (theo đỉnh H)` · `Cảnh báo` (`vShape`, `>35%`, `>50%`, `>60%`).
  - Bảng nhịp co `T`: `Nhịp | Đỉnh (ngày) | Đáy (ngày) | Độ sâu | Tỷ lệ/nhịp trước | Sách ~0,5× (≤0,55) | Engine (≤0,75)`.
- **Tooltip, hit-test & `onJumpDate`**:
  - Hover lên cột KL / đỉnh–đáy nhịp `T` / điểm rũ bỏ / phá vỡ: hiện `Ngày`, `% so với đỉnh trái`, `Giá`, `KL/TB50` (và chú thích `>4×` nếu chạm trần), cờ `max-down` / `high-vol-down` / `bigDemand` / `undercut`.
  - Click → gọi `onJumpDate?.(date)`.
- **Thiếu dữ liệu**:
  - `base == null` (giá ở đỉnh mới hoặc `< 15` nến): hiện *"Chưa có vùng củng cố đang hình thành"*, gợi ý chuyển sang `Quỹ đạo chu kỳ`.
  - Toàn nền `volume <= 0` hoặc không có `dailyBars`: ẩn cột trục Z, ghi *"Không có dữ liệu khối lượng theo phiên"*.
- **Phát lại & chống nhìn trước**: Cắt `closedBars` tới `replayDate` trước khi chạy `baseAt` và `volRatio[i] = vol[i]/SMA50[i-1]`. Không dùng phiên sau `replayDate` cho `max-down`, `breakout`, hay `undercuts`.
- **Test oracle cụ thể**:
  1. *Fixture VIVO (tr. 246–247)*: nhịp `31% → 17% → 8% → 3%` → kiểm `ratioToPrev` `[null, 0.548, 0.471, 0.375]`, `meetsBookHalf` `[null, true, true, true]`, `footprint = "40W 31/3 4T"`, `pivot = hi_cuối`.
  2. *Fixture nén chữ V & `max-down`*: kiểm `vShape = true` và `downClimax` gắn đúng bar âm nhất trong `S2` (không bắt buộc trùng kỷ lục KL).
  3. *Biên*: `n = 0, 14, 15, 50, 326`; `volume = 0`; `leftHigh === 0` (tránh chia 0); `base == null`.
  4. *Prefix-invariance*: `buildVcpBasinModel(bars[0..k])` khớp tuyệt đối các bar `≤ k` khi cắt từ `bars` (kiểm `volRatio[i]` không bị đổi khi thêm bar `k+1`).
  5. *Parity*: `vcp`, `valid`, `pivot`, `dryUp`, `baseCount`, `breakout`, `footprint` khớp 100% với `compactBase(frame, baseAt(frame, n - 1))`.

---

### Góc nhìn 3 — `Quỹ đạo chu kỳ` (`trajectory`)

- **Nguồn dữ liệu**: Bắt buộc có `dailyBars` hợp lệ cùng `priceBasis`. Không hỗ trợ fallback từ `Structure3Doc` thuần (vì `Structure3Doc` thiếu chuỗi `high52/low52`, `atr`, `ma200` đầy đủ quá 260 nến và `stage[]` từng phiên).
- **Công thức**:
  - *Có sẵn ở `mtf3/*`*: `ma200` (`ribbon.ts:43`), `atr14` (`ribbon.ts:44`), `stage` S1–S4 và `stageAge` (`structure.ts:169-197`), `trendTemplateAt` 7 tiêu chí (`structure.ts:143-161`, `hiLoWindow = 252`, `slope200Len = 20`).
  - *Tham số mô tả bổ sung* (tính trượt lùi trên `bars[0..t]`):
    - `pos52[t] = (close[t] - lo252[t]) / (hi252[t] - lo252[t])` (`null` nếu `hi252 === lo252` hoặc số nến `< 120`, khớp `structure.ts:149`; nếu `120 ≤ len < 252` gắn cờ `partialWindow = true`).
    - `dev200Atr[t] = (close[t] - ma200[t]) / atr[t]` (`null` khi thiếu `ma200` hoặc `atr <= 0`).
    - `slope1m[t] = ma200[t] / ma200[t - 20] - 1` (theo `STRUCT.slope200Len = 20`, `structure.ts:7,178`).
    - `slope5m[t] = ma200[t] / ma200[t - 100] - 1` *(tham số mô tả bổ sung cho ý định *"tối thiểu 4–5 tháng"*, sách tr. **102** #3)*.
- **Thang trục & chuẩn hoá**:
  - `X`: `pos52` `[0, 1]` → `[-1, 1]` (2 vách đứng tham chiếu mờ: `0.30` = *minh hoạ vị trí 30% đáy→đỉnh — lưu ý tách biệt với điều kiện thật `close ≥ 1.3 × low52`!*, **KHÔNG** vẽ vách đứng sai bản chất toán học!).
    > [!WARNING]
    > **Bẫy toán học ở T-091 B.1 đã bị phát hiện!** Điều kiện #6 sách tr. 102 là `close ≥ 1.30 × lo52` và #7 là `close ≥ 0.75 × hi52`. Trong hệ toạ độ `pos52 = (close - lo52)/(hi52 - lo52)`, hai ngưỡng đó **KHÔNG cố định** ở `0.30` và `0.75` — chúng phụ thuộc tỷ số `hi52 / lo52`! Vì vậy **chỉ vẽ đường tham chiếu 0.30/0.75 cho `pos52` của riêng phiên hiện tại `T`** (tính động `x6 = (1.3*lo52 - lo52)/(hi52 - lo52)` và `x7 = (0.75*hi52 - lo52)/(hi52 - lo52)` kẹp `[0,1]`), hoặc ghi chú rõ trên trục!
  - `Y`: `dev200Atr` kẹp `[-6, +6]` (chế độ phụ: `templateScore` `0..7` → `[-1, 1]`).
  - `Z`: `slope1m` kẹp `[-0.08, +0.08]` (hoặc `slope5m` kẹp `[-0.25, +0.25]` khi người dùng bật kênh `5 tháng`).
  - Cửa sổ hiển thị quỹ đạo: **`126 | 252 | 500`** phiên (mặc định `252`).
- **Màu & kích thước**:
  - Đường quỹ đạo nối các phiên `t`, tô theo `stage[t]` (`S1 #94a3b8`, `S2 #34d399`, `S3 #fbbf24`, `S4 #fb7185`); **độ đậm tăng dần từ quá khứ (`alpha = 0.22`) tới hiện tại (`alpha = 1.0`, độ dày `1.2px → 2.6px`)**.
  - Điểm hiện tại `T` (hoặc `R`): vòng trắng `#f8fafc` `r = 5`.
- **Bảng số liệu tương đương (cột)**:
  - Thẻ vị trí hiện tại: `Vị trí biên 52w` · `Lệch MA200 (ATR)` · `Dốc MA200 1 tháng / 5 tháng` · `GĐ hiện tại (tuổi)` · `Trend Template (x/7)`.
  - Danh sách 8 dòng tiêu chí Trend Template (lấy trực tiếp `trendTemplateAt`, ✓ / ✗ từng dòng + ghi chú rõ **`#8 RS (IBD ≥ 70): chưa có dữ liệu`** và *`EMA21/50/100` thay `MA50/150` của sách tr. 102*).
  - Bảng điểm mốc gần đây (`Ngày | GĐ | pos52 | Lệch MA200 | Dốc MA200 | Điểm TT`, mặc định rút gọn 12 dòng đại diện hoặc gập `<details>`).
- **Tooltip, hit-test & `onJumpDate`**: Hover điểm quỹ đạo hiện `Ngày`, `GĐ`, `pos52`, `Lệch MA200 (ATR)`, `Dốc 1T / 5T`, `TT x/7`. Click → gọi `onJumpDate?.(date)`.
- **Thiếu dữ liệu**:
  - `bars < 120`: chưa vẽ được, hiện trạng thái rỗng rõ lý do.
  - `120 ≤ bars < 200`: không có `MA200`, hiển thị cảnh báo *"Chưa đủ 200 phiên để tính MA200 / quỹ đạo Y–Z"*.
  - `200 ≤ bars < 252`: vẽ quỹ đạo, gắn nhãn *"Biên độ tạm tính trên N phiên (< 252)"*.
  - `slope5m`: nếu `t < 300`, để `null` và ghi *"Cần ≥ 300 phiên cho dốc 5 tháng"*.
- **Phát lại & chống nhìn trước**: Cắt `closedBars` tới `replayDate` trước khi chạy `analyze3` và vòng trượt `lo252/hi252`.
- **Test oracle cụ thể**:
  1. *Fixture 4 giai đoạn tuần tự*: kiểm quỹ đạo chuyển qua `S1 → S2 → S3 → S4` và toạ độ `Y` đổi dấu đúng quanh `MA200`, `Z` đổi dấu đúng theo `slope1m`.
  2. *Biên động ngưỡng #6/#7*: fixture `lo52 = 10, hi52 = 20` → `1.3*10 = 13` (`x6 = 0.30`), `0.75*20 = 15` (`x7 = 0.50`); fixture `lo52 = 10, hi52 = 50` → `x6 = 0.075`, `x7 = 0.6875` (bắt đúng bẫy toán học!).
  3. *Biên `n`*: `n = 0, 119, 199, 251, 300, 500`; `hi52 === lo52` (giá trần/sàn phẳng) → `pos52 = null`, không chia 0 / `NaN`.
  4. *Prefix-invariance*: `buildCycleTrajectoryModel(bars[0..k])` khớp từng phần tử với lát `[0..k]` của `buildCycleTrajectoryModel(bars)`.
  5. *Parity*: tại `t = n - 1`, `stage`, `stageAge`, `templateScore` khớp 100% với `buildStructure3(bars)`.

---

## 2.4. Cờ tính năng (theo đúng khuôn `timeCenterV2`)

Đề xuất **MỘT cờ duy nhất**: **`mtf3Space3d`** (env `FEATURE_MTF3_SPACE_3D`, mặc định **`false`**).

- **Gateway**:
  - `global-quanta/backend/src/market/featureFlags.js:64-66`: thêm `mtf3Space3d: "FEATURE_MTF3_SPACE_3D"` vào `FEATURE_ENV`, `mtf3Space3d: false` vào `FEATURE_DEFAULTS`, cập nhật JSDoc `@returns` dòng `72`.
  - `global-quanta/backend/src/routes/market.js:663-666`: route `/api/market/features` tự trả thêm `mtf3Space3d` (không cần sửa logic route!).
  - `global-quanta/backend/test/featureFlags.test.js:7-26`: cập nhật 4 assertion `assert.deepEqual` + thêm 1 test `FEATURE_MTF3_SPACE_3D`.
- **Frontend**:
  - `global-quanta/src/hooks/useMarketFeatures.ts:20-28`: thêm `mtf3Space3d: boolean` vào `MarketFeatures`, `mtf3Space3d: false` vào `FEATURES_DEFAULT`, `mtf3Space3d: body.mtf3Space3d === true` vào `parseMarketFeatures`.
- **Cơ chế an toàn khi cờ TẮT**:
  - `Mtf3Panel.tsx` giữ **đúng 5 tab cũ**, **không** render tab thứ 6, **không** nạp chunk `StructureSpace3D`, DOM **y hệt `main`**.

---

## 2.5. Hợp đồng kiểu TypeScript chính xác

```ts
import type { OhlcvBar } from "../../ta-command-center/types";
import type { PriceBasis } from "../../../hooks/useTaSeries";
import type { DowEvent, Stage4, Structure3Doc, Tf3 } from "../../../hooks/useStructure3";
import type { P3, Scene } from "../../kqkd/canvas3d";

export type Mtf3SpaceMode = "tunnel" | "vcp" | "trajectory";
export type TunnelLayerKey = "ribbon" | "stage" | "base" | "levels" | "dow" | "swings" | "elliott";

export interface Mtf3SpaceInput {
  doc: Structure3Doc;
  dailyBars?: readonly OhlcvBar[];
  dailyPriceBasis?: PriceBasis | null;
  replayDate?: string | null;
  mode: Mtf3SpaceMode;
}

export interface Mtf3SpaceOpts {
  range: 63 | 126 | 252 | 500; // tunnel: 63|126|252; trajectory: 126|252|500
  yMode: "index100" | "dev50Atr" | "templateScore";
  frames: Record<Tf3, boolean>;
  layers: Record<TunnelLayerKey, boolean>;
  vcpTf: "D" | "W";
  slopeWindow: "1m" | "5m";
  showBookBand: boolean;
  showClimax: boolean;
}

export interface SpaceHitTarget {
  id: string;
  date: string;
  tf: Tf3;
  confirmedDate?: string;
  radius: number;
  title: string;
  lines: string[];
  jumpable: boolean;
}

export interface SpaceOverlaySegment {
  from: P3;
  to: P3;
  color: string;
  width: number;
  dash?: number[];
}

export interface SpaceOverlayRing {
  id: string;
  p: P3;
  r: number;
  stroke: string;
  fill?: string;
  label?: string;
}

export interface Mtf3SpaceScene {
  mode: Mtf3SpaceMode;
  scene: Scene;
  overlay: {
    segments: SpaceOverlaySegment[];
    rings: SpaceOverlayRing[];
  };
  hitTargets: Record<string, SpaceHitTarget>;
  meta: {
    degraded: boolean;
    degradedReason: string | null;
    asOfUsed: string | null;
    basisMismatch: boolean;
    partialBarDropped: boolean;
    missingMa200: Tf3[];
    validationLabel: string;
  };
  table: TunnelTableData | VcpTableData | TrajectoryTableData;
}

export interface TunnelTableData {
  kind: "tunnel";
  firstDate: string;
  firstCloseD: number | null;
  align: number | null;
  nested: "up" | "down" | null;
  rows: {
    tf: Tf3; bars: number; close: number | null; index100: number | null;
    stage: Stage4; stageAge: number; dowLabel: string; order: number | null;
    templateScore: number; templateTotal: number; ma200Missing: boolean;
    lastEvent: { type: DowEvent; date: string; label: string } | null;
  }[];
  bases: { tf: "D" | "W"; footprint: string; valid: boolean; baseCount: number | null }[];
}

export interface VcpTableData {
  kind: "vcp";
  tf: "D" | "W";
  available: boolean;
  footprint: string | null;
  patternLabel: string | null;
  bars: number;
  depthPct: number | null;
  dryUp: number | null;
  vcpEngine: boolean;
  vShape: boolean;
  valid: boolean;
  baseCount: number | null;
  undercutCount: number;
  hasVolume: boolean;
  warnings: string[];
  arcs: {
    label: string; hiDate: string; hi: number; loDate: string; lo: number;
    depthPct: number; ratioToPrev: number | null;
    meetsBookHalf: boolean | null; // tham số mô tả bổ sung <= 0.55 (tr. 244)
    meetsEngine: boolean | null;   // <= 0.75 (bases.ts:10)
  }[];
}

export interface TrajectoryTableData {
  kind: "trajectory";
  available: boolean;
  windowUsed: number;
  partialWindow: boolean;
  missingRsNote: true;
  current: {
    date: string; stage: Stage4; stageAge: number;
    pos52: number | null; dev200Atr: number | null;
    slope1m: number | null; slope5m: number | null;
    score: number; checks: { key: string; ok: boolean | null; text: string }[];
  } | null;
  recentRows: { date: string; stage: Stage4; pos52: number | null; dev200Atr: number | null; slope1m: number | null; score: number }[];
}
```

---

## 2.6. Danh sách tệp mới / sửa & kế hoạch PR

### Tệp mới (dưới quyền Claude theo `AGENTS.md` §3; test trong `global-quanta/tests/` thuộc GPT)
- `global-quanta/src/lib/ta-command-center/chart/mtf3Space/prepareBars.ts` — lọc `!partial`, cắt `replayDate`, kiểm `priceBasis`, đối chiếu `asOf`.
- `global-quanta/src/lib/ta-command-center/chart/mtf3Space/tunnelScene.ts` — dựng `Mtf3SpaceScene` góc nhìn `Đường hầm D/W/M`.
- `global-quanta/src/lib/ta-command-center/chart/mtf3Space/vcpScene.ts` — dựng `Mtf3SpaceScene` góc nhìn `Phễu VCP`.
- `global-quanta/src/lib/ta-command-center/chart/mtf3Space/trajectoryScene.ts` — dựng `Mtf3SpaceScene` góc nhìn `Quỹ đạo chu kỳ`.
- `global-quanta/src/lib/ta-command-center/chart/mtf3Space/index.ts` — bộ điều phối `buildMtf3SpaceScene(input, opts)` + types.
- `global-quanta/src/lib/ta-command-center/chart/mtf3Space/overlay.ts` — vẽ lớp phụ bằng `project()` sau `renderScene()` + hit-test.
- `global-quanta/src/components/MainTabs/TaVnIndex/mtf3/StructureSpace3D.tsx` — vỏ 2 cột + bộ chọn 3 chế độ (giống `TimeSpaceLayers.tsx` + `TimeSpace3D.tsx`), `React.lazy`.
- `global-quanta/src/components/MainTabs/TaVnIndex/mtf3/structureSpace3D.css` — style 100% theo token `--q-*`, 0 vi phạm `lint:ui`.
- Test (do GPT viết vào `global-quanta/tests/`): `mtf3Space.test.ts` (oracle tay, biên `n`, prefix-invariance, parity, fallback thiếu `dailyBars`, bẫy toán học `x6/x7`).

### Tệp sửa tối thiểu
- `global-quanta/backend/src/market/featureFlags.js` — thêm `mtf3Space3d: "FEATURE_MTF3_SPACE_3D"` (mặc định `false`).
- `global-quanta/backend/test/featureFlags.test.js` — cập nhật assertion `deepEqual` + test cờ mới.
- `global-quanta/src/hooks/useMarketFeatures.ts` — thêm `mtf3Space3d`.
- `global-quanta/src/components/MainTabs/TaVnIndex/mtf3/Mtf3Panel.tsx` — thêm prop tuỳ chọn `dailyBars?`, `dailyPriceBasis?`, `onJumpDate?`; chỉ khi `useMarketFeatures().mtf3Space3d === true` mới hiện tab thứ 6 **`Mô phỏng 3D`** (lazy load). *(Không đụng 5 tab cũ, không đụng `canvas3d.ts`, không đụng `mtf3/*` engine.)*
- `global-quanta/src/components/MainTabs/TaVnIndex/TVChartPanel.tsx` — tại dòng `2054` truyền thêm `dailyBars={bars}`, `dailyPriceBasis={dataContext?.priceBasis ?? null}`, `onJumpDate={(d) => { const target = timeEventBarDateForMtf(d); if (target) jumpToDate(target); }}` *(tách hàm nhỏ không phụ thuộc `timeCenterV2`!)*.

### Lộ trình PR (4 PR nhỏ, an toàn)
1. **PR1 (Cờ + Dữ liệu thuần)**: `featureFlags.js`, `useMarketFeatures.ts`, `featureFlags.test.js`, `mtf3Space/{prepareBars,tunnelScene,vcpScene,trajectoryScene,overlay,index}.ts` + unit tests oracle/biên/prefix-invariance/parity.
2. **PR2 (UI 3D 2 cột)**: `StructureSpace3D.tsx`, `structureSpace3D.css`, test DOM/component (chuyển chế độ, bàn phím, hover/click, reduced-motion, fallback khi `getContext("2d") === null`).
3. **PR3 (Tích hợp sau cờ)**: `Mtf3Panel.tsx` + `TVChartPanel.tsx` (cờ tắt = DOM y như `main`, lazy chunk không tải).
4. **PR4 (Kiểm chứng)**: Playwright E2E (3 chế độ, click nhảy ngày, Phát lại chống nhìn trước, mobile 390px) + `node scripts/ui-lint.mjs` + `npx tsc --noEmit`.

---

## 2.7. Ngân sách hiệu năng

| Hạng mục | Ngân sách | Cách kiểm |
|---|---|---|
| Chunk chính (khi cờ TẮT hoặc chưa mở tab 3D) | `≤ 1 KB` gzip | `npm run build` so sánh kích thước bundle chính |
| Chunk lazy `StructureSpace3D` (0 thư viện mới) | `≤ 20 KB` gzip | Kích thước chunk sinh ra bởi `vite build` |
| Thời gian dựng cảnh thuần (`buildMtf3SpaceScene`, 500 nến) | `≤ 10 ms` desktop | Benchmark nhỏ trong test / DevTools Performance |
| Thời gian 1 khung vẽ (`renderScene` + `drawSpaceOverlay`) | `≤ 10 ms` desktop, `≤ 16 ms` mobile | Không có `requestAnimationFrame` lặp thường trực |
| Bộ nhớ heap tăng thêm | `≤ 4 MB` | Snapshot DevTools trước/sau khi chuyển qua lại 3 chế độ |

---

## 2.8. Giao diện, truy cập (a11y) & tuân thủ `lint:ui`

- **Bố cục 2 cột giống `TimeSpace3D.tsx` (`10.png`)**:
  - **Hàng tiêu đề**: `Mô phỏng 3D cấu trúc` · huy hiệu `MÔ TẢ · kiểm định MTF-v3 KHÔNG ĐẠT` · **bộ chọn 3 chế độ** (`Đường hầm D/W/M` · `Phễu VCP` · `Quỹ đạo chu kỳ`, kiểu `role="group"` `aria-pressed` giống `TimeSpaceLayers.tsx:524-546`) · nút `− / 100% / + / Đặt lại`.
  - **Hàng điều khiển theo chế độ**:
    - `Đường hầm`: phạm vi `63 / 126 / 252 phiên`, trục Y `Chỉ số 100 / Lệch EMA50 (ATR)`, chip khung `D / W / M` và lớp (`Dải MA`, `GĐ S1–S4`, `Nền · Pivot`, `Dow` bật sẵn; `S/R`, `Sóng`, `Elliott` tắt sẵn).
    - `Phễu VCP`: khung `D / W`, chip `Vùng sách 10–35%`, `Đánh dấu giảm mạnh / cầu lớn`.
    - `Quỹ đạo`: cửa sổ `126 / 252 / 500 phiên`, trục Y `Lệch MA200 (ATR) / Điểm TT`, trục Z `Dốc 1 tháng / Dốc 5 tháng`.
  - **Cột trái (~64%)**: `<canvas>` nền `var(--q-bg)` + tooltip DOM nổi + `figcaption` hướng dẫn & lưu ý khác biệt so với sách.
  - **Cột phải (~36%)**: bảng số liệu tương đương (có `caption`, `scope="col"`), danh sách `dl` chỉ số chính, chú giải màu swatch `7×7px`, cảnh báo kiểm định (`H3 −2,80%` ở VCP; *engine `3.0.0-s6` vs `3.1.0-s6`* ở tooltip nhãn).
- **A11y & chuyển động**: `role="img"`, `tabIndex={0}`, `aria-label`, `aria-describedby` trỏ tới `figcaption` + `id` bảng số liệu; `Arrow*` xoay, `+/-` zoom, `Home/0` đặt lại, `Escape` blur trả cuộn cho trang; wheel zoom chỉ khi canvas focus hoặc giữ `Shift`; `prefers-reduced-motion: reduce` giảm độ nhạy kéo `0.7`.
- **Điện thoại (`< 900px` dùng `@container`, khớp `timeCenter.css:674-715`)**: 1 cột dọc, canvas cao `300px` (`touch-action: none`), bảng số liệu cuộn ngang ở dưới, chip lọc phụ gập trong `<details>`.
- **Tuân thủ `scripts/ui-lint.mjs:17-31` (0 vi phạm mới)**:
  - **KHÔNG** dùng `text-q-accent*`, `text-sky-*`, `text-cyan-*`, `text-[#79a8ff]` (`accent-text` = 0).
  - Cỡ chữ CSS `≥ 11px` (`tiny-text` = 0, `text-10px` = 0).
  - **KHÔNG** dùng `uppercase` / `tracking-wide*`, **KHÔNG** `linear-gradient` / `radial-gradient`, **KHÔNG** `bg-slate-800/900/950`, **KHÔNG** mã màu nền/vàng hệ cũ (`#0B0F19`, `#0E131F`, `#161D2E`, `#E8B84B`, `#F5CE72`).
  - Dùng token `var(--q-surface-1/2/3)`, `var(--q-line-2/3)`, `var(--q-text/text-2/text-3)`, `var(--q-bg)`. Màu dữ liệu chỉ nằm trong Canvas 2D và ô swatch chú giải.

---

## 2.9. Danh sách "Điều chưa chắc" & phép kiểm Claude cần chạy

| Điều chưa chắc | Rủi ro nếu bỏ qua | Phép kiểm Claude cần chạy |
|---|---|---|
| **`bars` ở `TVChartPanel.tsx:146` có bao gồm nến `partial` trong phiên hay không, và `limit` có khác `1300` của `structureService.js:57`?** | Lệch `asOf` / số liệu giữa bảng 3D (chạy trên `bars`) và bảng `Mtf3Panel` (chạy từ `/structure3/:symbol`). | Kiểm caller truyền `bars` vào `TVChartPanel` (tìm `useTaSeries` trong `TaVnIndex`); chạy thử khi `expectsLiveTicks()` bật xem `bars.at(-1).partial` và đối chiếu `doc.priceBasis === dataContext.priceBasis`. |
| **Có nên sửa `structureService.js:58` để lọc `!b.partial` (đồng bộ với `scanStructure` dòng `126`)?** | Ngoài phạm vi PR 3D nhưng ảnh hưởng trực tiếp độ ổn định trong phiên. | So kết quả `analyze3` với/không có `!b.partial` trên 1 mã trong phiên; quyết định giữ nguyên hay tách PR riêng cho Gateway. |
| **Độ dày/mật độ thực tế của `doc.bases.levels` trên production (`lo === hi` hay vùng rộng)** | Có thể tạo mặt S/R quá mỏng hoặc quá dày gây nhiễu khi bật lớp `S/R` ở Đường hầm. | Gọi thực tế hoặc inspect snapshot `/api/market/structure3/FPT` (và 2 mã khác) xem phân bố `hi - lo` so với `close`. |
| **Tốc độ thật của `analyze3(closedBars)` trên 500–1.300 nến ngày trên main thread** | Nếu `analyze3` mất > 30–50 ms khi đổi mã trên máy yếu, cần bọc `useDeferredValue` hoặc cân nhắc Worker. | Chạy benchmark Node/Vitest (hoặc DevTools CPU throttle 4×) với `bars.length = 252, 500, 1300` trên `analyze3` + `buildMtf3SpaceScene`. |
| **Lệch phiên bản `3.0.0-s6` (`validation3.js:3`) vs `3.1.0-s6` (`version.ts:1`)** | Người dùng hiểu nhầm H1–H6 đã chạy trên bản `CHoCH↓` mới. | Kiểm `git log` của `structure.ts` quanh 26/11/2026 và chốt câu chữ ghi chú chuẩn trên UI. |
| **Vấn đề `baseCount` ở `bases.ts:132-138`** | Nhãn *"Nền thứ N của GĐ2"* có thể phóng đại số nền vì đếm đỉnh `H`. | Rà soát 3 mã có xu hướng GĐ2 dài (`FPT`, `HPG`, …) so số lần nền thực thụ vs `baseCount` hiện tại; cân nhắc giữ chú thích thật hay sửa engine trong việc riêng. |
| **Trình duyệt/Playwright `lint:ui` & `ui-exempt.json`** | Tệp mới `structureSpace3D.css` / `StructureSpace3D.tsx` nếu vô tình dùng màu `#0B0F19` hoặc `text-[10px]` sẽ phá trần. | Chạy `cd global-quanta && node scripts/ui-lint.mjs` và `npx tsc --noEmit` sau PR1–PR3; đảm bảo `0` quy tắc tăng. |
| **Bản gốc tiếng Anh mục #7 Trend Template (tr. 102)** | Bản Việt in ngược chữ *"ít nhất là 25%"* so với *"càng gần đỉnh mới càng tốt"*. | Đã xác nhận `structure.ts:159` dùng đúng `c >= 0.75 * hi` (cách đỉnh ≤ 25%); ghi chú rõ là *"theo bản gốc tiếng Anh: cách đỉnh 52w ≤ 25%"* nếu hiển thị trích dẫn sách. |
| **Ảnh sách đính kèm thiếu tr. 39–40 và tr. 83–85; tr. 241 khuyết một con số điều chỉnh tối thiểu** | Không kiểm chứng được phần mở đầu Ch.3/Ch.5 và con số khuyết ở tr. 241. | Không trích dẫn nội dung từ các trang khuyết và không đoán con số ở tr. 241. |
