<!-- T-091 · Antigravity CLI agy effort high · 2026-12-20 07:14 UTC · 292s · 1 lượt · 236179 token · cố vấn chỉ đọc; Claude kiểm lại trước khi áp dụng -->

> [!NOTE]
> Đây là báo cáo **chỉ đọc** cho việc **T-091** (không sửa/tạo/xoá tệp, không chạy lệnh). Do cả 6 giả thuyết kiểm định đặt trước **MTF-v3 (H1–H6)** hiện đều **`KHÔNG ĐẠT`** (xem ảnh `9.png` và `DecisionCard.tsx:24`), mọi thành phần mô phỏng 3D trong cả hai kế hoạch đều phải gắn nhãn trung thực **“Mô tả, chưa kiểm định”** / **“MÔ TẢ · kiểm định MTF-v3 KHÔNG ĐẠT”**, tuyệt đối không trình bày như tín hiệu mua/bán.

---

# Phần 0. Hiện trạng mã nguồn & Quy tắc rút ra từ sách (bản quét)

## 0.1. Đối chiếu hiện trạng từ 2 ảnh đính kèm & mã nguồn
- **Bảng “Cấu trúc MTF v3” hiện tại (`9.png`)**:
  - `Mtf3Panel.tsx:120-189` gồm tiêu đề, 3 nút **Lớp vẽ trên biểu đồ chính** (`Tổng quan` / `Giao dịch` / `Chuyên sâu`, `Mtf3Panel.tsx:131-137`, `structure3Scene.ts:14-19`), thanh **Phát lại** (`ReplayBar`, `Mtf3Panel.tsx:30-51`, chạy lại `buildStructure3` trên trình duyệt, **không có Elliott** `Mtf3Panel.tsx:142,158`), và **5 tab con** (`Tóm tắt`, `Xu hướng · Dow`, `Elliott`, `Nền · mức giá`, `Kiểm định`, `Mtf3Panel.tsx:21-23`).
  - Engine hiện tại (`version.ts:1`: `3.1.0-s6`) chạy trên `Structure3Doc` (`useStructure3.ts:36-49`), mặc định cắt cửa sổ vẽ **`260` nến/khung** (`doc.ts:12`, `ribbon.ts:154`, `frame.ts:115`).
  - Số liệu tab **Kiểm định** trên `9.png` (VNDirect 2013→2026, 546 mã kể cả 12 mã huỷ niêm yết, IS ≤ 2020, OOS ≥ 2021, phí 0,6%, BH-FDR q = 0,10): **H1** `+1,03% [-0,47%; +2,64%] n 845`, **H2** `-1,81% [-5,42%; +1,49%] n 47`, **H3** `-2,80% [-5,31%; -0,46%] n 76`, **H4** `+0,08% [-0,71%; +0,86%] n 1058`, **H5** `+0,86% [-0,40%; +2,16%] n 565/672`, **H6** `-2,61% [-5,24%; +0,22%] n 45` → **6/6 KHÔNG ĐẠT**. Lợi suất vượt trội 20p theo giai đoạn ngày (chỉ MÔ TẢ): GĐ1 `+0,29% / -0,04%`, GĐ2 `+0,61% / +0,17%`, GĐ3 `-0,78% / -0,19%`, GĐ4 `-0,93% / -0,14%`. Sổ M1: `0/120 phiên đã chấm · 20 phiên chờ đủ 20 phiên`.
- **Bảng mô phỏng 3D “Cấu trúc thời gian” mẫu (`10.png`)**:
  - `TimeSpace3D.tsx:555-892`: bố cục **2 cột** (canvas 3D bên trái + bảng số liệu & chú giải bên phải), thanh công cụ trên cùng gồm tiêu đề, nút chọn phạm vi (`63 / 126 / 252 / 750 phiên`, `TimeSpace3D.tsx:41`), `− / 100% / + / Đặt lại`.
  - Dùng bộ vẽ dùng chung `global-quanta/src/lib/kqkd/canvas3d.ts:1-122` (`DEFAULT_ROT = { yaw: -0.62, pitch: -0.38, zoom: 1 }`, `CAM = 5`, painter’s algorithm `depthOf`, hỗ trợ `poly | line | dot | text`). Có `useReducedMotion()` (`TimeSpace3D.tsx:314-316`), không tự xoay/không animation loop, wheel zoom chỉ bật khi canvas đang focus hoặc giữ `Shift` (`TimeSpace3D.tsx:417-420`), điều khiển bàn phím mũi tên / `+-` / `Home` / `0` / `Escape` (`TimeSpace3D.tsx:501-553`). **Chưa có bấm điểm → nhảy tới nến**.
  - Lưu ý `TimeSpaceLayers.tsx` (`TimeSpace3D.tsx:881-891`) chuyển giữa 3 lớp (`Giá D/W/M`, `Nhịp cùng pha`, `Tháng × năm`) nhưng lớp SVG phụ (`TimeSpaceLayers.tsx:591-621`) dùng bộ chiếu khác `canvas3d.ts`.
  - **Giới hạn cứng của `canvas3d.ts` (không sửa tệp này)**: `renderScene` (`canvas3d.ts:50-94`) chỉ xếp z-order theo trung bình độ sâu điểm (`depthOf`, `canvas3d.ts:44-47`), không có `opacity` riêng ngoài chuỗi `rgba(...)`, không có gradient, `Hit` không có bán kính `r` riêng hay callback `onClick`, `fit()` cố định theo khối `[-1.22, 1.22] x [-1.05, 1.2] x [-1.22, 1.22]` (`canvas3d.ts:19-28`), và nhãn trục Z luôn neo ở `x = 1.08` (`canvas3d.ts:62`). Tuy nhiên `project()` (`canvas3d.ts:30-33`) được export công khai nên có thể vẽ lớp 2D bổ sung ngay sau `renderScene()` nếu cần.
- **Lưu ý sẵn có trong `package.json:19,25`**: repo **đã cài sẵn `three@^0.187.0` và `@types/three@^0.187.0`**.
- **Ràng buộc `lint:ui` (`scripts/ui-lint.mjs:17-28`)**: cấm tăng vượt trần 10 quy tắc, đáng chú ý nhất là **`accent-text`** (cấm `text-q-accent`, `text-q-accent-strong`, `text-[#79a8ff]`, `text-sky-*`, `text-cyan-*`), `text-10px`, `tiny-text` (<10px), `uppercase`/`tracking-wide*`, `gradient`, `slate-surface` (`bg-slate-800/900/950`), `legacy-surface-hex`, `legacy-gold*`.

## 0.2. Quy tắc cấu trúc rút ra từ sách *Giao dịch như một phù thủy chứng khoán* (Mark Minervini)

> [!IMPORTANT]
> **Cảnh báo lệch số trang giữa tên tệp ảnh và số trang IN thật trên đầu trang sách** (đã đọc trực tiếp từng trang):
> - Chương 3 (`c3-pdf045-in039.jpg` → `c3-pdf060-in054.jpg`): **trang IN thật = `in + 2`** (thực tế là tr. **41–56**, gồm cả đầu Ch.4 tr. 55–56; không có tr. 39–40).
> - Chương 5 (`c5-pdf089-in083.jpg` → `c5-pdf124-in118.jpg`): **trang IN thật = `in + 3`** (thực tế là tr. **86–121**, gồm cả đầu Ch.6 tr. 119–121; không có tr. 83–85).
> - Chương 10 (`c10-pdf237-in231.jpg` → `c10-pdf266-in260.jpg`): **trang IN thật = `in + 6`** (thực tế là tr. **237–266**).
> Dưới đây mọi trích dẫn dùng **SỐ TRANG IN THẬT** trên mặt trang sách.

