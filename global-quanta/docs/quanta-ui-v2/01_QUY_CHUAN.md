# 01 — Quy chuẩn QUANTA UI v2

Lấy từ tab **Tổng quan** (bảng giao dịch, thị trường) và mở rộng thành quy chuẩn cho toàn dự án. Mọi giá trị qua **token** — không viết cứng hex trong thành phần.

## 1. Màu

### 1.1 Bề mặt và chữ (giữ nguyên giá trị của `quanta-ui.css`)

| Token | Giá trị | Dùng cho |
|---|---|---|
| `--q-bg` | `#080b11` | nền trang |
| `--q-surface` | `#0e131f` | thẻ, khung |
| `--q-surface-2` | `#131a29` | thẻ lồng, ô nhập, hàng chọn |
| `--q-surface-3` | `#182033` | rê chuột, ô đang mở |
| `--q-line` / `-2` / `-3` | trắng 6% / 10% / 16% | viền nhạt / viền thẻ / viền nhấn nhẹ |
| `--q-text` | `#f8fafc` | tiêu đề, số chính |
| `--q-text-2` | `#cbd5e1` | nội dung |
| `--q-text-3` | `#94a3b8` | nhãn phụ |
| `--q-text-4` | `#8391a7` | chú thích, nguồn |

Không dùng `bg-slate-800/900/950`, `#161D2E`, `#1E273D`, `#0B0F19` (hệ cũ) trong thành phần mới.

### 1.2 Một màu nhấn — xanh dương (XANH LÀ VẠCH, KHÔNG PHẢI MÀU CHỮ — sửa 28/11, xem §1.2b)

| Token | Giá trị | Vai trò |
|---|---|---|
| `--q-accent` | `#4f8ef7` | vạch tab / nút phân đoạn đang chọn, viền focus, vạch hàng đang chọn, thanh tiến độ |
| `--q-accent-strong` | `#79a8ff` | chữ của nút / chip **đang bật có nền xanh nhạt**, liên kết thật. ~~Mã cổ phiếu bấm được~~ — **SAI, đã bỏ 28/11**: mã cổ phiếu màu TRẮNG |
| `--q-accent-soft` | xanh 14% | nền nút / chip đang chọn |
| `--q-accent-line` | xanh 50% | viền nút / chip đang chọn |

### 1.2b Quy tắc xanh nhấn theo vai trò (đo trên tab Tổng quan, 28/11)

| Vai trò | Tổng quan làm | Chuẩn |
|---|---|---|
| Mã cổ phiếu (bấm được hay không) | chữ trắng Inter 600 (`.scan-ticker b`) — 269/269 mã trắng | `--q-text`; bấm được thể hiện bằng gạch chân khi rê chuột, **không** bằng màu |
| Tiêu đề, nhãn, số nhấn | trắng / xám | `--q-text` / `--q-text-2` / `--q-text-3`; không bao giờ xanh |
| Tab / nút phân đoạn đang chọn | chữ trắng + vạch xanh 2px (`.ov-tab.is-active`, `.scan-seg`) | chữ trắng, vạch `--q-accent` |
| **Thanh tab con của mọi tab** (28/11) | `.ov-tabs` / `.ov-tab`: cao 40px, Inter 14px, chưa chọn xám, đang chọn trắng 600 + vạch 2px, có `role="tab"` + phím ← → | dùng lớp chung **`.q-subtabs` / `.q-subtab`** (quanta-ui.css, cùng số đo); cấm viên thuốc nền xanh đặc / chữ đen. Thanh tab con đặt TRÊN CÙNG tab, không tiêu đề / chú thích lặp lại phía trên. Mục con trong một tab con: **`.q-seg`** (= `.scan-seg`). Đã áp: Ngành, Quyết định, Vĩ mô, Cơ bản |
| Nút / chip đang bật (`aria-pressed`) | viền + nền xanh nhạt + chữ xanh (`.scan-tool[aria-pressed]`) | giữ — chỗ DUY NHẤT chữ xanh ngoài liên kết |
| Tag trạng thái | viền trung tính, chữ xám, màu ý nghĩa ở biểu tượng nhỏ (`.scan-sig`) | không viền / chữ xanh trời, xanh lơ |
| Nút hành động lặp mỗi dòng ("Chu kỳ →") | nút trung tính (`.ov-btn`) | viền trắng 15%, chữ xám, rê chuột -> trắng |
| Thẻ | viền `--q-line-2`, nền phẳng | không vạch xanh trang trí bên trái, không viền xanh |

