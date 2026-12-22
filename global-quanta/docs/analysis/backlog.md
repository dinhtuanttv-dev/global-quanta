# Backlog nâng cấp (gq-analyst)

Cập nhật: 2026-12-22
Người ghi: Claude (bản đầu, từ docs/analysis/2026-12-22-bang-quyet-dinh-hom-nay.md); gq-analyst tiếp quản từ lần cập nhật sau
Ưu tiên (22/12, sau quyết định của chủ dự án): danh mục chuẩn B-10 trước; rồi rẻ và đo được (B-01), rồi lớp chỉ hiển thị từ dữ liệu đã có (B-08 nhãn ★, B-02 cung mới), rồi một đăng ký trước chung (B-07 độ rộng, B-03 phiếu); các mục thiếu nguồn dữ liệu xếp cuối.

## B-10 | Danh mục chuẩn E4-HL v1.2: giữ nguyên bảng, sửa logic H1–H7 + cảnh báo đã thống nhất | SUY LUẬN | Chi phí: 0 đồng; PR-1 hiển thị + PR-2 sau cờ
- Đề xuất: PR-1 nhãn sức khoẻ ★, cung mới, chip độ rộng, cảnh báo đóng băng; PR-2 điểm LS liên tục, phiếu đối xứng, thay phiếu bậc C bằng bậc B (KQKD), TA độc lập, C6 thị trường yếu, mã kẹt 20 phiên — chủ dự án duyệt từng dòng
- Thước đo: sổ theo dõi tiến của chính danh mục chính thức (lưu trữ v1.1, sổ mới v1.2); đếm trên bảng thật trước khi chốt H4 và ngưỡng nhãn
- Bằng chứng: rà soát ngược R1–R13; HL-r2 C6 mâu thuẫn hai giai đoạn; không còn dữ liệu lịch sử sạch
- Rủi ro: đổi luật không có kiểm định; H4/H5 làm ít mã hơn, tiền mặt cao hơn
- Việc KHÔNG làm được: không chứng minh v1.2 tốt hơn v1.1 trước khi sổ đủ mẫu
- Trạng thái: Mở
- Báo cáo: docs/analysis/2026-12-22-bang-quyet-dinh-hom-nay.md (mục 14)

## B-01 | Đo xoay vòng và phí thật của nhịp nửa tuần + mua bù (U0/U2) từ sổ đã khoá | SUY LUẬN | Chi phí: 0 đồng; 1 PR nhỏ
- Đề xuất: tính xoay vòng/năm và phí ước tính của danh mục Elite HL v1.1 từ các ảnh chụp đã khoá, so với K0 (6,9 lần/năm)
- Thước đo: xoay vòng/năm, phí/năm; mốc hiện tại chưa đo cho nhịp v1.1
- Bằng chứng: K0 đo ở nhịp tuần cũ; U0/U2 thêm phiên mua chưa đo
- Rủi ro: mẫu ngắn (từ 21/11/2026)
- Việc KHÔNG làm được: không nói được lợi suất có tốt hơn hay không
- Trạng thái: Mở
- Báo cáo: docs/analysis/2026-12-22-bang-quyet-dinh-hom-nay.md

## B-08 | Nhãn sức khoẻ cho mỗi mã: 🔴 / 🟠 / 🟡 / ⬜ chưa đủ dữ liệu / ★ sạch | SUY LUẬN | Chi phí: 0 đồng; 1–2 PR giao diện + hàm thuần
- Đề xuất: gom cảnh báo đã có (pháp lý U3, PFA-v1, pha loãng PX-v0, thanh khoản LQ-v1, thiếu dữ liệu) thành một nhãn, bấm xem lý do; chỉ hiển thị
- Thước đo: độ phủ (% mã đủ dữ liệu để xét), số mã mỗi nhãn mỗi phiên, 0 thay đổi danh mục
- Bằng chứng: các thành phần đã chạy trên Gateway; giá trị của nhãn chưa đo; PX-r1 cho thấy pha loãng không kém có ý nghĩa nên chỉ là "lưu ý"
- Rủi ro: hiểu nhầm ★ là khuyến nghị mua; thiếu dữ liệu bị coi là sạch (cần nhãn ⬜ riêng)
- Việc KHÔNG làm được: không dùng nhãn để chọn / loại mã khi chưa kiểm định
- Trạng thái: Mở
- Báo cáo: docs/analysis/2026-12-22-bang-quyet-dinh-hom-nay.md