| Nhóm quy tắc | Nội dung thật sự trong sách | Trang IN | Đối chiếu với `mtf3/*` hiện có |
|---|---|---|---|
| **SEPA & Hội tụ** | Mục *“Năm thành phần then chốt của SEPA”* liệt kê **4** mục đánh số: (1) Xu hướng, (2) Nền tảng cơ bản tốt, (3) Chất xúc tác, (4) Điểm mua hợp lý. Hội tụ 4 yếu tố tích cực: cơ bản tốt, hành động giá, khối lượng, thị trường chung. Cảnh báo không nhồi quá nhiều tiêu chí vào một bộ lọc (tránh loại oan cổ phiếu trượt 1/12 tiêu chí). | tr. **46–49**, **52** | `mtf3` chỉ có phần kỹ thuật giá–KL (không có cơ bản/chất xúc tác/RS/thị trường chung). |
| **4 Giai đoạn (Weinstein)** | **GĐ1** (tích lũy/đi ngang quanh MA200 40w, KL mỏng hơn GĐ4, kéo dài vài tháng–vài năm); **GĐ2** (tăng tốc); **GĐ3** (phân phối: biến động hỗn loạn hơn, ngày/tuần giảm mạnh nhất từ đầu GĐ2 kèm KL tăng vọt, giá cắt xuống/quanh MA200, MA200 phẳng rồi vòng xuống); **GĐ4** (giảm giá: dưới MA200, MA200 dốc xuống, gần đáy 52w, bậc thang thấp dần, KL tăng vọt ngày/tuần giảm). | tr. **86–89**, **92–98** | `structure.ts:166-191` mô phỏng S1–S4 với trễ `stageHold: 3`, `ma200Flat: 0.005`, nhưng **chưa đo** tương quan KL ngày/tuần tăng so với ngày/tuần giảm. |
| **Chuyển tiếp GĐ1 → GĐ2** | 6 tiêu chí: (1) Giá > MA150 & MA200; (2) MA150 > MA200; (3) MA200 dốc lên; (4) Đỉnh cao hơn – đáy cao hơn; (5) Tuần tăng mạnh KL lớn, tuần chỉnh KL thấp; (6) Số tuần KL tăng > tuần KL giảm. Luôn có đợt tăng ~25%–30% thoát đáy 52w trước khi xác nhận GĐ2. | tr. **90–92** | `structure.ts:138-158` dùng `EMA21/50/100/MA200` + `swings3`, không có tiêu chí (5) và (6) về khối lượng tuần. |
| **8 tiêu chí Trend Template** | (1) Giá > MA150 (30w) & MA200 (40w); (2) MA150 > MA200; (3) MA200 dốc lên ít nhất 1 tháng (thường tối thiểu 4–5 tháng); (4) MA50 (10w) > MA150 & MA200; (5) Giá > MA50; (6) Cao hơn đáy 52w ≥ 30%; (7) Cách đỉnh 52w ≤ 25% *(bản dịch in ngược chữ “ít nhất là 25% (càng gần đỉnh mới càng tốt)”, ghi chú chưa chắc do dịch)*; (8) **RS (IBD) ≥ 70** (ưa 80–90). Hơn 99% siêu cổ phiếu trên MA200 và 96% trên MA50 trước đợt tăng lớn. | tr. **101–102** | `structure.ts:138-158` chỉ có **7 tiêu chí giá** trên bộ `EMA21/50/100/MA200`, **không có MA150**, **không có RS**, độ dốc MA200 chỉ so `20 phiên` (~1 tháng, chưa có mốc 4–5 tháng). |
| **Đếm nền giá trong GĐ2** | Nền ngắn hạn 4–5 tuần, thông thường 5–26 tuần, có thể > 1 năm (*Ch.10* ghi 3–60 / 3–65 tuần). Thường 3–5 nền trong GĐ2: **nền 1–2** tốt nhất; **nền 3** ít rõ nhưng vẫn có thể là cơ hội; **nền 4–5** lỏng lẻo dễ thất bại. Đếm nền không tự nó báo đỉnh. | tr. **103–106**, **241**, **257** | `bases.ts:133-138` đếm số đỉnh `H` từ đầu chuỗi `S2` (không phải số lần phá vỡ nền thực thụ như chú thích ở dòng 132 ghi — điểm lệch cần lưu ý khi hiển thị mô tả!). |
| **Cảnh báo đảo chiều mạnh** | Ngày hoặc tuần giảm giá mạnh nhất kèm KL lớn nhất kể từ đầu GĐ2 là cảnh báo tổ chức tháo chạy, kể cả khi lợi nhuận mới công bố tốt. | tr. **114–118** | `mtf3` chưa có cờ hiển thị ngày/tuần giảm mạnh nhất kèm KL lớn nhất trong GĐ2. |
| **VCP (thu hẹp biến động)** | Xét nền trong **Bức Tranh Lớn** (GĐ2). Thường **2–4 lần** thu hẹp (rất ít 5–6 lần; Hình 10.4 minh họa 1T–5T). Quy tắc chung: độ sâu mỗi nhịp T sau **giảm khoảng một nửa (~0,5×, lệch vài %)** so với nhịp trước. Biến thể hộp Darvas / nền phẳng O’Neil: **4–7 tuần**, biên độ hẹp **10%–15%**, không bắt buộc co thắt. | tr. **239–244** | `bases.ts:10` đặt `vcpRatio: 0.75` (lỏng hơn quy tắc ~0,5× trong sách). |
| **Dấu chân kỹ thuật** | 3 thành phần: (1) Thời gian (ngày/tuần), (2) Giá (độ sâu lớn nhất / nhỏ nhất bên phải), (3) Số lần thu hẹp `T`. Ví dụ `40W 31/3 4T` (Hình 10.6). | tr. **245–247** | `bases.ts:127-129` tạo `footprint` đúng định dạng (`${weeks}W ${depth}/${lastDepth} ${n}T`). |
| **Pivot & KL khô cạn** | Thu hẹp giá bên phải nền đi kèm KL sụt giảm mạnh (có thể cạn tới mức thấp nhất từ đầu sóng tăng) = nguồn cung đã cạn → đường kháng cự yếu nhất (**pivot**). Phá vỡ vượt pivot đi kèm mở rộng KL. *Chưa chắc/lưu ý*: sách **không** chốt ngưỡng số cứng `≤ 0,75× TB50` hay `≥ 1,4× TB50` trong các trang đính kèm — đó là tham số định lượng của `bases.ts:10`. | tr. **246–248**, **250–251** | `bases.ts:10,113-114,148-152` dùng `dryUp: 0.75` (10p/50p) và `breakoutVol: 1.4`. |
| **Nguồn cung treo & độ sâu nền** | Hai nguồn bán: người mắc kẹt đỉnh cũ muốn hoà vốn + người bắt đáy chốt lãi. Hầu hết nền kiến tạo sâu **10%–35%**; hiếm khi mua mã giảm >60% hoặc giảm gấp 2–3 lần thị trường chung. | tr. **249–252**, **254–255** | `bases.ts:10` cho phép nền 1 tới `50%` (`maxDepthFirst: 0.5`), rộng hơn khoảng 10%–35% trong sách. |
| **Nén thời gian chữ V** | Hồi quá nhanh kiểu chữ V thiếu thời gian rũ bỏ/tiêu hoá nguồn cung bên phải nền → nguy hiểm. | tr. **256–258** | `bases.ts:10,124-125` đánh dấu `vShape` khi hồi >80% trong <25% thời gian nền. |
| **Rũ bỏ (Undercut/Shakeout) & Cầu lớn** | Móc thủng đáy cũ rõ ràng rồi bật lên (lý tưởng 1–3 lần ở đáy nền, bên phải, tay cầm/pivot). Không mua khi đang rơi — chờ xác nhận rũ bỏ. Sau rũ bỏ hoặc bên phải nền, xuất hiện cú bắn vọt/khoảng trống tăng kèm KL lớn (vài trăm % tới 1.000% TB), rồi chỉnh nhẹ KL thấp; tránh mã ngay sau phiên cầu lớn lại bị bán mạnh hơn với KL lớn hơn. | tr. **258–266** | `bases.ts:116-122` có `undercuts` (lấy lại đáy sóng cũ trong ≤ 3 phiên); **chưa có** phát hiện ngày cầu lớn/khoảng trống tăng KL đột biến. |

---

# KẾ HOẠCH A — “Đường hầm Chu kỳ & Dải MA Đa khung” (Multi-Timeframe Trend Tunnel 3D)

