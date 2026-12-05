<!-- T-011 · Antigravity CLI agy effort high · 2026-12-05 00:08 UTC · 198s · 1 lượt · 201868 token · cố vấn chỉ đọc; Claude kiểm lại trước khi áp dụng -->

# Đề xuất 2 Phương án Nâng cấp Giao diện Tab Kỹ thuật (`TaVnIndex`) theo Ngôn ngữ Thị giác Kính mờ Tối (Dark Glassmorphism)

---

## 1. Việc 1 — Bóc tách chuẩn thị giác từ 3 ảnh tham chiếu

Từ 3 ảnh tham chiếu (`dinh-kem-1-46.jpg`, `dinh-kem-2-47.jpg`, `dinh-kem-3-48.jpg`), hệ thống thị giác được xây dựng trên **4 trụ cột**: nền khí quyển tối có vệt sáng loang, thẻ kính mờ có ánh sáng mép trên (specular rim), bảng màu đơn sắc trắng–xám bạc điểm xuyết xanh ngọc dịu, và phân cấp chữ tương phản giữa số nhẹ mảnh với nhãn viết hoa giãn chữ.

### 1.1 Bảng token thị giác bóc tách từ ảnh

| Nhóm | Thuộc tính | Giá trị ước lượng từ ảnh | Ghi chú nhận diện trên ảnh |
|---|---|---|---|
| **Nền trang (Canvas)** | Màu nền gốc | `#070B0E` → `#0A1014` | Tối sâu ngả xám-xanh than lạnh (không đen thuần `#000`) |
| | Vệt sáng loang chính | `radial-gradient(ellipse 65% 45% at 52% 18%, rgba(164, 190, 204, 0.14), rgba(110, 134, 148, 0.05) 55%, transparent 75%)` | Dải sáng mờ chạy xiên phía sau thẻ KPI và mép trên thẻ lớn (Ảnh 2, 3) |
| | Vệt sáng ấm phụ | `radial-gradient(circle 420px at 88% 35%, rgba(182, 144, 122, 0.07), transparent 70%)` | Ánh đồng/nâu đất cực dịu sau thẻ `FOGBOW BRIEF` (Ảnh 2) |
| **Thẻ kính (Glass Card)** | Nền thẻ cấp 1 | `linear-gradient(155deg, rgba(28, 36, 42, 0.62) 0%, rgba(13, 18, 22, 0.78) 100%)` | Bán trong suốt, thấy vệt sáng nền loang xuyên qua |
| | Nền thẻ lồng cấp 2 | `rgba(9, 13, 17, 0.56)` | Khung `6 DRAFTS READY` (Ảnh 2), dải KPI 4 cột (Ảnh 3) |
| | Độ mờ nền (`backdrop-filter`) | `blur(22px) saturate(125%)` | Đủ tán mịn vệt sáng nền (ước lượng `20px`–`24px`) |
| | Viền thẻ | `1px solid rgba(255, 255, 255, 0.12)` (lồng: `0.07`) | Mảnh, sắc; góc trên-trái hơi sáng hơn (`rgba(255,255,255,0.20)`) |
| | Ánh sáng mép trên & bóng | `inset 0 1px 0 rgba(255, 255, 255, 0.18), 0 24px 48px -12px rgba(0, 0, 0, 0.65)` | Viền sáng 1px bên trong cạnh trên tạo cảm giác kính vát |
| | Bo góc | Thẻ lớn: `22px`–`24px`; thẻ lồng: `14px`–`16px` | Bo tròn sâu hơn hẳn chuẩn `10px` hiện tại |
| **Thang chữ (Typography)** | Họ chữ ước lượng | Sans hình học nhân bản: **Outfit** / **Plus Jakarta Sans** / **Manrope** (hoặc **Inter** `300/400`) | Số `4`, `8`, `9` tròn mở, nét mảnh thanh lịch |
| | Số Hero KPI (`81.4%`) | `48px`–`56px`, `font-weight: 300`, `letter-spacing: -0.025em`, `tabular-nums`, `#F2F5F7` (`%` = `0.52em`, `#A9B4BC`) | Nét mảnh nhẹ, không in đậm nặng nề |
| | Số vòng cung / số vừa (`94%`, `574`) | `36px`–`40px`, `font-weight: 300`–`400`, `#F2F5F7` | Trung tâm vòng cung Ảnh 1, 3 |
| | Số dải KPI 4 cột (`32,870`, `4 s`) | `22px`–`24px`, `font-weight: 400`, `#EFF3F6`; đơn vị phụ `12px` `#838D95` | Ảnh 1, 3 |
| | Tiêu đề trang (`Support overview`) | `24px`–`28px`, `font-weight: 400`–`500`, `letter-spacing: -0.015em`, `#EDF1F4` | Ảnh 3 |
| | Nhãn VIẾT HOA giãn chữ | `10.5px`–`11.5px`, `font-weight: 500`, `uppercase`, `letter-spacing: 0.10em`, `#8A949C` | `AUTONOMOUS RESOLUTION`, `ANSWER SOURCES`, `CONVERSATIONS` |
| | Câu tóm tắt hai sắc độ | `20px`–`22px`, `line-height: 1.42`, `font-weight: 400`; phần chính `#F1F5F8` → phần giải thích `#8B959E` | Thẻ Brief (Ảnh 2): tách trọng tâm ngay trong một đoạn văn |
| | Chú thích phụ / trục | `11px`–`12px`, `font-weight: 400`, `#7D8790` | `vs previous 30 days`, `Nov 4`, `Last 30 days` |
| **Màu sắc (Palette)** | Đơn sắc chủ đạo | `#F2F5F7` (chính), `#C3CCD2` (thứ), `#88929A` (phụ), `#5C666E` (mờ) | Gần như không dùng màu cầu kỳ |
| | Điểm nhấn xanh ngọc nhạt | Chip `↑ 6.2 pts`: chữ `#8CE0CD`, nền `rgba(110, 198, 178, 0.16)`, viền `rgba(130, 214, 194, 0.28)` | Dịu, pastel lạnh, không neon |
| | Chấm trạng thái `Live` | `#6ED8BE`, quầng `0 0 8px rgba(110, 216, 190, 0.65)` | Ảnh 3 góc trên-phải thẻ `CONVERSATIONS TODAY` |
| | Vệt nâu-đồng ấm | `#8A655B` / `rgba(155, 108, 94, 0.42)` | Track chưa lấp đầy trên vòng cung `94%` (Ảnh 1, 3) & logo nhỏ (Ảnh 2) |
| **Đường biểu đồ** | Đường chính (`This period`) | `#F5F8FA`, rộng `2px`–`2.5px`, bo cong mượt, glow `rgba(255, 255, 255, 0.50)` `blur 10px`–`14px` | Kèm area fill `rgba(255,255,255,0.08)` → `transparent` |
| | Đường kỳ trước / dự báo | `rgba(205, 216, 224, 0.45)`, nét đứt `4px 4px`, rộng `1.25px`–`1.5px` | Ảnh 3 (trên & dưới phải) |
| | Điểm đánh dấu (Node) | Tâm `#10161B`, viền `#FFFFFF` `2px`, `r = 4px`, halo `rgba(255,255,255,0.22)` `r = 10px` | Điểm `Nov 28`, `now`, đầu cung `94%` |
| | Vạch sự kiện dọc & lưới | Dọc sự kiện: `1px dashed rgba(255,255,255,0.18)`; lưới ngang: `rgba(255,255,255,0.05)` | Nhãn `Billing playbook v2 · Nov 20` dạng pill kính trên đỉnh |
| | Chú giải nổi (Tooltip) | Nền `rgba(42, 52, 60, 0.78)`, `blur(14px)`, viền `1px solid rgba(255,255,255,0.16)`, bo `10px` | `↑ 84.5% / Nov 28`, `108 / 10:00 peak` |
| **Điều khiển** | Nút phân đoạn viên thuốc | Vỏ: `999px`, nền `rgba(12,16,20,0.55)`, viền `rgba(255,255,255,0.10)`. Active: `rgba(255,255,255,0.14)`, `inset 0 1px 0 rgba(255,255,255,0.20)` | `24h / 7d / 30d`, `All agents / Billing / Onboarding / Tech` |
| | Chip / Tag | Bo `999px`, nền `rgba(255,255,255,0.06)`, viền `rgba(255,255,255,0.10)`, cao `28px`–`32px` | `Backdating a payroll run`, `+4 more`, `Live` |
| | Nút chính kim loại bóng | Bo `999px`, cao `44px`–`48px`, gradient chrome đối xứng đỉnh-đáy + viền `rgba(255,255,255,0.45)` + `inset 0 1.5px 1px rgba(255,255,255,0.55)` | `Review 6 drafts` (Ảnh 2) |
| | Nút tròn phụ `"…"` | `44px × 44px`, `border-radius: 50%`, nền `rgba(255,255,255,0.06)`, viền `rgba(255,255,255,0.14)` | Cạnh nút kim loại (Ảnh 2) |
| **Hiệu ứng & chuyển động** | Hover / Press / Sheen / Pulse | Hover thẻ/nút: `180ms cubic-bezier(0.22,1,0.36,1)` tăng viền lên `0.22`; nút kim loại trượt dải sáng `600ms`; chấm `Live` pulse `2.2s`; hover chart fade `120ms` | Tôn trọng `@media (prefers-reduced-motion: reduce)` |

