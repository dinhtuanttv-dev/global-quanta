<!-- T-024 · Antigravity CLI agy effort high · 2026-12-08 03:18 UTC · 275s · 1 lượt · 301225 token · cố vấn chỉ đọc; Claude kiểm lại trước khi áp dụng -->

Dưới đây là báo cáo rà soát kiến trúc giao diện và kế hoạch nâng cấp 5 tab còn lại theo chuẩn kính `.q-glass` (chỉ đọc mã, không chạy lệnh, không sửa tệp).

---

## A. Kiểm lại phát hiện §2–§4 & bổ sung lỗi thiếu (CSS toàn cục, đặc hiệu, Tailwind lọt chuẩn, 390px, A11y)

| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| **§2 Xác nhận hiện trạng gốc 5 tab thiếu `.q-glass`** (Thế giới dùng `kntg-root`, Ngành dùng `loc-nganh-tab`, Vĩ mô dùng `<div>` trần, Cơ bản dùng `cf-surface-gradient`, Quyết định dùng `elite10-hub`) | Cao | `global-quanta/docs/ui-sync/00_RA_SOAT.md:28-32` | **Đồng ý**. Gắn vỏ `.q-glass` (kèm `.q-ui` từ `#main-tab-panel` ở `MainTabs.tsx:150`) lên gốc cả 5 tab qua component vỏ dùng chung ở PR nền tảng. |
| **§2 Hiệu chỉnh: `q-glass.css` KHÔNG tự nâng toàn bộ chữ `< 11px`** — chỉ nâng 3 lớp Tailwind `.text-[9px]`, `.text-[9.5px]`, `.text-[10px]`; không tác dụng lên inline `style={{ fontSize: 10 }}`, CSS thuần, hay `fontSize: 10.5` | Cao | `global-quanta/src/styles/q-glass.css:79-81` | **Bác bỏ một phần** nhận định ở `00_RA_SOAT.md:20`. Cần xử lý tận gốc 105 nút `< 11px` inline trong `SectorRotationPanel.tsx:27,49,76,120,123,128,134,141,160,182,189,194,199` và CSS thuần (`world-gq.css:66,88`, `macro-center.css:75,88`, `cycle-fingerprint.css:27`). |
| **§2 Hiệu chỉnh: số đo `blockBgs: 0` / `radii: []` ở Ngành do thiếu selector thẻ** chứ không phải Ngành đã phẳng sạch; Tổng quan báo `qSubtabs: 0` vì dùng `.ov-tabs` thay `.q-subtabs` | Ghi chú | `global-quanta/scripts/e2e/ui-tabs-audit.mjs:41-50` | **Hiệu chỉnh** đọc số đo `do-hien-trang.json:32,151-152`. Ngành dùng `<div className="panel-block">` (`SectorRotationPanel.tsx:36,51,66,117,146`) nên lọt bộ đếm `ui-tabs-audit.mjs`; khi chuẩn hoá sang `.ta-card`/`.ta-card-2` cần giữ `data-testid` cũ và cấu trúc thẻ rõ ràng. |
| **§3 Xác nhận lỗi từng tab T1–T5**, bổ sung: T2 Ngành có nút phát `#0e7490` và slider `#22d3ee`, tiêu đề bảng dính nền cứng `#0b1220`; T3 Vĩ mô có 2 tiêu đề trung tâm lồng nhau và hover `amber` ở hàng chip; T5 Quyết định chữ KPI lớn tô đỏ/vàng trực tiếp | Trung bình | `global-quanta/src/components/MainTabs/LocNganh/timing/RRG4DProjection.tsx:360,365` · `global-quanta/src/components/MainTabs/LocNganh/timing/SectorLadderGrid.tsx:46,53` · `global-quanta/src/components/MainTabs/ChatXucTac/macroHub/MacroHub.tsx:30-34` · `global-quanta/src/macro-center/src/ui/MacroCenterTab.tsx:62` · `global-quanta/src/components/elite10/deck/DeckTop.tsx:53,57` | **Đồng ý** các điểm ở `00_RA_SOAT.md:39-43` và **bổ sung** các điểm mới. Riêng tiêu đề xanh lơ `⏱ Timeline điểm mua tối ưu` ở T4 Cơ bản nằm trong thư mục khoá `BuyTimelineTab.tsx:79` (cần giữ nguyên tệp khoá, chỉ có thể xem xét ghi đè nhẹ từ lớp cha nếu được duyệt) và `CotucScanStatusBar.tsx:29`. |
| **§4 Xác nhận trùng lặp X1–X6** (`WorldTodayStrip` và `AiBriefPanel` lặp ở Thế giới tab 1 & Vĩ mô tab 1; 3 kiểu tab con; 4+ kiểu nhãn trung thực; 4 kiểu thẻ KPI; vàng dùng sai quy tắc) | Cao | `global-quanta/docs/ui-sync/00_RA_SOAT.md:47-54` | **Đồng ý**. Lưu ý chi tiết: `AiBriefPanel` ở Thế giới đang bật `compact` (3 câu + nút sang Vĩ mô, `KetNoiTheGioiTab.tsx:157`), còn ở Vĩ mô là bản đầy đủ (`MacroHub.tsx:38`), nên xử lý X1/X2 theo hướng phân vai rõ ràng (xem mục C). |
| **Lỗi thiếu (CSS toàn cục): Reset `App.css` & `tokens.css` xoá sạch `margin`/`padding` Tailwind ngoài `.tw-scope`** (đặc hiệu `(0,0,1)` không nằm trong `@layer` thắng mọi `p-*`, `m-*`, `space-y-*` trong `@layer utilities`) | Cao | `global-quanta/src/styles/App.css:4` · `global-quanta/src/styles/tokens.css:37` · `global-quanta/src/components/MainTabs/CoTuc/CotucTab.tsx:418` · `global-quanta/src/components/MainTabs/KetNoiTheGioi/KetNoiTheGioiTab.tsx:152` | Bắt buộc đặt `.tw-scope` hoặc dùng padding/gap bằng CSS tường minh trên vỏ tab và mọi nhánh panel (hiện `CotucTab.tsx:418` bị mất `p-5 space-y-4`, `KetNoiTheGioiTab.tsx:152` nhánh `sectors` thiếu `tw-scope` làm `StrategyPanel.tsx:24` mất `p-3 space-y-2`). |
| **Lỗi thiếu (CSS toàn cục): `@container ws (max-width: 759px)` trên `.ta-kpi-strip` bị "tàng hình" ngoài tab Kỹ thuật** vì `container-name: ws` chỉ khai báo trong `workspace.css` | Cao | `global-quanta/src/styles/q-glass.css:130` · `global-quanta/src/components/MainTabs/TaVnIndex/workspace/workspace.css:4` | Thêm fallback `@media (max-width: 759px)` hoặc gắn `container-type: inline-size` trực tiếp lên `.q-glass .ta-kpi-strip` (đổi `@container (max-width: 759px)`) để 5 tab còn lại tự co từ 4 cột xuống 2 cột trên 390px. |
| **Lỗi thiếu (Độ đặc hiệu CSS): `.q-ui .uppercase` / `.q-ui .tracking-*` và `.q-ui .rounded-xl` thắng Tailwind utility**; `.kntg-root .rounded-xl` và `.elite10-hub .text-slate-500` đè ngược token kính | Cao | `global-quanta/src/styles/quanta-ui.css:45-49` · `global-quanta/src/components/MainTabs/KetNoiTheGioi/world-gq.css:69-77` · `global-quanta/src/components/elite10/elite10.css:13-16` | 1) Không kết hợp `ta-card` với `rounded-xl` (tránh tranh chấp `22px` vs `10px`/`8px` tuỳ thứ tự bundle CSS); 2) Dùng `.ta-label` thay lớp Tailwind `uppercase` cho nhãn kính; 3) Bỏ/chuyển `.elite10-hub .text-slate-500` sang `var(--q-text-3)` và đồng bộ `.kntg-root` với token `.q-glass`. |
| **Lỗi thiếu (Độ đặc hiệu & Biến CSS): `q-glass.css` đổi `--bg-surface` thành bán trong suốt và `--q-accent` thành trắng `#f2f5f7`** — làm `thead`/`th` sticky bị xuyên thấu chữ khi cuộn và nút `bg-q-accent` mất tương phản nếu chữ sáng | Cao | `global-quanta/src/styles/q-glass.css:32,42-43,168-175` · `global-quanta/src/components/MainTabs/CoTuc/cotuc-theme.css:66` · `global-quanta/src/components/MainTabs/SieuQuetAI/ScannerTables.css:214` | Khai báo biến nền đặc riêng cho sticky header/cột (ví dụ `--q-surface-solid: #0e1418`, giống `--ov-surface` ở `ScannerTables.css:214` và `thead.sticky` ở `ta-glass.css:155`). Kiểm tra mọi chỗ dùng `bg-q-accent` / `bg-q-accent-strong` (như `ImpactBoard.tsx:79`, `Elite10Hub.tsx:110`, `HlRulesLedger.tsx:113`) để dùng `.ta-btn-metal` hoặc lớp kính `.ta-glass-3` thay nền xanh cũ. |
| **Lỗi thiếu (Lớp màu cứng sẽ "lọt" chuẩn khi thêm `.q-glass`)**: rất nhiều `rgba(2,6,15,...)`, `rgba(13,17,26,...)`, `rgba(15,23,42,...)`, `text-sky-*`, `text-cyan-*`, `accent-amber-500`, `border-amber-*`, `text-purple-400`, `text-violet-200`, `bg-slate-*` | Cao | `global-quanta/src/components/MainTabs/KetNoiTheGioi/center/AiBriefPanel.tsx:68,95` · `global-quanta/src/components/MainTabs/ChatXucTac/ImpactBoard.tsx:27` · `global-quanta/src/components/MainTabs/CoTuc/CotucTab.tsx:517,541,565,591,597,601` · `global-quanta/src/components/MainTabs/CoTuc/live/CotucScanStatusBar.tsx:28-29,48` · `global-quanta/src/components/elite10/center/EliteHlBoard.tsx:241,335` | Quy toàn bộ bề mặt về `.ta-card` / `.ta-card-2` / `var(--q-surface-*)`; đổi `accent-amber-500` sang `var(--q-text)` / `var(--ta-mint)`; đổi link `text-sky-300` sang `var(--q-text)` gạch chân; đổi badge `MÔ TẢ` từ `sky`/`amber` sang nhãn trung tính. |
| **Lỗi thiếu (Khoảng cách / lưới & 390px)**: Cơ bản tab con rớt 2 dòng; Ngành cụm playback bóp dọc; Vĩ mô hàng 9 chip chiếm 3 dòng; Quyết định dài 15.492px không thu gọn tầng | Trung bình | `global-quanta/src/components/MainTabs/CoTuc/CotucTab.tsx:425` · `global-quanta/src/components/MainTabs/LocNganh/timing/RRG4DProjection.tsx:355` · `global-quanta/src/components/MainTabs/ChatXucTac/macroHub/MacroHub.tsx:32` · `global-quanta/docs/ui-sync/do-hien-trang.json:609` | 1) Ép `flex-wrap: nowrap; overflow-x: auto` cho `.q-subtabs` trên mobile ở Cơ bản; 2) Đổi `grid-template-columns: auto minmax(150px, 1fr)` thành 1 cột xếp dọc `< 640px` ở `RRG4DProjection.tsx:355`; 3) Hàng mục lục Vĩ mô cho cuộn ngang 1 hàng trên `< 640px`; 4) Quyết định bọc các khối phụ dưới bảng chính bằng `<details>` / thu gọn mặc định trên `< 768px` (như `KntgSection`). |
| **Lỗi thiếu (A11y — khả năng truy cập)**: `:focus-visible` ở `.kntg-root`/`.wd`/`.mc` giữ viền xanh `#4f8ef7` thay vì trắng đơn sắc; `MacroHub` có chip `hover:text-amber-200` không có `:focus-visible` chuẩn kính; `TabPanel` một số tab thiếu `scroll-margin-top` hoặc `aria-label` nhất quán | Trung bình | `global-quanta/src/macro-center/src/ui/macro-center.css:27` · `global-quanta/src/macro-center/src/ui/world/world.css:11` · `global-quanta/src/components/MainTabs/ChatXucTac/macroHub/MacroHub.tsx:33` · `global-quanta/src/components/MainTabs/KetNoiTheGioi/world-gq.css:84-88` | Thống nhất `:focus-visible` trong `.q-glass` (`outline: 2px solid var(--q-text)`) thắng `.mc`/`.wd`; đảm bảo nút bấm nhỏ trên mobile đạt tối thiểu `32px–44px` vùng chạm và chữ chú giải `.kntg-section-sub` đạt `11px`. |