**Định hướng**: Bám sát thiết kế và công nghệ của `TimeSpace3D.tsx` (`10.png`), đặt trục `D / W / M` song song dọc chiều sâu `Z` và dựng bằng chính `lib/kqkd/canvas3d.ts` (không sửa tệp này).

## A.1. Ý tưởng mô phỏng 3D
- **Trục `X`** (Thời gian): ngày lịch trong cửa sổ `63 / 126 / 252` phiên (mặc định `252`, khớp giới hạn `260` nến hiện tại của `Structure3Doc`, không kéo dài +90 ngày như `TimeSpace3D.tsx:64-69` vì MTF không có lịch sự kiện tương lai; chỉ chừa đệm nhỏ 3% bên phải cho nhãn `D/W/M`).
- **Trục `Y`** (Giá chuẩn hoá):
  - Chế độ mặc định **Chỉ số gốc 100**: `100 * price / firstClose_D` (dùng chung gốc khung `D` như `TimeSpace3D.tsx:76-78`, dễ so độ lệch D/W/M).
  - Chế độ phụ **Lệch EMA50 theo ATR** (cân nhắc cho lớp Chuyên sâu): `(price - ema50_D) / atr_D` giúp soi trực tiếp vùng quá đà `≥ 3 ATR` (`ribbon.ts:7`).
- **Trục `Z`** (Khung thời gian đa tầng): `D` ở `z = -0.78`, `W` ở `z = 0`, `M` ở `z = +0.78` (`TimeSpace3D.tsx:73`).
- **Mã hoá cấu trúc theo sách & engine**:
  - **Đường giá đóng cửa** mỗi khung (chỉ nối nến đã đóng theo quy ước `closedIndex`, `series.ts:67-76`).
  - **Ruy-băng 4 đường MA** (`EMA21`, `EMA50`, `EMA100`, `MA200`, đúng màu `RIBBON_COLORS` trong `RibbonStrip.tsx:6`) + dải mờ nối giữa `EMA21` và `EMA50` (vùng pullback/giằng co). Lý do theo sách: kiểm chứng trực quan thứ tự xếp lớp và độ dốc đường dài hạn (tr. 91–93, 102) — giữ nguyên hệ `EMA21/50/100/MA200` của `mtf3`, ghi chú rõ trên UI sự khác biệt với `MA50/150/200` của sách.
  - **Thảm sàn giai đoạn S1–S4** nằm tại `y = -0.97` dưới mỗi tầng Z (đúng bố cục `10.png`, màu `S1 #94a3b8`, `S2 #34d399`, `S3 #fbbf24`, `S4 #fb7185`, `TimeSpace3D.tsx:34-39`), kèm **nhãn nền giá & vạch đứt pivot** (tr. 241–248) trên mặt phẳng `D` và `W`.
  - **Mặt phẳng/dải ngang hỗ trợ – kháng cự đa khung** (`levels.ts:28-59`) chạy xuyên suốt 3 tầng Z; độ dày/độ mờ theo `strength` (M×3, W×2, D×1).
  - **Điểm đánh dấu sự kiện Dow** (`CHoCH↑/↓`, `BOS↑/↓`, `BREAK_PROTECTED_LOW`, `BREAK_PULLBACK_HIGH`) gắn trực tiếp trên đường giá; tuỳ chọn lớp Chuyên sâu thêm đường `swings` và vòng tròn `elliott.waveEnd` (tr. 102–104 cho bối cảnh GĐ2 + sóng).
  - **Đường neo thẳng đứng tại `T` (hoặc `R` khi phát lại)** nối giá đóng cửa D → W → M để thấy độ “lồng khung”.
- **Màu & kích thước**: Dùng đúng bảng màu khung `D/W/M` của `TimeSpace3D.tsx:28-32` (`#79a8ff`, `#57d8c3`, `#c4a7ff`), đường giá dày hơn MA (`2.2px` vs `1.1px`), chấm sự kiện kích thước tỉ lệ loại sự kiện (`CHoCH` 4px, `BOS` 3px).

## A.2. Logic tính
- **Đầu vào dùng lại 100% từ `Structure3Doc` (`useStructure3.ts:36-49`) — không sửa công thức engine**:
  - `doc.ribbon.lines.{D,W,M}` (`dates`, `ema21`, `ema50`, `ema100`, `ma200`, `ribbon.ts:154-162`) và `doc.ribbon.context.{D,W,M}` (`order`, `phase`, `over`, `dev50`, `widthPct`, `nested`).
  - `doc.structure.frames.{D,W,M}` (`swings`, `swingsMajor`, `events`, `segments`, `frame.ts:114-124`) và `doc.structure.context.{D,W,M}` (`stage`, `stageAge`, `templateScore`, `dow`, `protectedLow`, `pullbackHigh`).
  - `doc.bases.{D,W}` (`from`, `to`, `leftHigh`, `low`, `pivot`, `pivotDate`, `contractions`, `footprint`, `vcp`, `dry`, `valid`, `bases.ts:160-172`) và `doc.bases.levels` (`levels.ts:8-15`).
  - `doc.elliott?.waveEnd` (`elliott3.ts:16-18,64-70`) — tự ẩn nếu `!("waveEnd" in doc.elliott)` hoặc đang Phát lại.
- **Công thức bổ sung (chỉ ở tầng dựng cảnh thuần, không đụng engine)**:
  - Chuẩn hoá X tuyến tính theo `day(date) = Date.parse(date + "T00:00:00Z") / 86_400_000`.
  - Chuẩn hoá Y theo `100 * val / firstCloseD`; bỏ điểm `null`/`NaN` (vẽ đứt đoạn, không nội suy lấp MA200 thiếu!).
  - Cắt `firstDate` từ `doc.ribbon.lines.D.dates.slice(-range)[0]`; với `W/M`, chỉ lấy nến có `date >= firstDate` (và dùng điểm neo cuối cùng đã đóng `≤ doc.asOf`).
  - Nhãn `chênh lệch so với sách` (chỉ đọc mô tả): hiển thị tooltip/chú thích rằng Trend Template đang đo 7/8 tiêu chí (`structure.ts:138-158`, thiếu `RS ≥ 70` và dùng `EMA21/50/100` thay `MA50/150`).
- **Xử lý thiếu dữ liệu**:
  - `D < 20` nến: hiện trạng thái rỗng “Chưa đủ nến ngày để dựng mô phỏng 3D”.
  - `MA200 == null` (`bars < 200` trên khung nào): bỏ vẽ đường `MA200` khung đó, hiện cảnh báo trong bảng số liệu (`“Chưa đủ 200 kỳ”`, khớp `RibbonStrip.tsx:62`).
  - `W` hoặc `M` ít hơn 2 nến trong cửa sổ `63 phiên` (ví dụ `M` chỉ có 2–3 nến): vẫn vẽ điểm rời + dải giai đoạn, không ép nối giả.
- **Chống nhìn trước**:
  - `doc` trên Gateway chỉ ghép kỳ tuần/tháng đã đóng (`closedIndex`, `series.ts:67-76`).
  - Khi bật **Phát lại** (`replay.index != null`), `Mtf3Panel` nhận `doc` đã cắt tới `replay.date` (`Mtf3Panel.tsx:6,142`) → cảnh 3D tự cập nhật đúng dữ liệu tại `R`, dùng `swings.confirmedDate <= doc.asOf` làm bộ lọc bảo hiểm kép trước khi đưa điểm sóng vào cảnh.
  - Đường sóng (`swings`) chỉ nối giữa các điểm đã xác nhận (`confirmedDate <= doc.asOf`), kèm tooltip ghi rõ cả `ngày cực trị` và `ngày xác nhận` để người dùng hiểu độ trễ.
- **Nhãn kiểm định**: Gắn huy hiệu cố định **`MÔ TẢ · kiểm định MTF-v3 KHÔNG ĐẠT`** ngay trên toolbar cảnh 3D, kèm giải thích H1–H6 chưa đạt khi hover/aria. Không dùng từ “Tín hiệu mua/bán”.