---

## 2. Việc 2 — Hiện trạng Tab Kỹ thuật & Mâu thuẫn với QUANTA UI v2

### 2.1 Kiến trúc & hiện trạng mã nguồn

1. **Bối cảnh CSS và phạm vi `.q-ui`**:
   - Toàn bộ phần thân tab (nằm dưới thanh menu chính) được bọc trong `<div id="main-tab-panel" className="q-ui">` (`global-quanta/src/components/MainTabs/MainTabs.tsx:150-153`).
   - Thanh menu chính `.main-nav` nằm ngoài `.q-ui` (`MainTabs.tsx:118`), giữ nguyên tuyệt đối qua token `--q-nav-*` và **đã có sẵn** chất liệu `Liquid Metal` + animation `@keyframes m-tab-sheen` cho tab đang chọn (`MainTabs.css:36-64`, `quanta-ui.css:110-119`).
   - Lớp `.q-ui` (`global-quanta/src/styles/quanta-ui.css:35-53`) hiện **ép trung hoà toàn cục**: nâng `.text-[9px]`/`[10px]` lên `10.5px`/`11px` (`quanta-ui.css:40-44`), xoá `.uppercase` thành `text-transform: none` và `.tracking-*` thành `0` (`quanta-ui.css:45-46`), hạ `.font-black` xuống `700` (`quanta-ui.css:47`), và ép `.rounded-xl` về `10px` (`quanta-ui.css:49`).
   - `global-quanta/index.html:7` hiện chỉ nạp `Space Grotesk`, `Inter`, `IBM Plex Mono`.

2. **Tab con 1 — Phân tích kỹ thuật (`TaCommandCenterTab` + `TVChartPanel` + `workspace`)**:
   - Thanh tab con cấp 1 (`1. Phân tích kỹ thuật`, `2. Bộ Lọc`) dùng `.q-subtabs` / `.q-subtab` gạch chân xanh 2px (`TaVnIndexTab.tsx:159-170`, `quanta-ui.css:64-72`).
   - Thanh đầu `ws-head` (`TVChartPanel.tsx:1641-1666`, `workspace.css:7-11`): gồm `TickerSelector` (các nút chỉ số `.ta-index-quick` ghép liền thành segmented vuông ở `workspace.css:125-136`, `TickerSelector.tsx:48-52`), giá hiện tại (`TVChartPanel.tsx:1644`), `TimeframeSelector` dạng dropdown `.ws-tf-btn` (`TimeframeSelector.tsx:49-51`), `ChartTypeMenu`, cụm nút phân tích/sửa/đối tượng/dữ liệu/preset/lưu/⌘K/cảnh báo/PNG/bảng chi tiết (`ws-btn` nền trong suốt, active nền xanh nhạt `rgba(79,142,247,0.14)` ở `workspace.css:13-18`).
   - Thanh vẽ dọc bên trái `ws-drawbar` (`TVChartPanel.tsx:1671-1692`, `workspace.css:202-211`): rộng `40px`, nền phẳng `var(--q-surface)`.
   - Khung chart `ws-stage` (`TVChartPanel.tsx:1742-1855`): nền `rgba(2,6,15,0.6)`, viền `rgba(148,163,184,0.1)`, dùng **TradingView Lightweight Charts v5** (`TVChartManager.ts:6-9, 109-135`) với nền `"transparent"`, lưới `rgba(148,163,184,0.05)`, nến `CANDLE_UP = #34d399` / `CANDLE_DOWN = #fb7185` (`indicatorStyle.ts:8-9`), đường `LINE_BLUE = #2962FF` (`TVChartManager.ts:23, 688-689`), chú giải `ChartLegend.tsx:62-95` (OHLCV text-shadow, `.ws-pane-title` nền `rgba(2,6,15,.65)`).
   - Lớp phủ canvas `OverlayPrimitive` (`OverlayPrimitive.ts:20-250`, `scene.ts:5-12`): **đã có sẵn cơ chế vẽ `ring` phát sáng** (`ctx.createRadialGradient` + `ctx.shadowBlur = 8` tại `OverlayPrimitive.ts:226-241`), nhưng `GQ_COLORS` (`scene.ts:5-11`) còn nhiều màu neon cũ (`#00F5A0`, `#FF0055`, `#22D3EE`, `#FFB020`).
   - Mọi chỉ báo mặc định **TẮT** (`LayerManager.ts:50-57`), khi bật dùng bảng màu TradingView (`indicatorStyle.ts:15-34`).
   - Bảng chi tiết `ws-inspector` (`TVChartPanel.tsx:1468-1495`, `workspace.css:38-55`): rộng mặc định `320px`, nền phẳng `var(--bg-surface)`. Trong đó `InspectorOverview.tsx:19-40` render 6 thẻ `.ws-card` (tiêu đề đang bị `.q-ui .uppercase` trung hoà); `SmartNotePanel.tsx:73-134` hiển thị tóm tắt 3 câu từ số liệu + nút AI Gemini tuỳ chọn (`BOX` dùng `--q-surface-2`).

