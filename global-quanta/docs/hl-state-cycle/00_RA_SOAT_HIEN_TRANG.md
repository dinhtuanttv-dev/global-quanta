# Bản đồ trạng thái → Chu trình cổ phiếu Elite HL — rà soát hiện trạng

06/12/2026 · Tab Quyết định › 1. Bảng quyết định hôm nay › "Bản đồ trạng thái" (`CockpitLayers.tsx` `StateMap`, lõi `lib/elite10/cockpit.ts` `resolveBoardState`).
Yêu cầu chủ dự án: nâng cấp theo thiết kế Phòng họp AI / Evidence Brain (tab con 3) thành **sơ đồ chu trình** của cổ phiếu — vòng chuyển
đổi logic, khoa học, hiệu quả — và rà soát các lỗi làm bảng kém hiệu quả (VD: Chờ nền còn mã không thanh khoản như LLM, TMB).
Số liệu dưới đây đo trên Gateway thật, phiên khoá 04/12/2026.

## 1. Bảng hiện tại làm gì

7 cột, mỗi mã một trạng thái chính theo thứ tự ưu tiên D1: Danh mục · lõi > Danh mục · chạy lãi > Vừa ra > Hàng chờ > Chưa giao dịch được >
Chờ nền > Ngành phản đối; nhãn phụ khi mã ở nhiều danh sách; viền đứt = "đổi phiên này"; bấm ô → 6 chuyển trạng thái gần nhất.
Nguồn: tài liệu quyết định khoá theo phiên (`/api/elite/decision`), `hl-history`, nhật ký vị trí giá PZ (`/api/elite/hl/watch/log`).

Máy trạng thái thật ở Gateway (không đổi trong rà soát này):
- Danh mục HL (`eliteHl.js`, G2r): mua chỉ phiên cân bằng đầu tuần; giao dịch được = GTGD TB20 ≥ 5 tỷ, giá ≥ 5.000đ, σ20 ≥ 0,5%;
  ≤ 10 mã, ≤ 3 mã/ngành, ngành ≤ 30%; bán mỗi phiên khi LS-v1 < phân vị 60 / hết mô hình TA / ngành Tụt hậu (RRG −2) / mất dữ liệu 2 phiên.
- Vị trí giá PZ-v2 (`pricePosition.js`, CHỈ HIỂN THỊ, `PZ_GATE=false`): BUY_ZONE / IN_BASE / NO_SETUP / EXTENDED / COOLING / REBASING / FAILED / UNKNOWN.
  Bảng theo dõi (Chờ nền) = EXTENDED ∪ COOLING ∪ REBASING; ra khi về vùng mua, hỏng nền (sâu > 25%, dưới SMA50 2 phiên KL lớn,
  rớt tầng 1 **10 phiên**), hoặc hết hạn **60 phiên**.

## 2. Lỗi (đo 04/12/2026)