## A.3. Kiến trúc mã
- **Tệp mới** (dự kiến, dưới quyền sở hữu của Claude theo `AGENTS.md` §3):
  - `global-quanta/src/lib/ta-command-center/chart/structure3SpaceScene.ts` — hàm thuần `buildStructure3Scene(doc, opts): Structure3Scene | null` (chỉ import type từ `useStructure3.ts` và type `Scene/Drawable/P3` từ `lib/kqkd/canvas3d.ts`).
  - `global-quanta/src/components/MainTabs/TaVnIndex/mtf3/StructureSpace3D.tsx` — component 2 cột theo đúng bố cục `TimeSpace3D.tsx`, lazy-loaded bằng `React.lazy`.
  - `global-quanta/src/components/MainTabs/TaVnIndex/mtf3/structureSpace3D.css` — CSS dùng biến `--q-surface-*`, `--q-line-*`, `--q-text-*` (không đụng `timeCenterV2.css`).
  - `global-quanta/src/config/featureFlags.ts` (hoặc tệp cờ sẵn có nếu dự án đặt chung — *chưa chắc vị trí chính xác tệp cờ ở frontend*): thêm cờ `mtf3Space3d` mặc định **`false`**.
- **Tệp sửa tối thiểu**:
  - `global-quanta/src/components/MainTabs/TaVnIndex/mtf3/Mtf3Panel.tsx`: thêm prop tuỳ chọn `onJumpDate?: (date: string) => void` và nút/mục tab `Mô phỏng 3D` (hoặc khối đặt trong `Tóm tắt` / tab mới `Không gian 3D` **chỉ khi cờ `mtf3Space3d` bật**; tắt cờ = DOM y hệt `main`).
- **Hợp đồng dữ liệu**:
  ```ts
  export type SpaceLayerKey = "ribbon" | "stage" | "base" | "levels" | "dow" | "swings" | "elliott";
  export interface Structure3SpaceOpts {
    range: 63 | 126 | 252;
    frames: Record<Tf3, boolean>;
    layers: Record<SpaceLayerKey, boolean>;
    yMode: "index100" | "dev50Atr";
    asOf: string;
  }
  export interface Structure3SpaceMeta {
    firstDate: string;
    lastDate: string;
    firstCloseD: number;
    rowCount: Record<Tf3, number>;
    jumpById: Record<string, { tf: Tf3; date: string; confirmedDate?: string; label: string }>;
    missingMa200: Tf3[];
  }
  ```
- **Nơi tính**: trực tiếp trên **main thread** trong `useMemo` (với ≤ 260 nến × 3 khung ≈ 780 điểm, tổng ~1.500–2.500 drawable khi bật đủ lớp → thời gian dựng dữ liệu `< 2 ms`, vẽ `renderScene` `< 5 ms`). Không cần Web Worker mới.
- **Dùng lại `lib/kqkd/canvas3d.ts`**: **CÓ**, import chỉ đọc (`DEFAULT_ROT`, `clamp`, `renderScene`, `project`). **KHÔNG sửa** `canvas3d.ts` (không ảnh hưởng tab KQKD hay tab Thời gian). Nếu cần nhãn phụ tránh chồng khi xoay hoặc vòng chọn highlight điểm đang focus, vẽ bổ sung trên cùng `ctx` ngay sau `renderScene()` dựa vào `project()`.
- **Tải lười & ngân sách hiệu năng**:
  - `React.lazy(() => import("./StructureSpace3D"))` chỉ tải khi cờ bật **và** người dùng mở tab/khối 3D.
  - Gói JS tăng thêm: **~8–12 KB gzip** (0 thư viện mới).
  - Bộ nhớ tăng thêm: **< 2 MB**; vẽ khung **≤ 8 ms** trên desktop, **≤ 16 ms** trên điện thoại tầm trung; `0` vòng `requestAnimationFrame` thường trực (chỉ vẽ lại khi `doc`, `opts`, `rot`, `size` đổi).

## A.4. Giao diện
- **Vị trí trong dock Cấu trúc MTF**: Thêm tab thứ 6 **`Mô phỏng 3D`** ngay sau `Kiểm định` trong `TABS` (`Mtf3Panel.tsx:21-23`) khi cờ bật — **giữ nguyên hoàn toàn** 3 chế độ `Lớp vẽ: Tổng quan / Giao dịch / Chuyên sâu` của biểu đồ chính (và mặc định đồng bộ lớp bật/tắt 3D ban đầu theo `mode` hiện hành để tránh nhầm lẫn!).
- **Bố cục 2 cột giống `10.png`**:
  - Thanh toolbar: tiêu đề `Mô phỏng 3D cấu trúc` · huy hiệu `MÔ TẢ · chưa kiểm định` · segmented phạm vi `63 / 126 / 252 phiên` · nhóm nút `− / 100% / + / Đặt lại`.
  - Hàng chip bật/tắt gọn: khung `D / W / M` và lớp `Dải MA`, `GĐ S1–S4`, `Nền · Pivot`, `S/R`, `Dow`, `Sóng`, `Elliott`.
  - **Cột trái (~65%)**: Canvas 3D nền `var(--q-surface-1)` + `figcaption` hướng dẫn xoay/zoom/phím tắt + tooltip nổi.
  - **Cột phải (~35%)**: Bảng số liệu tương đương (`Khung | Nến | Đóng cửa | Chỉ số | GĐ | Dow | Dải EMA | TT`), danh sách `dl` (`Gốc = 100`, `Ngày dữ liệu / Phát lại`, `Nền D/W footprint`, `Cổng H5/M1 nhắc nhở`), chú giải màu `S1–S4` + 4 đường MA (`EMA21/50/100/MA200`).
- **Trạng thái**:
  - Tải (`Suspense` + `isLoading`): khung skeleton 2 cột giữ nguyên chiều cao tránh nhảy bố cục.
  - Lỗi / không hỗ trợ Canvas 2D: hiện thông báo gọn + giữ bảng số liệu tương đương bên phải vẫn đọc được đầy đủ.
  - Thiếu dữ liệu (mã mới niêm yết, `MA200` chưa có, `replay` tắt Elliott): ghi rõ ngay cạnh trường tương ứng bằng chữ mờ `var(--q-text-3)`.
- **Tương tác**:
  - Kéo chuột để xoay (`yaw`, `pitch` kẹp `[-1.35, 0.35]`), cuộn chuột phóng to/thu nhỏ (chỉ khi canvas focus hoặc giữ `Shift` để không nuốt cuộn trang như `TimeSpace3D.tsx:417-420`), double-click / `Home` / `0` để đặt lại.
  - Hover hiện tooltip (tọa độ ghim trong khung). **Bấm vào điểm sự kiện/nến** (`pointerUp` khi không kéo) → gọi `onJumpDate?.(date)` (nhảy biểu đồ chính hoặc thanh Phát lại tới nến đó nếu parent truyền callback; nếu không truyền thì chỉ khóa chọn điểm + hiện chi tiết ở bảng phải).
- **Truy cập (a11y) & chuyển động**:
  - `role="img"`, `tabIndex={0}`, `aria-label`, `aria-describedby` trỏ tới `figcaption` và `id` bảng số liệu tương đương.
  - Bàn phím: mũi tên xoay, `+/-` zoom, `Home/0` reset, `Escape` blur trả cuộn cho trang, `Tab` đi qua chip lớp/nút.
  - `prefers-reduced-motion: reduce`: giảm độ nhạy kéo (`0.7`), bỏ chuyển động/animation không cần thiết (`TimeSpace3D.tsx:314-316,466`).
- **Điện thoại (< 900px)**: Chuyển sang 1 cột dọc (Canvas cao `300px` ở trên, bảng số liệu cuộn ngang + chip gập `<details>` ở dưới).
- **Tuân thủ `lint:ui` (`scripts/ui-lint.mjs:17-28`)**:
  - Mọi text dùng `var(--q-text)`, `var(--q-text-2)`, `var(--q-text-3)`; **KHÔNG** dùng `text-sky-*`, `text-cyan-*`, `text-q-accent*` (0 vi phạm `accent-text`).
  - Cỡ chữ CSS `≥ 11px` (theo `timeCenterV2.css:35`, tránh `tiny-text` và `text-10px`).
  - Nền dùng `var(--q-surface-2/3)`, viền `var(--q-line-2/3)`, **không** dùng `bg-slate-*`, **không** dùng `linear-gradient`, **không** dùng `uppercase`/`tracking-wide*`.
  - Màu xanh/ngọc/đỏ/vàng **chỉ nằm bên trong Canvas 2D** (dữ liệu) và ô vuông swatch chú giải `7×7px`.

