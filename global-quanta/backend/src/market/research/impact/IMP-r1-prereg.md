# IMP-r1 — Chọn mã trong ngành bằng xúc tác trực tiếp (đăng ký trước 17/12/2026, CHƯA CHẠY)

> Khoá khi PR chứa tệp này được merge. Mã băm SHA-256 của tệp (xuống dòng LF) được giữ trong `backend/test/impPrereg.test.js`; sửa một ký tự là test đỏ. Nguồn bản nháp: `docs/vi-mo-tac-dong/03_PREREG_NHAP_IMP-r1.md`. Ba câu hỏi ở §7 của bản nháp được chốt theo đề xuất (xem §7 dưới). Chưa xem lợi suất nào của các tín hiệu này.

**Không thuộc** họ Holm 8 thành viên (`IMPACT-FAMILY.md`). Kiểm định riêng, α = 0,05 một phía. Dùng chung nguồn tín hiệu với X6-F nên **không** là bằng chứng độc lập với X6-F.

## 1. Giả thuyết
Thẻ xúc tác **trực tiếp** (`propagationDistance = "direct"`), chiều `benefit`/`harm`, gắn đúng một mã, có chiều đúng **sau khi trừ ngành ICB của chính mã đó**: mã "hưởng lợi" vượt ngành, mã "bất lợi" kém ngành.

## 2. Dữ liệu
- Nguồn: snapshot xúc tác của Gateway (cùng engine với X6-F), ghi tiến bằng sổ riêng `imp-r1` (§6).
- Phạm vi: chỉ bản ghi có `firstSeenAt` ≥ ngày sổ `imp-r1` ghi bản ghi đầu tiên. Không dùng tín hiệu cũ mà X6-F đang bịt mắt.
- Lọc:
  1. thẻ trực tiếp, `direction ∈ {benefit, harm}`;
  2. cụm `sourceId` chỉ gắn **một** mã trong snapshot đầu tiên thấy nó;
  3. loại tin không phải cổ phiếu: tiêu đề tin (`sourceTitle`, không phân biệt hoa thường) khớp biểu thức cố định `trái phiếu|TPDN|chứng quyền|chứng chỉ quỹ|\bbond\b|\bCW\b`.
- Khử trùng: mỗi cặp (`sourceId`, mã) chỉ lấy lần thấy đầu tiên.
- Ngành: lấy `l3` của taxonomy nếu thuộc 22 ngành chiến lược, nếu không lấy `l2` (quy tắc `ws_stock`). Lưu ngành và danh sách mã cùng ngành **tại ngày tín hiệu** vào bản ghi sổ.
- Lợi suất ngành: trung bình gia quyền vốn hoá (vốn hoá tại ngày tín hiệu) các mã cùng ngành trong vũ trụ tại ngày đó, **trừ chính mã**. Giá điều chỉnh, cùng nguồn chuỗi Gateway. Ngành còn < 3 mã sau khi trừ: loại bản ghi, ghi lý do.

## 3. Nhãn
- Ngày tín hiệu t0 = phiên chứa `firstSeenAt` theo giờ VN; nếu `firstSeenAt` sau 14:45 hoặc ngoài ngày giao dịch thì t0 = phiên kế tiếp.
- AR(i, h) = R(i; t0+1 → t0+1+h) − R(ngành(i) trừ i; cùng khoảng), tính từ đóng cửa phiên t0+1.
- SAR(h) = d × AR(i, h), d = +1 (hưởng lợi) / −1 (bất lợi).
- **Kỳ hạn chính h = 20 phiên.** h = 5 chỉ là phân tích phụ, báo cáo kèm, **không** tham gia cổng.
- Thiếu giá trong khoảng: loại bản ghi, ghi lý do; không điền.

## 4. Cổng ĐẠT (phải đạt tất cả)
1. ≥ 150 cụm `sourceId` đủ 20 phiên sau lọc.
2. Trung bình SAR(20) theo cụm (trung bình trong cụm trước, rồi trung bình các cụm) > 0,45%.
3. Cận dưới KTC 95% bootstrap theo cụm (10.000 lần, hạt giống 20261217) > 0.
4. Hai nửa thời gian (chia theo t0, nửa đầu / nửa sau số cụm) cùng có trung bình SAR(20) > 0.
5. Kiểm định giả: tráo mã trong **cùng ngành, cùng t0** (giữ chiều d), 1.000 lần, hạt giống 20261217; p một phía ≤ 0,05.

Nhãn: trước khi đủ mẫu "ĐANG TÍCH LUỸ n/150". Sau lần chấm: ĐẠT (1–5), THĂM DÒ (đạt 1–3, trượt 4 hoặc 5), KHÔNG ĐẠT (còn lại).

## 5. Hệ quả
- ĐẠT chỉ cho phép hiện nhãn "chọn mã trong ngành: ĐẠT" ở tab Tác động. Vào Elite vẫn phải qua INC-r1 và chủ dự án quyết định riêng.
- KHÔNG ĐẠT: lớp xúc tác ở tab Tác động giữ nhãn THỬ NGHIỆM / mô tả.
- Không chỉnh tham số sau khi xem kết quả. Muốn thay đổi phải đăng ký IMP-r2 mới.

## 6. Sổ và lần chấm
- Sổ `imp-r1` (thiết kế, chưa làm): job Gateway chạy sau mỗi lượt quét xúc tác, chỉ **thêm** bản ghi mới `{sourceId, ticker, direction, firstSeenAt, sourceTitle, icb, peers[], capAt}`; không ghi lợi suất. Lưu trên Railway volume cùng chỗ sổ X6-F, không Neon.
- Chấm **một lần** khi đủ 150 cụm đủ 20 phiên. Script từ chối chạy lại khi đã có báo cáo `IMP-r1-report.json`. Chạy cần câu cho phép riêng của chủ dự án.
- Mốc dự kiến (**ước tính**): snapshot 17/12/2026 có 93 cụm trực tiếp, 83 cụm một mã, 3 thẻ giống tin trái phiếu. Chưa đo được số cụm **mới** mỗi ngày từ một snapshot; sổ sẽ đo sau 2 tuần ghi. Nếu khoảng 5–10 cụm mới/ngày thì đủ 150 cụm sau ~3–6 tuần, cộng 20 phiên chờ nhãn.

## 7. Câu hỏi bản nháp — đã chốt
1. Kỳ hạn: 20 phiên chính; 5 phiên phụ, không vào cổng.
2. Ngưỡng mẫu: giữ 150 cụm (bằng X6-F), không hạ.
3. Tin không phải cổ phiếu: loại ngay ở bước lọc bằng biểu thức cố định ở §2.