---

## B. Bộ thành phần dùng chung đề xuất

Nguyên tắc: **chỉ dựng những thành phần thật sự lặp ở ≥ 3 tab**, tối giản props, tái sử dụng tối đa lớp CSS có sẵn trong `global-quanta/src/styles/q-glass.css` (đặt trong `global-quanta/src/components/shared/glass/`).

### 1. Bổ sung CSS tối thiểu vào `global-quanta/src/styles/q-glass.css`
- Thêm biến nền đặc cho header bảng/cột dính: `--q-surface-solid: #0e1418;`.
- Thêm biến cho thanh cảnh báo (vàng chỉ dùng ở đây): `--ta-warn-bg: rgba(251, 191, 36, 0.08); --ta-warn-line: rgba(251, 191, 36, 0.34);`.
- Sửa `.q-glass .ta-kpi-strip`: thêm `container-type: inline-size;` hoặc bổ sung `@media (max-width: 759px)` để mọi tab ngoài Kỹ thuật tự chuyển 4 → 2 cột trên điện thoại.
- Thêm `.q-glass .ta-card-head` (nhãn trái `.ta-label` + vùng badge/nút phải) và `.q-glass .ta-alert` (thanh cảnh báo chuẩn 1 dòng/nhiều dòng, viền trái `3px solid var(--q-warn)`).
- Hỗ trợ `.q-glass .q-subtabs--scroll` (`flex-wrap: nowrap; overflow-x: auto; scrollbar-width: thin;`) cho tab có ≥ 3 tab con.