## A.5. Kiểm thử
1. **Unit / oracle tay (`structure3SpaceScene.test.ts`)**:
   - Fixture dựng tay 30 nến có `GĐ2`, 1 nền `VCP`, 1 mức `support`, 1 sự kiện `CHOCH_UP`: xác minh toạ độ `X/Y/Z` chuẩn hoá nằm trong `[-1, 1]`, điểm gốc D có `chỉ số = 100`, màu `S1–S4` khớp bảng màu.
   - Kiểm tra **không nội suy MA200** khi `ma200` chứa `null`.
   - Kiểm tra `yMode = "dev50Atr"` trả `±3` đúng ở điểm lệch 3 ATR.
2. **Biên `n` nến**: `n = 0`, `n = 1`, `n = 19`, `n = 63`, `n = 260`; `W/M` chỉ 1 nến; `elliott = { error: "..." }` và `elliott = null` (chế độ phát lại) đều không throw.
3. **Prefix-invariance (chống nhìn trước)**:
   - Truyền `docA = buildStructure3(bars.slice(0, k))` và `docB = buildStructure3(bars)` nhưng lọc `asOf = bars[k-1].date`: xác minh mọi điểm sóng (`confirmedDate <= asOf`) và nến `D/W/M` trước/bằng `asOf` đều **không dùng thông tin sau `k-1`** (trừ `elliott` vốn không chạy khi phát lại).
4. **Parity với engine**:
   - So số liệu bảng tương đương (đóng cửa, stage, templateScore, protectedLow, footprint, số lượng levels) khớp 100% với `doc.structure.context`, `doc.ribbon.context`, `doc.bases` trên 3 fixture mã thật (đã ẩn danh/snapshot).
5. **Component & E2E (Playwright / Vitest DOM)**:
   - Tắt cờ `mtf3Space3d`: `Mtf3Panel` render đúng 5 tab cũ, không có chunk `StructureSpace3D` được tải.
   - Bật cờ: mở tab `Mô phỏng 3D`, bấm từng phạm vi `63/126/252`, bật/tắt lớp `Dải MA`, xoay bằng phím mũi tên, zoom `+/-`, `Home` reset về `100%`, bấm điểm sự kiện gọi `onJumpDate`.
   - Chạy `node scripts/ui-lint.mjs` đảm bảo `0` quy tắc vượt trần; kiểm tra không hồi quy tab `KQKD` và tab `Thời gian`.
- **Tiêu chí nghiệm thu đo được**:
  - Thời gian dựng + vẽ 1 khung ở `252 phiên` đủ lớp ≤ `16 ms` (desktop).
  - Chunk lazy ≤ `15 KB` gzip; bundle chính tăng ≤ `1 KB` gzip.
  - `lint:ui` đạt `0` tăng; `tsc --noEmit` `0` lỗi; `100%` test mới đạt.

## A.6. Rủi ro, chi phí, lộ trình PR & điều chưa chắc
- **Rủi ro**:
  1. *Chồng chéo mặt (painter’s algorithm)*: `canvas3d.ts:44-47` chỉ sort theo trung bình điểm → khi bật đồng thời `Dải MA` + `Mặt S/R` + `Nền` trên 3 tầng Z, mặt phẳng có thể cắt/che nhau sai thứ tự góc xoay. **Giảm thiểu**: mặc định chỉ bật `Dải MA`, `GĐ S1–S4`, `Nền · Pivot`, `Dow`; `S/R`, `Sóng`, `Elliott` tắt sẵn hoặc vẽ độ trong suốt thấp (`alpha ≤ 0.08`).
  2. *Giới hạn 260 nến từ Gateway*: `doc.ts:12` mặc định chỉ gửi `260` nến, nên không chọn được mốc `750 phiên` như `10.png` trừ khi sửa Gateway hoặc tải thêm chuỗi dài ở client.
  3. *Sai khác khái niệm so với sách*: `mtf3` dùng `EMA21/50/100` (7/8 tiêu chí, thiếu `RS`) và `vcpRatio 0.75`. **Giảm thiểu**: ghi chú rõ trong `figcaption` / tooltip là *“biến thể định lượng của MTF-v3”*, không gán nhầm là công thức gốc 100% của Minervini.
- **Chi phí**: **~3,5–5 ngày công** (1 dev).
- **Chia PR nhỏ**:
  - **PR1**: `structure3SpaceScene.ts` + test thuần (oracle, biên `n`, prefix-invariance, parity).
  - **PR2**: `StructureSpace3D.tsx` + `structureSpace3D.css` (canvas 2 cột, bảng số liệu, phím, tooltip, reduced-motion, mobile, test component).
  - **PR3**: Gắn vào `Mtf3Panel.tsx` sau cờ `mtf3Space3d` mặc định tắt + `onJumpDate` tuỳ chọn + E2E Playwright + kiểm tra `lint:ui`.
- **Điều chưa chắc**:
  - Chưa đọc được tệp cấu hình cờ tính năng frontend (ví dụ nơi khai báo cờ cho `TaVnIndex`) và tệp parent mount `Mtf3Panel` nên **chưa chắc** parent hiện có sẵn callback nhảy ngày trên Lightweight Charts (`onJumpDate`) và có sẵn mảng `dailyBars` đầy đủ hay không.
  - Không chắc `Structure3Doc.bases.levels` trên production thường có `lo === hi` hay vùng rộng — cần kiểm tra độ dày mặt khi render thực tế.

---

# KẾ HOẠCH B — “Phễu Co thắt VCP & Địa hình Chu kỳ SEPA 3D” (WebGL `three` tải lười)

**Định hướng**: Không lặp lại bố cục 3 đường giá song song của `10.png`. Kế hoạch B xây **một mô hình 3D chuyên biệt cho lý thuyết Minervini** (Chương 5 & 10) với **2 không gian cấu trúc tách biệt** dựng bằng **WebGL nhẹ (`three@^0.187.0` đã có sẵn ở `package.json:19`)** + **lớp fallback bảng số liệu & phác hoạ SVG 2D** nếu thiết bị không có WebGL.

## B.1. Ý tưởng mô phỏng 3D (2 góc nhìn độc lập)
1. **Không gian 1 — “Phễu co thắt VCP & Cung–Cầu”** (đúng trọng tâm Chương 10, tr. 242–266):
   - Chọn khung `D` (mặc định) hoặc `W`.
   - **Trục `X`** = Thời gian trong nền giá (từ đỉnh trái `leftHigh` đến `to`, tối đa `325` phiên ≈ 65 tuần, khớp tr. 257), cộng thêm đoạn hậu phá vỡ nếu `base.breakout != null`.
   - **Trục `Y`** = `% so với đỉnh trái` (`0%` ở đỉnh trái, đi xuống `-10%`, `-35%`, `-50%`) — hiện **tấm chắn vùng sâu kiến tạo sách 10%–35%** (tr. 255) và đường cảnh báo `>50%`.
   - **Trục `Z`** = **Khối lượng tương đối (`Volume / TB50`)**:
     - Đường giá & các cung nhịp co `T1 → T2 → T3…` nằm trên mặt chính `z = 0`, kèm **tấm phẳng ngang mờ tại mức `Pivot`** (“đường kháng cự yếu nhất”, tr. 248) và **cung vòm màu** nối đỉnh–đáy từng nhịp `T` (hiện tỷ số thu hẹp so với cả mốc sách `~0,5×` tr. 244 và mốc engine `0,75×` `bases.ts:10`).
     - Các **cột khối lượng 3D** vươn ra dọc trục `Z` tại từng phiên/tuần: cột cao/sáng khi tăng kèm KL lớn (dấu hiệu cầu tổ chức, tr. 261–265), cột thấp/xám mờ khi KL cạn bên phải nền (nguồn cung khô cạn, tr. 246–251), và cột đỏ đậm nếu là **ngày/tuần giảm mạnh nhất kèm KL lớn nhất trong GĐ2** (cảnh báo đảo chiều, tr. 114–118).
     - Điểm **Rũ bỏ (Undercut)** (`bases.ts:116-122`, tr. 258–260) đánh dấu hình thoi ngay dưới đáy bị móc thủng; cờ **Nén thời gian chữ V** (tr. 256) tô sọc cảnh báo cạnh phải nền.
