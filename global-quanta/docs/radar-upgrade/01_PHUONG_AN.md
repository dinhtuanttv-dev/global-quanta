# Elite Command Radar — phương án nâng cấp (06/12/2026)

Đầu vào: `00_RA_SOAT.md` (F1–F12, D1–D7, G1–G11, hàng rào §4).
GPT (T-021) hết hạn mức tới 11/12 → người dùng chọn 06/12: "Không chờ GPT: lấy 2 phương án của Antigravity, Claude tự đưa ra 2 phương án thay phần GPT, rồi chọn một".
GPT chạy T-021 sau 11/12 để phản biện bản đã triển khai.

## Phương án C1 — "Bảng chỉ huy một ống kính" (Claude)

Ý tưởng: radar là trung tâm; mọi lớp phụ (điểm mua, dòng tiền, sự kiện, lịch sử) gom vào **một ống kính** chuyển bằng nút viên thuốc; thông tin mã đang chọn nằm **ngay dưới radar**.

```
┌ Elite Command Radar ·AI·            [◆ Elite HL ▾] ┐
│ 10 mã │ Core 0 │ 6 ngành │ Tin 24h 0 │ ⏱ 4         │  ← dải KPI 1 hàng (ta-kpi), "—" khi đang tải
│ Rủi ro tập trung: Thấp · 10 mã trải 6 ngành        │  ← G10: lên đầu
│            ( vòng radar SVG — nhãn HTML ≥11px )      │  ← G1
│ [ⓘ Chú giải]  [⏱ chỉ mã có điểm mua]  [▶ tua ───○] │  ← chú giải thành popover (G4)
│ (Điểm mua) (Dòng tiền ◆) (Sự kiện) ← q-seg          │  ← D1/D2/D6: một khối hiện tại một lúc
│  … nội dung ống kính đang chọn …                     │
│ ── Mã đang chọn: VCP 4/6 · 46.200 +1,2% ──────────── │  ← D4/D5: Evidence + Signal + Buy gộp 1 thẻ
└──────────────────────────────────────────────────────┘
Action Center (bỏ đầu mã trùng + AdaptiveScore trùng → chỉ công cụ hành động)
Tin tức thông minh (giữ nguyên)
```

- G1: nhãn mã/ngành/vòng vẽ bằng lớp HTML phủ (vị trí % theo toạ độ SVG), cỡ chữ cố định 11px, không co theo viewBox; SVG chỉ còn hình.
- G2/G3: bỏ toàn bộ text-[10px]/[10.5px] → 11/12px; màu qua token (`--q-accent` cho Core, vàng chỉ cảnh báo), khối dùng `.q-glass` + thẻ kính.
- G5: chạm/rê đều mở thẻ mã ngay dưới radar (không phụ thuộc tooltip).
- G6: ô chọn nguồn rộng đủ ("◆ Elite HL · 10"). G8: số liệu "—" khi nguồn chưa về. G9: nhãn kiểm định là chip trong tiêu đề ống kính.
- Rủi ro: thấp — không đổi dữ liệu, chỉ sắp lại. 2 PR (R1 khung + chữ + ống kính; R2 thẻ mã gộp + Action Center gọn).

## Phương án C2 — "Radar hai tầng + dòng thời gian" (Claude)

Ý tưởng: tách thành **Radar** (không gian: ai mạnh, ở đâu) và **Dòng thời gian 10 phiên** (khi nào: điểm mua, sự kiện radar, Stealth bật, tin quan trọng trên cùng một trục ngày) — gộp D1/D2/D6 theo thời gian thay vì theo nguồn.

```
│ KPI 1 hàng                                          │
│            ( vòng radar )                            │
│ ── 10 PHIÊN ───────────────────────────────────────  │
│ 04/12  ◆VCP▼  ◎AAS vào Core                          │
│ 08/12  ⏱FRT CT vào vùng                              │
│ 11/12  ⏱VPI KQ (gần đạt)                             │
│ Thẻ mã chọn                                          │
```

- Mạnh: một chỗ duy nhất trả lời "sắp có gì", sự kiện quá khứ và tương lai cùng trục.
- Yếu: Stealth/HMM tổng hợp (đếm Gom/Xả, bằng chứng kiểm định) không phải sự kiện theo ngày → vẫn cần khối riêng; trục thời gian 10 phiên ở 380px chật; trộn tín hiệu đã kiểm định và MÔ TẢ trên cùng trục dễ gây hiểu nhầm mức tin cậy. 3 PR.

