# Giao diện tab Vĩ mô — kế hoạch (T-039)

**17/12/2026:** người dùng duyệt khuyến nghị. Nguồn là bản đề xuất của GPT (gpt-6.3-astra, 62 hàng). Claude đã kiểm cả 138 chỗ dẫn `File:dòng`, tất cả đều có thật.

## Quyết định

**Tổng quan theo phương án A, Sự kiện và tin theo C, Mô hình và giả thuyết theo B.**

| Tab | Phương án | Nội dung |
|---|---|---|
| Tổng quan | A: Trung tâm ba tầng (mẫu `MarketCenterPanel`) | Trạng thái (kỳ, ⓘ nguồn, số cũ), bản tin mô tả, dải 6 chỉ số |
| Sự kiện và tin | C: dòng thời gian | Sắp công bố, hôm nay, tin mới; một lịch duy nhất |
| Mô hình và giả thuyết | B: bàn phân tích chỉ số | Chọn một chuỗi, xem lịch sử và nguồn kiểm chứng |

- Tác động giữ nguyên như bản đã làm (#577–#580). Đặc tả: [`../vi-mo-tac-dong/02_DAC_TA.md`](../vi-mo-tac-dong/02_DAC_TA.md).
- Hỏi đáp là tab thứ 5.

## Ràng buộc

- Vĩ mô chỉ mô tả bối cảnh, không phát tín hiệu mua bán.
- Không đổi công thức, dữ liệu hay API. Tất cả thay đổi chỉ nằm ở giao diện.
- Mỗi ý nghĩa dùng một màu:
  - `--q-up`: tăng hoặc tích cực;
  - `--q-down`: giảm hoặc tiêu cực;
  - `--q-warn`: cảnh báo; vàng không dùng để trang trí;
  - mint: đã xác nhận hoặc qua kiểm định;
  - `--q-text-2/3`: trung tính.
- Không dùng cyan, vì cyan là màu giá sàn (`--vn-floor`).
- CPI, tỷ giá, lãi suất và dầu khi tăng vẫn để chữ trung tính, kèm dấu ±. Số tăng của các chỉ số này không mặc nhiên là tốt.

## Lộ trình PR

| PR | Nội dung | Nghiệm thu |
|---|---|---|
| sửa lỗi #582 | Nút "Xem mọi tin của mã" luôn mở danh sách Radar | Test đỏ trên mã cũ |
| **PR-01** | Màu và số thiếu: Đồng thuận CTCK, Radar | Tích cực không còn xanh dương; Radar không dùng cyan; chú giải khớp chấm; `null` không hiện thành 0 |
| PR-02 | Chữ ≥ 11px, số dùng phông đơn cách, bề mặt kính, nút `ta-btn-metal` thay nút trắng; làm theo từng cụm | `lint:ui` giảm, không còn nút nền trắng đặc |
| PR-02a | Cụm Tác động + Hỏi đáp (15 tệp): 90 chỗ chữ < 11px → 11px, bỏ in hoa 2 nhãn, nút Tìm kim loại, nút Gửi kính, số bảng mã phông đơn cách | `vimoUiStandard.test.ts` quét tệp đã chuyển |
| PR-02b | Phần còn lại của tab (18 tệp: `macroHub/`, Event Radar, `eventResearch/`, lịch, công bố, ngăn phân tích sâu): 102 chỗ chữ → 11px, bỏ 11 nhãn in hoa, dải viền trái trung tính | test quét **mọi** `.tsx` của tab; E2E: 0 chữ hiển thị < 11px ở 4 tab con |
| PR-03 | ⓘ nguồn gốc cho 6 chỉ số; tách lỗi ngày, lỗi tháng, chậm công bố, số cũ | Không thêm API |
| PR-03 (đã làm) | Nút ⓘ trên mỗi thẻ Nhịp vĩ mô mở bảng: nguồn số tháng, kỳ đang hiện (cũ > 3 tháng tô cảnh báo), đơn vị · so sánh, kỳ tới (chậm thì cảnh báo), nguồn giá ngày hoặc lỗi giá ngày, ngày cập nhật, giới hạn diễn giải; Escape đóng và trả tiêu điểm. `liveError` hiện trên thẻ; `/api/macro/live` lỗi hẳn có dòng riêng, không lẫn với lỗi số tháng | `MacroPulseProv.test.tsx` (3/4 đỏ trên mã cũ); E2E 6 nút ⓘ |
| PR-04 | Còn một lịch đầy đủ ở Sự kiện và tin; Tổng quan chỉ xem trước | Không mất dữ liệu dự phòng |
| PR-04 (đã làm) | Tổng quan: thẻ "Sắp công bố" 4 mốc gần nhất + nút "Xem lịch đầy đủ trong Event Radar →"; bỏ `CatalystMacroCalendar` khỏi Tổng quan. Event Radar: `MacroCalendarFull` = lịch 60 ngày đầy đủ + mục gập "Sự kiện chính sách theo engine xúc tác" (dữ liệu dự phòng giữ nguyên, không đổi API) | `macroHubCalendar.test.tsx` + 1 test MacroHub (3/7 đỏ trên mã cũ); E2E 4 dòng xem trước / 12 dòng + engine ở Radar, không tràn |
| PR-05 | Điều hướng 4 + 1 tab; bỏ thanh neo 10 mục | URL cũ vẫn mở đúng |
| PR-05 (đã làm) | Tab con: Tổng quan · Sự kiện và tin · Mô hình và giả thuyết (mới, `macroView=model`, chứa `MacroCenterTab`: nhiệt kế, ma trận, chế độ, kịch bản, báo cáo tháng, nguồn) · Tác động ngành & cổ phiếu · Hỏi đáp xúc tác. Bỏ thanh neo 10 mục; Tổng quan có nút sang Mô hình. id tab giữ nguyên nên `macroView=radar/impact/chat` cũ mở đúng | `ChatXucTacTab.nav.test.tsx` (5/8 đỏ trên mã cũ, 3 còn lại là test giữ URL cũ); E2E 13/13 desktop + mobile |
| PR-06 | Tổng quan theo A | 1920px và 390px, không tràn ngang |
| PR-06 (đã làm) | Tầng 1: `MacroStatus` "Vĩ mô Việt Nam" + chip kỳ mới nhất / cập nhật / số cũ / nguồn chậm / giá ngày lỗi (cùng khoá SWR, không gọi thêm) + miễn trừ, rồi bản tin trong nước. Tầng 2: 6 thẻ Nhịp vĩ mô (tên không còn bị cắt "…" trên 390px). Tầng 3: AI + CTCK 8/12 cạnh mốc công bố 4/12 (điện thoại: mốc lên trước). Tin vĩ mô đóng sẵn, chỉ tải khi mở. Giữ id `mh-brief` cho tab Thế giới | `MacroOverview.test.tsx` (4/5 đỏ trên MacroHub cũ); E2E 13/13 ở 1920px + 390px |
| PR-07 | Hồi quy, đếm lại màu và chữ | `tsc`, `vitest`, `lint:ui`, E2E hai kích thước |
| PR-07 (đã làm) | Đếm lại theo cách cũ: chữ < 11px 175→0, nút trắng 4→0, in hoa 13→1 (được phép), cyan 6→0; Tổng quan 38→26 yêu cầu (vĩ mô 20→8), không tab nào tăng; ESA 700ms có test; sửa sky + 2 `.ta-label` | [`01_NGHIEM_THU.md`](01_NGHIEM_THU.md) |

## Số đếm khi bắt đầu (17/12)

Đếm trên thư mục `src/components/MainTabs/ChatXucTac/`, không tính tệp test.

- **Claude, 39 tệp:**
  - 102 mã hex;
  - 193 chữ dưới 11px, tính cả 10.5px;
  - 142 lớp `slate-*`.
- **GPT, 23 tệp:**
  - 123 màu cứng;
  - 117 lượt biến màu cũ;
  - 140 chữ dưới 11px.