2. **Không gian 2 — “Địa hình Quỹ đạo Chu kỳ 4 Giai đoạn”** (đúng trọng tâm Chương 5, tr. 87–102):
   - Trực quan hoá câu trả lời cho câu hỏi cốt lõi của sách: *“cổ phiếu đang ở đâu trong chu kỳ 4 giai đoạn?”* (tr. 98).
   - **Trục `X`** = **Vị trí trong biên độ 52 tuần** (`(close - low52) / (high52 - low52)`, `0% → 100%`), đánh dấu 2 vách đứng ngưỡng Trend Template: **`≥30%` trên đáy 52w** (tr. 102, mục 6) và **`≤25%` dưới đỉnh 52w** (tr. 102, mục 7).
   - **Trục `Y`** = **Điểm Trend Template & vị thế so với MA200**: `(close - ma200) / atr` (hoặc chuyển sang thang `0..7` tiêu chí đạt).
   - **Trục `Z`** = **Độ dốc MA200** (mặc định so `20 phiên` ≈ 1 tháng của `structure.ts:7`, tuỳ chọn thêm kênh phụ `100 phiên` ≈ 4–5 tháng theo tr. 102 mục 3!).
   - Toàn bộ 252–500 phiên được vẽ thành **đường ống quỹ đạo 3D (tube/ribbon)** tô màu theo `S1–S4`, nối tiếp từ quá khứ mờ dần tới hiện tại sáng rõ (`T` hoặc `R`). Bốn vùng không gian tự nhiên tách biệt: GĐ1 (phẳng quanh `Y=0, Z≈0`), GĐ2 (góc trên-phải `X` cao, `Y>0, Z>0`), GĐ3 (dao động cao nhưng `Z` tụt về 0), GĐ4 (`X` thấp, `Y<0, Z<0`).
   - Lưu ý **không vẽ giả tiêu chí #8 RS (IBD)** nếu chưa có dữ liệu RS thực; hiển thị rõ **“7/8 tiêu chí (thiếu RS)”** trên nhãn góc.

## B.2. Logic tính
- **Dùng lại tối đa dữ liệu & hàm của engine `mtf3/*` (không đổi công thức lọc gốc)**:
  - Nhập `analyze3` (`frame.ts:19`), `baseAt` (`bases.ts:81`), `trendTemplateAt` (`structure.ts:138`), `RIBBON`/`STRUCT` (`ribbon.ts:7`, `structure.ts:7`) trong một **Web Worker mới** để tính các **chuỗi mô tả lịch sử** mà `Structure3Doc` rút gọn chưa trả về:
    - Với Không gian 1 (VCP): `volRatio[i] = volume[i] / SMA50(volume)[i-1]` (tránh nhìn trước phiên `i`), tỷ lệ thu hẹp thực tế `ratio[k] = contractions[k].depth / contractions[k-1].depth`, cờ so sách `≤ 0.55` vs cờ engine `≤ 0.75`, và cờ `maxDownVolBar` (phiên giảm mạnh nhất kèm KL lớn nhất từ đầu chuỗi `S2` hiện tại — chỉ mô tả theo tr. 114–118).
    - Với Không gian 2 (Quỹ đạo): tại mỗi phiên `t` tính `pos52[t] = (close[t] - lo252[t]) / max(1e-9, hi252[t] - lo252[t])`, `dev200Atr[t] = (close[t] - ma200[t]) / atr[t]`, `slope200_1m[t] = ma200[t]/ma200[t-20] - 1` (`structure.ts:174`), và `slope200_5m[t] = ma200[t]/ma200[t-100] - 1` (theo tr. 102 mục 3 — **ghi chú rõ là tham số bổ sung mô tả**).
    - Nếu dùng dữ liệu `Structure3Doc` thuần (không có `dailyBars` truyền từ parent), Không gian 1 vẫn dựng được phác hoạ khung `contractions + pivot + undercuts` (không có cột KL từng phiên), và Không gian 2 tự vô hiệu kèm ghi chú lý do thiếu chuỗi ngày gốc.
- **Xử lý thiếu dữ liệu**:
  - `base == null` (giá ở đỉnh mới): Không gian 1 hiện thông điệp “Chưa có nền giá đang hình thành”, gợi ý chuyển sang Không gian 2 (Quỹ đạo chu kỳ).
  - Thiếu `volume` (`volume <= 0` toàn nền): ẩn cột trục `Z`, chuyển thành ghi chú “Thiếu khối lượng”.
  - Thiếu `252` nến cho biên độ 52w hoặc `200` nến cho `MA200`: chặn rõ (`bars < 200` → không tính `dev200Atr`/`slope200`; `120 ≤ bars < 252` → gắn nhãn “tạm tính trên N nến”, `< 120` → để trống khớp `structure.ts:144`).
- **Chống nhìn trước**:
  - Mọi chỉ số lịch sử `t` chỉ dùng `bars[0..t]` (trung bình KL `volAvgAt(i - 1, 50)`, `lo252/hi252` trượt lùi, `swings3` lọc `confirmedIndex <= t`).
  - Ở chế độ Phát lại (`replayDate`), cắt cứng `bars = dailyBars.filter(b => b.date <= replayDate)` **trước** khi gửi vào Worker.
- **Nhãn kiểm định**: Luôn ghim dải cảnh báo **`MÔ TẢ · kiểm định MTF-v3 KHÔNG ĐẠT (H1–H6)`**, đặc biệt nhấn mạnh ở Không gian 1 vì **H3 (phá vỡ nền GĐ2) đang đạt `-2,80% [-5,31%; -0,46%]` ngoài mẫu** (`9.png`)!

## B.3. Kiến trúc mã
- **Tệp mới**:
  - `global-quanta/src/lib/quant-core/mtf3/spaceModel.ts` — hàm thuần tính view-model cho 2 không gian (`buildVcpBasinModel`, `buildCycleTrajectoryModel`), **chỉ gọi lại** `analyze3`/`baseAt`/`trendTemplateAt`, không đổi mã cũ.
  - `global-quanta/src/components/MainTabs/TaVnIndex/mtf3/mtf3Space.worker.ts` — Web Worker tính `spaceModel` trên nền (cùng khuôn `timeCenter.worker.ts` của `useTimeCenter.ts:386-390`).
  - `global-quanta/src/components/MainTabs/TaVnIndex/mtf3/Mtf3ThreeScene.tsx` — wrapper React cho **`three`** (WebGLRenderer `antialias: true`, `powerPreference: "low-power"`, `preserveDrawingBuffer: false`, OrbitControls tự viết gọn ~80 dòng thay vì kéo thêm add-on nặng, **dừng render loop khi không kéo — demand-driven rendering!**).
  - `global-quanta/src/components/MainTabs/TaVnIndex/mtf3/Mtf3SepaSpacePanel.tsx` — khung 2 cột kiểu `10.png` (toolbar + chuyển đổi `Phễu VCP` / `Quỹ đạo chu kỳ` + bảng số liệu tương đương + fallback SVG 2D nếu mất/không hỗ trợ WebGL).
  - `global-quanta/src/components/MainTabs/TaVnIndex/mtf3/mtf3SepaSpace.css` — CSS theo token `--q-*`.
- **Tệp sửa tối thiểu**:
  - `global-quanta/src/components/MainTabs/TaVnIndex/mtf3/Mtf3Panel.tsx`: thêm prop tuỳ chọn `dailyBars?: Bar[]`, `onJumpDate?: (date: string) => void`, và tab `Không gian SEPA 3D` sau cờ tính năng `mtf3Sepa3d` (mặc định **`false`**).
  - *Không sửa* `global-quanta/src/lib/kqkd/canvas3d.ts` và *không sửa* `mtf3/{frame,structure,ribbon,bases,levels,decision3,elliott3,doc}.ts`.
