<!-- T-093 · Antigravity CLI agy effort high · 2026-12-20 11:44 UTC · 221s · 1 lượt · 234873 token · cố vấn chỉ đọc; Claude kiểm lại trước khi áp dụng -->

> [!NOTE]
> Báo cáo **chỉ đọc** cho việc **T-093** (không chạy lệnh shell, không sửa/tạo/xoá tệp). Mọi nhận định mã nguồn đều kèm `File:dòng` đã đọc trực tiếp; quy tắc sách đối chiếu trực tiếp từ ảnh trang in đính kèm (`Ch.3 = in+2`, `Ch.5 = in+3`, `Ch.10 = in+6`); nội dung chưa đọc trực tiếp được ghi rõ **“chưa chắc”** kèm phép kiểm cho Claude.

---

# 1. RÀ SOÁT BẢNG “CẤU TRÚC MTF v3” HIỆN TẠI

## 1.1. Tổng hợp quan sát từ ảnh chụp (`dinh-kem-1-11.png`)

- Trên màn hình `dinhtuan-ck.vercel.app/?tab=phan-tich-ky-thuat`, dock `Cấu trúc MTF ●` chiếm phần lớn khung ngang nhưng **toàn bộ chữ quá nhỏ, tương phản thấp và dồn ngang 3 cột liền nhau**:
  - Thanh đầu chứa 4 nhóm điều khiển trên 1 dòng: tiêu đề + mô tả dài (`Ngày · Tuần · Tháng · EMA21/50/100 · MA200 · Dow · Minervini · Elliott`), nút `Lớp vẽ: Tổng quan / Giao dịch / Chuyên sâu`, và `2026-12-18 · engine 3.1.0-s6`.
  - Dòng `Phát lại` đứng riêng một hàng xám mờ, khó phân biệt với tab con phía dưới.
  - Hàng tab con gồm **5 tab cũ + `Mô phỏng 3D`** (`Tóm tắt`, `Xu hướng · Dow`, `Elliott`, `Nền · mức giá`, `Kiểm định`, `Mô phỏng 3D`) — `Mô phỏng 3D` nổi bật khác hẳn về kiểu đệm và cỡ chữ (`11px` so với `10.5px`).
  - Thẻ quyết định **`Chờ — chưa có thiết lập nào`** có 3 cột dày chữ (`Thiết lập` / `Cổng cấm vào` / `Kế hoạch nếu vào ở giá hiện tại`), đặt ngay trên ma trận 3 khung Ngày/Tuần/Tháng. **Điểm tốt cần giữ:** dòng chữ vàng cảnh báo `Kiểm định H5 không đạt: nhóm bị cổng chặn còn TỐT hơn nhóm được phép (+0,9% ngoài mẫu)` đang hiện trực tiếp. **Điểm rủi ro:** ngay bên trái lại có các số `H2 -1,8%`, `H3 -2,8%`, `H4 +0,1%` rất mờ bên cạnh 4 dấu chấm tròn thiết lập, không có giải thích bằng tiếng Việt đời thường, dễ gây cảm giác “chỉ chờ đủ điều kiện là vào”.
  - Ma trận Ngày/Tuần/Tháng dùng pill `GĐ 4 · Giảm` (đỏ), `GĐ 2 · Tăng` (xanh), `Chưa đủ MA200` (xám) nhưng **không ghi tuổi giai đoạn**, **không có điểm Trend Template**, **không có chip chất lượng Dữ liệu / Mẫu / Kiểm định**.
  - Ở `dinh-kem-1-11.png` cũng thấy rõ **tên định dạng ngày lệch chuẩn VN**: `2026-12-18` (ISO) ở góc phải thẻ, trong khi nơi khác lại dùng `dd/mm/yyyy`.

## 1.2. Danh sách khuyết điểm theo nhóm

| Nhóm | Vấn đề | Mức độ | File:dòng / Ảnh | Vì sao cần sửa |
|---|---|---|---|---|
| **Chữ nhỏ & `lint:ui`** | Hầu hết nội dung bảng dùng `text-[10px]` và `text-[10.5px]`; SVG `BasePanel` dùng `fontSize={8}` | **Cao** | `global-quanta/src/components/MainTabs/TaVnIndex/mtf3/Mtf3Panel.tsx:55,63-64,73,80-86,105-120,165,172,184,218-246`; `DecisionCard.tsx:22-56`; `BasePanel.tsx:21,30-79`; `StructureFrames.tsx:28-68`; `RibbonStrip.tsx:51-81`; `ElliottConfluence.tsx:20-58` | Dưới ngưỡng đọc dễ `11px` của QUANTA UI và `timeCenterV2.css:29-41` (`max(11px, 1em)`). `fontSize={8}` vi phạm quy tắc `tiny-text` (`scripts/ui-lint.mjs:23`). |
| **Chữ nhấn / gradient / nền slate** | `Mtf3Panel.tsx` dùng `linear-gradient`, `text-cyan-300`, `text-q-accent-strong`, `bg-slate-900/50`; `BasePanel.tsx` dùng `text-sky-200`, `bg-slate-800/40`; `StructureFrames.tsx` dùng `text-sky-200`, `bg-slate-800/40` | **Trung bình** | `Mtf3Panel.tsx:55,156,158,162,167,178`; `BasePanel.tsx:37`; `StructureFrames.tsx:11,15`; `RibbonStrip.tsx:20,23`; `ElliottConfluence.tsx:9` | Trái chuẩn QUANTA UI v2 (`--q-*`). Trần `accent-text` trong `scripts/ui-lint-budget.json:13` là **`181`** (prompt ghi nợ thực tế đang `182 > 181` — chưa chạy lệnh kiểm lại). Tuyệt đối không thêm mới lớp `text-q-accent*`/`text-sky-*`/`text-cyan-*`. |
| **Thông tin dày, thiếu phân cấp & câu trả lời** | Không có khối “Câu trả lời tóm tắt” có `n` và căn cứ; mở tab `Tóm tắt` phải tự ghép 3 cột quyết định + ma trận + mức giá | **Cao** | `Mtf3Panel.tsx:99-125`; ảnh `dinh-kem-1-11.png` | Trái hẳn mẫu `AnswersBlock.tsx:180-362` (tối đa 6 câu trả lời đọc hiểu trong 5 giây, có `n=...`, 3 chip chất lượng và nút mở rộng “Xem căn cứ”). |
| **Thiếu điều hướng & nhớ thu gọn** | Dùng tab phẳng (`role="tablist"`), mỗi lần chỉ xem được 1 mảnh; không có thanh neo A–G, không có scroll-spy, không thu gọn từng khối có nhớ trạng thái | **Trung bình** | `Mtf3Panel.tsx:33-46,174-200` | Không thể đối chiếu nhanh “Xu hướng & Dow” với “Nền & mức giá” hay “Kiểm định”; không đồng bộ UX với `TimeNav.tsx:12-23,195-243`. |
| **Thiếu nhãn chất lượng 3 trục (Dữ liệu / Mẫu / Kiểm định)** | Chỉ có badge chữ `MÔ TẢ` hoặc `MÔ TẢ · kiểm định KHÔNG ĐẠT` đơn lẻ; không tách riêng **Dữ liệu** (nến đóng? cơ sở giá? thiếu phiên?), **Mẫu** (`n` phiên/nhịp/kiểm định), **Kiểm định** (H1–H6) | **Cao** | `DecisionCard.tsx:22`; `RibbonStrip.tsx:81`; `StructureFrames.tsx:56`; `BasePanel.tsx:79`; `ElliottConfluence.tsx:29` | Không theo khuôn `QualityDetail` (`src/lib/time-center/v2Types.ts:12-18`) và `QualityPill` (`TimeV2Shared.tsx:86-143`). Người dùng không phân biệt được “chưa đủ 200 phiên” với “đủ dữ liệu nhưng kiểm định không đạt”. |
| **Chênh lệch phiên bản engine vs kiểm định bị giấu** | Giao diện hiển thị `engine 3.1.0-s6` nhưng bảng `Kiểm định` không ghi rõ số liệu H1–H6 được chạy trên engine **`3.0.0-s6`** (trước bản vá đối xứng `CHoCH↓` ngày 26/11/2026) | **Cao** | `Mtf3Panel.tsx:169,220`; `src/lib/quant-core/mtf3/version.ts:1`; `src/lib/quant-core/mtf3/structure.ts:111-118`; `backend/src/market/structure/validation3.js:3` | Dễ hiểu nhầm kết quả kiểm định ngày `30/10/2026` áp nguyên cho logic `CHoCH↓` mới ở `3.1.0-s6`. |
| **Khối “Kiểm định” quá dài, thiếu tóm tắt & thiếu mở rộng** | Bảng 6 hàng chữ mô tả dài + đoạn văn 4 dòng + `stageTable` nối ngang + thẻ sổ M1 dồn thẳng một cục | **Trung bình** | `Mtf3Panel.tsx:219-253` | Khó quét nhanh trạng thái H1–H6; nên hiện tóm tắt trạng thái + thanh/bảng gọn, phần phương pháp, CI, placebo và bảng giai đoạn đưa vào `<details>` mở rộng. |
| **Nguy cơ hiểu nhầm thành tín hiệu mua/bán** | (1) `DecisionCard.tsx` đặt tiêu đề `Kế hoạch nếu vào ở giá hiện tại`, dùng màu xanh emerald nổi cho `state === "setup"` (`bg-emerald-500/[0.07]`) và chữ `R:R ... đạt` ngay cả khi H1–H6 **đều KHÔNG ĐẠT**; (2) `BasePanel.tsx` có badge xanh cho `VCP` và `Phá vỡ` nhưng **không nhắc H3 = −2,80% ngoài mẫu**; (3) `decision3.ts` hiển thị tên thiết lập `Mua điều chỉnh` | **Cao** | `DecisionCard.tsx:7,26-58`; `BasePanel.tsx:37-39`; `src/lib/quant-core/mtf3/decision3.ts:14` | Người dùng mới dễ đọc `Mua điều chỉnh` / `Phá vỡ` / `R:R 1:2,5 đạt` như khuyến nghị giao dịch dù H3 **âm có ý nghĩa thống kê** (`-2,799% [-5,311%; -0,457%]`, `validation3.js:3`). |
| **Thuật ngữ lẫn Anh–Việt & tiếng Nhật / viết tắt khó hiểu** | Lẫn `Trend Template`, `Dow`, `BOS`, `CHoCH`, `VCP`, `pivot`, `footprint`, `dryUp`, `undercut`, `R:R`, `BH-FDR`, `IS/OOS`, `stage`; trong `structure.ts`/`StructureFrames.tsx`/`decision3.ts` còn chữ Nhật `押し安値`, `戻り高値` | **Trung bình** | `Mtf3Panel.tsx:161,218-246`; `StructureFrames.tsx:32-33,44-47`; `BasePanel.tsx:37-47`; `decision3.ts:14,17,74`; `structure.ts:216-218` | Người Việt phổ thông khó hiểu; cần tên Việt chuẩn kèm ký hiệu gốc trong ngoặc/tooltip (ví dụ *“Đổi cấu trúc tăng (CHoCH↑)”*, *“Đáy bảo vệ xu hướng”*, *“Tỉ lệ khối lượng 10/50 phiên”*). |
| **Sai lệch chú thích và logic `baseCount`** | Tooltip UI và chú thích code nói “số nền kể từ đầu GĐ 2 (nền 1–2 tốt, 4–5 lỏng lẻo)”, nhưng code thực tế đếm **mọi đỉnh sóng nhỏ `H` đã xác nhận** từ đầu `S2`, kẹp tối đa `10` | **Cao** | `BasePanel.tsx:48`; `src/lib/quant-core/mtf3/bases.ts:132-139` | Có thể thổi phồng `baseCount`, khiến người dùng tưởng cổ phiếu đang nền 4–5 dù mới chỉ đi ngang dao động sóng nhỏ. Phải ghi chú rõ *“ước lượng theo đỉnh sóng H (khác đếm nền thực theo sách)”*. |
| **Bất nhất công thức `dryUp` vs `breakout`** | `dryUp` tính TB50 **gồm cả phiên `end`**, còn `breakout` tính TB50 **tới `i - 1`** và `break` ở phiên phá vỡ **đầu tiên** trong cửa sổ 10 phiên | **Trung bình** | `src/lib/quant-core/mtf3/bases.ts:38-41,112-113,150-153` | Không sai kiểu crash nhưng không giải thích trong UI → người dùng tự chia khối lượng kiểm lại thấy lệch. |
| **Lọc nến chưa đóng (`!b.partial`) không đồng nhất** | Route `/api/market/structure3/:symbol` chỉ lọc `b.close > 0`, **không loại nến `partial`**, khác với `scanStructure` (`!b.partial && b.close > 0`) | **Cao** | `backend/src/market/structure/structureService.js:56-59,126` | Trong phiên giao dịch, số liệu bảng có thể nhảy khi nến ngày chưa đóng 15:15. Phải hiển thị trạng thái phiên / cảnh báo nến đang chạy và lọc `!b.partial` ở lớp hiển thị mới. |
| **Crash khi mảng rỗng ở `buildStructure3`** | `asOf: daily[t].date` với `t = daily.length - 1` sẽ ném `TypeError` nếu `daily.length === 0` | **Thấp** | `src/lib/quant-core/mtf3/doc.ts:11-18` | Cần guard ở lớp model/giao diện (không gọi `buildStructure3([])`). |
| **Định dạng ngày không nhất quán & đơn vị giá thiếu chú thích VN** | Header dùng ISO `2026-12-18` trong khi bảng con đổi sang `dd/mm/yyyy`; giá không ghi rõ đơn vị `đồng` hay `nghìn đồng` / cơ sở giá `priceBasis` | **Trung bình** | `Mtf3Panel.tsx:169`; `BasePanel.tsx:6,43`; `StructureFrames.tsx:7`; `Mtf3Panel.tsx:38` | `viPrice` ở `viFormat.ts:56-60` và `PRICE_BASIS_LABEL` ở `useTaSeries.ts:55-61` đã có sẵn nhưng `Mtf3Panel` chưa dùng. |
| **Thiếu đối chiếu “đúng sách Minervini” & thiếu yếu tố VN** | Engine dùng `EMA21/50/100/MA200`, thiếu `MA150`, thiếu `RS`, thiếu tiêu chí khối lượng tuần, thiếu độ rộng/VN-Index, thiếu đánh dấu trần/sàn & T+2 | **Trung bình** | `src/lib/quant-core/mtf3/structure.ts:143-161`; `Mtf3Panel.tsx:100-125` | Xem chi tiết Mục 2 và Mục 3. |