### 2. Năm thành phần TSX dùng chung (tất cả đều giữ nguyên `data-testid` truyền vào)

1. **`GlassTabShell`** — Vỏ gốc thống nhất cho 5 tab
   - Props: `{ className?: string; testId?: string; padded?: boolean; children: ReactNode }`
   - Lớp CSS: `q-glass tw-scope flex flex-col gap-3` (khi `padded === false` dùng giống Tổng quan tránh cắt bảng rộng, mặc định dùng padding chuẩn `12px 14px 18px` của `.q-glass`).
   - Lợi ích: chấm dứt hoàn toàn lỗi reset `App.css:4` ngoài `.tw-scope` và đảm bảo `.q-glass` luôn nằm bên trong `#main-tab-panel.q-ui`.

2. **`GlassSubtabs<T extends string>`** — Thanh tab con viên thuốc kính (xử lý X3)
   - Props: `{ items: readonly { id: T; label: string; badge?: string | number | null; title?: string; icon?: ReactNode; testId?: string }[]; value: T; onChange: (id: T) => void; ariaLabel: string; rightSlot?: ReactNode; idPrefix: string; onPrefetch?: (id: T) => void }`
   - Lớp CSS: `.q-subtabs` + `.q-subtab` + `.q-subtab-badge` (từ `q-glass.css:84-99`). Tự cài sẵn điều hướng bàn phím `ArrowLeft / ArrowRight / Home / End` và `scroll-snap` trên mobile.
   - Quy ước hiển thị: **không dùng emoji** trong `label` (chỉ dùng chữ sạch, hoặc `LucideIcon` 14px đồng bộ nếu cần).

3. **`GlassCard`** — Thẻ cấp 1 & thẻ lồng
   - Props: `{ level?: 1 | 2; title?: ReactNode; subtitle?: ReactNode; right?: ReactNode; as?: "section" | "div" | "article"; className?: string; testId?: string; id?: string; children: ReactNode }`
   - Lớp CSS: `level === 1` → `.ta-card` (`border-radius: 22px`, blur cấp 1); `level === 2` → `.ta-card-2` (`border-radius: 14px`, không blur). Tiêu đề dùng `.ta-label` hoặc tiêu đề chuẩn 14px; **không ghép chung `rounded-xl`**.