## B-02 | Cờ "cung cổ phiếu mới sắp giao dịch" (niêm yết bổ sung) trong bảng và hàng chờ | SUY LUẬN | Chi phí: 0 đồng; 1 PR hiển thị + prereg
- Đề xuất: gắn cờ mã có niêm yết bổ sung (CE-v1 ADD_LISTING / PX-v0 ước tính) trong N phiên tới; chỉ cảnh báo cho tới khi kiểm định
- Thước đo: lợi suất vượt 20 phiên của lệnh mua có cờ so với không cờ; chưa đo
- Bằng chứng: PX-r1 (pha loãng sau GDKHQ) không đạt; cửa sổ quanh ngày niêm yết bổ sung chưa đo riêng
- Rủi ro: thêm phép thử chồng với PX-r1; ngày ước tính có sai số
- Việc KHÔNG làm được: không biết phần cổ phiếu mới thật sự bị bán
- Trạng thái: Mở
- Báo cáo: docs/analysis/2026-12-22-bang-quyet-dinh-hom-nay.md

## B-07 | BX-r1: trần tỷ trọng theo độ rộng thị trường — THAY BẰNG bóng C6 trong B-09 (nấc 25/40/65 bị neo theo số vừa thấy) | SUY LUẬN | Chi phí: 0 đồng; chip hiển thị + prereg + 1 lần chạy
- Đề xuất: nấc độ rộng ghi trước (< 25 → trần 50%, 25–40 → 70%, ≥ 40 → 100%), chỉ áp chiều mua; trước kiểm định chỉ hiện chip khuyến nghị
- Thước đo: tiêu chí như CG-r1 — sụt giảm cải thiện ≥ 5 điểm %, lợi suất mất ≤ 1 điểm %, bootstrap khối; bộ 2014–2019
- Bằng chứng: BR-1 (lọc độ rộng tín hiệu Pring) và CG-r1 (cổng tiền mặt theo xu hướng / VIX) đều KHÔNG ĐẠT; độ rộng làm trần tỷ trọng chưa từng thử
- Rủi ro: đếm hai lần với chế độ thị trường của LS-v1; giảm tỷ trọng ngay trước nhịp hồi
- Việc KHÔNG làm được: không đổi lệnh trước khi BX-r1 ĐẠT
- Trạng thái: Mở
- Báo cáo: docs/analysis/2026-12-22-bang-quyet-dinh-hom-nay.md

## B-03 | Phiếu tầng 3 "KQKD tăng đột biến" (kq_nowcast bậc B) thay một phiếu bậc C | SUY LUẬN | Chi phí: 0 đồng; prereg + 1 lần chạy
- Đề xuất: thay net_intent / top20_alpha / foreign_net_buy (bậc C) bằng kq_nowcast, camslim_cup, sepa_s2 (bậc B) trong một đăng ký trước chung
- Thước đo: lợi suất vượt 20 phiên sau phí của G2r trên bộ phát triển 2014–2019; chưa đo
- Bằng chứng: 6/9 phiếu hiện tại là bậc C theo signalRegistry
- Rủi ro: tầng 3 chỉ đổi thứ tự nên hiệu ứng nhỏ; thêm một lần nhìn dữ liệu DEV
- Việc KHÔNG làm được: không đưa mã chưa đạt tầng 1 vào danh mục
- Trạng thái: Mở
- Báo cáo: docs/analysis/2026-12-22-bang-quyet-dinh-hom-nay.md