## Phương án Antigravity (T-022, `docs/reviews/T-022-radar-agy.md`)

- **A1 "Signal-First Compact Glass"**: tóm tắt rủi ro + lợi thế đã kiểm định lên đầu, radar 336×336 với lớp nhãn HTML 11px, vùng chạm 44px, chú giải thành popover, Lịch sử + Sự kiện gập 1 dòng, khối mã chọn dính dưới radar. 3 PR.
- **A2 "Interactive Spatial Command Dock"**: 3 tab con (Bản đồ / Dòng tiền & Mua / Lịch sử), Inspector dưới radar, **zoom lát ngành** bằng viewBox. 4 PR; giấu khối sau tab → gãy test, tua lịch sử phải đồng bộ tab, tooltip lệch khi zoom.

Kiểm trên mã (Claude): chấp nhận D1–D7, G1–G11 và 5 lỗi mới — N1 lọc "chỉ mã có điểm mua" khi 0 mã làm radar trống không lối thoát (dòng 281); N2 ngày dự phòng UTC (dòng 277); N3 vùng chạm 5–11px; N4 `q-glass` ghi đè `--q-accent` thành trắng (`q-glass.css:32`) → cột phải phải ghim #4f8ef7; N5 CSS `.radar-canvas-wrap` chết.
**Bác bỏ một phần:** "lệch nguồn tiêu chí 6 (Timeline gốc W1–W5) và vòng điểm mua (TO-v1)" là **cố ý** theo quyết định Q2 20/11 (Bộ não thời điểm CT3, vòng phụ đứt nét W tồn tại vì lý do này) → không đổi công thức điểm (hàng rào §4.4), chỉ ghi rõ nguồn trong chú giải.

## Quyết định (Claude, 06/12)

**Chọn A1 ghép C1** — "Bảng chỉ huy kính, tín hiệu trước":

1. Đầu thẻ: ô nguồn full-width (G6) → dải KPI 4 ô có "—" khi đang tải/thiếu nguồn (G8) → dòng Rủi ro tập trung + tóm tắt (G10).
2. Dải ghim 1 hàng: chip Stealth 20 (đã kiểm định) + số mã có điểm mua + nút lọc (G7; chi tiết vẫn ở khối riêng).
3. Vòng radar: **giữ mọi lớp mã hoá**; khung vuông, nhãn (mã, ngành, CORE, x/6) là lớp HTML 11px phủ lên (G1); vùng chạm vô hình (N3); Core đổi xanh nhấn #4f8ef7, vàng chỉ cho ⚠ (G3); lọc rỗng có nút "Hiện lại tất cả" (N1).
4. Dưới radar: "ⓘ Chú giải" (nội dung giữ nguyên, kể cả MÔ TẢ + ghi chú tiêu chí 6) dạng mở/gập (G4); **khối mã đang chọn** (Evidence + Dòng tiền + Điểm mua) ngay dưới radar (D5, G5).
5. Khối Điểm mua 10 phiên và Tín hiệu dòng tiền giữ nguyên nội dung, gọn chữ, thẻ kính (D1, D2 chỉ còn 1 khối chi tiết mỗi loại).
6. Lịch sử + Sự kiện gộp một khối, thanh tua luôn trong DOM.
7. Toàn cột: `.q-glass` ghim xanh nhấn, chữ ≥ 11px (G2), badge không bẻ dòng (G9), `vnToday()` (N2), dọn CSS chết (N5).
8. Action Center: bỏ x/6 trùng ở dòng trạng thái (D4), chữ ≥ 11px, trạng thái tải OHLCV. Tin tức thông minh: chỉ đổi nền thẻ chung, không đổi thân.

Không làm (để sau, tránh phình phạm vi): zoom lát ngành (A2), chuông thông báo chung (D6/G11 mức thấp), tách re-render giá realtime.
Kế hoạch: **R1** (một PR, giao diện + vá lỗi, không đổi API/điểm) → E2E 1920/390 → GPT T-021 phản biện sau 11/12.