Đo bằng `ui-audit`: chỉ số **chữ xanh** và **mã (xanh / trắng)** mỗi tab; `ui-lint` luật `accent-text` (ngân sách chỉ giảm).

### 1.3 Màu có nghĩa (không trang trí)

| Ý nghĩa | Token đề xuất | Giá trị | Ghi chú |
|---|---|---|---|
| Tăng / ủng hộ | `--q-up` | emerald-300/400 | chỉ khi có chiều dữ liệu |
| Giảm / bất lợi | `--q-down` | rose-300/400 | |
| Cảnh báo | `--q-warn` | `#fbbf24` (amber-400) | luôn kèm ký hiệu ⚠ / ! và chữ |
| Nghiêm trọng | `--q-critical` | rose-400 + nền rose 10% | |
| Bảng điện VN | `--vn-ceil` tím · `--vn-floor` xanh lơ · `--vn-ref` vàng | quy ước sàn | **chỉ** trong bảng giá / giá |
| Dấu bằng chứng | ĐẠT xanh lá · MỘT PHẦN xanh nhấn · KHÔNG ĐẠT đỏ · còn lại trung tính | | đã áp ở Hồ sơ 360° (LayerMatrix) |

**Vàng / amber chỉ cho cảnh báo và giá tham chiếu.** Vàng Quanta `#E8B84B / #F5CE72` không còn là màu nhấn.

## 2. Chữ

| Vai trò | Phông | Ghi chú |
|---|---|---|
| Nhãn, tiêu đề, nội dung | **Inter** (`--q-font-sans`) | |
| Số liệu, mã, giá, phần trăm | **IBM Plex Mono** (`--q-font-mono`), `tabular-nums` | lớp `font-mono` hoặc `.num` |
| Logo "ĐINH TUẤN" | Inter (chuẩn nút tab §2.2) | không còn ngoại lệ phông (Q3, chỉnh 28/11) |

Không dùng `ui-monospace` / `monospace` hệ thống thay cho IBM Plex Mono.

### 2.2 Chuẩn tiêu đề = nút tab menu chính (28/11/2026)

Nguồn: `src/components/MainTabs/MainTabs.css` (`.main-nav .m-tab`). **Menu chính không đổi**; các tiêu đề khác lấy đúng kiểu này.

| Thuộc tính | Nút tab menu chính | Áp cho |
|---|---|---|
| Phông | `var(--q-font-sans)` (Inter) | tiêu đề khối / thẻ, logo |
| Cỡ | 13px (12,5px khi khung hẹp ≤ 1160px) | tiêu đề khối / thẻ; logo 15px (một bậc trên, cùng kiểu) |
| Độ đậm | 600 | tiêu đề; logo 700 |
| Giãn chữ / in hoa | 0 / không | mọi tiêu đề — "ELITE COMMAND RADAR" → "Elite Command Radar" |
| Màu | thường `#94a3b8`, đang chọn `#fff` | tiêu đề khối `--q-text`; tiêu đề phụ `--q-text-3` |
| Biểu tượng | lucide 15px, nét 2, mờ 0,8 | biểu tượng đứng trước tiêu đề |
| Khung nhấn | Liquid Metal (tab đang chọn) + vạch `--q-accent` 2px | **dấu logo "ĐT"**; không dùng cho tiêu đề thường |

Token mới: `--q-title-size: 13px`, `--q-title-weight: 600`, lớp `.q-title` (tiêu đề khối) và `.q-brand` (logo).

### 2.1 Thang cỡ chữ