4. **`GlassKpiStrip`** — Dải KPI 2–6 ô đồng nhất (xử lý X5)
   - Props: `{ items: readonly { label: string; value: ReactNode; unit?: string; sub?: ReactNode; tone?: "default" | "up" | "down" | "warn"; testId?: string; footer?: ReactNode }[]; cols?: 3 | 4 | 6; className?: string; testId?: string }`
   - Lớp CSS: `.ta-kpi-strip` / `.ta-kpi-cell` / `.ta-kpi-val` (`q-glass.css:125-130`), số chính `22px font-weight: 300` màu trắng `--q-text` (chỉ đổi màu phụ/xu hướng bằng `--q-up`/`--q-down`, vàng `--q-warn` chỉ khi có cảnh báo/trễ, không tô 4 ô 4 màu trang trí như Cơ bản hay Quyết định).

5. **`EvidenceBadge`** (xử lý X4 & X6) + **`GlassAlert`** (thanh cảnh báo)
   - **`EvidenceBadge`**:
     - Props: `{ kind: "evidence" | "exploratory" | "descriptive" | "heuristic" | "failed"; label: string; title?: string; onClick?: () => void; testId?: string }`
     - Quy tắc màu kính nhất quán (vàng KHÔNG dùng cho nhãn trạng thái trung tính/thăm dò):
       - `evidence` (ĐẠT / BẰNG CHỨNG NGOÀI MẪU / ỔN ĐỊNH): `.ta-chip .ta-chip-mint` (xanh ngọc `--ta-mint`)
       - `descriptive` / `exploratory` (MÔ TẢ / THĂM DÒ / CÓ THAY ĐỔI): `.ta-chip` đơn sắc trung tính (`--q-text-2`, viền `--q-line-2`) — dứt điểm lỗi `THĂM DÒ` viền vàng ở Quyết định và `MÔ TẢ` viền xanh trời ở Cơ bản
       - `heuristic` / `experimental` (HEURISTIC · CHƯA KIỂM ĐỊNH / EXPERIMENTAL): `.ta-chip` trung tính kèm chấm/nhấn `--q-text-3` (hoặc ghi chú rõ trong `title`, không dùng nền vàng đặc)
       - `failed` (KHÔNG ĐẠT / ĐÓNG BĂNG): chữ `--q-down` trên nền `rgba(251, 113, 133, 0.12)`, viền `rgba(251, 113, 33, 0.3)`
   - **`GlassAlert`**:
     - Props: `{ tone?: "warn" | "danger" | "neutral"; title?: ReactNode; children: ReactNode; testId?: string }`
     - Lớp CSS: `.ta-alert` — đây là **nơi duy nhất** (cùng các cờ cảnh báo thật như trễ công bố, dữ liệu cũ, ngưỡng bán sắp chạm) được phép dùng màu vàng `--q-warn`.

---

## C. Thiết kế từng tab & xử lý trùng lặp X1/X2

### Xử lý trùng lặp X1 (`WorldTodayStrip`) & X2 (`AiBriefPanel`)
- **X1 (`WorldTodayStrip`) — Giữ bản đầy đủ ở tab `Thế giới` (tab con 1: Tổng quan)**. Tại `Vĩ mô` (tab con 1: Phân tích vĩ mô): **gỡ bản lặp đầy đủ** `WorldTodayStrip`, thay bằng 1 **dải tóm tắt ngữ cảnh 1 dòng** (`.ta-card-2`, cao ~36px: *Bối cảnh thế giới · VIX X · Ngành ngắn hạn nổi bật* + nút viên thuốc `Mở Trung tâm thế giới →` chuyển tab chính sang `ket-noi-the-gioi`, vẫn giữ nút `Tác động ngành & cổ phiếu →`). Như vậy dữ liệu liên kết vẫn còn nhưng không lặp nguyên khối 3 cột giữa hai tab.
- **X2 (`AiBriefPanel`) — Phân vai rõ**:
  - Ở `Thế giới` (tab con 1): giữ `AiBriefPanel` ở chế độ `compact` (3 câu tóm tắt kiểm chứng + link `Xem bản tin đầy đủ & đồng thuận CTCK trong Vĩ mô →`) bên trong `GlassCard`.
  - Ở `Vĩ mô` (tab con 1, `#mh-brief`): giữ `AiBriefPanel` bản đầy đủ (có bộ lọc ngành tích cực/tiêu cực + `BrokerConsensus`), bọc bằng `GlassCard`. Không tạo thêm API hay đổi nội dung câu kiểm chứng.

