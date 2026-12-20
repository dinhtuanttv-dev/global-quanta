# Quy chuẩn kính tối bản 2 cho toàn dự án (T-088, 20/12/2026)

Nguồn: 3 ảnh dashboard kính tối người dùng gửi ngày 20/12/2026 làm mẫu chung, và bản đánh giá nguyên nhân tab Thế giới (Claude Doc "Đánh giá giao diện tab Thế giới so với mẫu kính tối").
Bản mẫu chạy thật: tab Thế giới sau cờ `?worldUi=v2` (`src/components/MainTabs/KetNoiTheGioi/world-v2.css`, `ui/worldUi.ts`).
Tài liệu này bổ sung `src/styles/q-glass.css` (chuẩn kính 05/12). Chỗ nào hai bên khác nhau thì theo tài liệu này cho các tab chuyển sang bản 2.

## 1. Nguyên tắc

1. Một nguồn token. Không viết mã màu trong `style={{ }}`; nếu buộc phải giữ màu cũ khi cờ tắt thì đọc qua biến có giá trị dự phòng, ví dụ `rgba(var(--kntg-slate, 148, 163, 184), 0.1)`.
2. Gần như đơn sắc: trắng–xám trung tính, một màu bạc hà cho trạng thái tốt / trực tiếp, xanh lá / đỏ chỉ cho tăng / giảm, hổ phách chỉ cho cảnh báo. Không xanh dương, không xanh trời / cyan (trùng màu giá sàn).
3. Mỗi thẻ một ý, mở đầu bằng kết luận hoặc con số chính.
4. Biểu đồ giữ thiết kế; chỉ được thêm ánh sáng nhẹ cho đường (drop-shadow trắng mờ) và đổi khung quanh biểu đồ.

## 2. Chữ (thang quốc tế cho dashboard)

Dựa trên Material 3 và IBM Carbon, tương phản WCAG 2.2 AA (≥ 4,5:1 cho chữ thường).

| Vai trò | Cỡ / dòng | Nét | Ghi chú |
|---|---|---|---|
| Nhãn, chú thích | 12 / 16 | 500 | giãn 0,02em, màu `--q-text-3` |
| Thân | 13 / 20 | 400 | đoạn văn dài 14 / 22 |
| Tiêu đề thẻ | 16 / 24 | 500 | màu `--q-text` |
| Tiêu đề trang | 28 / 34 (22 / 28 trên điện thoại) | 300 | kèm ngày ở `--q-text-3` |
| Số chỉ số | 24 / 28 | 300 | `tabular-nums` |
| Số chính | 32–40 / 36–44 | 300 | `tabular-nums` |

- Chỉ dùng nét 300 / 400 / 500 / 600. Phông Outfit chỉ nạp 300–600 (`index.html`), nét 700–900 sẽ bị trình duyệt làm đậm giả.
- Nhãn viết thường (sentence case), không in hoa: Material 3 bỏ kiểu "overline", Carbon dùng chữ thường, và chữ hoa có dấu tiếng Việt chồng dấu nên khó đọc ở 11–12px.
- Không chữ dưới 12px ngoài trục biểu đồ SVG.

## 3. Bề mặt và khung

| Lớp | Nền | Viền | Bo | Đệm |
|---|---|---|---|---|
| Thẻ cấp 1 | chuyển sắc than `rgba(31,39,46,.66)` → `rgba(10,14,18,.88)`, mờ nền 18px | viền ánh sáng định hướng | 22 (18 trên điện thoại) | 20–22 (16) |
| Thẻ mở đầu | như thẻ 1 + vệt sáng loang góc trên trái, ánh bạc hà góc dưới phải | viền sáng hơn | 22 | 22–24 |
| Ô lồng / dải chỉ số | `rgba(9,13,17,.4–.56)`, không mờ nền | `rgba(255,255,255,.07)` + ánh mép trên | 14–16 | 14–16 |

**Viền ánh sáng định hướng:** viền 1px vẽ bằng `::before` có `mask-composite: exclude`, chuyển sắc 155° từ trắng 0,30 ở góc trên trái, tắt dần về 0,045, rồi chạm bạc hà 0,16 ở góc dưới phải. Thẻ trông như được chiếu sáng từ một phía, không cần viền dày.

**Viền bắt sáng:** `::after` cùng mặt nạ, vệt sáng tròn 220px theo `--mx / --my` do một bộ nghe `pointermove` trên gốc tab ghi (không render lại React). Chỉ chuột; tắt khi `hover: none` hoặc `prefers-reduced-motion`.

Mờ nền chỉ ở thẻ cấp 1 và tắt dưới 760px (hàng rào 4 của `q-glass.css`).

## 4. Khoảng cách

Thang 4 / 8 / 12 / 16 / 20 / 24 / 32. Khe giữa các thẻ 20px (16 trên điện thoại). Dải chỉ số ngăn bằng vạch mảnh, không bằng khoảng trống.

## 5. Thành phần dùng lại

Đã có trong `src/components/shared/glass/`: `GlassTabShell`, `GlassSubtabs`, `GlassCard`, `GlassKpiStrip`, `GlassAlert`, `EvidenceBadge`.
Bản mẫu của tab Thế giới thêm các lớp sau, nên đưa vào `shared/glass` khi tab thứ hai chuyển sang bản 2:

| Lớp | Dùng cho |
|---|---|
| `.kntg-card` | viền ánh sáng + viền bắt sáng cho thẻ cấp 1 |
| `.kntg-hero`, `.kntg-hero-num` | thẻ mở đầu và số chính |
| `.kntg-kpis`, `.kntg-stat`, `.kntg-num` | dải chỉ số |
| `.kntg-tile` | ô lồng bấm được |
| `.kntg-spark`, `.kntg-line` | ánh sáng cho đường biểu đồ |
| `.kntg-head`, `.kntg-eyebrow`, `.kntg-title`, `.kntg-lede` | tiêu đề trang |

## 6. Cách chuyển một tab

1. Thêm cờ giao diện phía trình duyệt (như `?worldUi=v2`), mặc định tắt.
2. Đổi màu viết cứng sang biến có giá trị dự phòng bằng màu cũ, để cờ tắt thì y như main.
3. Viết CSS bản 2 chỉ trong lớp gốc của tab bản 2; thêm tệp vào `src/styles/ui-exempt.json` nếu cần gradient.
4. Thêm test hàng rào như `KetNoiTheGioi/worldUiV2.test.tsx`: cờ, giá trị dự phòng, không màu navy / slate viết cứng, CSS chỉ áp trong lớp bản 2, không nét 700–900, không in hoa.
5. Chụp 1920 / 390 trước–sau (`scripts/e2e/world-ui-v2-shots.mjs` làm mẫu), rồi mới bật mặc định.
6. Khi bật mặc định: xoá nhánh bản 1 và các lớp vá cũ (ví dụ phần lớn `world-gq.css`), rồi gỡ cờ.

Thứ tự đề xuất sau tab Thế giới: Ngành, Quyết định, bước 2 tab Cơ bản (#672), rồi soát lại Tổng quan và Kỹ thuật.
