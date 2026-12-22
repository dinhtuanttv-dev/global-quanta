# 05 — T-191: bố cục mới của Phòng họp AI và gỡ Hỏi đáp Elite 10

Ngày 22/12/2026. Theo quyết định D3 (docs/than-den/04, 11/12: Thần Đèn là cửa hỏi đáp duy nhất) và kế hoạch của chủ dự án.

## Thay đổi
- **Đầu phòng** (trên Evidence Brain): thanh Obsidian một dòng, rồi thẻ **Bản tin phiên**. Cả hai nằm trong `.tw-scope` (reset toàn cục `App.css` xoá đệm / khe của mọi thứ ngoài `.tw-scope`).
- Bản tin gọn: chưa tạo thì chỉ một dòng chờ; có kết quả thì cuộn trong khung cao tối đa 40% màn hình (không đẩy Evidence Brain ra khỏi màn hình).
- **Khối gập "Công cụ phiên"** chỉ còn Tranh luận có trọng tài.
- **Gỡ** khung "Hỏi đáp Elite 10", trạng thái `qa`, `QaTapContext`, `QaExport` và mục "hỏi đáp" của cảnh báo chưa lưu. Cảnh báo chưa lưu nay hiện ở đầu phòng (trước đây bị giấu trong khối gập).
- **Giữ lại:** `CatalystChatPanel` (tab Hỏi đáp xúc tác, `LaneView` của tranh luận và bản tin), engine `/api/catalysts/chat` (bậc C), `lib/obsidian/qaTap` và bộ dựng ghi chú Hỏi đáp (mã chưa dùng trong phòng; dọn khi tab Hỏi đáp xúc tác cũng được gỡ).

## Kích thước đo được (Chromium, dữ liệu rỗng)
| Khổ | Cao khối đầu | Thanh Obsidian | Thẻ Bản tin | Tràn ngang |
|---|---|---|---|---|
| 1600 px | 138 px | 50 px | 76 px | không |
| 390 px | 195 px | 92 px | 91 px | không |

## Kiểm R36 (D3) — 0 đồng
`backend/test/assistantR36.test.js`: bậc D còn đủ công cụ `elite_decision`, `elite_evidence`, `elite_ticker`, `catalyst_overview/sector/ticker`, `macro_catalyst_calendar`; bộ chọn công cụ (A2) giữ đúng công cụ cho 5 câu gợi ý cũ (`ELITE_SUGGESTIONS`) và có lọc bớt.
**Chưa kiểm:** chất lượng câu trả lời của Thần Đèn (cần mô hình thật, chưa đo); `world_*` / `ws_*` (nguồn do Gateway cấp, không có trong fixture). Bậc D chỉ chạy cho chủ dự án khi `FEATURE_BRAIN_ASSIST` bật; người khác chỉ có bậc A/B/C. **Không chuyển (đã chấp nhận ở D3):** chế độ so sánh hai động cơ; xuất ghi chú "Hỏi đáp" sang Obsidian.