---

# 2. ĐỐI CHIẾU SÁCH *“Giao dịch như một phù thủy chứng khoán”* (Mark Minervini)

> [!IMPORTANT]
> **Ràng buộc dự án bắt buộc:** **KHÔNG** thay đổi công thức `mtf3/*` hiện có (`EMA21/50/100/MA200`, `vcpRatio: 0.75`, `baseCount`, `dryUp`, `decision3`). Mọi tiêu chí “đúng sách” dưới đây phải là **lớp hiển thị/đối chiếu song song** tính riêng từ `dailyBars` đã đóng (sau cờ tính năng mới), ghi rõ *“Đối chiếu sách Minervini — khác engine MTF-v3”*, không tinh chỉnh tham số bằng dữ liệu 2025+, và giữ nhãn **`Mô tả, chưa kiểm định`**.

## 2.1. Bảng đối chiếu quy tắc sách vs Engine `mtf3`

| Thành phần | Quy tắc trong sách (trang in bản quét tiếng Việt) | Engine `mtf3` đang đo (`File:dòng`) | Chênh lệch / Xử lý ở lớp đối chiếu song song |
|---|---|---|---|
| **SEPA tổng thể** | Tiêu đề *“NĂM THÀNH PHẦN THEN CHỐT CỦA SEPA”* nhưng bản in chỉ liệt kê **4 mục**: (1) Xu hướng, (2) Nền tảng cơ bản tốt (in sai *“Fundemental”*), (3) Chất xúc tác, (4) Điểm mua hợp lý — **tr. 46** *(mục 4 chưa xem trực tiếp trang 47, dựa T-092:45 — cần kiểm lại nếu trích chi tiết mục 4)*. | Chỉ đo thuần kỹ thuật (Xu hướng + Điểm vào mô tả); **không** có cơ bản/chất xúc tác/thị trường chung. | Ghi chú rõ ở khối Nguồn: *“Bảng này chỉ đo thành phần Xu hướng & Cấu trúc giá; cơ bản/chất xúc tác xem tab Cơ bản/CAN SLIM.”* |
| **Trend Template #1** | Giá hiện tại > **MA150** (30w) **và MA200** (40w) — **tr. 102**. | `c > e100 && c > m200` (`structure.ts:153`). | Lớp đối chiếu sách tính `close > SMA150 && close > SMA200`. |
| **Trend Template #2** | **MA150 > MA200** — **tr. 102**. | `e100 > m200` (`structure.ts:154`). | Lớp đối chiếu sách tính `SMA150 > SMA200`. |
| **Trend Template #3** | **MA200 dốc lên ít nhất 1 tháng** (nhiều trường hợp tối thiểu **4–5 tháng**) — **tr. 102**. | `m200 > m200[t-20]` (~1 tháng) (`structure.ts:7,145,155`). | Lớp đối chiếu sách hiện **cả 2 mốc**: dốc `20 phiên (~1 tháng)` (điều kiện #3) và ghi chú phụ `100 phiên (~5 tháng)` khi đủ `≥ 300` phiên. |
| **Trend Template #4** | **MA50** (10w) > **MA150** (30w) **và > MA200** (40w) — **tr. 102**. | `e21 > e50 && e50 > e100 && e100 > m200` (`structure.ts:156`). | Lớp đối chiếu sách tính `SMA50 > SMA150 && SMA150 > SMA200`. |
| **Trend Template #5** | Giá hiện tại > **MA50** — **tr. 102**. | `c > e50` (`structure.ts:157`). | Lớp đối chiếu sách tính `close > SMA50`. |
| **Trend Template #6** | Giá hiện tại cao hơn đáy 52 tuần **ít nhất 30%** (`close ≥ 1.30 × lo52`) — **tr. 102**. | `enough && c >= 1.3 * lo`, nhưng `enough` là **`≥ 120` phiên** (`structure.ts:149,158`), **không phải 252**. | Lớp đối chiếu sách dùng cửa sổ `252` phiên; nếu `120 ≤ n < 252` ghi *“Tạm tính (thiếu đủ 52 tuần)”*. |
| **Trend Template #7** | Giá cách đỉnh 52 tuần **≤ 25%** (`close ≥ 0.75 × hi52`, càng gần đỉnh càng tốt). *Bản dịch tiếng Việt in ngược: “ít nhất là 25%”* — **tr. 102**. | `enough && c >= 0.75 * hi` (`structure.ts:159`). | Ghi chú trực tiếp cho người Việt: *“Cách đỉnh 52 tuần không quá 25% (lưu ý bản dịch Việt tr. 102 in nhầm ‘ít nhất’)”*. |
| **Trend Template #8 (RS)** | Xếp hạng **RS của IBD ≥ 70** (ưa thích 80–90) — **tr. 102**. | **Không có** (`mtf3` chỉ có 7 tiêu chí giá `c1..c7`). | **Không bịa RS IBD.** Hiện mục #8 là `Chưa đo (thiếu xếp hạng toàn thị trường)` kèm dòng phụ **Sức mạnh tương đối so với VN-Index** (mô tả, tính từ `benchmarkBars`, **không** thay thế điểm RS 0–99 của IBD). |
| **4 giai đoạn chu kỳ** | GĐ1 tích luỹ/nằm chết (KL mỏng) (**tr. 89**); GĐ2 tăng giá (vào khi đủ 8 tiêu chí TT, có nền bậc thang) (**tr. 90–92, 102–103**); GĐ3 phân phối & GĐ4 giảm giá (**chưa đọc trực tiếp trang in định nghĩa chi tiết GĐ3/GĐ4 — chưa chắc số trang**). | Máy trạng thái `S1/S2/S3/S4` trễ `stageHold: 3`, riêng `S2→S3/S4` khi `c < m200` đổi ngay (`structure.ts:169-197`). | Giữ nguyên GĐ từ engine; ghi rõ nhãn *“GĐ theo engine MTF-v3 (khác sách ở MA100/EMA và thiếu RS)”*. |
| **6 tiêu chí chuyển tiếp GĐ1→GĐ2** | (1) Giá > MA150 & MA200; (2) MA150 > MA200; (3) MA200 dốc lên; (4) Đỉnh/đáy cao dần; (5) Tuần tăng KL lớn, tuần chỉnh KL thấp; (6) Số tuần KL tăng > số tuần KL giảm — **tr. 91–92**. (kèm thoát đáy 52w 25%–30%, **tr. 90**). | `mtf3` **không** tính tiêu chí #5 và #6 (khối lượng tuần). | Tính bổ sung dạng **bảng kiểm 6 tiêu chí GĐ1→GĐ2** ở khối Giai đoạn từ `dailyBars` (gộp tuần bằng `aggregate(..., "W")` + `closedIndex`, chỉ kỳ tuần đã đóng). |
| **Cảnh báo bán tháo GĐ2** | *“Xuất hiện các ngày hoặc tuần giảm giá mạnh nhất kể từ lúc bắt đầu GĐ2”*, thường kèm KL lớn áp đảo (Hình 5.21 CROX đánh dấu riêng 2 mũi tên) — **tr. 114**. | **Không có.** | Không ghép `AND` cứng cả hai kỷ lục (tránh sai lệch T-091 đã phản biện ở T-092): gắn 2 cờ mô tả tách riêng: `giảm mạnh nhất từ đầu S2` và `giảm kèm KL cao (≥ 2× TB50)`. |
| **Đếm nền giá GĐ2** | Nền 1–2 tốt nhất, nền 3 ít rõ, nền 4–5 lỏng lẻo dễ thất bại; *“bản thân việc đếm nền không cho biết đã đạt đỉnh hay chưa”*; nền thường 5–26w (ngắn 4–5w, có thể > 1 năm) — **tr. 103–104**. | `baseCount` đếm **mọi đỉnh sóng nhỏ `H`** từ đầu `S2`, kẹp tối đa 10 (`bases.ts:132-139`). | Giữ nguyên số của engine nhưng **bắt buộc** gắn chú thích *“ước lượng theo đỉnh sóng H (chưa phải đếm nền phá vỡ thực)”*. |
| **Thời gian nền (Ch.10)** | **tr. 241**: *“3 tuần đến 60 tuần”* (có lỗi in bỏ trống số độ sâu tối thiểu); **tr. 257**: *“3 tuần cho đến 65 tuần”*. | `minBars: 15` (3w), `maxBars: 325` (65w) (`bases.ts:10-11`). | Khớp tốt; ghi chú mốc `3–65 tuần` (tham chiếu tr. 241 & tr. 257). |
| **VCP (thu hẹp biến động)** | Mỗi nhịp sau giảm khoảng **một nửa (`~0,5×`, lệch vài %)**; thường **2–4T** (ít khi 5–6T). Nền phẳng / hộp Darvas 4–7w, 10%–15% không cần co thắt — **tr. 244**. Ví dụ VIVO `40W 31/3 4T` (**tr. 247**, tỷ số 0,548 / 0,471 / 0,375). | `vcpRatio: 0.75` (`bases.ts:10,109`). | Hiện **song song** 2 cột cho từng nhịp `T`: `Tỷ lệ đạt engine (≤ 0,75×)` và `Tỷ lệ gần quy tắc ~nửa (≤ 0,55×, tham số mô tả)`. |
| **Độ sâu nền** | Nền kiến tạo **10%–35%**; *“hiếm khi mua cổ phiếu giảm > 60%”* — **tr. 255**. | `minDepth: 0.08`, `maxDepth: 0.35`, `maxDepthFirst: 0.50` (`bases.ts:10,141`). | Biểu đồ độ sâu nền vẽ 3 mốc: `10%–35%` (vùng sách tr. 255), `50%` (trần nền đầu engine), `60%` (mốc hiếm mua tr. 255). |
| **Pivot & KL cạn / phá vỡ** | Điểm pivot = đường kháng cự yếu nhất bên phải nền; KL **cạn kiệt định tính** (*“sụt giảm mạnh”, “thấp nhất”*); phá vỡ kèm mở rộng KL — **tr. 248, 251**. **Không có con số `0,75` hay `1,4`.** | `dryUp: 0.75` (gồm phiên cuối), `breakoutVol: 1.4` (TB50 tới `i-1`) (`bases.ts:10,112-113,150-153`). | Ghi chú rõ `0,75` và `1,4` là **ngưỡng vận hành của engine**, không phải hằng số sách. |
| **Rũ bỏ (undercut)** | 1–3 phiên rũ bỏ (thủng đáy rồi vòng lên) ở đáy nền / bên phải / tay cầm / pivot — **tr. 260**. **Không có số `≤ 3 phiên` hồi.** | `undercutBars: 3`, `break` ngay lần đầu của mỗi đáy `L` (`bases.ts:10,115-123`). | Hiển thị rõ *“đếm tối đa 1 lần mỗi đáy sóng L, hồi trong ≤ 3 phiên (tham số engine)”*. |
| **Cầu lớn (big demand)** | KL tăng **vài trăm % tới 1.000%** so với TB sau đáy/phía phải nền — **tr. 265**. | **Không có.** | Gắn cờ mô tả phụ cho phiên tăng `≥ 2%` kèm `KL ≥ 3× TB50[i-1]` (*tham số mô tả minh hoạ tr. 265*). |