3. **Tab con 2 — 7 Bộ lọc (`SubTabNavigation` + các Panel bộ lọc)**:
   - `SubTabNavigation.tsx:38-58` dùng `.q-subtabs` cho 7 bộ lọc.
   - Các panel bộ lọc **hiện chưa đồng bộ với QUANTA UI v2**:
     - `TechnicalFilterPanel.tsx:106, 216`: nền `rgba(2,6,15,0.6)`, **viền xanh lơ `rgba(56,189,248,0.2)`**, mã cổ phiếu màu **`text-amber-400`**.
     - `ConvergencePanelV2.tsx:36, 97, 153, 174`: **viền cyan `rgba(6,182,212,0.25)`**, chip bộ lọc `rounded-full` + `q-accent`, mã cổ phiếu **`text-amber-400`**, đầu bảng `bg-slate-950/95`.
     - `GoldenSepaPanel.tsx:68`: **viền vàng `rgba(245,158,11,0.25)`**; `SepaPanel.tsx:35`: chip active màu emerald; `PatternScannerPanel.tsx:28`: chip active màu `q-accent`.
     - `EvidenceCard.tsx:14-18, 81-87`: thẻ lồng `bg-slate-900/60`, số PF `font-black` theo màu xanh/vàng/đỏ, badge `EXPERIMENTAL` nền `amber-500/10`.
     - `ScreenerDeepPanel.tsx:55, 67, 76-86` & `ConvergenceDeepPanel.tsx:84-97`: `.Card`/`.Tile` dùng `rgba(255,255,255,0.025)` viền `0.07` (khá gần nền kính), `ScoreRing` dùng SVG vòng đơn 1 màu; `AIChartVisionPanel.tsx:37-49` có đồng hồ bán nguyệt `Gauge`.

### 2.2 Bảng mâu thuẫn giữa Ảnh tham chiếu và chuẩn QUANTA UI v2 (`01_QUY_CHUAN.md`)

| Hạng mục | Quy chuẩn `01_QUY_CHUAN.md` (QUANTA UI v2) | Chuẩn thị giác 3 ảnh tham chiếu | Mức độ xung đột |
|---|---|---|---|
| **Bề mặt & đổ bóng** | Nền phẳng (`#080b11` / `#0e131f`), **cấm gradient** và **cấm đổ bóng** cho thẻ trong tab (§4, `quanta-ui.css:13`) | Nền gradient có vệt sáng loang; thẻ kính bán trong suốt + `backdrop-filter: blur(22px)` + viền sáng mép trên + đổ bóng sâu | **Cao** |
| **Bo góc thẻ** | `6px` / `8px` / `10px`; **cấm `rounded-2xl`, `rounded-full` cho thẻ** (§4, `quanta-ui.css:49`) | Thẻ chính bo `22px`–`24px`; thẻ lồng bo `14px`–`16px` | **Cao** |
| **Màu nhấn** | Một màu nhấn **xanh dương `#4f8ef7`** — "xanh là vạch, không phải màu chữ" (§1.2, §1.2b) | Đơn sắc trắng–xám bạc (`#F2F5F7`), điểm nhấn phụ **xanh ngọc nhạt (`#8CE0CD`)** và vệt ấm `#8A655B` | **Cao** |
| **Thanh tab con & phân đoạn** | `.q-subtabs`: gạch chân xanh 2px, **cấm viên thuốc** (§1.2b); `.q-seg`: hộp vuông bo 5px + vạch xanh (`quanta-ui.css:64-78`) | **Segmented Pill (`999px`)** nền kính nổi bật cho cả `24h / 7d / 30d` và `All agents / Billing…` | **Cao** |
| **Chữ viết hoa giãn chữ** | **Cấm** nhãn in hoa & giãn chữ; `.q-ui` trung hoà `.uppercase` và `.tracking-*` (§2.1, `quanta-ui.css:45-46`) | Nhãn tiêu đề thẻ & cột KPI dùng `UPPERCASE` + `letter-spacing: 0.1em` | **Trung bình** |
| **Phông chữ số liệu** | `Inter` cho nhãn, **`IBM Plex Mono`** bắt buộc cho mọi số liệu (§2) | Một họ sans hình học mảnh (`Light 300/400`) cho cả chữ lẫn số KPI lớn | **Trung bình** |
| **Chất liệu Liquid Metal** | Chỉ dùng cho dấu logo `"ĐT"` và tab menu chính đang chọn; **cấm dùng cho tiêu đề/nút thường** (§2.2, `quanta-ui.css:127-133`) | Nút CTA chính (`Review 6 drafts`) dạng pill Liquid Metal bóng nổi bật | **Trung bình** |
| **Cỡ chữ tối thiểu** | Ngoài lưới dày `q-dense` (10px) phải `>= 11px` (§2.1) | Nhãn trục & chú giải phụ ước lượng ~10–11px | **Thấp** (dễ chuẩn hoá) |

---

## 3. Việc 3 — Hai Phương án Thiết kế & Triển khai

### 3.1 Phương án A — "Giống 100%" (Áp nguyên ngôn ngữ ảnh cho toàn Tab Kỹ thuật)

Phương án này tách `.ta-vnindex-tab` khỏi các ràng buộc thẩm mỹ của `.q-ui` bằng scope `.ta-glass-a` để đạt độ trung thực thị giác tối đa so với 3 ảnh.

#### A.1 Bảng token mới (ánh xạ từ `tokens.css` & `quanta-ui.css`)

| Token mới (`.ta-glass-a`) | Ánh xạ thay thế token cũ | Giá trị | Dùng cho |
|---|---|---|---|
| `--ta-bg-canvas` | `--q-bg` / `--bg-base` | `#070B0E` | Nền gốc tab Kỹ thuật |
| `--ta-ambient-1` | *(mới)* | `radial-gradient(ellipse 68% 46% at 52% 14%, rgba(164, 190, 204, 0.14), rgba(110, 134, 148, 0.04) 58%, transparent 76%)` | Vệt sáng loang phía trên |
| `--ta-ambient-2` | *(mới)* | `radial-gradient(circle 420px at 88% 36%, rgba(182, 144, 122, 0.07), transparent 72%)` | Vệt ấm phụ bên phải |
| `--ta-glass-1` | `--q-surface` / `--bg-surface` | `linear-gradient(155deg, rgba(28, 36, 42, 0.62) 0%, rgba(13, 18, 22, 0.78) 100%)` | Khung chart, bảng bộ lọc, thẻ chính |
| `--ta-glass-2` | `--q-surface-2` / `--bg-surface-2` | `rgba(9, 13, 17, 0.56)` | Thẻ lồng, dải KPI con, vỏ segmented pill |
| `--ta-glass-3` | `--q-surface-3` / `--bg-surface-3` | `rgba(255, 255, 255, 0.13)` | Nút đang chọn, hover, popover kính |
| `--ta-blur` | *(mới)* | `22px` | `backdrop-filter: blur(var(--ta-blur)) saturate(125%)` |
| `--ta-line-1` / `-2` / `-3` | `--q-line` / `-2` / `-3` | `rgba(255,255,255,0.06)` / `0.12` / `0.20` | Viền thẻ, vách ngăn, viền hover |
| `--ta-specular-top` | *(mới)* | `inset 0 1px 0 rgba(255, 255, 255, 0.18)` | Ánh sáng mép trên thẻ kính |
| `--ta-shadow-card` | `--shadow-card` | `0 24px 48px -12px rgba(0, 0, 0, 0.65)` | Bóng đổ thẻ nổi |
| `--ta-text-1` / `-2` / `-3` / `-4` | `--q-text`..`--q-text-4` | `#F2F5F7` / `#C3CCD2` / `#88929A` / `#646E77` | Chữ chính, câu dẫn 2 sắc độ, nhãn phụ |
| `--ta-accent` | `--q-accent` | `#F2F5F7` | Nét trắng phát sáng, nút pill active |
| `--ta-accent-mint` | *(mới)* | `#8CE0CD` | Chip delta tích cực, chấm `Live` (`#6ED8BE`) |
| `--ta-accent-warm` | *(mới)* | `#8A655B` | Cung nền phụ / đường trang trí đồng đất |
| `--ta-font-display` | `--q-font-sans` | `'Outfit', 'Inter', sans-serif` | Tiêu đề, nhãn, số KPI lớn |
| `--ta-font-mono` | `--q-font-mono` | `'IBM Plex Mono', monospace` | Bảng số dày & OHLC crosshair |
| `--ta-r-card` / `-sub` / `-pill` | `--q-r-lg` / `-md` / `-sm` | `22px` / `14px` / `999px` | Bo góc kiểu ảnh tham chiếu |

