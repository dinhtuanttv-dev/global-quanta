# Elite Command Radar — rà soát hiện trạng (06/12/2026)

Phạm vi: cột phải `InsightPanel` (mọi tab): **Elite Command Radar** → Action Center → Tin tức thông minh.
Mã nguồn: `src/components/InsightPanel/EliteCommandRadar.tsx` (645 dòng), `ActionCenter.tsx`, `NewsFeed.tsx`, `Card.tsx`;
hook `useRadarModel`, `useRadarSignals`, `useRadarHistory`, `useEliteTiming`, `useTimingBrain`, `useSmartNews`;
lib `radarModel`, `radarLayout`, `radarHistory`, `radarTimeline`, `newsSignals`, `radarSource`. Test `RightColumn.test.tsx`.
Ảnh hiện trạng (main 801119d4, nguồn ◆ Danh mục Elite HL, dữ liệu thật Gateway): `hien-trang-1920.png`, `hien-trang-390.png`.

**Ràng buộc người dùng:** vòng tròn radar và Tin tức thông minh **giữ nguyên tính năng** (được đổi cách trình bày, không bớt chức năng).
Chuẩn giao diện đích: tab Tổng quan (OG0–OG4) và tab Kỹ thuật (T-011) — `.q-glass` (`src/styles/q-glass.css`), chữ ≥ 11px, xanh nhấn #4f8ef7, vàng chỉ cho cảnh báo.

## 1. Kiểm kê tính năng (theo thứ tự hiển thị)

| # | Khối | Nội dung | Dữ liệu |
|---|------|----------|---------|
| F1 | Đầu thẻ | ô chọn nguồn ◆ Elite HL / ★ danh mục tự tạo | `radarSource`, `useWatchlists` |
| F2 | Dòng số liệu | số mã, Core, số nhóm ngành, Tin nóng 24h, nút "⏱ Chỉ mã có điểm mua (n)" | model, news, Timeline |
| F3 | **Vòng radar SVG** | góc = nhóm ngành, bán kính = điểm hội tụ 6 tiêu chí, cỡ = Smart, ký hiệu trạng thái, viền tin 3 ngày, vòng nhấp nháy tin 24h, vòng điểm mua (4 kiểu), vòng phụ cổ tức W (MÔ TẢ), hình thoi Stealth 20, vệt 5 ngày, vạch quét (chỉ chạy khi trên màn hình), tooltip khi rê chuột | tất cả |
| F4 | Chú giải | 9 dòng chữ luôn hiện (Core MÔ TẢ, góc/bán kính/cỡ, màu trạng thái, viền tin, Stealth, vòng điểm mua, ghi chú tiêu chí 6) | tĩnh |
| F5 | Dải "⏱ Điểm mua 10 phiên tới" | độ tươi nguồn, chip mã, sự kiện vào vùng mua, thông báo trình duyệt | `useEliteTiming` |
| F6 | Khối "Tín hiệu dòng tiền · Stealth 20" | bằng chứng kiểm định, chip mã ▲/▼ z, đếm HMM Gom/Xả, trạng thái mô hình thích ứng, số mã thiếu dòng tiền | `useRadarSignals` |
| F7 | Lịch sử | ▶ tua, thanh trượt ngày, trạng thái lưu ảnh chụp | `useRadarHistory` (kho Gateway) |
| F8 | Sự kiện radar | vào/ra Core, ±2 tiêu chí, Stealth bật; thông báo trình duyệt | `radarEvents` |
| F9 | Khi chọn mã | `Evidence` 6 tiêu chí, `SignalLayer`, `BuyLayer`, hoặc `SnapEvidence` khi tua | — |
| F10 | Cuối thẻ | Rủi ro tập trung, câu tóm tắt (digest), nguồn đang chờ | `useRadarModel` |
| F11 | Action Center | đầu mã + giá, Quan tâm/Loại bỏ, sparkline 60 phiên, 6–9 mức giá, máy tính khối lượng, cảnh báo giá, gợi ý khung giữ, điểm thích ứng | `ActionCenter.tsx` |
| F12 | Tin tức thông minh | `SmartNewsBody` (dùng chung Elite 10) | **giữ nguyên** |

## 2. Trùng lặp (cùng dữ liệu hiển thị nhiều lần)