### 1. Tab **Thế giới** (`global-quanta/src/components/MainTabs/KetNoiTheGioi/`)
- **Bố cục mục tiêu**: Vỏ `GlassTabShell` → Header 1 hàng (tiêu đề gọn + `.ta-chip .ta-chip-mint` kèm `.ta-live-dot` cho trạng thái giá thế giới ≥ 11px) → `GlassSubtabs` 5 tab con viên thuốc kính (bỏ gạch chân xanh tự viết ở `KetNoiTheGioiTab.tsx:140`) → `GlassCard` cấp 1 cho từng khối (`WorldTodayStrip`, `AiBriefPanel`, `WorldNewsPanel`, `Engine`, `SectorMap2D`) với thẻ con bên trong là `.ta-card-2`.
- **Thay đổi cụ thể**:
  - `KetNoiTheGioiTab.tsx`: thay gốc `kntg-root q-ui rounded-xl` bằng `GlassTabShell`; chuyển nhánh `sectors` vào trong `.tw-scope`; nâng `text-[10px]` ở dòng trạng thái (`:130,134`) và khung phương pháp (`:196,210-224`) lên ≥ 11px; đổi nút `Xem tác động ngành & cổ phiếu →` trong `WorldTodayStrip.tsx:25` sang `.ta-btn-round` / nút kính đơn sắc.
  - `EvidenceTag.tsx`: dùng `EvidenceBadge` thống nhất (trả `heuristic` về trung tính hoặc chú thích cảnh báo đúng nghĩa, hết `text-[10px]`).
  - `world-gq.css`: ánh xạ `--panel` sang `var(--ta-glass-1)`, `--surface` sang `var(--ta-glass-2)`, `--accent` sang `var(--q-accent)` (trắng), bỏ ghi đè `.kntg-root .rounded-xl` đè `.ta-card`, nâng `.kntg-section-sub` (`:88`) lên `11px` và đổi nền `.kntg-section-bar` (`:85`) sang `var(--ta-glass-2)` bỏ `#161D2E`.
  - `AiBriefPanel.tsx`, `StrategyPanel.tsx`, `WorldSectorPanel.tsx`: thay toàn bộ nền `rgba(2,6,15,...)` bằng `.ta-card`/`.ta-card-2`; đổi nút `Cập nhật ngay` (`AiBriefPanel.tsx:78`) sang kính sáng/kim loại phụ; đổi link `text-sky-300` (`AiBriefPanel.tsx:95`) sang `var(--q-text)`; bỏ `text-[10px]`.

### 2. Tab **Ngành** (`global-quanta/src/components/MainTabs/LocNganh/`)
- **Bố cục mục tiêu**: Vỏ `GlassTabShell` → `GlassSubtabs` (`Xoay vòng ngành & Top 20` | `Cycle Fingerprint`) → Khối 1 `GlassCard` (Header Xoay vòng ngành + `EvidenceBadge` `EXPERIMENTAL` trung tính + `.ta-pill-seg` cho `ICB cấp 2 | ICB cấp 3` + nút `Tải lại snapshot`) → `GlassAlert` (tách thông báo `Kiểm định đặt trước L3: KHÔNG ĐẠT` khỏi đoạn chữ liền dòng cam) → Khối RRG 4D (`GlassCard` gồm thanh điều khiển `.ta-pill-seg`, dải 4 góc phần tư `.ta-kpi-strip` 4 ô chuẩn kính chỉ tô chấm nhỏ/nhãn màu theo góc phần tư thay vì viền trái dày 4 màu, canvas RRG giữ nguyên, bảng tọa độ dính nền đặc) → `SectorLadderGrid` + `FlowMap` + Bảng ngành + `Top20V2Panel` (mỗi khối là `.ta-card` cấp 1).
- **Thay đổi cụ thể**:
  - `LocNganhTab.tsx`: bọc `GlassTabShell` và `GlassSubtabs`.
  - `SectorRotationPanel.tsx`: loại bỏ toàn bộ **105 nút `style={{ fontSize: 10 }}`** (nâng lên `11px`/`11.5px`); thay `.panel-block` trong suốt bằng `.ta-card` / `.ta-card-2`; thay nút `ICB cấp 2/3` (`:128`) bằng `.ta-pill-seg`; chuyển thông báo L3 (`:141`) vào `GlassAlert` gọn.
  - `RRG4DProjection.tsx`: thay hàm `btn()` màu `#38bdf8`/`#0e7490` (`:44,360`) bằng `.ta-pill-seg` & nút kính; đổi dải 4 góc phần tư (`:376`) sang `.ta-kpi-strip` / `.ta-card-2` đồng nhất; đổi `gridTemplateColumns: "auto minmax(150px, 1fr)"` ở `rrg4d-playback` (`:355`) thành flex/grid 1 cột trên `< 640px`; thay `accentColor: "#22d3ee"` (`:365`) bằng `var(--q-text)`.
  - `SectorLadderGrid.tsx`: đổi sticky `background: "#0b1220"` (`:46,53`) sang `var(--q-surface-solid)`.
  - `cycle-fingerprint.css` & `Top20V2Panel.tsx`: nâng `10px` lên `11px`, đồng bộ thẻ `.cf-evidence` và `.cf-chip--active` sang chuẩn kính trắng đơn sắc.

