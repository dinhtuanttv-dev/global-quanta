# Danh mục phương án tăng hiệu quả cho bộ tính năng định lượng (22/12/2026)

Mục tiêu người dùng đặt ra: "hiệu quả gấp 2 lần". Tài liệu này liệt kê **mọi phương án** đã nghĩ tới, gắn mức bằng chứng thật cho từng cái, và nói rõ "gấp đôi" đúng ở đâu, sai ở đâu. Nguồn số liệu: 9 lần thăm dò chỉ đọc trên DEV (kết cục ≤ 31/12/2024), mã ở `docs/quant-models/r2-explore/` (lần 8–9) và `docs/reviews/T-175-explore/` (lần 1–7, PR #738). Cả 9 lần đều là **lần thử đã dùng**: DEV không còn là bằng chứng cho các giả thuyết dưới đây.

Mức bằng chứng: **ĐO** = đã đo trên DEV (có số, lạc quan do chọn quy tắc sau khi nhìn). **CHƯA ĐO** = ý tưởng, kèm cách đo. **LOẠI** = đã đo và thất bại. **KHÔNG LÀM** = loại vì lý do khác.

## 1. "Gấp đôi" đúng ở đâu, sai ở đâu

| Tuyên bố | Số trên DEV | Đọc thế nào |
|---|---|---|
| ANOM: số cảnh báo sai trên mỗi cảnh báo đúng so với xếp hạng theo điểm r1, **cùng ngân sách** | 2,11 → 0,83 (khoảng 2,5 lần) | Đúng, nhưng đối thủ là điểm r1, vốn yếu (xếp theo điểm r1 chỉ trúng 28–32 %, kém cả cờ nhị phân r1) |
| ANOM: so với xếp hạng chỉ theo khối lượng, cùng ngân sách | 1,00 → 0,83; hơn 4,8 điểm phần trăm, KTC [1,6; 8,1] | **Khoảng 1,2 lần, chưa chắc.** Cần khoảng 570 phiên (nếu hiệu thật là 4,8 điểm) hoặc 2.300 phiên (nếu là 2,4 điểm) để phân biệt |
| ANOM: số cảnh báo đúng mỗi ngày | 6,6 → 1,4 | **Giảm 79 %.** Chính xác hơn nhưng ít hơn |
| RISK-D: lift của nhóm cảnh báo (top 5 %) | 1,72 (logistic r1) → 1,87 (Parkinson) | **Không gấp đôi.** Trần quanh 1,8 |
| RISK-D: sai lệch của câu AI nói, tương đối | khoảng 1,5 (bin top r1) → 0,05–0,26 (phát biểu lift hằng 1,8) | **Có thể gấp đôi trở lên**, nhưng đây là độ trung thực của phát biểu, không phải độ chính xác dự báo, và phép đo hiện còn thô |
| RISK-V: QLIKE | HAR-X 0,3590 → HAR 0,3249 | Giảm 9,5 %. Không gấp đôi, và là câu hỏi khác (không nằm trong RISK-r2) |
| RANK | IC −0,082 | Không có gì để nhân đôi |

**Kết luận thẳng:** không có bằng chứng cho "độ chính xác dự báo gấp đôi" ở bất kỳ mô hình nào. Có hai thứ gấp đôi được một cách có thể kiểm: (a) tỷ lệ sai trên đúng của cảnh báo ANOM so với **chính r1**, bằng cách chấp nhận ít cảnh báo hơn rất nhiều; (b) độ lệch của phát biểu RISK-D, bằng cách thôi nói xác suất tuyệt đối. Cả hai phải được chứng minh trên sổ tiến, không phải DEV.

## 2. Phương án đã đo

| # | Phương án | Kết quả trên DEV | Quyết định |
|---|---|---|---|
| A1 | ANOM: bỏ khoảng trống mở cửa khỏi điểm | 45,5 % so với 37,9 % (8,4 cờ/ngày) | **Vào ANOM-r2** |
| A2 | ANOM: điểm S2 = lớn thứ hai của {khối lượng, biên độ, vượt chỉ số}, S2 ≥ 3, tối đa 4/ngày | 54,7 % ở 2,6 cảnh báo/ngày; hơn khối lượng cùng ngân sách 4,8 điểm | **Vào ANOM-r2** (chưa chắc hơn khối lượng) |
| A3 | RISK-D: xếp hạng trong ngày theo Parkinson 22 phiên, top 5 %, phát biểu theo lift | lift 1,87 (1,43 / 1,92 / 1,90 theo năm) | **Vào RISK-r2** |
| L1 | ANOM: xếp hạng theo điểm r1 thay cờ nhị phân | top-5/ngày trúng 29,3 %, kém cờ r1 (37,9 %) | **LOẠI.** Đuôi điểm cao (≥ 12) hầu hết là khoảng trống mở cửa (2.977/3.194, trúng 29 %) |
| L2 | RISK-D: sửa lệch tỷ lệ nền bằng tỷ lệ thật đã biết | ECE vẫn 0,140; AUC 0,605 → 0,584 | **LOẠI** |
| L3 | RISK-D: Platt trượt trên dự báo ngoài mẫu đã biết nhãn | ECE 0,118 → 0,223; AUC 0,550 → 0,486 | **LOẠI.** Quan hệ dự báo–kết cục không dừng |
| L4 | RISK-D: chỉ phát khi AUC gần đây ≥ 0,55 | **Ngược:** nhóm phát AUC 0,51, nhóm im lặng 0,68 | **LOẠI** (kỹ năng phản bền: sau giai đoạn tốt là giai đoạn kém) |
| L5 | RISK-D: thêm điều kiện "đã giảm ≥ 15 % từ đỉnh 22 phiên" | lift gộp 2,2 nhưng 2024 chỉ 0,97 | **LOẠI** (bất ổn theo thời gian) |
| L6 | RISK-D: chọn lọc hơn (top 1–3 %) | lift vẫn 1,7–1,8 | **LOẠI** (không có lợi thêm) |
| L7 | So sánh gộp theo thời gian | cho lift 2,08, nhưng xếp trong ngày chỉ 1,7 | **Cảnh báo phương pháp:** trộn các giai đoạn biến động tạo lift giả. Mọi lift phải xếp **trong ngày** |

## 3. Phương án chưa đo (ứng viên, có kế hoạch đo)

Mỗi mục là một **prereg riêng** nếu muốn dùng; không đo thêm trên DEV mà không đếm vào số lần thử.

### 3.1 Tăng tốc bằng chứng (nút thắt thật của cả kế hoạch)

Vấn đề thật không phải thiếu ý tưởng mà là **bằng chứng đến chậm**: ANOM cần 570–2.300 phiên để phân biệt với khối lượng, RISK cần 250 phiên cộng 20 phiên chờ nhãn. Một năm sổ tiến chỉ có khoảng 250 ngày độc lập.

| # | Phương án | Cơ chế | Kiểm gì trước | Rủi ro |
|---|---|---|---|---|
| B1 | **ANOM trong ngày (dữ liệu phút/giờ)** | Kết cục xảy ra trong vài giờ, mỗi ngày có nhiều cửa sổ, nên bằng chứng đến nhanh hơn nhiều so với 5 phiên | Gateway có bao nhiêu **lịch sử phút** và có sạch không (cổng phiên, ATO/ATC). Chưa biết. Đây là việc kiểm kho dữ liệu, 0 đồng | Câu hỏi khác (không so được với r1); cửa sổ trong ngày tự tương quan mạnh; chi phí CPU Gateway |
| B2 | Kết cục ngắn hơn (2–3 phiên) | Nhãn chín nhanh hơn | Prereg riêng; không dùng để nói "tốt hơn r1" | Câu hỏi khác; nhiễu cao hơn |
| B3 | Tách mẫu theo mã (nửa mã khám phá, nửa mã xác nhận) | Giảm overfit theo mã cụ thể | Chỉ giảm tự lừa theo mã, **không** độc lập theo thời gian (cùng ngày thị trường) | Dễ tạo ảo giác xác nhận. Ghi rõ giới hạn |
| B4 | Mở rộng universe sang bậc Mở rộng (355 mã) | Nhiều cảnh báo hơn mỗi ngày | Không tăng số **ngày** độc lập (đơn vị thống kê thật) nên gần như không giúp bằng chứng | Mã kém thanh khoản làm nhiễu |

### 3.2 Tăng tín hiệu thật

| # | Phương án | Cơ chế | Cách đo | Rủi ro |
|---|---|---|---|---|
| C1 | **Lọc ngày toàn thị trường** | Khi nhiều mã cùng cờ (ngày sốc chung) thì "bất thường riêng của mã" kém ý nghĩa | Tỷ lệ trúng trong ngày có > X % universe cờ so với ngày thường (X chọn trước) | Thêm một tham số; có thể chỉ chuyển dịch bằng chứng |
| C2 | **Giải thích cờ bằng lịch sự kiện** (cổ tức, ĐHCĐ, công bố KQKD; Lịch sự kiện LSK đã có) | Cờ trùng sự kiện đã biết là "đã giải thích"; cờ còn lại là "chưa rõ nguyên nhân" | Tỷ lệ trúng hai nhóm. Nếu nhóm chưa rõ cao hơn, đó là tín hiệu mới; nếu không, vẫn có giá trị diễn giải cho người dùng | Dữ liệu sự kiện lịch sử có thể không đủ; lệch thời điểm công bố |
| C3 | Ngưỡng z theo nhóm thanh khoản / vốn hoá | Mã kém thanh khoản có MAD nhỏ nên z bùng nổ giả | Tỷ lệ trúng theo phân vị thanh khoản | Thêm tham số; dễ overfit |
| C4 | Cờ tồn tại 2 ngày liên tiếp | Lọc nhiễu một ngày | Tỷ lệ trúng khi S2 ≥ 3 trong hai ngày liền | Trễ tín hiệu một ngày |
| C5 | Trần/sàn (biên ±7 % HOSE, ±10 % HNX, ±15 % UPCoM) làm thước đo | Lợi suất bị cắt ở biên; chạm trần/sàn là bất thường đặc thù Việt Nam mà z-score không bắt tốt | Kiểm dữ liệu có giá tham chiếu và trần/sàn trong chuỗi `ta-series` | Có thể phải thêm nguồn dữ liệu |
| C6 | Khối ngoại, sổ lệnh (bookRecorder), áp lực dòng tiền làm thước đo thứ tư thay khoảng trống mở cửa | Thông tin độc lập với giá/khối lượng | Chỉ có lịch sử từ khi ghi nền (ngắn) → chỉ dùng được qua sổ tiến | Lịch sử ngắn |
| C7 | RISK-V: chọn lại HAR thay HAR-X | QLIKE thấp hơn 9,5 % trên DEV | Prereg riêng về V | Không phải "gấp đôi" |

### 3.3 Cách dùng và cách nói (giá trị cho người dùng, không đổi mô hình)

| # | Phương án | Cơ chế | Ghi chú |
|---|---|---|---|
| D1 | **Công cụ AI theo ngân sách chú ý** | Tham số `k` do người dùng chọn (1, 2, 4, 8 cảnh báo/ngày); đường đánh đổi chọn lọc–bao phủ hiển thị công khai (DEV: k = 1: 51 %, 4: 46 %, 8: 40 %) | Không cần mô hình mới; đo bằng việc sử dụng. Số trên là lạc quan |
| D2 | **Ba trạng thái trả lời** (có cảnh báo / đã chấm nhưng không / không đủ dữ liệu hay ngoài universe) | Sửa lỗi A06: hiện tại AI nói "không có cờ" cho mã chưa từng được chấm | Sửa trước khi bật bất kỳ công tắc nào; không cần prereg |
| D3 | **Chỉ nói tương đối**, bỏ xác suất tuyệt đối (RISK-r2) | Xác suất tuyệt đối trôi 36,6 → 16,2 → 13,7 % theo năm | Đã vào prereg |
| D4 | **"Đã thử và thất bại"**: AI được phép nêu giới hạn (nhãn, số cảnh báo đã chốt, kỹ năng bất ổn) | Giảm tin quá mức; cải thiện hiệu quả thực của quyết định của người dùng, không đo được trên DEV | Cần câu chữ cố định do chủ dự án duyệt |
| D5 | **Bậc chắc A/B/C** hợp nhất ANOM + xếp hạng rủi ro + sự kiện | Một con số cho người dùng đọc | **Nguy cơ nhiều so sánh cao nhất.** Chỉ làm sau khi từng thành phần có sổ tiến; nếu không là gộp hai tín hiệu chưa kiểm định thành một thứ trông có vẻ kiểm định |

### 3.4 Chống tự lừa (làm bằng chứng đáng tin hơn)

| # | Phương án | Ghi chú |
|---|---|---|
| E1 | **Sổ tiến bất biến**: lưu bản chụp tập mã được chấm và tập cảnh báo tại t, chỉ bổ sung kết cục | Sửa A02 / R06; đã vào prereg r2 |
| E2 | **Đối chứng cùng ngân sách** làm mặc định | Đã vào prereg r2. Đây là chỗ lộ ra "gấp đôi" thực ra là 1,2 lần so với khối lượng |
| E3 | **Kiểm soát dai dẳng** (cùng tập cảnh báo, đo kết cục của khối 5 phiên trước) | Báo cáo, không phải cổng. Cho biết bao nhiêu tín hiệu chỉ là "mã này lúc nào cũng biến động" |
| E4 | **Một lần nhìn OOS chung** cho r1 và r2, khoá tới sau 24/12/2026 | Tránh dùng cùng dữ liệu hai lần cho hai giả thuyết |
| E5 | **Cấm đổi thước đo** để tuyên bố tăng hiệu quả | Đã vào cả hai prereg |
| E6 | Đếm số lần thử (`nTrialsFloor`: ANOM 25, RISK 20) và đặt ngưỡng cổng thấp hơn con số DEV (khoảng 60 %) | Đã vào prereg r2 |
| E7 | Sửa **R01** (biên −10 % số thực) bằng ε = 1e−9 và sửa **R06** (sổ trộn cấu hình) bằng sổ riêng cho từng cấu hình | RISK-r2 |

## 4. Phương án đã cân nhắc và KHÔNG làm

| # | Phương án | Vì sao không |
|---|---|---|
| X1 | Mô hình phức tạp hơn (cây tăng cường, mạng nơ-ron) | Không thêm thư viện; DEV cho thấy kỹ năng RISK-D không ổn định (AUC 0,51 → 0,63), thêm tham số chỉ tăng overfit |
| X2 | Mua dữ liệu trả phí | Vi phạm 0 đồng; chưa chứng minh dữ liệu hiện có đã hết giá trị |
| X3 | Chọn mô hình trực tuyến theo hiệu quả gần đây (Hedge) cho RISK-D | L4 cho thấy hiệu quả gần đây **phản** dự báo hiệu quả sau; có thể thử cho ANOM sau khi sổ có dữ liệu |
| X4 | Chỉnh ngưỡng theo OOS 2025–2026 | Cấm theo quy tắc nghiên cứu; sẽ biến OOS thành DEV |
| X5 | Đổi kết cục (ngưỡng lợi suất tuyệt đối) rồi so với r1 | Đổi thước đo để tăng hiệu quả; chỉ được làm như câu hỏi mới, không so với r1 |
| X6 | RANK-r1 | Không có tín hiệu: IC âm, thua cả đối chứng; không có gì để nhân đôi |

## 5. Lộ trình đề xuất (mỗi bước cần câu cho phép riêng nếu đụng merge / Railway)

1. **Không tốn dữ liệu, làm ngay được:** D2 (ba trạng thái AI, sửa A06) và E7 (sửa R01/R06 trong prereg r2). Chưa bật gì.
2. **Kiểm kho dữ liệu (0 đồng, chỉ đọc), không đo kết quả:** B1 (lịch sử phút của Gateway), C5 (giá tham chiếu/trần/sàn), C2 (độ phủ lịch sự kiện lịch sử). Kết quả là "có / không đủ dữ liệu", để quyết định viết prereg nào.
3. **Viết mã cho ANOM-r2 và RISK-r2** (theo §8 / §10 của hai prereg) sau công tắc tắt, rồi mới bật sổ tiến. Bật trên Railway là việc cần câu cho phép riêng.
4. **Mốc kiểm tra thật:** sổ tiến 250 phiên (khoảng 1 năm). Trước đó mọi con số "gấp đôi" chỉ là giả thuyết.
5. **OOS chung** (sau 16:00 ngày 24/12/2026, chỉ khi chủ dự án nói đúng câu cho phép).

Điều mong đợi một cách trung thực: ANOM-r2 sẽ cho cảnh báo chính xác hơn r1 rõ rệt nhưng **chưa chứng minh được hơn khối lượng đơn thuần**; RISK-r2 sẽ cho một cách nói trung thực hơn chứ không phải dự báo tốt hơn. Nếu một năm sổ tiến cho kết quả đó, thì đó là kết quả đúng, không phải thất bại.