- **Hợp đồng dữ liệu**:
  ```ts
  export type SepaSpaceMode = "vcp" | "trajectory";
  export interface VcpBarPoint { date: string; closePct: number; highPct: number; lowPct: number; volRatio: number | null; downClimax: boolean; undercut: boolean }
  export interface VcpContractionArc { label: string; hiDate: string; hiPct: number; loDate: string; loPct: number; depthPct: number; ratioToPrev: number | null; meetsBookHalf: boolean | null }
  export interface VcpBasinModel { tf: "D" | "W"; footprint: string; baseCount: number | null; pivotPct: number; pivotPrice: number; vcpEngine: boolean; vShape: boolean; valid: boolean; bars: VcpBarPoint[]; arcs: VcpContractionArc[]; warnings: string[] }
  export interface TrajectoryPoint { date: string; pos52: number; dev200Atr: number | null; slope1m: number | null; slope5m: number | null; score: number; stage: Stage4 }
  export interface CycleTrajectoryModel { asOf: string; missingRsNote: true; points: TrajectoryPoint[]; windowUsed: number }
  ```
- **Tải lười & ngân sách hiệu năng**:
  - `Mtf3ThreeScene.tsx` tải lười bằng `React.lazy` tách riêng chunk `three` (~170–190 KB gzip chỉ tải **1 lần** khi người dùng mở tab và có cờ bật; không phình bundle chính).
  - Dựng `spaceModel` trong Worker: `≤ 40 ms` cho `1.000` nến ngày; chỉ gửi mảng typed/plain gọn `< 120 KB`.
  - GPU/RAM: `devicePixelRatio` kẹp `Math.min(dpr, 1.5)`; tối đa `~600` mesh/instance (`InstancedMesh` cho cột khối lượng) → `< 12 MB` VRAM, **1 draw call chính** cho cột khối lượng, **0 animation loop** (chỉ gọi `renderer.render()` khi camera/dữ liệu đổi), huỷ toàn bộ `geometry`/`material`/`renderer.dispose()` khi unmount + bắt sự kiện `webglcontextlost`.

## B.4. Giao diện
- **Phong cách thị giác**: Giữ vỏ 2 cột, nền tối, toolbar, segmented controls, bảng số liệu tương đương và chú giải giống `10.png` để thống nhất trong dock tab Kỹ thuật.
- **Điều khiển**: Chuyển `Phễu VCP` / `Quỹ đạo chu kỳ`; chọn khung `D / W` (cho VCP) hoặc cửa sổ `126 / 252 / 500 phiên` (cho Quỹ đạo); chọn kênh Z (`1 tháng` / `5 tháng`) và lớp `Ngưỡng sách 10%–35%` / `Cảnh báo GĐ2`. Nút `− / 100% / + / Đặt lại`.
- **Bảng số liệu tương đương (cột phải)**:
  - Ở `Phễu VCP`: `Dấu chân kỹ thuật` (`footprint`), bảng từng nhịp `T1…Tn` (`Đỉnh | Đáy | Độ sâu | Tỷ lệ thu hẹp | Chuẩn sách ~0,5× | Engine ≤0,75×`), số phiên `rũ bỏ`, `KL 10/50`, nút xem cảnh báo nén chữ V / quá sâu.
  - Ở `Quỹ đạo chu kỳ`: 7/8 tiêu chí Trend Template hiện tại (dấu ✓/✗ từng tiêu chí, ghi rõ **`#8 RS: chưa có dữ liệu`**), giá trị `vị trí 52w`, `lệch MA200 (ATR)`, `dốc MA200 1 tháng / 5 tháng`, `tuổi giai đoạn`.
- **Tương tác**: Raycasting khi `pointerUp` (không kéo) → chọn cột khối lượng / điểm quỹ đạo, hiển thị tooltip DOM neo theo góc + gọi `onJumpDate?.(date)`. Phím tắt `Arrow*` xoay, `+/-` zoom, `Home/0` reset, `Escape` blur; hỗ trợ `prefers-reduced-motion: reduce` và fallback SVG 2D tự động nếu WebGL tắt/lỗi.
- **Điện thoại (< 900px)**: 1 cột, khung 3D cao `280px` (`touchAction: "none"` khi kéo, có nút `Mở bảng chi tiết` bên dưới); nếu thiết bị có RAM thấp/mất WebGL context → chuyển hẳn sang fallback SVG 2D không crash.
- **QUANTA UI / `lint:ui`**: Tuân thủ 100% cùng bộ quy tắc với Kế hoạch A (không `text-sky-*`/`text-cyan-*`/`text-q-accent*`, cỡ chữ `≥ 11px`, dùng `--q-surface-*`/`--q-line-*`/`--q-text-*`, không `uppercase`/`gradient`/`bg-slate-*`).

## B.5. Kiểm thử
1. **Oracle tay theo sách (`spaceModel.test.ts`)**:
   - Fixture VCP kiểu *Meridian Bioscience* (`40W 31/3 4T`, tr. 246–247): kiểm tra `ratioToPrev` từng nhịp (`17/31 = 0.55`, `8/17 = 0.47`, `3/8 = 0.375`), `meetsBookHalf`, `pivotPrice` đúng đỉnh nhịp cuối, và `footprint`.
   - Fixture **nén chữ V** (`vShape = true`, hồi >80% trong <25% thời gian) và fixture **phân phối** (phiên giảm mạnh nhất kèm KL cao nhất trong GĐ2 → `downClimax = true`).
   - Fixture 4 giai đoạn tuần tự: kiểm tra quỹ đạo đi đúng thứ tự góc phần tư (GĐ1 → GĐ2 → GĐ3 → GĐ4).
2. **Biên `n` nến**: `n = 0`, `n = 50`, `n = 119`, `n = 199` (chưa có MA200), `n = 251`, `n = 1.000`; `volume = 0` toàn chuỗi; `hi52 === lo52` (giá đứng im trần/sàn → không chia 0).
3. **Prefix-invariance**: Chạy `buildCycleTrajectoryModel(bars.slice(0, k))` so với lát `[0..k-1]` của `buildCycleTrajectoryModel(bars)` → khớp tuyệt đối (sai số `0`), `volRatio` tại `i` chỉ dùng `volume[i-50..i-1]`.
4. **Parity với engine**: `vcpEngine`, `valid`, `pivotPrice`, `baseCount`, `score`, `stage` tại `t = n-1` phải khớp đúng kết quả từ `buildStructure3(bars)`.
5. **WebGL & fallback + E2E**:
   - Unit test giả lập `canvas.getContext("webgl2") === null` → hiển thị fallback SVG 2D + bảng số liệu đầy đủ, không throw.
   - Test `webglcontextlost` → chuyển fallback êm, không treo trang.
   - Test Worker timeout / lỗi → hiện trạng thái lỗi + nút `Thử lại`.
   - E2E Playwright: tắt cờ = y hệt `main` (không tải chunk `three`); bật cờ = chuyển `Phễu VCP` ↔ `Quỹ đạo chu kỳ`, chọn `D ↔ W`, bấm điểm gọi `onJumpDate`, kiểm tra `dispose` sau unmount (số WebGL context không rò rỉ), chạy `node scripts/ui-lint.mjs`.
- **Tiêu chí nghiệm thu đo được**:
  - Thời gian Worker ≤ `50 ms` cho `1.000` nến.
  - Render 1 khung WebGL ≤ `8 ms` desktop / ≤ `16 ms` mobile; **0** requestAnimationFrame khi đứng yên.
  - Bundle chính tăng `≤ 1 KB` gzip; chunk `three` chỉ tải khi mở tab.
  - `lint:ui` `0` tăng; `tsc --noEmit` `0` lỗi; `100%` test mới đạt.