### 3. Tab **Vĩ mô** (`global-quanta/src/components/MainTabs/ChatXucTac/`)
- **Bố cục mục tiêu**: Vỏ `GlassTabShell` → `GlassSubtabs` 5 tab con viên thuốc (`1. Phân tích vĩ mô` … `5. Hỏi đáp xúc tác`) → Ở tab 1: dải tóm tắt thế giới 1 dòng (X1 gọn) → `GlassCard` **Nhịp vĩ mô** chứa `GlassKpiStrip` / lưới 6 ô `.ta-card-2` thống nhất (bỏ viền riêng lẻ, giữ sparkline SVG + badge `Chậm X ngày` bằng `GlassAlert` nhỏ hoặc chip `--q-warn`) → 1 thanh điều hướng neo `ov-anchors` viên thuốc kính cuộn ngang trên mobile (thay 9 chip xếp 3 hàng `hover:border-amber`) → Khối `#mh-brief` (`AiBriefPanel` full + `BrokerConsensus` trong `GlassCard`) → Khối Tin & Lịch 2 cột → `MacroCenterTab` (dùng cùng vỏ `.ta-card` thay `mc-section` viền trên sáng).
- **Thay đổi cụ thể**:
  - `ChatXucTacTab.tsx`: bọc `GlassTabShell` + `GlassSubtabs`; trong `CatalystContent`, đổi hộp stale (`:132`) sang `GlassAlert`, đổi `THỬ NGHIỆM` (`:198`) sang `EvidenceBadge`, bỏ `fontSize: 10.5` inline.
  - `MacroHub.tsx`: bỏ `WorldTodayStrip` bản lặp, thay bằng dải tóm tắt 1 dòng; chuyển `SECTIONS` (`:32-34`) thành thanh neo 1 hàng cuộn ngang trên mobile dùng `.ta-chip` không có hover vàng; đồng bộ tiêu đề giữa `MacroHub` và `MacroCenterTab` (ẩn/giảm trùng `h1` khi `embedded`).
  - `MacroPulse.tsx`: chuyển 6 `Tile` (`:14-34`) sang `.ta-card-2` đồng nhất (viền `--q-line`, chỉ viền cảnh báo `--ta-warn-line` khi `note?.late`), bỏ `text-[10px]`, giữ nguyên SVG sparkline.
  - `ImpactBoard.tsx`, `BrokerConsensus.tsx`, `macro-center.css`: đổi `rgba(2,6,15,0.55)` sang `.ta-card`/`.ta-card-2`; đổi `border-amber-400/30` ở `QuoteBox` (`BrokerConsensus.tsx:44`) sang `.ta-card-2`; trong `macro-center.css`, đổi `.mc-section` sang `.ta-card` (bỏ `border-top: 2px solid var(--accent-gold)`), nâng `10px` lên `11px`, đồng bộ `.chip[aria-pressed='true']` và `.seg` theo `.ta-pill-seg`.

### 4. Tab **Cơ bản** (`global-quanta/src/components/MainTabs/CoTuc/`)
- **Bố cục mục tiêu**: Vỏ `GlassTabShell` (fix ngay lỗi `App.css:4` xoá `p-5 space-y-4` của `CotucTab.tsx:418`) → `GlassSubtabs` 3 tab con **KHÔNG emoji** (`Kết quả kinh doanh` | `Cổ tức` + badge | `Timeline điểm mua` + badge), ép 1 hàng cuộn ngang trên mobile để không rớt 2 dòng như ảnh 390px → thanh `.q-seg` không emoji → thanh `CotucScanStatusBar` dạng `.ta-card-2` đơn sắc (chỉ giữ chấm `--ta-mint` trực tiếp, bỏ `text-cyan-400`) → `GlassKpiStrip` 4 ô (`Yield TB Universe`, `Yield > 5%`, `Sắp GDKHQ`, `Sắp ĐHCĐ`) với **4 số lớn trắng nét mảnh đồng nhất** (bỏ xanh/vàng/xám/tím tuỳ ô ở `CotucTab.tsx:514-517`) → nội dung từng tab con nằm trong `GlassCard`.
- **Xử lý thư mục khoá `CoTuc/timeline/` (`ui-exempt.json:12`)**:
  - **Không sửa** bất kỳ tệp nào trong `src/components/MainTabs/CoTuc/timeline/` (`TimelineModes.tsx`, `BuyTimelineTab.tsx`).
  - Kế thừa từ vỏ cha `.q-glass` (giúp chữ chuyển Outfit/Plex Mono, cỡ `text-[10px]`/`text-[10.5px]` tự nâng lên 11px/11.5px, nền kính chung bao ngoài). Phần nút `Chế độ cũ (neo GDKHQ)` nền vàng (`TimelineModes.tsx:19`) và tiêu đề `text-cyan-400` (`BuyTimelineTab.tsx:79`) giữ nguyên trong phạm vi khoá; **chỉ can thiệp bằng CSS từ `cotuc-theme.css` nếu chủ dự án xác nhận ngoại lệ theo `00_RA_SOAT.md:60`** (chưa chắc có được duyệt ngoại lệ CSS đè vào vùng khoá hay không — cần xác nhận trước PR Cơ bản).
- **Thay đổi cụ thể ngoài vùng khoá**:
  - `cotucNav.ts`: bỏ toàn bộ emoji trong `GROUPS` và `VIEWS` (`:13-20`) mà vẫn giữ nguyên `id`, `DEFAULT_LAST`, `VIEW_KEY`.
  - `CotucTab.tsx`: bọc `GlassTabShell`; dùng `GlassSubtabs` + `.q-seg`; đổi `cf-banner-gold-soft` của khối `Đã ghim` (`:497`) sang `.ta-card-2` viền trung tính; chuẩn hoá 4 ô KPI sang `GlassKpiStrip`; đổi toàn bộ `accent-amber-500` và `focus:border-amber-500` (`:541,565,591,597,601`) sang `var(--q-text)`; chuyển `StockModal` (`:123`) sang `.ta-float`/`.ta-card` kính và bỏ emoji ở `modalTab` (`:161`).
  - `cotuc-theme.css`: cập nhật `.cf-panel` sang `--ta-glass-1`/`--ta-glass-2` bo `14px`/`22px`, `.cf-table-sticky-head th` dùng `var(--q-surface-solid)` (`#0e1418`), bỏ `.cf-tab-active-gold`.
  - `FactorPanel.tsx`: đổi badge `MÔ TẢ` (`:18`) sang `EvidenceBadge` trung tính (hết `sky-300`), giữ `THĂM DÒ` bằng `.ta-chip-mint` khi `tested`.
  - `CotucScanStatusBar.tsx`: đổi `text-cyan-400` (`:29`) sang `var(--ta-mint)` + `.ta-live-dot`, thanh tiến độ (`:48`) sang `var(--q-text)`.