#### A.2 CSS & Canvas mẫu (Phương án A)

```css
/* Scope tại gốc TaVnIndexTab (.ta-vnindex-tab.ta-glass-a) — vượt rule trung hoà của .q-ui */
.q-ui .ta-glass-a {
  position: relative;
  isolation: isolate;
  padding: 14px 16px 20px;
  border-radius: 20px;
  background-color: var(--ta-bg-canvas);
  background-image: var(--ta-ambient-1), var(--ta-ambient-2);
  font-family: var(--ta-font-display);
  color: var(--ta-text-1);
}
.q-ui .ta-glass-a .uppercase { text-transform: uppercase; letter-spacing: 0.10em; }

/* 1. Thẻ kính & dải KPI */
.ta-glass-a .ta-card {
  background: var(--ta-glass-1);
  backdrop-filter: blur(var(--ta-blur)) saturate(125%);
  -webkit-backdrop-filter: blur(var(--ta-blur)) saturate(125%);
  border: 1px solid var(--ta-line-2);
  border-radius: var(--ta-r-card);
  box-shadow: var(--ta-specular-top), var(--ta-shadow-card);
}
.ta-glass-a .ta-kpi-strip {
  display: grid; grid-template-columns: repeat(4, minmax(0, 1fr));
  background: var(--ta-glass-2);
  border: 1px solid var(--ta-line-1);
  border-radius: 16px;
}
.ta-glass-a .ta-kpi-cell { padding: 14px 18px; border-right: 1px solid var(--ta-line-1); }
.ta-glass-a .ta-kpi-cell:last-child { border-right: 0; }
.ta-glass-a .ta-kpi-label { font-size: 11px; font-weight: 500; text-transform: uppercase; letter-spacing: 0.10em; color: var(--ta-text-3); }
.ta-glass-a .ta-kpi-val { font-size: 24px; font-weight: 300; letter-spacing: -0.02em; color: var(--ta-text-1); font-variant-numeric: tabular-nums; }
.ta-glass-a .ta-kpi-hero { font-size: 48px; font-weight: 300; letter-spacing: -0.03em; line-height: 1.05; }

/* 2. Nút phân đoạn viên thuốc (thay .q-subtabs & bộ lọc) */
.ta-glass-a .ta-pill-seg {
  display: inline-flex; align-items: center; gap: 2px; padding: 4px;
  border-radius: 999px; background: var(--ta-glass-2); border: 1px solid var(--ta-line-2);
}
.ta-glass-a .ta-pill-seg > button {
  height: 30px; padding: 0 14px; border-radius: 999px; border: 1px solid transparent;
  font-size: 12.5px; font-weight: 500; color: var(--ta-text-3); background: transparent;
  transition: background-color 180ms cubic-bezier(0.22,1,0.36,1), color 180ms;
}
.ta-glass-a .ta-pill-seg > button[aria-selected="true"],
.ta-glass-a .ta-pill-seg > button[aria-pressed="true"] {
  color: var(--ta-text-1);
  background: var(--ta-glass-3);
  border-color: var(--ta-line-2);
  box-shadow: var(--ta-specular-top);
}

/* 3. Chip, nút chính kim loại bóng & nút tròn */
.ta-glass-a .ta-chip {
  display: inline-flex; align-items: center; gap: 6px; min-height: 28px; padding: 4px 12px;
  border-radius: 999px; font-size: 12px; color: var(--ta-text-2);
  background: rgba(255,255,255,0.06); border: 1px solid var(--ta-line-2);
}
.ta-glass-a .ta-chip-mint {
  color: var(--ta-accent-mint); background: rgba(110,198,178,0.16); border-color: rgba(130,214,194,0.28);
}
.ta-glass-a .ta-btn-metal {
  position: relative; overflow: hidden; height: 42px; padding: 0 22px; border-radius: 999px;
  color: #fff; font-size: 13.5px; font-weight: 600;
  border: 1px solid rgba(255,255,255,0.42);
  background:
    radial-gradient(120% 80% at 50% 0%, rgba(255,255,255,0.38) 0%, transparent 55%),
    radial-gradient(100% 70% at 50% 100%, rgba(255,255,255,0.18) 0%, transparent 60%),
    linear-gradient(180deg, #4b545d 0%, #14191e 48%, #262d34 100%);
  box-shadow: inset 0 1.5px 1px rgba(255,255,255,0.55), inset 0 -2px 5px rgba(0,0,0,0.65), 0 8px 24px rgba(0,0,0,0.45);
  transition: filter 180ms, transform 120ms;
}
.ta-glass-a .ta-btn-metal:hover { filter: brightness(1.1); }
.ta-glass-a .ta-btn-metal:active { transform: scale(0.985); }
.ta-glass-a .ta-btn-round {
  width: 42px; height: 42px; border-radius: 50%; display: inline-grid; place-items: center;
  background: rgba(255,255,255,0.06); border: 1px solid var(--ta-line-2); box-shadow: var(--ta-specular-top);
}

/* 4. Chú giải nổi trên chart */
.ta-glass-a .ws-legend-glass {
  padding: 6px 12px; border-radius: 12px;
  background: rgba(24, 31, 37, 0.72); backdrop-filter: blur(14px);
  border: 1px solid rgba(255,255,255,0.14); box-shadow: var(--ta-specular-top), 0 10px 28px rgba(0,0,0,0.45);
}
```

