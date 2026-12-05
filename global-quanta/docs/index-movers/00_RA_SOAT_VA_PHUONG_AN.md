# Trụ chỉ số (Index Movers) — rà soát và phương án IM1–IM4

05/12/2026 · Tab Tổng quan › Thị trường › Trạng thái thị trường › Trụ chỉ số · người dùng duyệt "làm tất cả" (IM1–IM4).

## 1. Hiện trạng (trước IM)

Số đúng (Σ đóng góp +10,05 điểm, VN-Index thật +9,81; công thức c_i kiểm chứng R² 0,9995), nhưng cách trình bày gây khó hiểu:

| # | Lỗi | Hậu quả |
|---|---|---|
| L1 | Thác nước chỉ vẽ 7 kéo + 7 đè, phần còn lại dồn vào một cột "Còn lại" (+5,84 = 58% biến động ngày 04/12) | Không trả lời được "ai kéo chỉ số" |
| L2 | Cột "Còn lại" và "Tổng" chiếm thang đo | Mã đè (−0,08…−0,30) gần như không thấy |
| L3 | Trục là điểm đóng góp bắt đầu từ 0, không phải mức VN-Index | Khác chuẩn bridge quốc tế (từ đóng cửa trước → đóng cửa) |
| L4 | Thác nước + hai cột thanh "Kéo / Đè" cùng một số liệu | Trùng lặp |
| L5 | Cột Tổng và tên mã tô vàng | Vàng là màu tham chiếu trên bảng điện |
| L6 | "lệch 0,015 điểm %" | Trộn đơn vị |
| L7 | Không nói công thức; "Trong phiên" không ghi là ước tính | Tưởng là số chính thức |
| L8 | Vùng cuộn 420px lồng trong trang | Cầu nối + bảng phải cuộn lồng nhau |

## 2. Chuẩn tham chiếu

Bloomberg / Reuters / Investing.com "Index Movers": (a) bridge theo ngành tính bằng mức chỉ số, (b) bảng leaders / laggards
(mã · ngành · % giá · tỷ trọng · điểm · % biến động chỉ số), (c) đo mức tập trung, (d) ghi rõ ước tính trong phiên.

## 3. Phương án đã làm

| Bước | Nội dung | Nơi |
|---|---|---|
| IM1 | Cầu nối ngang theo ngành ICB: Đóng cửa phiên trước → ≤10 ngành (+ "Ngành khác (k)") → "Chênh lệch tính toán" (thật − tính được) → Đóng cửa / VN-Index hiện tại. Trục = mức VN-Index. Không còn "Còn lại". Bấm ngành → bảng trụ lọc theo ngành, có nút "Lọc bảng giao dịch theo ngành →". | `indexMovers.ts` `buildBridge`; Gateway trả `levels {prev, close}` |
| IM2 | Bảng trụ hai nhóm Kéo / Đè (5 hoặc 10 mã mỗi chiều — mã đè không bị mã kéo đẩy khỏi bảng): # · Mã (nhãn VN30) · Ngành · Giá · % giá · Tỷ trọng · Điểm (thanh hai chiều quanh 0) · % biến động. Dòng đối chiếu: hiển thị + còn lại = tổng tính được; VN-Index thật · chênh (điểm). Bỏ hai cột thanh cũ + chip ngành. | `moverGroups`, `reconcile` |
| IM3 | Dòng tập trung: Kéo / Đè; 5 mã lớn nhất chiếm X% tổng \|tác động\|; VN30 / ngoài VN30 (thành phần hiện tại SSI, không phải lịch sử); số mã tăng / giảm / đứng. Nút ⓘ công thức + nguồn số cổ phiếu + độ phủ. Đối chiếu chỉ dùng đơn vị điểm. "Trong phiên": dòng "Ước tính từ giá khớp lúc hh:mm — không phải số chính thức". | `concentration`; Gateway trả `breadth`, `vn30` |
| IM4 | Đường đóng góp cộng dồn trong phiên: tổng ước tính, VN-Index (đứt nét), 5 trụ lớn nhất của ảnh chụp mới nhất. Gateway lưu mỗi lượt làm mới (~5 phút, tối đa 120 điểm, KV `matrix:impactPath`, sang ngày mới bắt đầu lại). | `pathSeries`; `matrixService.pushPath` |
| — | Màu: xanh kéo, đỏ đè, xám chênh lệch, đánh dấu đầu / cuối trắng (bỏ vàng). Bỏ giới hạn 420px cho tab Trụ chỉ số từ màn ≥ sm. | |

Không đổi công thức, không thêm mô hình, không thêm nhãn dự báo. Số liệu vẫn là phép đo (cấp B).

## 4. Kiểm tra

- Gateway: `indexImpact.test.js` thêm `levels`, `breadth`, `path` (2 lượt làm mới → 2 điểm, lưu KV), `vn30` null khi dịch vụ không có `getIndexComponents`.
- Frontend: `IndexImpactTable.test.tsx` (bridge nối liền và kết thúc ở VN-Index thật, gộp "Ngành khác", hai nhóm kéo / đè, % biến động không chia khi |ΔVNI| < 0,5, đối chiếu, tập trung, đường trong phiên ≥ 2 ảnh chụp, lọc ngành).
- E2E `scripts/e2e/index-movers.e2e.mjs` (1920 + 390). Trước `railway up`: `E2E_INJECT_LEVELS=1` bổ sung `levels.prev = 1000` chỉ để vẽ cầu nối.

## 5. Triển khai

Cần cả Vercel (giao diện) và `railway up` (Gateway: `levels`, `breadth`, `vn30`, `path`). Khi Gateway chưa cập nhật: cầu nối và dòng VN30 tự ẩn, bảng trụ + đối chiếu vẫn chạy.
GPT T-018 rà soát chéo sau khi có hạn mức → `docs/reviews/T-018-…-gpt.md`.
