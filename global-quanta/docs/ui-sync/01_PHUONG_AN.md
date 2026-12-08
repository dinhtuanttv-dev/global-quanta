# Đồng bộ giao diện toàn dự án — phương án + lộ trình (08/12/2026)

Đầu vào: `00_RA_SOAT.md`, Antigravity T-024 (`docs/reviews/T-024-ui-sync-agy.md`). GPT T-023 chờ hạn mức Codex (từ 11/12 05:20).

## 1. Kiểm phát hiện mới của Antigravity (Claude, trên mã main 5cf24753)

| Mã | Phát hiện | Kết luận |
|---|---|---|
| N1 | Reset toàn cục `App.css:4` / `tokens.css:37` xoá margin/padding mọi phần tử ngoài `.tw-scope` → lớp `p-*`, `m-*`, `space-y-*` không chạy (VD gốc Cơ bản `CotucTab.tsx:418` `p-5 space-y-4`; nhánh `sectors` của Thế giới) | **Đúng.** Bổ sung rủi ro: bật `.tw-scope` cho cả tab làm **sống lại** khoảng cách đang "chết" → bố cục xê dịch; phải so ảnh từng tab con |
| N2 | `@container ws` của `.ta-kpi-strip` chỉ có trong tab Kỹ thuật (`workspace.css:4`) → tab khác không co 4→2 cột trên điện thoại | **Đúng** → sửa trong PR-0 |
| N3 | `q-glass.css` chỉ nâng lớp `text-[9/9.5/10px]`; cỡ chữ inline không đổi (Ngành `timing/SectorRotationPanel.tsx` 13 chỗ `fontSize: 10`; CSS thuần world-gq / macro-center / cycle-fingerprint) | **Đúng** (khớp thử nghiệm §6: Ngành 105 → 105) |
| N4 | `elite10.css:13` ghi đè `.text-slate-500` màu cố định; `world-gq.css` ghi đè `.rounded-xl` | **Đúng** |
| N5 | Nền `--bg-surface` bán trong suốt trong kính → tiêu đề bảng dính bị xuyên chữ khi cuộn; `bg-q-accent` thành trắng | **Đúng** → biến `--q-surface-solid` trong PR-0 |

## 2. Lộ trình (đề xuất Antigravity, Claude chỉnh)

| PR | Phạm vi | Ghi chú Claude |
|---|---|---|
| **PR-0 nền tảng** | `q-glass.css`: `--q-surface-solid`, `.ta-kpi-strip` co theo chính nó, `.ta-alert`, `.q-subtabs` cuộn ngang; thành phần dùng chung `components/shared/glass/`: `GlassTabShell`, `GlassSubtabs`, `GlassCard`, `GlassKpiStrip`, `EvidenceBadge`, `GlassAlert` + test | Không đổi trang nào; kiểm Tổng quan / Kỹ thuật không hồi quy |
| **PR-1 Thế giới** | vỏ + tab con viên thuốc thay thanh riêng; thẻ kính; nhãn trung thực thống nhất | |
| **PR-2 Vĩ mô** | vỏ; 6 ô Nhịp vĩ mô đồng nhất; hàng 9 chip thành thanh neo 1 hàng cuộn ngang | X1 / X2 theo §3 |
| **PR-3 Ngành** | vỏ; chữ inline ≥ 11px; nút RRG → `.ta-pill-seg`; cảnh báo L3 → `GlassAlert`; 4 ô góc phần tư đồng nhất | biểu đồ RRG giữ nguyên |
| **PR-4 Cơ bản** | vỏ; bỏ biểu tượng cảm xúc tab con; KPI 4 số trắng; **không sửa `CoTuc/timeline/`** | §3 câu hỏi Q2 |
| **PR-5 Quyết định** | vỏ; 4 thẻ đầu đồng nhất; nhãn THĂM DÒ / ỔN ĐỊNH / CÓ THAY ĐỔI thống nhất; khối phụ gập trên điện thoại; ui-lint `--update` | |

Màu nhãn trung thực thống nhất (`EvidenceBadge`): đạt kiểm định = xanh ngọc; MÔ TẢ / THĂM DÒ / CÓ THAY ĐỔI / EXPERIMENTAL = trung tính (trắng xám); KHÔNG ĐẠT = đỏ; **vàng chỉ ở `GlassAlert`** (trễ dữ liệu, cảnh báo thật). Nội dung chữ nhãn giữ nguyên.

Kiểm mỗi PR: `tsc`, vitest thư mục tab, ui-lint không tăng, `scripts/e2e/ui-tabs-audit.mjs` + ảnh 1920 / 390 **từng tab con** (glass = có, chữ < 11px = 0 ngoài biểu đồ / bảng dày, 0 tràn ngang, 0 lỗi trang).

## 3. Cần người dùng quyết

- **Q1 GPT**: chờ T-023 (từ 11/12) rồi mới chốt, hay làm PR-0 → PR-5 ngay và GPT phản biện từng PR sau 11/12?
- **Q2 Timeline điểm mua (thư mục khoá)**: không sửa tệp; khi bọc vỏ kính tab Cơ bản, Timeline **kế thừa phông / nền** của trang (ảnh `thu-vo-kinh-phan-tich-co-ban.png`). Đồng ý, hay giữ Timeline kiểu cũ?
- **Q3 Trùng lặp X1 / X2**: Antigravity đề xuất Vĩ mô thay khối "Bối cảnh thế giới hôm nay" đầy đủ bằng **dải 1 dòng** + nút sang tab Thế giới; "Bản tin AI" đầy đủ ở Vĩ mô, bản rút gọn 3 câu ở Thế giới (hiện đã như vậy). Đồng ý gỡ khối lặp ở Vĩ mô?