---

# 3. PHÙ HỢP THỊ TRƯỜNG VIỆT NAM (QUYẾT ĐỊNH CỤ THỂ)

| Đặc thù TTCK VN | Ảnh hưởng tới MTF-v3 / Sách Minervini | Quyết định xử lý trong kế hoạch | Nguồn dữ liệu trong repo / Ghi chú |
|---|---|---|---|
| **Biên độ ±7% HOSE / ±10% HNX / ±15% UPCoM & nến trần/sàn** | Nến trần/sàn cứng (OHLC phẳng hoặc biên rất hẹp) làm sai ATR14, bóp méo nền VCP, tạo “gap” ảo kiểu Mỹ và làm `pos52 = null` khi `hi52 === lo52`. | **Không sửa ATR engine.** Trên lớp hiển thị VN: (1) gắn nhãn sàn & biên độ hiện hành; (2) phát hiện nến nghi trần/sàn (`|close/prevClose - 1| ≥ limitPct - 0.002` và `high === low` hoặc `close === high`/`close === low`); (3) đếm số phiên trần/sàn trong nền hiện tại và cảnh báo *“Có k phiên trần/sàn — ATR/co thắt có thể bị méo”*; (4) không gọi biên mở đầu bằng nến trần/sàn là “gap cầu lớn kiểu Mỹ”. | **CÓ SẴN** `venueLimitPct`, `venueTickSize`, `normalizeVenue` ở `global-quanta/src/lib/price-action/market.ts:18-28`. **Chưa chắc** tệp cung cấp `refPrice` / `closeNominal` chính thức — nếu không có `refPrice`, dùng `prevClose` và ghi chú *“ước lượng theo prevClose”* (kiểm chứng ở mục 6). |
| **Phiên ATO / ATC / PLO & nến ngày đóng 15:15** | Sách Mỹ giả định khớp liên tục 9:30–16:00. VN có ATO (HOSE), ATC (HOSE/HNX), PLO (HNX 14:45–15:00) và chốt nến ngày sau 15:15 giờ VN. | (1) Dùng đúng `isDailyBarClosed(date, at)` (mốc `15:15` VN) và `sessionTime` để gắn chip **Dữ liệu**: `ok` nếu nến cuối đã đóng, `partial` nếu đang trong phiên (`partialToday`); (2) khi `dailyLastPartial === true`, lọc bỏ nến ngày đang chạy ở lớp đối chiếu sách & `StructureSpace3D` để tránh nhảy số giữa phiên; (3) ghi chú *“Giá đóng cửa VN bao gồm phiên ATC”*. | **CÓ SẴN**: `isDailyBarClosed` (`price-action/market.ts:36-42`), `sessionTime` (`lib/time-center/sessionTime.ts:52-90`), `dailyLastPartial` (`TVChartPanel.tsx:1857`). |
| **T+2 (T+3 trước 29/08/2022)** | Sách Minervini cho phép cắt lỗ ngay trong phiên hoặc T+1. Tại VN cổ phiếu mua phiên T phải chờ chiều T+2 mới bán được (T+3 trước 29/08/2022), nên kịch bản “mua phá vỡ rồi cắt lỗ 1 ATR nếu tụt ngay” **không thực thi được**. | Trong khối `Kế hoạch tham khảo (mô tả)` và chú thích pivot: thêm dòng cảnh báo cố định **`Rủi ro T+2: nếu giá quay đầu sau khi mua, chưa bán được cho tới phiên T+2 (trước 29/08/2022 là T+3)`**; đồng thời tính thêm `lỗ tối đa lý thuyết 2 phiên kịch sàn` (`1 - (1 - limitPct)^2`, VD: HOSE ≈ `−13,5%`, HNX ≈ `−19,0%`, UPCoM ≈ `−27,8%`) như **cảnh báo rủi ro mô tả**. | Quy định `backtest-intraday-note` đã ghi `T+2.5` tại `TVChartPanel.tsx:1941` (cần thống nhất chữ **`T+2`** theo thực tế chiều T+2, **chưa chắc** mã `settlementTime` trong `time-center` ghi gì — Claude kiểm ở mục 6). |
| **Nến ma / phiên nghỉ / Tết / lễ** | Kỳ nghỉ Tết kéo dài 1–2 tuần làm lệch số ngày lịch so với số phiên (`bars`), và nến phẳng không giao dịch tạo `volume = 0`. | Luôn dùng **đơn vị `phiên` cho khung D, `tuần đã đóng` cho W, `tháng đã đóng` cho M**; hiển thị thêm `missingSessions` và `zeroVolumes` (nếu có) vào tooltip chip **Dữ liệu** — tái dùng cách `timeContext.ts:404-410`. | **CÓ SẴN**: `makeVnTradingCalendar` / `fetchGatewayHolidays` (`timeContext.ts:7-10`, `useTimeCenter.ts:19`), `series.quality.flatBars` (`useTaSeries.ts:21`). |
| **Giá điều chỉnh (cổ tức/thưởng/chia tách) & đơn vị giá** | `useTaSeries` hỗ trợ nhiều `priceBasis` (`ADJUSTED_CUMULATIVE`, `SSI_LATEST_EVENT_ADJUSTED`, `NOMINAL_UNADJUSTED`, `INDEX_POINTS`). Khác `priceBasis` giữa `/structure3` và biểu đồ sẽ làm giá pivot/EMA lệch hẳn! Đơn vị cổ phiếu VN là **đồng** (thường 10.000–100.000 đ) hoặc đôi khi người dùng quen đọc **nghìn đồng**. | (1) Kiểm khớp `doc.priceBasis === dailyPriceBasis`; nếu lệch, chip **Dữ liệu** chuyển `partial` và hiện cảnh báo đỏ/vàng nhạt + tắt tính toán chênh lệch trực tiếp trên `dailyBars` (giống cơ chế an toàn của `mtf3Space/types.ts:81-87`); (2) hiển thị `PRICE_BASIS_LABEL[priceBasis]` ngay đầu khối A; (3) giữ **đồng nhất đơn vị theo trục chart** (`viPrice(x, priceDigitsFor(bars))`), ghi rõ chú thích `đơn vị: đồng` (hoặc `điểm` với chỉ số). | **CÓ SẴN**: `PRICE_BASIS_LABEL` (`useTaSeries.ts:55-61`), `viPrice`/`priceDigitsFor` (`viFormat.ts:13-19,56-60`), `corporateActions` (`TVChartPanel.tsx:150`). |
| **Thanh khoản thấp & mã UPCoM** | Mã UPCoM biên độ ±15% và cổ phiếu GTGD TB20 < 5 tỷ dễ tạo nến râu dài, `dryUp` giả và phá vỡ ảo không thể vào/ra lô lớn. | Tính `GTGD TB20` (`avg(close * volume)` 20 phiên đã đóng — khớp ngưỡng lọc `5e9` ở `structureService.js:132-133`). Nếu `< 5 tỷ/phiên` hoặc sàn `UPCOM`, gắn cảnh báo chip **Dữ liệu = `partial`** với lý do *“Thanh khoản thấp (< 5 tỷ/phiên)”* hoặc *“Sàn UPCoM (±15%), rủi ro trượt giá/gap”*. | **CÓ SẴN** trong `dailyBars` (`close * volume`) + `normalizeVenue`. Không cần API mới. |
| **Lô giao dịch 100 CP** | Sách Mỹ tính cổ phiếu lẻ / lô tuỳ ý; VN giao dịch lô chẵn `100` CP. | Mọi mô tả về kế hoạch tham khảo không hiển thị số lượng mua lẻ; nếu nhắc quy ước rủi ro thì ghi `lô 100 CP` (khớp `SepaDoc.risk.lot` ở `useSepa.ts:88`). | **CÓ SẴN** (hằng số VN `100` CP; `useSepa.ts:88`). |
| **Chuyển HNX → HOSE ngày 28/12/2026** | **Chưa có trong mã đã đọc.** Khi cổ phiếu chuyển sàn ngày `28/12/2026`, biên độ đổi từ `±10% → ±7%` và bước giá đổi từ `100 đ → 10/50/100 đ`, làm nến lịch sử trước/sau mốc có biên độ khác nhau. | Hỗ trợ hàm tra biên độ theo **ngày** (`venueAt(date, exchangeHistory)`), tái dùng cấu trúc `ExchangePeriod` có sẵn của `src/lib/time-center/types.ts:75-80`. Khi lịch sử nền trải qua ngày đổi sàn, gắn ghi chú *“Chuỗi đi qua ngày đổi sàn (biên độ thay đổi)”*. **Không tự đoán** danh sách mã chuyển sàn. | Kiểu `ExchangePeriod` **CÓ SẴN** (`time-center/types.ts:75-80`). **KHÔNG có sẵn** bảng lịch sử đổi sàn cụ thể `28/12/2026` trong các tệp đã đọc (**chưa chắc**). |
| **VN-Index làm chuẩn (thay S&P 500 / Nasdaq)** | Sách Minervini so sánh cổ phiếu với S&P 500 / Nasdaq và dùng RS IBD 0–99. | Dùng `benchmarkBars` (`VNINDEX`) sẵn có từ `TaCommandCenterTab.tsx:37` → `TVChartPanel.tsx:154` để tính **sức mạnh giá tương đối so VN-Index** (mô tả): tỷ suất 63/126/252 phiên của mã − VN-Index (hoặc đường RS ratio `close / vnindexClose` so với MA50 của chính đường RS). Ghi rõ **KHÔNG phải xếp hạng RS 0–99 của IBD**. Ẩn khi `isIndexTicker(ticker)`. | **CÓ SẴN**: `benchmarkBars`, `benchmarkProvenance` (`TaCommandCenterTab.tsx:37,71`, `TVChartPanel.tsx:154-156`). |
| **Nhóm ngành ICB** | Sách nhấn mạnh sóng dẫn dắt theo nhóm ngành. | Hiển thị dòng bối cảnh ngành rút gọn (tên ngành + hạng ngành nếu có) khi sẵn có từ `useSepa()` (`sectors` ở `useSepa.ts:81`); nếu mã không có trong bản quét SEPA thì ghi *“Chưa có dữ liệu ngành”*, **không** gọi API nặng mới chỉ cho tab MTF. | **CÓ MỘT PHẦN**: `useSepa.ts:81` có `sectors` và `row.sector` (chỉ phủ các mã trong `/strategies/sepa`). **Chưa chắc** repo có bảng phân loại ICB toàn sàn riêng không (Claude kiểm). |
| **Khối ngoại & room** | Sách Mỹ không có khái niệm room ngoại; ở VN, khối ngoại mua/bán ròng và kịch trần room ảnh hưởng cung cầu nền lớn. | **Tuỳ chọn tải lười** (chỉ khi người dùng mở mục “Bối cảnh VN” ở khối Kiểm định & nguồn): hiển thị tổng ròng 20 phiên và % room còn lại nếu có. **Không** bắt buộc gọi `/ta-flow` khi mở tab MTF mặc định để tránh tải thừa. | **CÓ SẴN** qua `useTaFlow.ts:5,20` (`ForeignDay.netVal`, `room`). |
| **Thị trường chung (độ rộng) thay thành phần “thị trường chung” trong SEPA** | Sách nhấn mạnh giao dịch thuận thị trường chung. | Hiển thị 1 dòng bối cảnh gọn (chỉ đọc, không dùng làm cổng cấm vào): tỷ lệ/số mã tăng-giảm hoặc `market.sepa` từ `useSepa.ts:67-71,82` (`chi_so`, `tren_MA50`, `tren_MA200`, `ngay_phan_phoi_25_phien`, `ty_le_dat_trend_template`, `danh_gia`). | **CÓ MỘT PHẦN**: `useSepa.ts:67-71,82` có `SepaMarketHealth`; ảnh `dinh-kem-1-11.png` thanh đầu có độ rộng trực tiếp `129▲ 46■ 195▼`. **Chưa chắc** tệp/endpoint của thanh độ rộng đầu trang (Claude kiểm). |
| **Thuật ngữ tiếng Việt chuẩn** | Tránh trộn Anh–Việt/Nhật. | Chuẩn hoá bảng từ: *Giai đoạn 1–4 (Tích lũy / Tăng giá / Phân phối / Giảm giá)*, *Đổi cấu trúc tăng/giảm (CHoCH↑/↓)*, *Phá cấu trúc thuận chiều (BOS)*, *Đáy bảo vệ xu hướng* (bỏ chữ Nhật), *Đỉnh hồi cản giảm*, *Nền giá / Vùng củng cố*, *Co thắt biến động (VCP)*, *Điểm tựa (pivot)*, *Cạn khối lượng*, *Rũ bỏ (undercut)*, *Mức hỗ trợ / kháng cự*, *Ngoài mẫu / Trong mẫu*. | Đồng bộ trên `Mtf3PanelV2`, `AnswersBlock`, bảng kiểm sách và tooltip. |
| **Định dạng số / ngày VN** | Lẫn ISO và dấu chấm thập phân. | **Toàn bộ** ngày hiển thị `dd/mm/yyyy` (`dateVi` trong `TimeV2Shared.tsx:53-57`); số thập phân dấu phẩy `,`, phân tách nghìn dấu chấm `.`, dấu âm `−` (Unicode minus). | **CÓ SẴN**: `dateVi`, `num`, `pct` (`TimeV2Shared.tsx:28-57`), `viPrice`, `viVolume` (`viFormat.ts:13-29`). |