**Đường chart phát sáng với Lightweight Charts v5 + `OverlayPrimitive` + SVG**:
- *Giới hạn của LWC v5*: `LineSeries` / `AreaSeries` chuẩn của `lightweight-charts-v5` (`TVChartManager.ts:688-689`) không có thuộc tính `shadowBlur` tích hợp. Để tạo nét trắng phát sáng giống ảnh:
  1. **Kiểu biểu đồ `line` / `area` trên LWC v5**: vẽ 2 series đồng bộ hoặc vẽ trực tiếp trong `OverlayPrimitive.ts` khi `chartType === "line" | "area"` (hoặc cho đường kịch bản/dự báo/xu hướng): lượt 1 `ctx.strokeStyle = "rgba(255,255,255,0.20)"`, `ctx.lineWidth = 6` (tạo halo không tốn `shadowBlur`); lượt 2 `ctx.strokeStyle = "#F5F8FA"`, `ctx.lineWidth = 2`; kết hợp `AreaSeries` với `topColor: "rgba(255,255,255,0.10)"`, `bottomColor: "rgba(255,255,255,0)"`.
  2. **Điểm đánh dấu & vạch sự kiện trên `OverlayPrimitive.ts:221-249`**: đã có sẵn `ring.glow` dùng `createRadialGradient`; chỉ cần chuẩn hoá palette điểm đánh dấu sang vòng viền trắng `2px`, tâm `#10161B`, halo trắng `rgba(255,255,255,0.22)` và vạch dọc `dashed [3,4]` `rgba(255,255,255,0.18)`.
  3. **Sparkline & Vòng cung SVG (`ScoreRing`, `Gauge`, Brief sparkline)**: dùng `<filter id="ta-glow"><feGaussianBlur stdDeviation="2.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>` lên `<path stroke="#F5F8FA" />`.

#### A.3 Bản đồ áp dụng & Gợi ý bố cục mới (Phương án A)

| Khu vực hiện tại (`File:dòng`) | Áp dụng theo mẫu ảnh |
|---|---|
| `TaVnIndexTab.tsx:159-170` (tab cấp 1) & `SubTabNavigation.tsx:38-58` (7 bộ lọc) | Đổi sang **Segmented Pill kính mờ** (`ta-pill-seg`) đặt ở góc trên-phải / thanh đầu đúng như `24h / 7d / 30d` và `All agents / Billing…` (Ảnh 3). |
| `TVChartPanel.tsx:1641-1666` (`ws-head`) & `TimeframeSelector.tsx:49` | Cụm `TickerSelector` + chỉ số dùng `ta-pill-seg`; nút công cụ dùng chip kính tròn/pill; `ws-tools` / `ws-drawbar` dùng nền `--ta-glass-1` + `backdrop-filter`. |
| **Mới (trên `ws-stage`)**: **Dải KPI 4 cột** | Đặt thanh ngang 4 ô ngay dưới `ws-head` (như đáy thẻ Ảnh 3): **Giá đóng cửa** · **Biên độ / % phiên** · **KL / TB20** · **Cấu trúc MTF / Độ biến động** — số lớn `24px` Light, nhãn `UPPERCASE`. |
| `TVChartPanel.tsx:1846-1851` (`ws-stage`) & `ChartLegend.tsx:62-95` | Khung chart bo `22px` kính mờ, lưới `rgba(255,255,255,0.04)`, OHLC + tiêu đề pane bọc trong hộp kính `ws-legend-glass`, chip trạng thái dùng `ta-chip` / `ta-chip-mint` + chấm `Live` phát sáng. |
| `InspectorOverview.tsx:19-40` & `SmartNotePanel.tsx:103-133` | Nâng cấp thành **Thẻ "Tóm tắt phiên" (Session Brief)** kiểu Ảnh 2: đầu thẻ có icon + nhãn `TÓM TẮT PHIÊN · MÔ TẢ`, đoạn văn **hai sắc độ trắng → xám** lấy từ `dataSummary()` (`SmartNotePanel.tsx:55-69`) kèm **inline sparkline 20 phiên** trong viên thuốc kính, các chip mô hình đang khớp, nút chính **kim loại bóng** (`Tóm tắt bằng AI`) + nút tròn `"…"` mở rộng chi tiết. |
| `ConvergencePanelV2.tsx`, `TechnicalFilterPanel.tsx`, `GoldenSepaPanel.tsx`, `SepaPanel.tsx`, `PatternScannerPanel.tsx` | Hợp nhất vỏ thẻ sang `.ta-card`, bỏ viền cyan/amber lệch tông, chip lọc đổi thành `ta-pill-seg` / `ta-chip`, bảng giữ nền trong suốt với đường phân cách `rgba(255,255,255,0.06)`, mã cổ phiếu đổi từ `text-amber-400` sang trắng `#F2F5F7`. |
| `ScreenerDeepPanel.tsx:76-88` (`ScoreRing`) & `AIChartVisionPanel.tsx:37-49` (`Gauge`) | Chuyển sang **Vòng cung kính đa tầng kiểu `Answer Sources` (Ảnh 1 & 3)**: cung ngoài trắng phát sáng + nút tròn halo + track phụ nâu-đồng mờ + số `Light` ở tâm. |

#### A.4 Rủi ro + Chi phí (Phương án A)
- **Số tệp sửa (ước lượng)**: ~**22–28 tệp** (`index.html`, `workspace.css`, `ui.tsx`, `TaVnIndexTab.tsx`, `SubTabNavigation.tsx`, `TVChartPanel.tsx`, `TVChartManager.ts`, `OverlayPrimitive.ts`, `ChartLegend.tsx`, `InspectorOverview.tsx`, `SmartNotePanel.tsx`, `PatternNotesBlock.tsx`, `TickerSelector.tsx`, `TimeframeSelector.tsx`, và toàn bộ 7 panel + deep panel ở Tab Bộ lọc).
- **Hiệu năng**: đặt `backdrop-filter: blur(22px)` đồng thời lên nhiều thẻ + bảng cuộn 100+ dòng + `ws-inspector` + `ws-drawbar` gây tốn GPU compositing (đặc biệt trên máy Windows cấu hình trung bình khi kéo pan/zoom chart 60fps). Dùng `shadowBlur` trên Canvas khi pan/zoom sẽ tụt FPS rõ rệt.
- **Tương phản WCAG**: chữ phụ `#88929A` trên nền kính khi vệt sáng loang `rgba(164,190,204,0.14)` đi qua đạt tỷ lệ tương phản ~`4.2:1` (xấp xỉ ngưỡng `4.5:1` của WCAG AA cho chữ nhỏ); dùng `font-weight: 300` dưới `14px` càng khó đọc trên màn hình DPI thấp.
- **Di động**: bo góc `22px` + padding lớn trên viewport `< 760px` (`workspace.css:109-115`) làm hẹp diện tích nến; dải KPI 4 cột phải gập thành lưới `2×2`; segmented pill 7 bộ lọc tràn ngang cần cuộn ngang có fade mép.

#### A.5 Các bước triển khai chia PR nhỏ (Phương án A)
1. **PR 1**: Nạp font `Outfit` (`index.html`), tạo `ta-glass.css` với scope `.ta-glass-a`, biến token và nền khí quyển.
2. **PR 2**: Đồng bộ vỏ thẻ & thanh điều khiển ở Tab con 1 (`TaVnIndexTab`, `ws-head`, `ws-drawbar`, `ws-footbar`, `ws-dock`, `ws-inspector`, `ChartLegend`).
3. **PR 3**: Nâng cấp `TVChartManager` + `OverlayPrimitive` (glow 2-pass không dùng `shadowBlur`, node halo, tooltip kính, giữ nến xanh/đỏ).
4. **PR 4**: Thiết kế mới **Dải KPI 4 cột** + **Thẻ Session Brief** (`InspectorOverview` + `SmartNotePanel`) với nút kim loại & sparkline.
5. **PR 5**: Đồng bộ 7 bảng Bộ lọc (`SubTabNavigation`, `TechnicalFilterPanel`, `ConvergencePanelV2`, `SepaPanel`, `GoldenSepaPanel`, `PatternScannerPanel`) + `ScoreRing`/`Gauge` vòng cung.