| # | Lỗi | Bằng chứng | Hậu quả |
|---|---|---|---|
| E1 | **Chờ nền không lọc thanh khoản.** `annotatePz` dựng `watch` từ mọi bản ghi PZ ở trạng thái theo dõi; tham số `tradable` có truyền vào nhưng chỉ dùng cho phễu. | LLM GTGD TB20 1,70 tỷ; TMB 3,27 tỷ; HDA 3,37 tỷ (ngưỡng 5 tỷ) | Mã không bao giờ mua được vẫn chiếm chỗ "ứng viên chờ" |
| E2 | **Mã đã rời Hợp lưu vẫn trong Chờ nền.** Chỉ loại sau 10 phiên rớt tầng 1; mã không còn trong bảng tín hiệu vẫn hiện. | CTP: không có trong bảng 271 mã, rớt tầng 1 9 phiên; ABB hạng #133, rớt tầng 1 3 phiên | Bảng chứa mã "ma" không còn là ứng viên |
| E3 | **Hết hạn quá dài (60 phiên ≈ 3 tháng).** | HDA theo dõi từ 22/09 (≈ 53 phiên), CTP từ 02/10 (≈ 45 phiên), cả hai kẹt "Hạ nhiệt" không có chuyển trạng thái nào trong nhật ký 3 tuần | Danh sách phình, mất ý nghĩa "sắp vào" |
| E4 | **Thứ tự ưu tiên sai nghĩa: Chờ nền đứng trên Ngành phản đối.** Ngành Tụt hậu (RRG −2) chặn mua tuyệt đối ở tầng 2, nhưng mã vẫn hiện là "Chờ nền". | BFC, BWE, KLB: Chờ nền + Ngành phản đối (RRG −2) | Người xem tưởng sắp mua được |
| E5 | **"Ngành phản đối" trộn cảnh báo với chặn.** Danh sách `against` gồm cả RRG −1 (Suy yếu — chỉ cảnh báo, không phải lý do bán) và −2 (Tụt hậu — chặn mua / lý do bán). | VPL (đang giữ, −1) mang nhãn "+Ngành phản đối" cạnh MSB/CTI/NVB (−2) | Nhầm mã đang giữ sắp bị bán |
| E6 | **Không có trục chu trình.** 7 cột rời, không có mũi tên chuyển, không có số lượt chuyển, không có điều kiện "để sang bước kế tiếp". | Bấm ô mới thấy 6 chuyển gần nhất dạng chữ | Không trả lời "mã này đang ở đâu trong vòng đời, cần gì để đi tiếp" |
| E7 | **Thiếu các trạng thái của vòng đời.** Không có "Ứng viên Hợp lưu ngoài hàng chờ", "Hỏng nền / Hết hạn" (chỉ có ở tab khác), "Nghỉ sau khi bán" (mã vừa bán có được mua lại ngay không). | Vừa ra chỉ hiện 1 phiên (VIC) | Vòng không khép kín |
| E8 | **Hàng chờ / Chưa giao dịch được bị cắt cứng** (12 / 5 mã) không ghi số bị cắt. | `queueIlliquid: 5` | Thiếu minh bạch |
| E9 | **Nhãn "đổi phiên này" gộp mọi loại chuyển** (vào / ra / PZ), viền đứt khó thấy. | 7/31 ô có viền đứt | Không phân biệt tin tốt / xấu |
| E10 | **Chữ 10–10,5px, màu theo cột tuỳ ý** (tím chạy lãi, vàng ngành phản đối). | `TONE` | Lệch chuẩn QUANTA UI (≥ 11px, màu theo nghĩa) |

Thống kê chuyển trạng thái PZ thật 13/11 → 04/12 (149 lượt): BUY_ZONE→IN_BASE 25, IN_BASE→NO_SETUP 20, IN_BASE→BUY_ZONE 18,
EXTENDED→BUY_ZONE 7, BUY_ZONE→EXTENDED 6, EXTENDED→COOLING 6, COOLING→FAILED 4, COOLING→BUY_ZONE 2, COOLING→REBASING 1, REBASING→FAILED 1.
Quy tắc "rớt tầng 1 10 phiên" và "hết hạn 60 phiên" chưa kích hoạt lần nào trong 3 tuần.

## 3. Ràng buộc

- Danh mục chính thức, thứ tự, ngưỡng mua / bán của G2r **không đổi** nếu chưa có kiểm định đăng ký trước (G2r = THĂM DÒ; PZ-r1 chưa chạy).
  Sửa lọc / ưu tiên HIỂN THỊ được; đổi luật vào / ra của danh mục phải qua kiểm định.
- Thiết kế đích: cột · khối · đường nối phát sáng theo loại quan hệ như `evidenceRoom/LiveEvidenceGraph.tsx` (`layoutBoxes`, `GraphViewport`).
- Chuẩn QUANTA UI (chữ ≥ 11px, màu theo nghĩa, không blur trên bảng số), giảm chuyển động, bàn phím, 390px.
- Số liệu phải lấy từ tài liệu khoá theo phiên; nhãn MÔ TẢ.
