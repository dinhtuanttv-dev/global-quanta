# EW-51 · Kiểm đi tiến v5.1 · đăng ký (viết TRƯỚC khi chấm bất kỳ kết quả nào)
Nhãn: MÔ TẢ, chưa kiểm định. Chỉ nến < 2025-01-01. Học: khoá và kết thúc theo dõi < 2020-01-01. Kiểm: khoá 2020-01-01..2024, đủ N phiên theo dõi trước 2025. Chấm tập kiểm MỘT lần.
Dữ liệu: 31 mã (VN30 + VNINDEX), giá điều chỉnh hồi cứu, thiên lệch sống sót. Gateway 502 nên dùng bản lưu cục bộ 24/12/2026 do chính backend/src/market/elliott/history.js tải (cùng nguồn).
Cây: buildElliottMap(tiền tố) không mang thư viện (như chế độ lùi lịch sử của WaveStudy), mỗi 5 phiên 2016-2024, cách đếm activeId, mọi nút trên positionPath.
Cơ hội: khoá (mã, bậc, mẫu, ngày đầu nút, chỉ số sóng) với sóng 3, 5 (motive) hoặc C (corrective không tam giác, không T3); CHỈ lần đầu thấy mà audit() của nút và tổ tiên không lỗi, và mức vô hiệu (điểm gốc sóng) chưa bị phá tới asOf.
Đích T = measurement(node,k,log). Loại khỏi mẫu chấm (vẫn báo độ phủ): null; đã chạm từ điểm gốc tới asOf; T không ở phía trước giá đóng.
Vùng: ln T ± 0,5 ATR (ATR = trung bình 20 phiên của true range/close trước). Giao = biên [low,high] của phiên sau asOf cắt vùng. Vô hiệu = low < gốc (hướng lên) / high > gốc (hướng xuống). Cùng phiên vừa giao vừa phá = TRƯỢT. Nhảy qua vùng không cắt = không giao (đi tiếp). Hạn N phiên.
Giả (placebo): 40 ngày ngẫu nhiên (hạt giống cố định) cùng mã, cách asOf 20..250 phiên, cùng giai đoạn học/kiểm, đủ N phiên trong giai đoạn; cùng hướng, cùng khoảng cách tới đích và tới vô hiệu tính theo ATR của ngày đó, cùng nửa rộng 0,5 ATR, cùng cách chấm. Chênh = trúng − trung bình giả. < 10 ngày giả thì loại.
Lưới học: k ∈ {1; 1,618; 2,618} × N ∈ {60;120;250}, tuyến tính, gộp 3/5/C. Chọn cặp chênh lớn nhất với n>=100 trên tập học. CHỈ TIÊU CHÍNH = chênh của cặp đó trên tập kiểm.
Phụ: cùng N với k mặc định 1,618 tuyến tính và log; theo sóng 3/5/C; (log − tuyến tính) của chênh, ghép cặp; chỉ số "mức đặc biệt": sau khi giao, giá đi ngược 2 ATR từ T trước khi vượt T 2 ATR, so với đích lệch k×{0,85;0,9;1,1;1,15} cùng biểu đồ.
Kênh: đích là biên xa của kênh final (sóng 5) / base (sóng C) tính tuyến tính theo chỉ số nến như app, biên di động; giả = cùng đường biên tính theo ATR. Kiểm thêm: chênh của đích chính khi 0<=q<=1 (kênh base) trừ khi ngoài.
Hội tụ: convergence() trên mọi nút, tick=1 (mặc định giao diện), tick = 1 ATR giá; k,log như trên. n<30 thì KHÔNG KẾT LUẬN.
KTC 95%: bootstrap 4000 lần theo khối quý (mọi mã cùng quý chung khối); kèm khối 2 quý liền nhau. Tối thiểu 12 khối. "Có lợi thế" chỉ khi cận dưới > 0.
Ổn định: xem repaint neo ở +20/+60 phiên khi chưa vô hiệu, độ trễ từ ngày cực trị tới lần đầu thấy.
KHOÁ 2026-12-31T20:18:52+07:00 k=1 N=120 tuyến tính; sha256 score.cjs b4d53caf228d7554 gen.cjs 1ae269f3bf228544
ĐÃ CHẤM KIỂM 2026-12-31T20:19:08+07:00