---

### 3.2 Phương án B — "Giống ảnh, giữ quy ước tài chính & tương thích QUANTA UI v2"

Phương án B **giữ nguyên cấu trúc giao diện, hợp đồng tương tác và quy tắc phân cấp của QUANTA UI v2 (`01_QUY_CHUAN.md`)**, nhưng **tái định nghĩa token bề mặt, ánh sáng viền, độ mờ kính và bổ sung các mô-đun thị giác đặc trưng của ảnh** (Thẻ Session Brief, Dải KPI, Vòng cung kính, Đường phát sáng cho kiểu `line/area` & `OverlayPrimitive`).

#### B.1 Bảng token mới (tương thích `quanta-ui.css` & `tokens.css`)

Ghi đè cục bộ các biến `--q-*` bên trong `.ta-vnindex-tab.ta-glass-v2` (nằm trong `.q-ui`, **không ảnh hưởng** các tab khác và **không đụng** `--q-nav-*` của menu chính):

| Token (`.ta-glass-v2`) | Ánh xạ từ `quanta-ui.css` / `tokens.css` | Giá trị mới | Vai trò |
|---|---|---|---|
| `--q-bg` | `--q-bg` (`#080b11`) | `#070B0E` | Nền gốc tab Kỹ thuật (kèm lớp loang dịu) |
| `--ta-bg-glow` | *(mới)* | `radial-gradient(ellipse 65% 40% at 50% 10%, rgba(164,190,204,0.09), transparent 72%)` | Vệt sáng loang tiết chế (giữ độ đọc bảng số) |
| `--q-surface` | `--q-surface` (`#0e131f`) | `rgba(18, 24, 30, 0.72)` | Bề mặt thẻ cấp 1 (chart, bảng bộ lọc, inspector) |
| `--q-surface-2` | `--q-surface-2` (`#131a29`) | `rgba(11, 16, 21, 0.64)` | Thẻ lồng, hàng bảng, khung Brief con |
| `--q-surface-3` | `--q-surface-3` (`#182033`) | `rgba(255, 255, 255, 0.10)` | Trạng thái hover / mục đang mở |
| `--q-line` / `-2` / `-3` | `--q-line`..`-3` | `rgba(255,255,255,0.06)` / `0.11` / `0.18` | Hệ viền kính sáng mảnh |
| `--ta-specular` | *(mới)* | `inset 0 1px 0 rgba(255, 255, 255, 0.14)` | Ánh sáng mép trên cho thẻ cấp 1 & popover |
| `--q-accent` | `--q-accent` (`#4f8ef7`) | `#4f8ef7` *(hoặc `#6ED8BE` nếu duyệt đổi màu vạch cho tab TA)* | Giữ quy ước **"xanh là vạch, không phải màu chữ"** cho `.q-subtabs` & focus |
| `--q-accent-soft` | `--q-accent-soft` | `rgba(110, 216, 190, 0.14)` *(hoặc giữ `rgba(79,142,247,0.14)`)* | Nền chip / nút `aria-pressed="true"` |
| `--q-text`..`--q-text-4` | `--q-text`..`--q-text-4` | `#F3F6F8` / `#CBD3DA` / `#94A0AA` / `#7C8892` | Tông xám trung tính lạnh khớp ảnh, đảm bảo WCAG ≥ 4.5:1 |
| `--q-up` / `--q-down` | `--q-up` / `--q-down` | `#34d399` / `#fb7185` (hoặc `#52D9A9` / `#F47286`) | **Giữ nguyên ngữ nghĩa tăng/giảm** của nến & bảng giá |
| `--q-font-sans` / `--q-font-mono` | `--q-font-sans` / `--q-font-mono` | `'Inter', sans-serif` / `'IBM Plex Mono', monospace` | Giữ thẳng cột số liệu tài chính (`tabular-nums`) |
| `--q-r-sm` / `-md` / `-lg` | `--q-r-sm`..`-lg` | `8px` / `12px` / `16px` *(thẻ lớn)* | Bo góc hài hoà giữa ảnh (`22px`) và chuẩn `10px` |

#### B.2 CSS & Canvas mẫu (Phương án B)

```css
/* Tương thích .q-ui: chỉ override token cục bộ + bổ sung chất liệu kính cho thẻ cấp 1 */
.q-ui .ta-glass-v2 {
  position: relative;
  padding: 8px 10px 14px;
  border-radius: 14px;
  background-color: var(--q-bg);
  background-image: var(--ta-bg-glow);
}

/* 1. Thẻ kính cấp 1 (chỉ blur ở vỏ ngoài để bảo vệ FPS) */
.ta-glass-v2 .ta-panel-glass,
.ta-glass-v2 .ws-inspector,
.ta-glass-v2 .ws-dock,
.ta-glass-v2 .ws-tools {
  background: linear-gradient(155deg, rgba(25, 33, 40, 0.66) 0%, var(--q-surface) 100%);
  backdrop-filter: blur(16px) saturate(120%);
  -webkit-backdrop-filter: blur(16px) saturate(120%);
  border: 1px solid var(--q-line-2);
  border-radius: var(--q-r-lg);
  box-shadow: var(--ta-specular), 0 18px 40px -14px rgba(0, 0, 0, 0.55);
}

/* 2. Dải KPI 4 cột (giữ IBM Plex Mono để thẳng cột) */
.ta-glass-v2 .ta-kpi-strip {
  display: grid; grid-template-columns: repeat(4, minmax(0, 1fr));
  background: var(--q-surface-2);
  border: 1px solid var(--q-line-2);
  border-radius: var(--q-r-md);
  box-shadow: var(--ta-specular);
}
.ta-glass-v2 .ta-kpi-cell { padding: 10px 14px; border-right: 1px solid var(--q-line); }
.ta-glass-v2 .ta-kpi-cell:last-child { border-right: 0; }
.ta-glass-v2 .ta-kpi-val { font-family: var(--q-font-mono); font-size: var(--q-fs-xl); font-weight: 500; font-variant-numeric: tabular-nums; color: var(--q-text); }

/* 3. Nút phân đoạn: kết hợp dáng viên thuốc & vạch nhấn chuẩn QUANTA */
.ta-glass-v2 .ta-seg-pill {
  display: inline-flex; flex-wrap: wrap; gap: 2px; padding: 3px;
  border-radius: 999px; background: rgba(9, 13, 17, 0.6); border: 1px solid var(--q-line-2);
}
.ta-glass-v2 .ta-seg-pill > button {
  height: 26px; padding: 0 11px; border-radius: 999px; border: 0;
  font-size: 12px; font-weight: 500; color: var(--q-text-3); background: transparent;
  transition: background-color 150ms, color 150ms;
}
.ta-glass-v2 .ta-seg-pill > button[aria-pressed="true"] {
  color: var(--q-text); font-weight: 600;
  background: rgba(255, 255, 255, 0.11);
  box-shadow: var(--ta-specular), inset 0 -2px 0 var(--q-accent);
}

/* 4. Chip kính & chấm Live */
.ta-glass-v2 .ta-chip {
  display: inline-flex; align-items: center; gap: 5px; min-height: 24px; padding: 2px 10px;
  border-radius: 999px; font-size: 11px; color: var(--q-text-2);
  background: rgba(255, 255, 255, 0.05); border: 1px solid var(--q-line-2);
}
.ta-glass-v2 .ta-live-dot { width: 6px; height: 6px; border-radius: 50%; background: #6ED8BE; box-shadow: 0 0 8px rgba(110,216,190,0.65); }

/* 5. Nút chính Liquid Metal (tái sử dụng ngôn ngữ MainTabs.css:53-64 cho 1 CTA duy nhất ở Brief) */
.ta-glass-v2 .ta-cta-metal {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  height: 36px; padding: 0 18px; border-radius: 999px; border: 1px solid transparent;
  font-size: 13px; font-weight: 600; color: #fff;
  background: linear-gradient(180deg, #273038, #12171c) padding-box,
    linear-gradient(115deg, #f8fafc 0%, #7c8596 25%, #e5e7eb 48%, #5b6474 70%, #cbd5e1 100%) border-box;
  box-shadow: inset 0 1px 0 rgba(255,255,255,0.28), 0 6px 18px rgba(0,0,0,0.45);
}

/* 6. Chú giải nổi & Popover kính */
.ta-glass-v2 .ws-pane-title,
.ta-glass-v2 .ws-pop,
.ta-glass-v2 .ws-ctx {
  background: rgba(16, 22, 28, 0.80);
  backdrop-filter: blur(14px);
  border: 1px solid var(--q-line-3);
  box-shadow: var(--ta-specular), 0 14px 36px rgba(0,0,0,0.55);
}
```

