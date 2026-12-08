# Đồng bộ giao diện toàn dự án — rà soát hiện trạng (08/12/2026)

Yêu cầu người dùng (08/12): nâng cấp giao diện các tab còn lại theo chuẩn của tab **Tổng quan** và **Kỹ thuật** (đã nâng cấp), kết hợp GPT và Antigravity; sau nâng cấp giao diện phải **chuẩn, đồng bộ, logic, chuyên nghiệp**.

Phạm vi: 5 tab còn lại — **Thế giới** (`KetNoiTheGioi/`, 21 tệp), **Ngành** (`LocNganh/`, 13 tệp), **Vĩ mô** (`ChatXucTac/`, 35 tệp), **Cơ bản** (`CoTuc/`, 40 tệp), **Quyết định** (`elite10/`, 78 tệp). Cột phải (Radar · Action Center · Tin tức) đã theo chuẩn kính từ #510 / #511.
Đo bằng `scripts/e2e/ui-tabs-audit.mjs` trên bản dựng main 5cf24753, dữ liệu Gateway thật, 1920 và 390px. Số liệu thô: `do-hien-trang.json`; ảnh: `<tab>-1920.png`, `<tab>-390.png`.

## 1. Chuẩn đích (rút từ Tổng quan + Kỹ thuật)

| Thành phần | Chuẩn | Nguồn |
|---|---|---|
| Vỏ tab | `.q-ui .q-glass` trên gốc tab: nền than + vệt sáng loang, chữ Outfit, số IBM Plex Mono | `styles/q-glass.css` |
| Tab con | `.q-subtabs` / `.q-subtab` viên thuốc kính, 1 hàng, cuộn ngang trên điện thoại | q-glass.css |
| Thẻ cấp 1 | `.ta-card` (bo 22px, kính mờ, viền trắng mảnh, ánh mép trên) — blur chỉ ở cấp này | q-glass.css hàng rào 4 |
| Thẻ lồng | `.ta-card-2` (bo 14px, nền tối, không blur) | |
| Dải chỉ số | `.ta-kpi-strip` / `.ta-kpi-cell` / `.ta-kpi-val` (số lớn nét mảnh) | |
| Nhãn | `.ta-label` IN HOA giãn 0,1em 11px | |
| Chip / nút phân đoạn / popover | `.ta-chip` (+ `-mint`), `.ta-pill-seg`, `.ta-float` | |
| Màu | nhấn **trắng** đơn sắc; xanh ngọc = trạng thái tốt / trực tiếp; xanh lá / đỏ = tăng / giảm; **vàng chỉ cho cảnh báo** | q-glass.css dòng 32 |
| Chữ | ≥ 11px (q-glass tự nâng `text-[9px]`…`text-[10px]` lên 11px) | hàng rào 2 |

## 2. Số đo hiện trạng (tab mặc định, 1920px)

| Tab | `.q-glass` | Phông chính | Chữ < 11px | Màu chữ khác nhau | Màu nền khối khác nhau | Kiểu tab con | Ghi chú đo |
|---|---|---|---|---|---|---|---|
| Tổng quan (chuẩn) | có | Outfit + Plex Mono | 0 (390px: 257 — bảng giá dày, có chủ đích) | 15 | 1 | viên thuốc | |
| Kỹ thuật (chuẩn) | có | Outfit + Plex Mono | 0 | 20 | 7 | viên thuốc | |
| **Thế giới** | **không** | Inter | 4 | 8 | 8 | gạch chân + biểu tượng (riêng `KetNoiTheGioiTab.tsx:140`) | |
| **Ngành** | **không** | Inter | **105** | **31** | 0 | `.q-subtabs` nhưng gạch chân (thiếu vỏ kính) | |
| **Vĩ mô** | **không** | Inter | 18 | 27 | 20 | `.q-subtabs` gạch chân + hàng chip điều hướng thứ 2 | gốc tab không có lớp |
| **Cơ bản** | **không** | Plex Mono + Inter | 7 | 22 | 13 | `.q-subtabs` + biểu tượng cảm xúc 📈 💰 | gốc `cf-surface-gradient` riêng |
| **Quyết định** | **không** | Inter | 5 | 27 | 21 | `.q-subtabs` gạch chân | trang dài 7.189px (390px: 15.492px) |

Nợ giao diện trong mã (đếm thô): `text-[10px]` Thế giới 131 · Vĩ mô 88 · Cơ bản 329 · Quyết định 354; `text-[10.5px]` 27 · 6 · 96 · 106; mã màu hex viết cứng 110 · 77 (Ngành) · 101 · 131 · 174.
ui-lint theo thư mục (top 60 tệp): CoTuc 406 · elite10/center 263 · ChatXucTac 75 · KetNoiTheGioi 66.

## 3. Phát hiện theo tab (từ ảnh 1920)

