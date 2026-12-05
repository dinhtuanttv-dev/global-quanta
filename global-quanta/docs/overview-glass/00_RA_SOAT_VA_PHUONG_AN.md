# Tab Tổng quan — rà soát giao diện + bảng giá, phương án nâng cấp kính tối (05/12/2026)

Người dùng giao 05/12: nâng cấp toàn diện giao diện tab Tổng quan theo chuẩn kính mới của tab Kỹ thuật, phối màu theo 3 ảnh tham chiếu,
rà soát bảng giá theo chuẩn bảng tài chính, đề xuất phương án tốt nhất; kết hợp GPT (T-017, chạy sau T-015/T-016 do hạn mức).
Tài liệu này là bản rà soát của Claude trên main 3a44b9f6 + ảnh chụp bản chính thức 1920/390 (05/12, ngoài phiên, dữ liệu 04/12).
Chỉ đọc — chưa sửa mã.

## 1. Hiện trạng

| Khu vực | Tệp | Hiện trạng |
|---|---|---|
| Khung tab, 2 tab con | `OverviewTab.tsx`, `ScannerTables.css` (`.ov-*`) | Nền xanh navy `#0e131f`, màu nhấn xanh dương `#4f8ef7` (U1 27/11), gạch chân tab |
| Bảng giao dịch: Siêu Quét AI / Bảng giá | `SieuQuetAiTab.tsx`, `ScannerTable.tsx`, `PricingBoard.tsx` | Một thẻ phẳng, bảng mono dày |
| Thanh danh mục | `WatchlistBar.tsx` | Mỗi chip mã có 📌 + ✎ + ✕ |
| Thị trường | `MarketView.tsx`, `MarketCenterPanel.tsx`, `VnIndexBand.tsx`, `VnIndexAiPanel.tsx`… | Nhiều thẻ, nhiều màu, chữ mono đỏ "Downtrend / Rủi ro cao" |
| Tab Kỹ thuật (chuẩn mới) | `src/styles/ta-glass.css` (`.ta-glass`) | Than `#070b0e` + vệt sáng, thẻ kính, Outfit, nhãn IN HOA, nhấn trắng, xanh ngọc `#8ce0cd` chỉ cho trực tiếp/tốt, viên thuốc; 5 hàng rào |

3 ảnh tham chiếu gửi 05/12 cùng bộ với T-011 (đã bóc màu vào `ta-glass.css`) → **không cần phối màu mới**, chỉ dùng lại token kính.

## 2. Lỗi bảng giá so với chuẩn bảng điện VN (SSI iBoard / VPS / VNDirect)

| # | Mức | Vị trí | Lỗi | Đề xuất |
|---|---|---|---|---|
| B1 | Cao | `PricingBoard.tsx` thead + `BoardRow` | Thứ tự **Trần · Sàn · TC**; chuẩn là **TC · Trần · Sàn** | Đổi thứ tự |
| B2 | Cao | `side()` trong `BoardRow` | KL bên mua/bán màu xám; chuẩn: KL cùng màu với giá của bước đó. Thêm nền gradient độ sâu + ô nền xanh/đỏ (`tint-*`) → khối màu loang lổ (ảnh 1920: ô 6,082,100, 94,600…) | KL theo màu giá; bỏ gradient sâu mặc định (giữ làm tuỳ chọn "Độ sâu" tắt sẵn); bỏ tint ô |
| B3 | Cao | thead | Thiếu cột chuẩn dù API đã có: **Mở cửa** (`open`), **Tổng GT** (`totalValue`), **NN mua / NN bán** (`foreignBuyVolume/SellVolume`) | Thêm nhóm "Giá" (Mở · Cao · Thấp) và "ĐTNN" (Mua · Bán); Tổng GT cạnh Tổng KL |
| B4 | Cao (dữ liệu) | Gateway `/api/market/quotes` | `avgPrice` = `high` ở mẫu kiểm (FPT 47.350 = cao; VPL 95.500 = cao) → nghi sai | KHÔNG hiện cột TB đến khi kiểm nguồn |
| B5 | Trung bình | thead | Không ghi đơn vị (giá ×1000 đ, KL cổ phiếu) | Ghi ở góc bảng: "Giá: nghìn đ · KL: cổ phiếu" |
| B6 | Trung bình | `BoardRow` cột +/- | +/- để trống khi thay đổi = 0 nhưng % hiện 0.00% (VPL, VIC) | Hiện 0.00 màu vàng TC |
| B7 | Thấp | `board-hl` `.hl-track` | Chấm vị trí trong biên cao–thấp nhỏ, trông như bụi dưới số | Bỏ khỏi bảng (đã có ở dòng mở) |
| B8 | Thấp | cột Smart | Không thuộc bảng điện chuẩn | Giữ cuối bảng, tách nhóm "Siêu Quét" rõ ràng, có thể ẩn |
| B9 | Trung bình | `WatchlistBar.tsx` | 3 biểu tượng trên mỗi chip → rối (ảnh người dùng gửi) | Chip chỉ mã; ghim/sửa/xoá vào menu "⋯" hoặc khi rê chuột |
| B10 | Thấp | định dạng số | Bảng giá dùng kiểu en-US (95.30, 4,000) — đúng thói quen bảng điện VN — trong khi app dùng vi-VN (1.659,55) | Giữ kiểu bảng điện trong bảng giá, ghi rõ trong "Nguồn và cách đọc" |
| B11 | Thấp | không có dữ liệu | Không có "KL khớp" lệnh cuối | Không thêm số giả; ghi chú thiếu |