**Đường chart phát sáng có kiểm soát trên Lightweight Charts v5**:
- **Nến tăng/giảm**: giữ nguyên `CANDLE_UP = #34d399`, `CANDLE_DOWN = #fb7185` (`indicatorStyle.ts:8-9`) để bảo toàn tính nhất quán với bảng giá VN, đặt trên nền kính `rgba(11, 16, 21, 0.72)` và lưới cực mảnh `rgba(255,255,255,0.04)`.
- **Kiểu đường / vùng (`line`, `area` trong `TVChartManager.ts:688-689`) & đường kịch bản/kỳ trước**: chỉ khi người dùng chọn kiểu đường hoặc bật kịch bản trên `OverlayPrimitive.ts`, vẽ **2 lượt stroke** (halo trắng `rgba(255,255,255,0.18)` width `5px` + lõi `#F2F5F7` width `1.8px`) — không dùng `ctx.shadowBlur` trên toàn chuỗi nến để giữ 60fps.
- **Đường chỉ báo kỹ thuật (`MA`, `Ichimoku`, `RSI`, `MACD`)**: giữ mặc định **TẮT** (`LayerManager.ts:50-57`); khi bật, giữ bảng màu `TV_STYLE` (`indicatorStyle.ts:15-34`) vì nhà đầu tư cần phân biệt từng đường EMA21/50/100/MA200 bằng màu quen thuộc.

#### B.3 Bản đồ áp dụng & Gợi ý bố cục mới (Phương án B)

| Khu vực (`File:dòng`) | Áp dụng trong Phương án B |
|---|---|
| `TaVnIndexTab.tsx:159-170` & `SubTabNavigation.tsx:38-58` | **Giữ `.q-subtabs` / `.q-subtab`** (gạch chân 2px, chuẩn QUANTA UI v2), chỉ điều chỉnh màu nền thanh sticky sang kính mờ `--q-surface` và viền `--q-line-2`. |
| `TVChartPanel.tsx:1641-1666` (`ws-head`) & `TickerSelector.tsx:48-52` | Nút chỉ số nhanh & nút lọc phụ chuyển sang `.ta-seg-pill`; nút `.ws-btn` đồng bộ viền sáng mảnh và hover kính `--q-surface-3`. |
| **Mới**: **Dải KPI 4 cột** (dưới `ws-head` hoặc đầu `ws-inspector`) | Hiển thị số liệu thật của mã đang xem: **Giá đóng cửa** · **Thay đổi phiên** · **KL / TB20** · **Cấu trúc MTF** (dùng `IBM Plex Mono`, nhãn `11px` không ép viết hoa gắt). |
| `TVChartPanel.tsx:1846-1851` & `ChartLegend.tsx:62-95` | `ws-stage` bọc kính `ta-panel-glass` (`16px` radius, specular top); `ws-pane-title` & `ws-chips` dùng chip kính mờ + chấm `Live` khi `freshness.state === "live"` (`TVChartPanel.tsx:1422`). |
| `InspectorOverview.tsx:19-40` & `SmartNotePanel.tsx:103-134` | Bổ sung **Thẻ "Tóm tắt phiên (mô tả)"** ở đầu `InspectorOverview` / `SmartNotePanel`: câu tóm tắt 2 sắc độ (kết luận trắng → chi tiết xám) dựng từ `dataSummary()`, sparkline 20 phiên trong viên thuốc kính, nhãn rõ **"thử nghiệm · mô tả"**, và 1 nút CTA **`.ta-cta-metal`** cho hành động AI tuỳ chọn (`SmartNotePanel.tsx:128`). |
| 7 Panel Bộ lọc (`TechnicalFilterPanel`, `ConvergencePanelV2`, `GoldenSepaPanel`, `SepaPanel`, `PatternScannerPanel`) | **Xoá bỏ viền cyan/amber lệch chuẩn** (`TechnicalFilterPanel.tsx:106`, `ConvergencePanelV2.tsx:97`, `GoldenSepaPanel.tsx:68`) -> dùng thống nhất `.ta-panel-glass`. Đổi mã cổ phiếu từ `text-amber-400` sang `var(--q-text)` (`#F3F6F8`) đúng chuẩn `01_QUY_CHUAN.md §1.2b`. Bộ lọc chip dùng `.ta-seg-pill`. |
| `ScreenerDeepPanel.tsx:76-88` (`ScoreRing`) & `AIChartVisionPanel.tsx:37-49` (`Gauge`) | Vẽ lại vòng cung kính mảnh + nút tròn phát sáng kiểu `Answer Sources` (Ảnh 1, 3), track nền ấm `#8A655B` khi chưa đạt, giữ màu ngữ nghĩa tăng/cảnh báo/giảm ở giá trị đánh giá. |

#### B.4 Rủi ro + Chi phí (Phương án B)
- **Số tệp sửa (ước lượng)**: ~**12–16 tệp** (chủ yếu bổ sung class/token trong `quanta-ui.css` hoặc `ta-glass.css`, `workspace.css`, `TaVnIndexTab.tsx`, `TVChartPanel.tsx`, `InspectorOverview.tsx`, `SmartNotePanel.tsx`, `ScreenerDeepPanel.tsx`, `AIChartVisionPanel.tsx` và đồng bộ vỏ 5 file screener).
- **Hiệu năng**: `backdrop-filter: blur(16px)` chỉ áp cho **khung cấp 1** (~4–6 vùng lớn, không áp cho dòng bảng `<tr>` hay ô con), và chart không dùng `shadowBlur` khi vẽ nến -> hầu như không tụt FPS.
- **Tương phản WCAG**: giữ `Inter` + `IBM Plex Mono` và đẩy `--q-text-3` lên `#94A0AA`, `--q-text-4` lên `#7C8892` trên nền kính tối ≥ `0.68` alpha -> chữ nội dung đạt **> 7:1**, chữ phụ đạt **≥ 4.6:1** (vượt WCAG AA).
- **Di động**: tương thích sẵn `@container ws` (`workspace.css:107-149`); ở `< 760px` tắt `backdrop-filter` trên thẻ lồng để tiết kiệm pin và GPU di động.