| Bậc | Cỡ | Dùng cho |
|---|---|---|
| `q-fs-dense` | **10px** | **chỉ** lưới số dày có khai báo `q-dense`: bảng giá, ma trận, bảng nhiều cột |
| `q-fs-xs` | 11px | chú thích, nguồn, nhãn phụ (tối thiểu ngoài lưới dày) |
| `q-fs-sm` | 11,5–12px | nội dung bảng, chip, nút |
| `q-fs-md` | 12,5–13px | tiêu đề khối |
| `q-fs-lg` | 15px | mã đang xem, tiêu đề trang |
| `q-fs-xl` | 18–20px | số chính (KPI) |

Nhãn **không in hoa, không giãn chữ** (`uppercase`, `tracking-*` bị trung hoà trong `.q-ui`). Đậm tối đa 700.

## 3. Trạng thái tương tác

| Trạng thái | Kiểu chuẩn |
|---|---|
| Tab đang chọn (thanh tab ngang) | chữ `--q-text`, vạch dưới 2px `--q-accent` (`.q-tab`) |
| Nút / chip đang bật (`aria-pressed`) | viền `--q-accent-line`, nền `--q-accent-soft`, chữ `--q-accent-strong` |
| Rê chuột | nền `--q-surface-3` hoặc viền `--q-line-3` |
| Focus bàn phím | viền 2px `--q-accent`, lệch 1px |
| Vô hiệu | độ mờ 0,45, không đổi màu |

## 4. Bề mặt và hình khối

- **Nền phẳng**, không gradient — trừ biểu đồ (vùng miễn trừ).
- Thẻ: `.q-card` (bo 10px, viền `--q-line-2`); thẻ lồng `.q-card-2`.
- Bo góc: 6px (chip, nút), 8px (khối nhỏ), 10px (thẻ). Không dùng `rounded-2xl`, `rounded-full` cho thẻ.
- Đổ bóng: không dùng cho thẻ trong tab; chỉ cho lớp nổi (menu thả, hộp thoại).

## 5. Thành phần chuẩn

| Thành phần | Mẫu ở tab Tổng quan | Ghi chú |
|---|---|---|
| Thanh tab con | `OverviewTab` (Bảng giao dịch / Thị trường) | `role=tablist`, phím ← → |
| Chip lọc | bộ lọc ngành, nút sàn | kiểu `aria-pressed` §3 |
| Bảng số | `ScannerTables.css` | đầu cột Inter 11px, số Plex Mono, hàng xen kẽ `--q-line` |
| Huy hiệu nhãn bằng chứng | EXPERIMENTAL / MÔ TẢ / THĂM DÒ | viền mảnh, chữ 11px, **không nền vàng đặc** |
| KPI | dải chỉ số thị trường | số Plex Mono 18–20px, nhãn 11px `--q-text-3` |
| Biểu tượng | lucide (menu chính) | 14–16px, `currentColor`; không emoji trong nhãn |

## 6. Ngoại lệ được phép (khai báo, không tuỳ tiện)

| Ngoại lệ | Phạm vi | Cách khai báo |
|---|---|---|
| Biểu đồ 2D / 3D | SVG / canvas / WebGL, sơ đồ Evidence Brain, RRG 4D, radar, Kqkd3D, biểu đồ cột / đường | `data-ui-exempt="chart"` trên gốc biểu đồ |
| Lưới số dày | bảng giá, ma trận giao dịch, bảng tín hiệu 7+ cột | lớp `q-dense` (cho phép 10px) |
| Màu bảng điện VN | ô giá trong bảng giá / sổ lệnh | biến `--vn-*` |
| Menu chính | thanh menu | giữ nguyên tuyệt đối; giá trị màu hiện tại chốt bằng token `--q-nav-*` |

## 7. Ngoại lệ: tab Kỹ thuật dùng chuẩn "kính tối" (05/12/2026)

Người dùng chọn phương án **"A có hàng rào"** từ T-011 (`docs/reviews/T-011-giao-dien-ky-thuat-agy.md`). Trong gốc tab Kỹ thuật (`.ta-glass`), chuẩn này **thay** §1, §2 và §4. Các tab khác và menu chính vẫn giữ QUANTA UI v2.