**Tóm tắt dữ liệu KHÔNG có sẵn trong repo (phải ghi thẳng trên UI, tuyệt đối không bịa):**
- Xếp hạng **RS IBD 0–99** toàn thị trường (tiêu chí #8 Trend Template tr. 102).
- **Cơ bản / chất xúc tác** (SEPA mục 2–3 tr. 46) — chỉ liên kết người dùng sang tab Cơ bản/CAN SLIM.
- **Lịch sử chuyển sàn chính xác theo mã (VD: HNX→HOSE 28/12/2026)** — chỉ có cấu trúc kiểu `ExchangePeriod`.
- **Nền giá khung Tháng (`M`)** — `compactBases3` (`bases.ts:175-182`) chỉ tính `D` và `W`.
- **Elliott khi đang Phát lại** — `buildStructure3(..., { elliott: false })` (`TVChartPanel.tsx:388`).
- **Tài liệu kiểm định cho engine `3.1.0-s6`** — số liệu H1–H6 hiện hành thuộc **`3.0.0-s6`** (`validation3.js:3`).

---

# 4. THIẾT KẾ GIAO DIỆN CHUẨN HOÁ (THEO KHUNG TRUNG TÂM THỜI GIAN v2)

## 4.1. Cấu trúc khối A–G (một phương án duy nhất)

Bọc toàn bộ dưới root `.q-ui.mtf3v2` (dùng token `--q-*`, `@container`, `tabular-nums`, `min-width: 0`). Thanh neo `Mtf3Nav` dính đỉnh (`sticky`), scroll-spy, thu gọn từng khối có nhớ vào `localStorage` (`gq.mtf3.v2.collapsed.1`), tự mở hết khi `@media print` (theo đúng khuôn `TimeNav.tsx:25-243`).

| Mã | Tên khối (ngắn trên thanh neo) | Nội dung chính | Nguồn dữ liệu |
|---|---|---|---|
| **A** | `Tóm tắt` *(Câu trả lời)* | Đầu trang: tên mã, ngày dữ liệu `dd/mm/yyyy`, số nến D/W/M, `PRICE_BASIS_LABEL`, sàn & biên độ (`±7/±10/±15%`), cảnh báo nếu nến cuối chưa đóng / lệch `priceBasis` / thanh khoản thấp. Thanh **`Lớp vẽ trên biểu đồ`** + thanh **`Phát lại`** gọn phía dưới. Lưới **6 thẻ Câu trả lời** (mỗi thẻ có `n=...`, 3 chip chất lượng **Dữ liệu / Mẫu / Kiểm định**, nút *“Xem căn cứ”*). | `doc`, `dailyBars`, `benchmarkBars`, `dataContext`, `replay` |
| **B** | `Xu hướng` *(Xu hướng & Dow)* | Ma trận tổng hợp Ngày / Tuần / Tháng (giữ từ v3 nhưng tăng cỡ chữ ≥ 11px) + thẻ `RibbonStrip` (dải EMA21/50/100/MA200, Kendall τ, thang vị trí) + `StructureFrames` (Dow, đáy bảo vệ / đỉnh hồi — **bỏ chữ Nhật**, sự kiện gần nhất, *“Chân dưới đổi theo chân trên”*). | `doc.ribbon`, `doc.structure` |
| **C** | `Giai đoạn` *(GĐ & Trend Template)* | (1) **Biểu đồ SVG #1: Thanh 8 tiêu chí Trend Template theo sách** (tính song song từ `dailyBars` với `SMA50/150/200`, ghi rõ `#8 RS: chưa đo` + dòng phụ RS so VN-Index nếu có); (2) **Biểu đồ SVG #2: Dải giai đoạn lịch sử** (`S1–S4` theo thời gian từ `doc.structure.frames.D.segments`, tô nhạt `--q-*`, hover/chọn xem ngày bắt đầu–kết thúc & số phiên); (3) Bảng kiểm **6 tiêu chí chuyển tiếp GĐ1→GĐ2** (có khối lượng tuần, tr. 91–92) và cảnh báo phân phối tr. 114 (*tách 2 cờ mô tả*). | `doc.structure`, `dailyBars`, `benchmarkBars` |
| **D** | `Nền giá` *(Nền & mức giá)* | Thẻ nền Ngày & Tuần (phác hoạ nâng cấp ≥ `11px` chữ, bỏ `fontSize={8}`), bảng nhịp co `T1…Tn` so **song song** `engine (≤ 0,75×)` vs `gần sách ~nửa (≤ 0,55×, mô tả)`, ghi chú `baseCount` đếm đỉnh `H`, cờ **trần/sàn trong nền**, cảnh báo **T+2** ở kế hoạch tham khảo. **Biểu đồ SVG #3: Phân bố độ sâu nền** (vạch `10–35%` sách, `50%` engine, `60%` sách tr. 255 + chấm vị trí nền hiện tại). Thang mức hỗ trợ / kháng cự 3 khung. | `doc.bases`, `dailyBars`, `exchange` |
| **E** | `Elliott` *(Elliott × EMA)* | Tái cấu trúc `ElliottConfluence` theo token `--q-*`, chữ ≥ 11px, 3 chip chất lượng; khi Phát lại hoặc lỗi hiện trạng thái trống rõ lý do. | `doc.elliott` |
| **F** | `Mô phỏng 3D` | **GIỮ NGUYÊN `StructureSpace3D.tsx` và `lib/ta-command-center/chart/mtf3Space/*`**, không thiết kế lại; chỉ mount **lazy** bên trong khối `F` khi `mtf3Space3d === true` **và** khối `F` đang mở (chưa thu gọn), đồng nhất dòng nhãn chip **Dữ liệu / Mẫu / Kiểm định** ngay trên khung bao khối `F`. Nếu `mtf3Space3d === false`, ẩn mục `F` khỏi thanh neo (giữ A–E, G). | `doc`, `dailyBars`, `dailyPriceBasis`, `replayDate`, `onJumpDate` |
| **G** | `Kiểm định` *(Kiểm định & nguồn)* | **Rút gọn mặc định**: (1) dải tóm tắt `0/6 giả thuyết ĐẠT · engine kiểm định 3.0.0-s6 vs đang chạy 3.1.0-s6`; (2) bảng H1–H6 gọn 1 dòng/giả thuyết (GT · Tên ngắn · Ngoài mẫu · Kết quả); (3) **Mở rộng `<details>`**: phương pháp VNDirect 2013–2026, CI 95%, placebo, `stageTable`, chú giải sách vs engine, bối cảnh VN (ngành ICB/độ rộng từ `useSepa` + khối ngoại/room tải lười tuỳ chọn); (4) `MomentumLedgerCard` (sổ M1) nâng chữ ≥ 11px. | `doc.evidence`, `momentum`, `useSepa` (tải khi mở?), `useTaFlow` (tải khi mở) |

## 4.2. Quyết định tái sử dụng `TimeV2Shared` — **KHÔNG sửa tab Thời gian**

**Quyết định:** **Tạo 1 mô-đun chia sẻ rất mỏng `global-quanta/src/components/MainTabs/TaVnIndex/shared/analysisUi.tsx` (kèm CSS `analysisUi.css`) CHỈ chứa các primitive thuần mới** (`QualityPill`, `NavSectionRail`, `SmallTable`, `StatTile`, `MissingNote`, và định dạng `dateVi`, `numVi`, `pctVi`), **không đụng vào `timeCenter/TimeV2Shared.tsx` hay `timeCenter/timeCenterV2.css` ở PR này**.

- **Chứng minh vì sao chọn cách này thay vì import thẳng hoặc sửa `TimeV2Shared.tsx`:**
  1. `TimeV2Shared.tsx:16` ràng buộc kiểu `V2Model` gắn chặt với `TimeCenterModel`; `QualityPill` (`TimeV2Shared.tsx:86-143`) dùng các class `.tv2-chip`, `.tv2-tip`, `.tv2-tooltip` được định nghĩa trong `timeCenterV2.css:358-446` — **nếu import vào `Mtf3Panel` mà không import cả `timeCenterV2.css` (1.113 dòng) thì sẽ mất CSS; nếu import `timeCenterV2.css` sẽ kéo rủi ro xung đột selector `.tv2` và tăng bundle không cần thiết.**
  2. Tách `shared/analysisUi.tsx` + `shared/analysisUi.css` (đổi tiền tố `.qa-*`, thuần `--q-*`, 0 vi phạm `lint:ui`) giúp **tab Thời gian giữ nguyên 100% hành vi/DOM/CSS**, trong khi `Mtf3PanelV2` có đúng 100% hình dáng chip 3 trục, tooltip phím Esc/focus và thanh neo thu gọn giống hệt Time Center v2. (Việc chuyển dần `timeCenter/` sang dùng `shared/` có thể làm ở PR dọn nợ riêng sau này, ngoài phạm vi T-093.)

## 4.3. Khối “Câu trả lời” (tối đa 6 câu)

| `id` | Câu hỏi | Công thức / nguồn | `n` hiển thị | Ghi chú chống hiểu nhầm |
|---|---|---|---|---|
| `stage` | **Cổ phiếu đang ở giai đoạn mấy, bao lâu, theo khung nào?** | Lấy từ `doc.structure.context.{D,W,M}` (`stage`, `stageAge`, `dowLabel`). | Số nến đã đóng của khung D (và W/M trong căn cứ) | Ghi rõ *“theo engine MTF-v3, khác sách ở EMA/MA150/RS”*. |
| `book-tt` | **Đã đạt bao nhiêu/8 tiêu chí Trend Template theo sách (kèm thiếu RS)?** | Tính mới `bookTrendTemplate(closedDaily)`: 7 tiêu chí giá đúng `SMA50/150/200` + `252` phiên (`tr. 102`); mục #8 ghi `Chưa đo`. | Số phiên D khả dụng (`≤ 252`) | Hiển thị dạng **`x/7 tiêu chí giá · thiếu RS (#8)`** (không ghi `x/8` như thể mục #8 trượt!). |
| `base` | **Nền hiện tại: bao lâu, sâu bao nhiêu, co thắt mấy lần, KL cạn chưa?** | Lấy từ `doc.bases.D` (nếu `null`: trả lời *“Đang gần đỉnh mới, chưa có nền đang hình thành”*) + đếm trần/sàn trong nền. | Số phiên trong nền (`bars`) | Nếu `vShape`, nêu rõ cảnh báo chữ V; luôn ghi `dryUp` dùng TB50 gồm phiên cuối. |
| `pivot` | **Điểm tựa (pivot) ở đâu, cách bao nhiêu %?** | `pivot` & `(pivot / close - 1) * 100` từ `doc.bases.D` (hoặc `W` nếu `D` null). | Số nhịp co `contractions.length` | Bắt buộc đuôi câu: **`(mô tả kỹ thuật, không phải lệnh mua; H3 ngoài mẫu −2,80%)`**. |
| `align` | **Khung lớn có đồng thuận không?** | `doc.ribbon.context.align` (`−3..+3`), `W.stage`, `M.stage`, `nested`, `trigger.side`. | Số khung đủ điều kiện (tối đa `3`) | Phân biệt rõ *“chưa đủ 200 tháng”* vs *“ngược xu hướng”*. |
| `missing` | **Điều gì chưa đo được / cần thận trọng?** | Tổng hợp động: thiếu `RS (#8)`, thiếu `MA200` khung nào, `priceBasis` lệch, nến cuối chưa đóng, `thanh khoản < 5 tỷ`, `nến trần/sàn`, `T+2`, `H1–H6 KHÔNG ĐẠT (3.0.0-s6 vs 3.1.0-s6)`. | Số cảnh báo đang kích hoạt | Chip **Mẫu** luôn `partial` và `border-left: 3px solid var(--q-warn)` giống `AnswersBlock` (`timeCenterV2.css:407-409`). |

## 4.4. Ba biểu đồ SVG nhỏ (thuần CSS `--q-*`, không gradient, chữ ≥ 11px)

1. **`TrendTemplateBarSvg`**: dải ngang **8 ô rời** (`#1..#7` giá + `#8 RS` gạch chéo `Chưa đo`), mỗi ô có `role="img"`/`<title>`, màu đạt `--q-up`, chưa đạt `--q-down`, chưa đủ dữ liệu `--q-line-3`. Kèm chú giải text bên dưới để đạt a11y (không chỉ dựa màu).
2. **`StageRibbonSvg`**: dải thời gian ngang (`viewBox="0 0 600 72"`) vẽ tối đa 252 phiên gần nhất từ `doc.structure.frames.D.segments`, phân đoạn `S1/S2/S3/S4/NA`, có trục mốc đầu/giữa/cuối dạng `dd/mm/yyyy` và vạch `T` (hoặc `R` khi Phát lại). Click/focus vào một đoạn mở readout chi tiết bên dưới (không chồng chữ).
3. **`BaseDepthScaleSvg`**: thước ngang độ sâu `0% → 70%`, tô nhạt vùng kiến tạo sách `10%–35%` (**tr. 255**), vạch `50%` (`bases.ts:10 maxDepthFirst`), vạch `60%` (**tr. 255**), đánh dấu tam giác/chấm ở `depthPct` của nền Ngày (và Tuần nếu có). Ghi rõ `0%–70%` + nhãn đơn vị.

## 4.5. Quy chuẩn hiển thị, A11y, điện thoại, in & `lint:ui`

- **Typographic scale**: mọi chữ DOM **`>= 11px`** (thân bài `12px`, tiêu đề khối `16px–18px`, số KPI `18px–20px`, `font-variant-numeric: tabular-nums`). Chữ trong SVG cũng `>= 11px` (tính theo tỷ lệ render tối thiểu hoặc `max(11, ...)` — tuyệt đối không lặp `fontSize={8}` như `BasePanel.tsx:21`).
- **Token QUANTA UI & `lint:ui` (bắt buộc 0 vi phạm mới)**:
  - Chỉ dùng `--q-surface-1/2/3`, `--q-line-2/3`, `--q-text`, `--q-text-2`, `--q-text-3`, `--q-up`, `--q-down`, `--q-warn`, `--q-accent` (chỉ làm **vạch/gạch chân**, KHÔNG làm màu chữ!).
  - Cấm hoàn toàn trên mọi tệp mới: `text-q-accent*`, `text-sky-*`, `text-cyan-*`, `text-[#79a8ff]`, `text-[#4f8ef7]`, `text-[10px]`, `fontSize: 6..9`, `uppercase`, `tracking-wide*`, `bg-slate-*`, `linear-gradient` / `radial-gradient`, `#E8B84B`, `#F5CE72`.
- **A11y**: `aria-label` tiếng Việt cho thanh neo & nút thu gọn, `aria-current="location"` khi cuộn, `aria-expanded` / `aria-controls` cho thu gọn & nút “Xem căn cứ”, `Escape` đóng tooltip `QualityPill`, `:focus-visible` viền `2px solid var(--q-text)`, `prefers-reduced-motion: reduce`.
- **Điện thoại (`@container (max-width: 620px)`)**: thanh neo chỉ hiện chữ cái `A..G` (ẩn chữ dài, giữ `aria-label`), lưới câu trả lời xếp 1 cột, nút cảm ứng `min-height: 36–40px`, bảng bọc vùng cuộn ngang `overflow-x: auto`.
- **In (`@media print`)**: mở toàn bộ khối `[hidden]` và `<details>`, ẩn thanh neo/nút thu gọn/thanh phát lại, chuyển bảng nền trắng chữ `#111` (theo `timeCenterV2.css:996-1113`).

## 4.6. Đặc tả tệp mới / sửa, cờ tính năng & hợp đồng kiểu

### Cờ tính năng mới (đúng khuôn `timeCenterV2` / `mtf3Space3d`)
- Tên cờ: **`mtf3PanelV2`** · biến môi trường Gateway: **`FEATURE_MTF3_PANEL_V2`** · mặc định: **`false`**.
- **Nơi khai báo:**
  1. `global-quanta/backend/src/market/featureFlags.js:64-72`: thêm `mtf3PanelV2: "FEATURE_MTF3_PANEL_V2"` vào `FEATURE_ENV`, `mtf3PanelV2: false` vào `FEATURE_DEFAULTS`, cập nhật JSDoc `@returns`.
  2. `global-quanta/backend/test/featureFlags.test.js`: cập nhật các assertion `deepEqual` + thêm test bật `FEATURE_MTF3_PANEL_V2=1` (cách làm giống `mtf3Space3d` ở T-092).
  3. `global-quanta/src/hooks/useMarketFeatures.ts:20-28`: thêm `mtf3PanelV2: boolean` vào `MarketFeatures`, `FEATURES_DEFAULT`, `parseMarketFeatures` (`body.mtf3PanelV2 === true`).
- **Tương thích ngược:** Khi `mtf3PanelV2 === false`, `Mtf3Panel.tsx` render **y hệt nhánh `main`** (không nạp chunk `Mtf3PanelV2`, không chạy `bookCompare`, DOM giữ nguyên 5 tab cũ + `Mô phỏng 3D` nếu `mtf3Space3d === true`).

### Tệp mới & tệp sửa

| Thao tác | Đường dẫn | Trách nhiệm / Props chính |
|---|---|---|
| **MỚI** | `global-quanta/src/lib/mtf3-vn/bookRules.ts` | Hàm thuần tính đối chiếu sách từ `closedDaily` (độc lập engine): `bookTrendTemplate(bars)`, `bookTransition12(bars)`, `bookClimaxFlags(bars, s2Start)`, `bookRatioCompare(contractions)`, `vnMarketFlags(bars, exchange, exchangeHistory)`, `vnRelativeStrength(bars, benchmarkBars)`. |
| **MỚI** | `global-quanta/src/lib/mtf3-vn/answers.ts` | Hàm thuần `buildMtf3Answers(input)` → trả `Mtf3Answer[]` (≤ 6 câu) kèm 3 trục `QualityDetail` (`data`, `sample`, `validation`), `n`, `basis`, `warnings`. |
| **MỚI** | `global-quanta/src/lib/mtf3-vn/index.ts` | Xuất `buildMtf3PanelV2Model(input)` + kiểu `Mtf3PanelV2Model`. **Chống nhìn trước:** cắt cứng `bars` theo `replayDate` & bỏ nến `partial` trước mọi phép tính. |
| **MỚI** | `global-quanta/src/components/MainTabs/TaVnIndex/shared/analysisUi.tsx` & `analysisUi.css` | Shared primitives `.qa-*`: `QualityPill`, `SmallTable`, `StatTile`, `MissingNote`, `SectionNav`, `dateVi`, `numVi`, `pctVi`. **Không sửa `timeCenter/`.** |
| **MỚI** | `global-quanta/src/components/MainTabs/TaVnIndex/mtf3/Mtf3PanelV2.tsx` & `mtf3V2.css` | Vỏ điều phối khối `A..G`, nhận `Mtf3PanelProps` + tuỳ chọn `benchmarkBars`, `benchmarkProvenance`, `exchange`, `exchangeHistory`. Lazy-load `StructureSpace3D` bên trong khối `F`. |
| **MỚI** | `global-quanta/src/components/MainTabs/TaVnIndex/mtf3/Mtf3AnswersBlock.tsx` | Khối `A`: meta VN, cảnh báo, `ReplayBar`, `Lớp vẽ`, 6 thẻ câu trả lời. |
| **MỚI** | `global-quanta/src/components/MainTabs/TaVnIndex/mtf3/Mtf3ChartsSvg.tsx` | 3 biểu đồ SVG: `TrendTemplateBarSvg`, `StageRibbonSvg`, `BaseDepthScaleSvg` (chữ ≥ 11px, chỉ token `--q-*`). |
| **MỚI** | `global-quanta/src/components/MainTabs/TaVnIndex/mtf3/Mtf3EvidenceBlock.tsx` | Khối `G`: bảng H1–H6 rút gọn + `<details>` chi tiết (`3.0.0-s6 vs 3.1.0-s6`, phương pháp, `stageTable`, bảng sách vs engine, bối cảnh VN tải lười) + `MomentumLedgerCard` nâng chữ `>= 11px`. |
| **SỬA nhỏ** | `global-quanta/src/components/MainTabs/TaVnIndex/mtf3/Mtf3Panel.tsx` | Đọc `useMarketFeatures().mtf3PanelV2 === true`; nếu bật thì render `<Suspense><Mtf3PanelV2 ... /></Suspense>`, ngược lại giữ nguyên toàn bộ JSX cũ. Thêm prop tuỳ chọn `benchmarkBars`, `benchmarkProvenance`, `exchange`, `exchangeHistory`. |
| **SỬA nhỏ** | `global-quanta/src/components/MainTabs/TaVnIndex/TVChartPanel.tsx:1851-1865` | Truyền thêm `benchmarkBars`, `benchmarkProvenance`, `exchange={paLayer.venue ?? null}` xuống `Mtf3Panel` (các biến này **đã có sẵn** ở `TVChartPanel.tsx:154-156` và `1949`). |
| **SỬA nhỏ** | `global-quanta/backend/src/market/featureFlags.js`, `global-quanta/src/hooks/useMarketFeatures.ts`, `global-quanta/backend/test/featureFlags.test.js` | Khai báo cờ `mtf3PanelV2` / `FEATURE_MTF3_PANEL_V2`. |

### Hợp đồng kiểu TypeScript cốt lõi (`src/lib/mtf3-vn/bookRules.ts` & `answers.ts`)

```ts
export type QualityLevel = "ok" | "partial" | "na";

export interface QualityAxes {
  readonly data: QualityLevel;
  readonly sample: QualityLevel;
  readonly validation: QualityLevel; // luôn "partial" cho mô tả, "na" nếu chưa có dữ liệu kiểm định
  readonly dataReason: string;
  readonly sampleReason: string;
  readonly validationReason: string;
}

export interface BookTemplateItem {
  readonly key: "t1" | "t2" | "t3" | "t4" | "t5" | "t6" | "t7" | "t8";
  readonly ok: boolean | null;        // t8 (RS IBD) luôn null
  readonly label: string;
  readonly note: string;              // ghi rõ tr. 102, sửa lỗi dịch #7, hoặc "thiếu RS"
  readonly partialWindow?: boolean;   // true khi 120 <= n < 252
}

export interface BookTemplateResult {
  readonly items: readonly BookTemplateItem[];
  readonly pricePassed: number;       // 0..7 (không gộp #8)
  readonly priceEvaluated: number;    // 0..7
  readonly slope5mPct: number | null; // tham chiếu phụ 4-5 tháng (100 phiên)
  readonly windowBars: number;
  readonly partialWindow: boolean;
}

export interface VnMarketFlags {
  readonly venue: "HOSE" | "HNX" | "UPCOM" | null;
  readonly limitPct: number | null;
  readonly limitHitBarsInBase: number;   // số phiên nghi trần/sàn trong nền D
  readonly avgValue20: number | null;    // đồng/phiên
  readonly lowLiquidity: boolean;        // < 5e9 đồng/phiên
  readonly maxTwoDayLimitLossPct: number | null; // -(1 - (1 - limitPct)^2)*100
  readonly crossedExchangeChange: boolean;
  readonly warnings: readonly string[];
}

export interface Mtf3Answer {
  readonly id: "stage" | "book-tt" | "base" | "pivot" | "align" | "missing";
  readonly title: string;
  readonly text: string;
  readonly n: number;
  readonly basis: string;
  readonly quality: QualityAxes;
}
```

## 4.7. Phát lại (replay), chống nhìn trước & hiệu năng

- **Phát lại:** Khi `replay.index != null`, dùng đúng `replayDate = bars[replayIdxDeferred]?.date ?? null` (đồng bộ với `StructureSpace3D` ở `Mtf3Panel.tsx:148-152`). `buildMtf3PanelV2Model` cắt cứng **cả** `dailyBars` và `benchmarkBars` theo `b.date <= replayDate` trước khi tính `SMA50/150/200`, `transition12`, `RS`, và `VnMarketFlags`. Khi phát lại, khối `E` ghi rõ *“Không tính Elliott trong chế độ phát lại”*, và không trộn `useSepa()`/`useTaFlow()` hiện tại vào dữ liệu quá khứ (ẩn hoặc gắn nhãn *“dữ liệu hiện tại, không dùng cho hồi phát”*).
- **Hiệu năng:** `Mtf3PanelV2` là chunk `lazy` (chỉ tải khi cờ bật + người dùng mở dock MTF). `StructureSpace3D` giữ nguyên `lazy` lồng bên trong khối `F` và **chỉ mount khi khối `F` không thu gọn** (tránh render Canvas 2D thừa khi người dùng chỉ xem Tóm tắt). Toàn bộ phép tính `bookRules.ts` chỉ là vòng quét O(n) trên `≤ 1.300` nến (< 1 ms), bọc `useMemo`.

---

# 5. KIỂM THỬ & TIÊU CHÍ NGHIỆM THU ĐO ĐƯỢC

## 5.1. Kiểm thử đơn vị (Vitest — `global-quanta/tests/mtf3V2/`)

1. **Oracle tay theo sách (`bookRules.test.ts`):**
   - *Trend Template 8 tiêu chí (tr. 102)*: fixture tăng đều 300 phiên → `pricePassed === 7`, `t8.ok === null`; fixture `close = 0.76 * hi52` → `t7.ok === true` (bắt đúng nghĩa `within 25%`, chống lỗi dịch ngược); fixture `close = 0.74 * hi52` → `t7.ok === false`; fixture `close = 1.30 * lo52` → `t6.ok === true`; fixture `150` phiên → `partialWindow === true`.
   - *6 tiêu chí GĐ1→GĐ2 (tr. 91–92)*: fixture tuần tăng KL lớn > tuần chỉnh KL thấp → đạt #5 & #6; đảo KL → trượt #5/#6.
   - *Cờ bán tháo (tr. 114)*: phiên âm sâu nhất trong `S2` nhưng không phải kỷ lục KL → vẫn bật cờ `maxDown`, **không** đòi điều kiện `AND`.
   - *VCP tỷ lệ đối chiếu (tr. 244, 247)*: fixture VIVO `31% → 17% → 8% → 3%` → `[null, 0.548, 0.471, 0.375]`, cả 3 đạt `≤ 0.55×` và `≤ 0.75×`; nhịp `20% → 13%` (tỷ số `0.65`) → đạt engine (`≤ 0.75`), trượt gần sách (`≤ 0.55`).
   - *RS so VN-Index*: mã tăng `+20%`, VN-Index `+5%` trong 63 phiên → vượt `+15 điểm %`; `ticker === "VNINDEX"` → trả `null`.
2. **Chống nhìn trước (`prefix-invariance`):**
   - Với `k = 120, 200, 260`, kết quả `buildMtf3PanelV2Model({ dailyBars: bars.slice(0, k + 1), benchmarkBars: vn.slice(0, k + 1) })` **khớp 100%** với gọi trên toàn chuỗi có `replayDate = bars[k].date`.
3. **Biên `n` & dữ liệu lỗi:**
   - `n = 0, 1, 14, 49, 119, 149, 199, 251, 300`; `hi52 === lo52` (phẳng trần/sàn) → không chia 0 / `NaN`; `volume = 0`; `dailyBars = undefined`; `doc.priceBasis !== dailyPriceBasis` → `basisMismatch === true`, không throw.
4. **Thị trường VN:**
   - Nến trần HOSE (`+7%`, OHLC phẳng) và sàn UPCoM (`−15%`) được đếm đúng `limitHitBarsInBase`; `maxTwoDayLimitLossPct` khớp HOSE `≈ −13,51%`, HNX `= −19,00%`, UPCoM `= −27,75%`.
   - Chuỗi trải qua ngày đổi sàn `exchangeHistory` (`HNX` tới `2026-12-27`, `HOSE` từ `2026-12-28`) → `crossedExchangeChange === true`.
   - `avgValue20 < 5e9` → `lowLiquidity === true` và chip Dữ liệu = `partial`.
5. **Parity:**
   - Khi `mtf3PanelV2` tắt, render `Mtf3Panel` khớp DOM cũ (5 tab, không gọi `Mtf3PanelV2`).
   - Trên snapshot 3 mã mẫu, `stage`, `stageAge`, `pivot`, `dryUp`, `baseCount`, `H1–H6` trong `Mtf3PanelV2` khớp 100% với `Structure3Doc` gốc.

## 5.2. Kiểm thử cờ & E2E (Playwright / Vitest UI)

- Backend: `node --test backend/test/featureFlags.test.js` kiểm mặc định `mtf3PanelV2 === false` và bật khi `FEATURE_MTF3_PANEL_V2=1`.
- UI component test: render `Mtf3PanelV2` với fixture đầy đủ → đủ `A..E, G` (và `F` khi `mtf3Space3d === true`); bấm thu gọn `D` → lưu `localStorage`, remount vẫn đóng; bấm neo `D` trên `Mtf3Nav` → tự mở lại `D`; bấm `Escape` đóng tooltip `QualityPill`; kiểm `StructureSpace3D` **không** mount khi `F` đang thu gọn.
- E2E smoke (desktop `1440×900` + mobile `390×844`): bật cờ `mtf3PanelV2`, mở tab `Kỹ thuật › Phân tích kỹ thuật › Cấu trúc MTF`, không overflow ngang, cuộn scroll-spy đổi `aria-current="location"`, bật/tắt `Phát lại` cập nhật nhãn ngày `dd/mm/yyyy` và ẩn Elliott.

## 5.3. Tiêu chí nghiệm thu đo được

1. **Tất cả tệp mới** (`src/lib/mtf3-vn/*`, `src/components/MainTabs/TaVnIndex/shared/analysisUi.*`, `mtf3/Mtf3*V2*`, `Mtf3AnswersBlock.tsx`, `Mtf3ChartsSvg.tsx`, `Mtf3EvidenceBlock.tsx`): **0 vi phạm** trên cả 10 quy tắc của `node scripts/ui-lint.mjs` (đặc biệt `accent-text`, `text-10px`, `tiny-text`, `uppercase`, `gradient`, `slate-surface`).
2. `npx tsc --noEmit` đạt **0 lỗi**; toàn bộ test mới + `featureFlags.test.js` **pass 100%**.
3. `tab Thời gian` (`timeCenter/*`) **0 dòng diff**.
4. Khi `FEATURE_MTF3_PANEL_V2` tắt: `Mtf3Panel` DOM y hệt `main`, không tải chunk `Mtf3PanelV2`.
5. Cỡ chữ computed của mọi phần tử text trong `Mtf3PanelV2` (trừ canvas nội bộ của `StructureSpace3D`) **`>= 11px`**.
6. Mọi câu trả lời ở khối `A` hiển thị đủ `n=...` và 3 chip **Dữ liệu / Mẫu / Kiểm định**; không xuất hiện chữ khuyến nghị `MUA / BÁN` hay nhãn “tín hiệu đã kiểm định”.

---

# 6. LỘ TRÌNH PR NHỎ, CHI PHÍ, RỦI RO & ĐIỀU CHƯA CHẮC

## 6.1. Lộ trình PR nhỏ (4 PR tuần tự, dễ review & rollback)

| PR | Nội dung | Phạm vi tệp chính | Chi phí ước lượng | Rủi ro & cách giảm |
|---|---|---|---|---|
| **PR 1 — Cờ & lõi thuần `mtf3-vn`** | Khai báo `mtf3PanelV2` / `FEATURE_MTF3_PANEL_V2`; viết `bookRules.ts`, `answers.ts`, `index.ts`; toàn bộ unit test oracle/prefix-invariance/VN/biên `n`. | `featureFlags.js`, `useMarketFeatures.ts`, `featureFlags.test.js`, `src/lib/mtf3-vn/*`, `tests/mtf3V2/bookRules.test.ts` | Nhỏ–Vừa (~1 ngày) | Thấp (không đổi UI hay engine hiện có). |
| **PR 2 — Shared UI primitives `.qa-*`** | Tạo `shared/analysisUi.tsx` + `analysisUi.css` (chip 3 trục, `SectionNav`, `SmallTable`, `StatTile`, `MissingNote`, formatters) kèm component test a11y + `lint:ui = 0`. | `src/components/MainTabs/TaVnIndex/shared/analysisUi.*`, test | Nhỏ (~0,5–1 ngày) | Thấp (không chạm `timeCenter/`). |
| **PR 3 — `Mtf3PanelV2` (A–E, G) + 3 SVG + tích hợp cờ** | Dựng `Mtf3PanelV2`, `Mtf3AnswersBlock`, `Mtf3ChartsSvg`, `Mtf3EvidenceBlock`, `mtf3V2.css`; nối lazy vào `Mtf3Panel.tsx` sau cờ `mtf3PanelV2`; truyền thêm `benchmarkBars`/`exchange` từ `TVChartPanel.tsx`. | `mtf3/Mtf3PanelV2.tsx`, `Mtf3AnswersBlock.tsx`, `Mtf3ChartsSvg.tsx`, `Mtf3EvidenceBlock.tsx`, `mtf3V2.css`, `Mtf3Panel.tsx`, `TVChartPanel.tsx` | Vừa (~1,5–2 ngày) | Vừa: kiểm kỹ `accent-text` (giữ `0` vi phạm mới), container query 390px, `@media print`, và giữ `Mtf3Panel` cũ nguyên vẹn khi cờ tắt. |
| **PR 4 — Nối `StructureSpace3D` (khối F) + E2E smoke + kiểm nghiệm cuối** | Gắn `StructureSpace3D` giữ nguyên vào khối `F` (chỉ mount khi `mtf3Space3d && !collapsed['F']`), đồng nhất 3 chip chất lượng phía trên khối `F`; chạy E2E desktop/mobile, kiểm `lint:ui`, `tsc`, test toàn bộ. | `mtf3/Mtf3PanelV2.tsx`, test E2E | Nhỏ (~0,5–1 ngày) | Thấp–Vừa: đảm bảo đổi mã `key={doc.symbol}`, `replayDate` khớp tuyệt đối và không remount Canvas thừa khi cuộn. |

## 6.2. Điều chưa chắc & phép kiểm Claude cần chạy trước khi giao code

| # | Điều chưa chắc | Lý do | Phép kiểm Claude nên chạy |
|---|---|---|---|
| 1 | **`accent-text` hiện đang `182` hay `181`?** | `scripts/ui-lint-budget.json:13` ghi trần `181`; prompt nêu thực tế đang `182 > 181`. | `cd global-quanta && node scripts/ui-lint.mjs --files` (ghi nhận baseline để PR mới không bị chặn nhầm bởi nợ cũ). |
| 2 | **Nguồn `refPrice` / `closeNominal` chính thức cho trần/sàn** | Chưa đọc route `/api/market/ta-series` backend nên chưa chắc response có `refPrice` / `closeNominal` theo phiên không. | Tìm `refPrice` và `closeNominal` trong `global-quanta/backend/src/market/` và `src/hooks/useTaSeries.ts`. |
| 3 | **Nguồn thanh độ rộng thị trường (`129▲ 46■ 195▼`) trên header** | Thấy trong ảnh `dinh-kem-1-11.png`, nhưng chưa đọc component header toàn cục. | Tìm nơi render `Độ rộng` trong `global-quanta/src/components/` để xem có hook/cache dùng chung gọn nhẹ không (nếu không thì chỉ dùng `useSepa().data?.market?.sepa`). |
| 4 | **Bảng phân loại ICB toàn sàn & lịch chuyển sàn HNX→HOSE `28/12/2026`** | Chưa thấy trong các tệp đã đọc; chỉ thấy `sector` bên trong `useSepa.ts` và kiểu `ExchangePeriod` bên trong `time-center/types.ts`. | Tìm `2026-12-28` hoặc `HNX` / `HOSE` / `ICB` trong `global-quanta/backend/src/market/` và `global-quanta/src/lib/`. |
| 5 | **Định nghĩa `settlementTime` / nhãn `T+2` vs `T+2.5`** | `TVChartPanel.tsx:1941` ghi `T+2.5`, trong khi T-093 yêu cầu `T+2` (T+3 trước `29/08/2022`). | Đọc `settlementTime` trong `global-quanta/src/lib/time-center/` để đồng nhất thuật ngữ giữa `Thời gian` và `Mtf3PanelV2`. |
| 6 | **Trang in sách mục #4 SEPA (tr. 47) & định nghĩa chi tiết GĐ3/GĐ4** | Chưa mở ảnh tr. 47 và các trang giữa Ch.5 định nghĩa GĐ3/GĐ4 trong phiên này (chỉ đối chiếu trực tiếp tr. 45–46, 89–92, 101–104, 114, 241, 244, 247–248, 251, 255, 257, 260, 265). | Xem `dinh-kem-38-c3-pdf051-in045.jpg` (tr. 47) và các trang Ch.5 tr. 93–100 nếu cần trích nguyên văn GĐ3/GĐ4 vào `<details>` của khối Kiểm định. |
| 7 | **Xử lý `partial` ở `/api/market/structure3/:symbol`** | `structureService.js:58` đang không lọc `!b.partial`. | Quyết định ở PR riêng (hoặc PR 3): có lọc `!b.partial` ở Gateway không, hay tạm chỉ lọc/cảnh báo ở `Mtf3PanelV2` (để không đổi API đang chạy của `main`). |