### 5. Tab **Quyết định** (`global-quanta/src/components/elite10/`)
- **Bố cục mục tiêu**: Vỏ `GlassTabShell` → `GlassSubtabs` 5 tab con (`1. Bảng quyết định hôm nay` … `5. Rủi ro danh mục`) → Trên tab 1 (`EliteHlBoard`):
  1. `CommandBar` = `GlassCard` cấp 1: chữ trắng đơn sắc, `EvidenceSeal` dùng `EvidenceBadge` (hết `THĂM DÒ` viền vàng).
  2. `MissionMeters` = 4 thẻ `.ta-card` đồng bộ chiều cao & cỡ chữ (`Thị trường Việt Nam`, `Rủi ro toàn cầu`, `Triển khai vốn`, `Rủi ro danh mục`), dùng `.ta-label` IN HOA giãn chữ, **số/nhãn chính trắng nét mảnh `.ta-kpi-val` / `28–32px`**, chỉ dùng chip/vạch nhỏ thể hiện tốt/xấu/cảnh báo thay vì tô tiêu đề lớn màu đỏ/cam (`DeckTop.tsx:53,57`).
  3. `DecisionPulse` / `TodayRibbon` = `.ta-card-2`, trạng thái `ỔN ĐỊNH` / `CÓ THAY ĐỔI` / `THĂM DÒ` dùng `EvidenceBadge` thống nhất.
  4. Bảng `Danh mục Elite HL` = `GlassCard` giữ nguyên toàn bộ cột/số liệu/`VolCorridor`/`TaDots`/`LsGauge`.
  5. **Thu gọn trang dài (giảm 7.189px @1920 và 15.492px @390)**: trên màn `< 768px` (hoặc mặc định đóng trên mobile như `KntgSection`), các khối phụ sau bảng chính (`LifecycleGraph`, `RuleSpace`, `QueueMatrix`, `Phân bổ ngành`, `HlFocusFrame`) đặt trong `<details>` đóng gọn có thanh tóm tắt 1 dòng (không xoá khỏi DOM để giữ nguyên `data-testid` và khả năng tìm kiếm).
- **Thay đổi cụ thể**:
  - `Elite10Hub.tsx`: bọc `GlassTabShell`; chuyển 2 nút `Hồ sơ` / `🔎 Bộ lọc Elite` (`:108-110`) sang `.ta-pill-seg` (bỏ emoji kính lúp và `bg-q-accent/15`).
  - `elite10.css`: bỏ ghi đè `.text-slate-500` thành `#94a3b8` cố định, chuyển sang `var(--q-text-3)` (đạt WCAG AA trên `--q-bg`); đổi `:focus-visible` sang `var(--q-text)`.
  - `deck.css`, `DeckTop.tsx`, `parts.tsx`: `.deck-cmd` & `.deck-panel` nhận `--ta-glass-1` bo `22px`; `EvidenceSeal` dùng `EvidenceBadge`; sửa `DeckLabel` dùng `.ta-label` để không bị `.q-ui .uppercase` vô hiệu hoá.
  - `EliteHlBoard.tsx`, `HlRulesLedger.tsx`, `DecisionPulse.tsx`, `ProfileHeader.tsx`: chuyển `Panel` sang `GlassCard`, chuyển nút `Xem Bằng chứng… →` (`HlRulesLedger.tsx:113`) sang `.ta-btn-round`/kính trắng, chuẩn hoá các `CLS_TONE` và `STATUS_CLS` về bảng màu kính (trắng đơn sắc, xanh ngọc = ổn định/tốt, vàng = chỉ cảnh báo, đỏ = lỗi/đóng băng).

---

## D. Lộ trình PR, kiểm chấp nhận E2E & ước lượng