- **Nơi định nghĩa:** chỉ ở `src/styles/ta-glass.css`, miễn trừ ui-lint toàn tệp. Thành phần TSX dùng lớp `ta-*`, không viết cứng gradient hay `uppercase`.
- **Ngôn ngữ thị giác:**
  - nền xám than `#070B0E` có vệt sáng loang;
  - thẻ kính mờ (`.ta-card`): blur 22px, viền trắng 11%, ánh sáng mép trên, bo góc 22px; thẻ lồng (`.ta-card-2`) bo 14px, không blur;
  - chữ Outfit; nhãn IN HOA giãn 0,1em (`.ta-label`);
  - đơn sắc trắng–xám, nên "màu nhấn" là trắng; xanh ngọc `#8CE0CD` chỉ cho trạng thái tốt / trực tiếp;
  - nút: viên thuốc (`.q-subtabs`, `.q-seg`, `.ta-pill-seg`), kim loại (`.ta-btn-metal`), tròn (`.ta-btn-round`).
- **Hàng rào (không được phá):**
  1. Nến và giá tăng/giảm giữ xanh lá / đỏ.
  2. Chữ tối thiểu 11px. Nét 300 chỉ cho số từ 20px trở lên.
  3. Số trong bảng dày giữ IBM Plex Mono đều cột.
  4. `backdrop-filter` chỉ ở bề mặt cấp 1, không ở dòng bảng; tắt dưới 760px.
  5. Không có đường "dự báo". Nhãn "thử nghiệm · mô tả" giữ nguyên. Lớp chỉ báo mặc định tắt. Menu chính không đổi.
- **Tương phản (đo 05/12, WCAG):**

  | Màu chữ | Trên thẻ kính | Trên nút đang chọn |
  |---|---|---|
  | chữ chính | 14,5 | 11,4 |
  | `text-2` | 10,3 | 8,1 |
  | `text-3` | 6,3 | 5,0 |
  | `text-4` | 4,9 | 3,8 (không dùng trên nút chọn) |
  | tăng | 8,3 | — |
  | giảm | 5,9 | — |

- **Lộ trình:**

  | PR | Nội dung | Trạng thái |
  |---|---|---|
  | P1 | Token + chữ + tab con viên thuốc | #475 |
  | P2 | Khung chart | #476 |
  | P3 | Đường phát sáng + vòng cung | #477 |
  | P4 | Thẻ "Tóm tắt phiên" + dải KPI 4 cột (chỉ số liệu thật) | #478 |
  | P5 | Đồng bộ 7 bảng bộ lọc | #479 |
  | P6 | Dải KPI một dòng + chú giải chart không hộp (chuẩn TradingView) | PR này |

- **Bảng bộ lọc (P5):** mọi vỏ bảng dùng `.ta-filter-panel` (kính tối, viền trắng mờ, bo 22px / 18px trên máy nhỏ, không blur). Mã cổ phiếu chữ trắng. **Giữ màu mang nghĩa:** hạng A/B, trạng thái (Sẵn sàng / Cảnh báo / Theo dõi…), nhãn THỬ NGHIỆM / EXPERIMENTAL, cảnh báo, màu PF, tăng/giảm.
- **Dải KPI + chú giải chart (P6):** dải KPI một dòng 34px (nhãn 11px · số Plex Mono 13px nét 500 · %/× · chữ phụ tự ẩn khi hẹp, đủ chi tiết trong tooltip), căn đúng cột chart — không tràn trên thanh vẽ trái hay bảng chi tiết phải. Chú giải OHLC / đường trung bình / tiêu đề pane chỉ báo là chữ nổi thẳng trên canvas: không nền, không viền, không blur, không bắt chuột; nút ⚙ / × chỉ hiện khi rê chuột vào chart (màn chạm hiện sẵn).
- **Lưu ý kỹ thuật:** reset toàn cục ở `App.css` xoá đệm / khe ngoài `.tw-scope` → trong tab Kỹ thuật, đệm của khối mới đặt bằng lớp CSS (hoặc thêm `tw-scope` cho khối dùng tiện ích Tailwind); bo góc phải dùng `.q-ui .ta-glass …` để thắng `.q-ui .rounded-xl`.