Giữ nguyên (đã đúng chuẩn): màu tím trần / xanh lơ sàn / vàng TC / xanh lá tăng / đỏ giảm; mã màu theo giá khớp; 3 bước giá mua G3→G1, bán G1→G3;
nháy nền khi đổi giá; tiêu đề + cột mã dính khi cuộn; ATO/ATC; điện thoại 4 cột + bậc giá xếp dọc khi bấm.

## 3. Phương án

| | A — Đổi token | B — A + bảng giá chuẩn | C — B + Thị trường dạng thẻ (khuyến nghị) |
|---|---|---|---|
| Làm gì | Đưa token kính thành chủ đề dùng chung (`.q-glass`), áp vào gốc tab Tổng quan; `--ov-*` trỏ về token kính | A + sửa B1–B11, thanh danh mục mới | B + VN-Index / Trung tâm thị trường / Trạng thái thành thẻ kính kiểu ảnh: số lớn mảnh, nhãn IN HOA, đồng hồ bán nguyệt cho Độ rộng, thẻ "Tóm tắt" |
| PR | 1 | 3 | 5 |
| Rủi ro | Thấp | Trung bình (E2E bảng giá đổi cột) | Trung bình — nhiều tệp Thị trường |
| Hiệu năng | Không đổi | Không đổi (không blur trên dòng) | Blur chỉ ở thẻ cấp 1, tắt < 760px |

Thứ tự đề xuất cho C:
1. **OG0** chủ đề kính dùng chung: tách token từ `ta-glass.css` thành `.q-glass`, tab Kỹ thuật dùng lại (không đổi hình), tab Tổng quan bật.
2. **OG1** bảng giá chuẩn (B1–B8, B10–B11) + E2E so cột / màu.
3. **OG2** thanh danh mục (B9) + thanh lệnh viên thuốc.
4. **OG3** Siêu Quét AI: bảng giữ mono, nhãn trạng thái bớt màu (đơn sắc + một chấm màu).
5. **OG4** Thị trường: VN-Index + Trung tâm thị trường + Trạng thái thành thẻ kính; số liệu giữ nguyên, không thêm số mới.

Hàng rào (lấy từ `ta-glass.css`): giữ quy ước màu bảng điện VN; số mono đều cột; chữ ≥ 11px; blur chỉ ở thẻ cấp 1; tương phản ≥ 4,5:1;
nhãn MÔ TẢ / thử nghiệm giữ nguyên; testid cũ giữ nguyên; menu chính và thanh trên cùng không đổi.

## 4. Việc chờ

- GPT T-017 (cùng đề) chạy sau T-015/T-016 → Claude đối chiếu, ghi `docs/reviews/T-017-…-gpt.md`, cập nhật bảng trên.
- B4 (`avgPrice`) cần kiểm nguồn Gateway riêng, không chặn OG0–OG4.
- Người dùng chọn A / B / C.