- **T1 Thế giới**: thanh tab con riêng (gạch chân xanh + biểu tượng), không cùng kiểu 4 tab kia; thẻ nền xanh than cũ; chữ Inter; nút "Xem tác động ngành" viền xanh nhấn cũ.
- **T2 Ngành**: chữ 10px dày đặc (105 nút < 11px) ở dải chú thích và cảnh báo L3; dòng cảnh báo cam kéo dài hết bề ngang; thẻ góc phần tư 4 màu viền trái; nút bật/tắt kiểu cũ (viền xanh); nhãn `EXPERIMENTAL` vàng (vàng đang dùng như nhãn, không phải cảnh báo).
- **T3 Vĩ mô**: hai tầng điều hướng (tab con 1–5 + hàng 9 chip "Nhịp vĩ mô / Bản tin / …"); thẻ chỉ số 6 ô viền xanh / vàng riêng; nhiều nền khối khác nhau (20).
- **T4 Cơ bản**: tab con có biểu tượng cảm xúc; KPI 4 ô chữ màu xanh lá / xanh dương / tím tuỳ ô; tiêu đề xanh lơ; nút "Chế độ cũ" nền vàng; **Timeline điểm mua là thư mục khoá** (`CoTuc/timeline`, `ui-exempt.json` lockedDirs).
- **T5 Quyết định**: nhiều kiểu nhãn trạng thái (THĂM DÒ viền vàng, ỔN ĐỊNH xanh, CÓ THAY ĐỔI trắng); 4 thẻ đầu tiêu đề màu đỏ / cam / trắng khác cỡ; trang rất dài trên điện thoại.

## 4. Trùng lặp / không nhất quán xuyên tab

| Mã | Nội dung | Chỗ |
|---|---|---|
| X1 | Khối "Bối cảnh thế giới hôm nay" hiện ở **Thế giới** và **Vĩ mô** (cùng `WorldTodayStrip`) | KNTG tab 1, Vĩ mô tab 1 |
| X2 | "Bản tin AI có kiểm chứng" ở **Thế giới** và **Vĩ mô** (`AiBriefPanel`) | như trên |
| X3 | 3 kiểu thanh tab con (gạch chân riêng KNTG; `.q-subtabs` gạch chân; viên thuốc kính) | — |
| X4 | 4+ kiểu nhãn trung thực (MÔ TẢ, THĂM DÒ, EXPERIMENTAL, KHÔNG ĐẠT) khác màu / viền / cỡ | Ngành, Quyết định, Cơ bản, Thế giới |
| X5 | Thẻ KPI: 4 kiểu (Vĩ mô 6 ô viền, Cơ bản 4 ô chữ màu, Quyết định 4 ô tiêu đề màu, Ngành 4 ô viền trái màu) | — |
| X6 | Vàng dùng cho nhãn / nút đang bật (Cơ bản "Chế độ cũ", Ngành EXPERIMENTAL, Quyết định THĂM DÒ) — trái quy tắc "vàng chỉ cảnh báo" | — |

## 5. Hàng rào (không được phá)

1. **Chỉ giao diện**: không đổi dữ liệu, công thức, API, quy tắc quyết định; không đổi `data-testid` / nhãn trung thực (MÔ TẢ, THĂM DÒ, KHÔNG ĐẠT… giữ nội dung).
2. Biểu đồ (SVG / canvas / RRG 4D / Evidence Brain / radar) giữ thiết kế — chỉ đổi khung quanh.
3. `CoTuc/timeline` khoá: không sửa tệp trong thư mục; chỉ có thể kế thừa vỏ kính từ cha (cần người dùng xác nhận).
4. Menu chính + thanh trên giữ nguyên tuyệt đối.
5. Màu bảng điện VN (TC / trần / sàn) và xanh lá / đỏ tăng giảm giữ nguyên.
6. Mỗi PR: vitest đạt, E2E 1920 + 390 (0 tràn ngang, 0 lỗi trang, chữ ≥ 11px ngoài biểu đồ), ui-lint không tăng.

## 6. Thử nghiệm chỉ đọc: gắn `.q-glass` lên gốc 5 tab (trình duyệt, không sửa mã)

| Tab | Phông sau | Chữ < 11px trước → sau | Tràn ngang |
|---|---|---|---|
| Thế giới | Outfit | 4 → 4 | 0 |
| Ngành | Outfit | 105 → **105** (cỡ chữ inline `fontSize`, lớp kính không nâng được) | 0 |
| Vĩ mô | Outfit | 18 → 18 | 0 |
| Cơ bản | Outfit | 7 → 0 | 0 |
| Quyết định | Outfit | 5 → 5 | 0 |

Ảnh: `thu-vo-kinh-<tab>.png`. Kết luận: **vỏ kính một mình** đã đổi phông, nền, tab con viên thuốc (4 tab đã dùng `.q-subtabs`) và không gây tràn — là bước nền an toàn. Còn lại cần sửa trong từng tab: màu viết cứng (X6), kiểu thẻ / KPI (X5), nhãn trung thực (X4), chữ inline < 11px (Ngành), khung tab con lồng 2 lớp (Cơ bản), thanh tab riêng (Thế giới).