## B.6. Rủi ro, chi phí, lộ trình PR & điều chưa chắc
- **Rủi ro**:
  1. *Quá tải WebGL / mất context trên điện thoại hoặc tab nền*: trình duyệt di động giới hạn số WebGL context đồng thời. **Giảm thiểu**: tạo renderer **chỉ khi tab 3D đang active**, `dispose()` ngay khi rời tab, luôn có fallback SVG 2D.
  2. *Chi phí tải & bảo trì `three`*: chunk lớn (~170–190 KB gzip) và rủi ro xung đột nâng cấp `three`.
  3. *Phụ thuộc `dailyBars` từ parent*: nếu parent của `Mtf3Panel` chưa có mảng OHLCV đầy đủ ≥ 252–500 nến (hoặc chưa trùng `priceBasis` với `Structure3Doc`), Không gian 2 sẽ không chạy được hoặc lệch nhẹ với số Gateway.
  4. *Thiên kiến xác nhận từ đồ hoạ đẹp*: Phễu VCP 3D rất bắt mắt dù **H3 đang có OOS `-2,80%`**. **Giảm thiểu**: đặt nhắc `H3: -2,80% (KHÔNG ĐẠT)` ngay trong tiêu đề bảng số liệu của Phễu VCP.
- **Chi phí**: **~8–11 ngày công** (1 dev).
- **Chia PR nhỏ**:
  - **PR1**: `spaceModel.ts` + test oracle/biên/prefix-invariance/parity.
  - **PR2**: `mtf3Space.worker.ts` + hook bọc Worker + fallback SVG 2D.
  - **PR3**: `Mtf3ThreeScene.tsx` (demand-driven WebGL + `InstancedMesh` + raycast + dispose).
  - **PR4**: `Mtf3SepaSpacePanel.tsx` + CSS theo `lint:ui` + bảng số liệu tương đương.
  - **PR5**: Tích hợp cờ `mtf3Sepa3d` vào `Mtf3Panel.tsx` + truyền `dailyBars` từ parent + E2E Playwright.
- **Điều chưa chắc**:
  - Chưa xác định chắc tệp parent mount `Mtf3Panel` đang truyền `dailyBars` nào và `priceBasis` có khớp 100% với `/api/market/structure3/:symbol` (`useStructure3.ts:37`) hay không.
  - Chưa xác nhận có sẵn dữ liệu **RS xếp hạng tương đối (0–99)** ở client/Gateway để điền tiêu chí #8 Trend Template (tr. 102) hay không — hiện giả định **chưa có**.
  - Chưa chắc ngân sách hiệu năng/chính sách dự án có cho phép dùng `three` trực tiếp cho tab Kỹ thuật hay ưu tiên Canvas 2D thuần như `canvas3d.ts:2` đã ghi chú (*“không thêm thư viện three.js ~600 KB”*).

---

# 7. Bảng so sánh Kế hoạch A vs Kế hoạch B & Khuyến nghị

| Tiêu chí | Kế hoạch A (Đường hầm D/W/M · `canvas3d.ts`) | Kế hoạch B (Phễu VCP & Quỹ đạo SEPA · `three`) |
|---|---|---|
| **Đúng sách Minervini** | **Khá** (3,5/5): thấy rõ GĐ1–4, dải MA, bậc thang Dow, pivot/nền & đồng pha D/W/M; nhưng khó làm nổi bật “cạn cung KL bên phải nền” và quỹ đạo 52w/MA200. | **Rất cao** (5/5): tái hiện đúng bản chất Ch.5 (quỹ đạo chu kỳ 4 giai đoạn + ngưỡng 52w/MA200) và Ch.10 (VCP, tỷ số T, KL cạn, rũ bỏ, chữ V, cảnh báo phân phối). |
| **Giống phong cách `10.png`** | **Rất giống** (dùng chung `canvas3d.ts`, bố cục 2 cột, D/W/M dọc Z, sàn S1–S4). | **Đồng bộ vỏ UI** (2 cột, toolbar, bảng số liệu), khác hẳn cảnh 3D bên trong. |
| **Độ phức tạp & công** | **Thấp** (~3,5–5 ngày, 3 PR). Không worker mới, không sửa Gateway. | **Cao** (~8–11 ngày, 5 PR). Thêm Worker, WebGL, `InstancedMesh`, fallback SVG 2D. |
| **Rủi ro kỹ thuật** | **Thấp** (mặt chồng chéo nhẹ do painter’s algorithm; giới hạn 260 nến). | **Trung bình–Cao** (mất WebGL context mobile, đồng bộ `dailyBars`/`priceBasis` với Gateway, rủi ro thiên kiến trực quan với H3 `-2,80%`). |
| **Tải CPU / RAM / Bundle** | **Rất nhẹ** (< 8 ms/khung, < 2 MB RAM, +8–12 KB gzip). | **Nặng hơn** (~170–190 KB gzip chunk `three` tải lười, < 12 MB VRAM, Worker ≤ 50 ms). |
| **An toàn với tab khác** | **Rất cao** (chỉ đọc `canvas3d.ts`, cờ tắt = y như `main`). | **Cao** (cờ tắt = y như `main`, cô lập trong chunk/worker riêng). |
| **Giá trị người dùng** | Nhanh gọn để **soi đồng pha D/W/M + dải MA** ngay khi chuyển mã; hợp người quen `10.png`. | Độc đáo, giúp **đọc cấu trúc nền VCP và vị trí chu kỳ** mà biểu đồ 2D khó thấy — nhưng đòi hỏi người dùng hiểu lý thuyết sâu hơn. |

## Khuyến nghị
**Khuyến nghị: Làm Kế hoạch A trước (MVP), sau đó ghép chọn lọc phần lõi “Quỹ đạo Chu kỳ / Phễu VCP” của Kế hoạch B theo hướng Canvas 2D hoặc chỉ khi có nhu cầu thật (hoặc tách thành chế độ 2 sau cờ riêng).**

Lý do cụ thể:
1. **Phù hợp đúng thực tế bằng chứng hiện tại (`9.png`)**: Vì **H1–H6 đều KHÔNG ĐẠT** (đặc biệt H3 phá vỡ nền GĐ2 đạt `-2,80%` ngoài mẫu), chưa hợp lý để đầu tư 8–11 ngày công + chunk WebGL `three` nặng cho một bộ mô phỏng phễu VCP dễ gây ấn tượng “tín hiệu đẹp giả”. Kế hoạch A chi phí thấp (3,5–5 ngày), đáp ứng ngay yêu cầu “giống bảng 3D Cấu trúc thời gian” (`10.png`).
2. **Tuân thủ triết lý sẵn có của repo**: `canvas3d.ts:2` chủ động tránh kéo `three` để nhẹ máy và vẽ `< 2 ms`; Kế hoạch A kế thừa trọn vẹn quyết định kiến trúc đó mà không sửa một dòng nào của `canvas3d.ts`.
3. **Mở đường tiến hoá không lãng phí**: Thiết kế tab `Mô phỏng 3D` theo dạng **nhiều góc nhìn** (như mẫu `TimeSpaceLayers.tsx` của tab Thời gian):
   - **Đợt 1 (Kế hoạch A)**: ra mắt góc nhìn **`Đường hầm D/W/M`** (ổn định, siêu nhẹ, dùng `Structure3Doc` sẵn có + thêm nút nhảy tới nến).
   - **Đợt 2 (mượn ý tưởng tinh tuý nhất của Kế hoạch B)**: khi đã xác minh parent cung cấp `dailyBars` đồng nhất `priceBasis`, bổ sung góc nhìn **`Phễu VCP`** hoặc **`Quỹ đạo Chu kỳ`** (thậm chí có thể dựng trên **Canvas 2D tự viết lớp riêng** thay vì WebGL để tiết kiệm ~180 KB bundle và miễn nhiễm lỗi mất WebGL context trên điện thoại), kèm đối chiếu rõ `T-ratio ~0,5×` (sách tr. 244), `độ sâu 10%–35%` (tr. 255), và nhắc `thiếu RS #8` (tr. 102).

---
*Các điểm không chắc / ngoài phạm vi đã ghi nhận rõ: (1) chưa xác minh vị trí chính xác tệp cờ tính năng frontend và component cha mount `Mtf3Panel` (đã tìm nhưng không chạy được shell/grep do giới hạn chỉ đọc); (2) bộ ảnh đính kèm bị khuyết các trang in thật 39–40 và 83–85; (3) quy tắc 7 Trend Template (tr. 102) bị dịch hơi ngược câu chữ nhưng ý nghĩa chuẩn đã ghi chú rõ.*