## B-04 | PZ-r2: không mua mới mã tăng nóng (phương án P1) | ĐO | Chi phí: 0 đồng; prereg + 1 lần chạy
- Đề xuất: đăng ký kiểm định riêng cho P1 (không mua mã nóng theo X2–X4); giữ cổng tắt tới khi đạt
- Thước đo: PZ-r1 lớp 1: −1,34% vs +1,38%/20 phiên, t −1,54; P1 giảm sụt giảm −30,3% → −24,5%
- Bằng chứng: báo cáo HL-r2-PZ-r1 (14/11/2026); sổ HL-L1 nhóm pzZone/pzHot đọc khi đủ 120 phiên
- Rủi ro: bỏ lỡ mã dẫn dắt; tiền mặt tăng
- Việc KHÔNG làm được: không bật cổng trước khi kiểm định đạt
- Trạng thái: Mở
- Báo cáo: docs/analysis/2026-12-22-bang-quyet-dinh-hom-nay.md

## B-05 | Nguồn giao dịch nội bộ có cấu trúc (nội bộ bán lớn = loại; đăng ký mua lớn = cộng điểm) | Ý TƯỞNG | Chi phí: cần nguồn mới (hỏi chủ dự án nếu tốn phí)
- Đề xuất: tìm nguồn công khai có người giao dịch, quan hệ, chiều mua/bán, số lượng, % sở hữu
- Thước đo: lợi suất vượt 20 phiên sau công bố; chưa đo
- Bằng chứng: hiện chỉ có nhãn INSIDER theo từ khoá tiêu đề tin (newsNlp), không có chiều và số lượng
- Rủi ro: đăng ký không thực hiện; giao dịch cơ cấu nội bộ
- Việc KHÔNG làm được: không làm được bằng dữ liệu hiện có
- Trạng thái: Mở
- Báo cáo: docs/analysis/2026-12-22-bang-quyet-dinh-hom-nay.md

## B-06 | Phát hành riêng lẻ / ESOP / hết hạn chế chuyển nhượng | Ý TƯỞNG | Chi phí: cần nguồn mới
- Đề xuất: bổ sung loại phát hành, giá, ngày hết hạn chế chuyển nhượng; cảnh báo đợt giá thấp sắp được bán
- Thước đo: lợi suất vượt quanh ngày hết hạn chế chuyển nhượng; chưa đo
- Bằng chứng: CE-v1 chỉ có quyền mua (ISSUE), niêm yết bổ sung, chuyển đổi
- Rủi ro: phân tích chữ từ tin dễ sai
- Việc KHÔNG làm được: chưa có dữ liệu để làm đúng
- Trạng thái: Mở
- Báo cáo: docs/analysis/2026-12-22-bang-quyet-dinh-hom-nay.md

# Lưu trữ
## B-09 | Danh mục bóng chạy tiến: C6 "không mua mới khi thị trường yếu" + TA độc lập + tầng 3 bậc B | ĐO | Chi phí: 0 đồng; 1 PR Gateway + ghi trước
- Đề xuất: dựng song song các danh mục bóng bằng cùng buildHlPortfolio (chỉ đổi đầu vào), ghi sổ từ hôm nay, không đổi lệnh thật; định nghĩa băm trước phiên đầu
- Thước đo: lợi suất, sụt giảm, xoay vòng, phí so với danh mục chính thức; đọc khi ≥ 120 phiên đã chấm
- Bằng chứng: HL-r2 C6 mâu thuẫn hai giai đoạn (2014–2019 t −1,03; 2020–05/2023 t 2,07); không còn dữ liệu lịch sử chưa nhìn (rà soát ngược R1)
- Rủi ro: phải chờ ~6 tháng; nhiều bóng = nhiều phép thử (ghi trước số bóng)
- Việc KHÔNG làm được: không cho kết luận sớm
- Trạng thái: Bác bỏ — chủ dự án 22/12: không chạy danh mục bóng; thay bằng B-10 (danh mục chuẩn)
- Báo cáo: docs/analysis/2026-12-22-bang-quyet-dinh-hom-nay.md (mục 13)