| Mã | Dữ liệu | Số chỗ hiện trong cột phải | Chỗ khác trong ứng dụng |
|----|---------|---------------------------|-------------------------|
| D1 | Điểm mua Timeline | **6**: vòng quanh chấm, dòng tooltip, nút lọc, chip dải F5, danh sách sự kiện F5, `BuyLayer` | `HlBuyCalendar` (tab Quyết định), `EliteScreener`, `EvidenceRestored` |
| D2 | Stealth 20 | **5**: hình thoi trên chấm, dòng chú giải, chip F6, dòng tooltip, `SignalLayer`; + sự kiện `stealth_on` | `SignalTableView`, `EvidenceLedgerTab` |
| D3 | Mô hình thích ứng | **3**: F6, `SignalLayer`, `AdaptiveScoreBody` ở Action Center | tab Siêu Quét |
| D4 | Điểm hội tụ x/6 của mã chọn | **3**: tooltip, `Evidence`, dòng trạng thái Action Center | — |
| D5 | Thông tin mã chọn | tách 2 thẻ: phần giải trình nằm **cuối Radar** (dưới Lịch sử, Sự kiện), phần hành động ở **Action Center** — xa nhau ~900px | — |
| D6 | Thông báo trình duyệt | 3 cơ chế: `notifyEvents`, `notifyBuyEvents`, `PriceAlertBox` | — |
| D7 | Core | dòng số liệu "Core 0" + chú giải + vùng vàng SVG + digest | — |

## 3. Lỗ hổng hiện tại

| Mã | Mức | Lỗ hổng | Bằng chứng |
|----|-----|---------|-----------|
| G1 | Cao | **Chữ trong SVG radar 4,5–6,4 px khi hiển thị** (viewBox 512 đơn vị co vào ~330px ⇒ ×0,64): nhãn ngành 8,5→5,4px, mã 8,5→5,4px, mã Core 10→6,4px, nhãn vòng 7→4,5px — vi phạm chuẩn ≥ 11px, trên điện thoại gần như không đọc được | ảnh 390 |
| G2 | Cao | 31/179 nút chữ HTML < 11px (10 / 10,5px) | đo Playwright 06/12 |
| G3 | Cao | Màu cứng (AMBER cho Core — không phải cảnh báo, CYAN, VIOLET, emerald, nền rgba riêng từng khối); không dùng `.q-glass` / token ⇒ lệch chuẩn Tổng quan / Kỹ thuật | mã dòng 33, 504, 534 |
| G4 | Cao | Cột cao ~2.345px; riêng Radar ~1.000px, trong đó chú giải 9 dòng luôn hiện chiếm ~160px | đo |
| G5 | Trung bình | Tooltip chỉ khi rê chuột/focus; trên cảm ứng chạm = chọn mã, không thấy tooltip; giải trình mã chọn bị đẩy xuống dưới Lịch sử + Sự kiện | D5 |
| G6 | Trung bình | Ô chọn nguồn `max-w-[164px]` cắt chữ "Danh mục Elite HL (chí…" | ảnh |
| G7 | Trung bình | Thứ bậc thông tin ngược: khối có lợi thế đã kiểm định (Stealth 20) nằm dưới khối mô tả; Core 4/6 (MÔ TẢ) có màu nổi bật nhất | ảnh |
| G8 | Trung bình | Không có trạng thái tải/thiếu dữ liệu thống nhất: "Tin nóng 24h 0" và "Core 0" hiện như số thật khi nguồn chưa về | mã dòng 403–406 |
| G9 | Thấp | Nhãn "ĐÃ KIỂM ĐỊNH" xuống dòng tách khỏi tiêu đề ở 380px | ảnh |
| G10 | Thấp | Rủi ro tập trung + digest nằm cuối, sau phần chi tiết — đáng ra là dòng tóm tắt đầu thẻ | ảnh |
| G11 | Thấp | Ba khóa localStorage + hai luồng thông báo không có nơi bật/tắt chung | D6 |

Ghi chú: dòng "Không tải được lịch sử: Market API lỗi 404" trong ảnh là do phiên giả E2E chặn API người dùng, không phải lỗi thật.

## 4. Điều không được đổi (hàng rào)

1. Vòng radar: cùng mã hoá (góc/bán kính/cỡ/ký hiệu/viền/vòng/hình thoi/vệt/quét), cùng dữ liệu, cùng hành vi bấm/bàn phím, cùng tua lịch sử.
2. Tin tức thông minh: `SmartNewsBody` và cách chọn mã liên quan giữ nguyên.
3. Nhãn MÔ TẢ / "chưa đạt kiểm định" / ghi chú tiêu chí 6 giữ nguyên nội dung (có thể chuyển chỗ, không được xoá).
4. Không thêm tín hiệu mới chưa kiểm định; không đổi công thức điểm.
5. `data-testid` hiện có giữ nguyên để test cũ chạy.
6. Không tăng tải mạng (không thêm API); vạch quét vẫn dừng khi ngoài màn hình.