| PR | Phạm vi | Kiểm chấp nhận E2E (1920 & 390) & Unit | Ước lượng |
|---|---|---|---|
| **PR-0: Nền tảng dùng chung** | Cập nhật `q-glass.css` (sticky solid, `@container`/mobile cho `.ta-kpi-strip`, `.ta-alert`, `.q-subtabs--scroll`); tạo `GlassTabShell`, `GlassSubtabs`, `GlassCard`, `GlassKpiStrip`, `EvidenceBadge`, `GlassAlert` + unit test cho bộ shared | `npx vitest run`; `npx tsc --noEmit`; `node scripts/ui-lint.mjs` (không tăng nợ); kiểm lại Tổng quan & Kỹ thuật 1920/390 không hồi quy | ~0.5 ngày |
| **PR-1: Tab Thế giới + chuẩn hoá X1/X2** | Áp bộ shared cho `KetNoiTheGioi/` (`KetNoiTheGioiTab`, `world-gq.css`, `WorldTodayStrip`, `AiBriefPanel`, `StrategyPanel`, `WorldSectorPanel`, `EvidenceTag`) + rút gọn X1 ở `MacroHub` | `vitest` các test `KetNoiTheGioi` & `MacroHub`; E2E `ket-noi-the-gioi@1920/390`: `.q-glass = true`, chữ `< 11px` = 0, tràn ngang = 0, kiểm tra tab con `sectors` không mất padding | ~1 ngày |
| **PR-2: Tab Vĩ mô** | Áp bộ shared cho `ChatXucTac/` (`ChatXucTacTab`, `MacroHub`, `MacroPulse`, `ImpactBoard`, `BrokerConsensus`, `macro-center.css`), sửa hàng 9 chip sang thanh neo cuộn ngang | `vitest` các test `ChatXucTac` & `macro-center`; E2E `phan-tich-vi-mo@1920/390`: `.q-glass = true`, chữ `< 11px` = 0, 0 tràn ngang, 6 ô `MacroPulse` đồng đều | ~1 ngày |
| **PR-3: Tab Ngành** | Áp bộ shared cho `LocNganh/` (`LocNganhTab`, `SectorRotationPanel`, `RRG4DProjection`, `SectorLadderGrid`, `Top20V2Panel`, `cycle-fingerprint.css`), dọn 105 nút `< 11px` inline | `vitest` các test `LocNganh`; E2E `phan-tich-nganh@1920/390`: `.q-glass = true`, chữ `< 11px` = 0 (ngoài canvas), playback RRG không vỡ dọc trên 390px, canvas RRG giữ nguyên thiết kế | ~1.5 ngày |
| **PR-4: Tab Cơ bản** | Áp bộ shared cho `CoTuc/` (`CotucTab`, `cotucNav`, `cotuc-theme.css`, `FactorPanel`, `CotucScanStatusBar`, `StockModal`), fix `.tw-scope` bị reset `App.css`, bỏ emoji tab con; **giữ nguyên `CoTuc/timeline/`** | `vitest` các test `CoTuc` (lưu ý test nào khớp text có emoji ở `cotucNav` cần cập nhật nếu có — chưa chắc test nào check text có emoji); E2E `phan-tich-co-ban@1920/390`: `.q-glass = true`, tab con 1 hàng, chữ `< 11px` = 0 | ~1.5 ngày |
| **PR-5: Tab Quyết định + Chốt toàn dự án** | Áp bộ shared cho `elite10/` (`Elite10Hub`, `elite10.css`, `deck.css`, `DeckTop`, `parts`, `EliteHlBoard`, `HlRulesLedger`, `DecisionPulse`, `ProfileHeader`), thu gọn khối phụ `< 768px`, chạy `node scripts/ui-lint.mjs --update` | `vitest` các test `elite10`; E2E toàn bộ 7 tab `ui-tabs-audit.mjs` @1920 & @390: 7/7 `.q-glass = true`, 0 tràn ngang, 0 lỗi trang, chiều cao mobile Quyết định giảm rõ rệt | ~1.5 ngày |

**Cách kiểm chấp nhận cho mỗi PR**:
1. `cd global-quanta && npx tsc --noEmit` đạt 0 lỗi.
2. `cd global-quanta && npx vitest run` cho thư mục tab tương ứng đạt 100%.
3. `cd global-quanta && node scripts/ui-lint.mjs` không vượt bất kỳ ngưỡng nào trong `ui-lint-budget.json`.
4. Chạy `scripts/e2e/ui-tabs-audit.mjs` + chụp ảnh đối chiếu 1920px & 390px: `glass: true`, `small: 0` (ngoài canvas/SVG/bảng dày có chủ đích), `overflow: 0`, `errors: 0`, kiểm tra tab con khác không chỉ tab mặc định (chuyển đủ các subtab, mở modal mã, bật/tắt drawer/details).

---

## E. Rủi ro & cách giảm

1. **Rủi ro vỡ khoảng cách hàng loạt do reset `App.css:4` ngoài `.tw-scope`**
   - *Giảm thiểu*: Luôn đặt `tw-scope` trên `GlassTabShell` ngay từ PR-0; với thành phần CSS thuần (`.mc`, `.wd`, `.cf-tab`), kiểm tra trực quan từng subtab trên 1920px/390px để tránh đè ngoài ý muốn lên quy ước margin riêng của `.mc`/`.wd`.
2. **Rủi ro mất tương phản khi `--q-accent` đổi từ xanh sang trắng `#f2f5f7` trong `.q-glass`**
   - *Giảm thiểu*: Không dùng nền `bg-q-accent` với chữ sáng; kiểm tra mọi nút CTA/link trước/sau bằng ảnh chụp thật, chuyển nút chính sang `.ta-btn-metal` hoặc kính sáng `.ta-glass-3`.
3. **Rủi ro đứt test E2E / unit test do sửa nhãn hoặc DOM**
   - *Giảm thiểu*: Giữ nguyên 100% `data-testid`, `role`, `aria-selected`/`aria-pressed`, và giữ nguyên nội dung chữ của các nhãn trung thực (`MÔ TẢ`, `THĂM DÒ`, `KHÔNG ĐẠT`, `EXPERIMENTAL`). Nếu bỏ emoji ở `cotucNav.ts`, rà các test kiểm tra text của `cotuc-group-*` / `cotuc-view-*` (chưa chắc có test phụ thuộc emoji trong repo — cần kiểm tra trước khi sửa PR-4).
4. **Rủi ro chạm vào thư mục khoá `CoTuc/timeline/` hoặc giảm hiệu năng GPU trên máy yếu**
   - *Giảm thiểu*: Tuyệt đối không sửa tệp trong `CoTuc/timeline/` ở PR-4; chỉ dùng `backdrop-filter` trên `.ta-card` cấp 1 và giữ nguyên quy tắc tắt blur dưới `759px` (`q-glass.css:162`), không bật blur lên bảng dữ liệu nhiều dòng hay sticky header.