#### B.5 Các bước triển khai chia PR nhỏ (Phương án B)
1. **PR 1 — Token kính & đồng bộ 7 Bộ lọc**: thêm `.ta-glass-v2` trong `workspace.css`, gỡ viền cyan/amber và mã vàng `text-amber-400` ở 5 panel bộ lọc, thay bằng `.ta-panel-glass` & `.ta-seg-pill`.
2. **PR 2 — Khung chart & chú giải kính**: cập nhật `ws-head`, `ws-stage`, `ws-drawbar`, `ws-inspector`, `ws-dock`, `ChartLegend`, `ws-pop` dùng bề mặt kính & specular top; giữ nguyên `data-testid` và hợp đồng E2E.
3. **PR 3 — Đồ hoạ Chart & Vòng cung**: bổ sung glow 2-pass cho kiểu đường/kịch bản trên `TVChartManager` / `OverlayPrimitive`, nâng cấp `ScoreRing` & `Gauge` theo mẫu vòng cung kính.
4. **PR 4 — Thẻ Session Brief & Dải KPI**: dựng dải KPI 4 cột và thẻ tóm tắt hai sắc độ (từ `dataSummary`) + sparkline + nút CTA Liquid Metal trong `InspectorOverview` / `SmartNotePanel`.

---

## 4. Kiểm tra Ràng buộc Bắt buộc của Dự án

| Ràng buộc bắt buộc | Phương án A ("Giống 100%") | Phương án B ("Giống ảnh, giữ quy ước") | Cách xử lý |
|---|---|---|---|
| **1. Nến / giá tăng-giảm giữ xanh lá / đỏ** | **Có nguy cơ xung đột** nếu đơn sắc hoá toàn bộ biểu đồ | **Tuân thủ tự nhiên** (`CANDLE_UP = #34d399`, `CANDLE_DOWN = #fb7185`) | Giữ màu nến và cột khối lượng xanh/đỏ; phần đơn sắc trắng–xám chỉ áp cho khung, đường trung bình/kịch bản ở chế độ `line/area`, tooltip và thẻ KPI. |
| **2. Lớp chỉ báo mặc định TẮT; lớp vẽ dính theo nến** | Tuân thủ nếu giữ `LayerManager` & `OverlayPrimitive` | Tuân thủ 100% (`LayerManager.ts:50-57`, `TVChartManager.ts:4-5`) | Không tự động bật bất kỳ chỉ báo nào; mọi nét phát sáng/nút halo mới đều đi qua `ISeriesPrimitive` (`OverlayPrimitive`) theo toạ độ `(date, price)`. |
| **3. Không số liệu giả, không lời lẽ dự báo / tín hiệu mua bán** | **Dễ vi phạm** nếu sao chép câu tóm tắt kiểu "forecast / expected" ở Ảnh 2–3 | **Tuân thủ chặt** | Thẻ "Tóm tắt phiên" chỉ đọc số liệu thật từ `dataSummary()` (`SmartNotePanel.tsx:55-69`) & `EvidenceCard`; giữ nguyên nhãn **"thử nghiệm · mô tả"** / `EXPERIMENTAL`; bỏ khái niệm đường "Forecast" ở Ảnh 3 (nếu vẽ vùng tương lai của cấu trúc/Elliott phải giữ nhãn kịch bản mô tả). |
| **4. Chữ tối thiểu 10px; nhãn tiếng Việt** | **Vi phạm nếu giữ cỡ chữ ~9–10px** ở chú thích ảnh & `font-weight: 300` cỡ nhỏ | **Tuân thủ** (`quanta-ui.css:40-44, 95-96`) | Khống chế `min 11px` ngoài lưới dày (`.q-dense` được `10px`); Việt hoá toàn bộ nhãn (`TÓM TẮT PHIÊN`, `TRỰC TIẾP`, `TẤT CẢ`…). |
| **5. Thanh menu chính giữ nguyên** | Tuân thủ (nằm ngoài `.ta-glass-a`) | Tuân thủ tuyệt đối (`MainTabs.css:36`, `quanta-ui.css:110-119`) | Mọi CSS mới đều scope trong `.ta-vnindex-tab`, tuyệt đối không đụng `.main-nav` hay biến `--q-nav-*`. |
| **6. Tương thích QUANTA UI v2 (`01_QUY_CHUAN.md`)** | **Vi phạm có chủ đích** (phá `.q-subtabs`, bo 22px, bỏ `IBM Plex Mono`, đảo màu nhấn) | **Tương thích cao** (giữ `.q-subtabs`, giữ `IBM Plex Mono`, giữ quy tắc xanh nhấn, chỉ mở rộng chất liệu kính trong scope tab TA) | Nếu muốn hợp thức hoá chất liệu kính ở Phương án B, chỉ cần bổ sung 1 mục ngoại lệ nhỏ trong `01_QUY_CHUAN.md §6` cho tab Kỹ thuật. |

---

## 5. Kết luận & Khuyến nghị

**Khuyến nghị chọn Phương án B ("Giống ảnh, giữ quy ước tài chính & tương thích QUANTA UI v2")**, với 2 điểm tinh mượn trực tiếp từ Phương án A để đạt độ đẹp tiệm cận 90–95% ảnh mẫu:
1. **Dùng bảng màu bề mặt kính lạnh + ánh sáng mép trên + vệt sáng loang dịu** (`.ta-glass-v2`) và **hợp nhất toàn bộ 7 bộ lọc** về cùng một chuẩn kính tối (dứt điểm tình trạng mỗi panel một màu viền cyan/amber/emerald như hiện nay).
2. **Đưa 3 điểm nhấn đắt giá nhất của ảnh mẫu vào đúng chỗ**:
   - **Thẻ Tóm tắt phiên (Session Brief)** với văn bản hai sắc độ trắng → xám, inline sparkline và 1 nút CTA **Liquid Metal** (`MainTabs.css` vốn đã có ngôn ngữ kim loại lỏng tương đồng).
   - **Dải KPI 4 cột** trên/cạnh chart và **Vòng cung kính đa tầng** cho `ScoreRing` / `Gauge`.
   - **Chú giải nổi kính mờ** + **hào quang 2-pass nhẹ** cho kiểu biểu đồ đường và điểm đánh dấu trên `OverlayPrimitive`.

**Lý do không chọn Phương án A toàn phần**:
- Phá vỡ sự thống nhất của toàn ứng dụng vừa chuẩn hoá ở `01_QUY_CHUAN.md` (đặc biệt là `.q-subtabs` và `IBM Plex Mono` giúp thẳng hàng cột giá/tỷ lệ tài chính).
- Chi phí sửa gần gấp đôi (~22–28 tệp) và rủi ro tụt hiệu năng GPU / tương phản chữ `Light 300` trên bảng số liệu dày nhiều cột của chứng khoán.
