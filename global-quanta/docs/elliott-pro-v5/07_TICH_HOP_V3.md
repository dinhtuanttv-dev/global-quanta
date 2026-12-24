# 07 · Vòng 3: rà soát Elliott Pro v3 beta, tích hợp vào v5 và kiểm ngược

*24/12/2026 · T-220 · Nghiên cứu MÔ TẢ, chỉ dữ liệu trước 2025-01-01. Không đổi engine, không đổi tham số. Script: `scripts/elliott-v5-research3.ts`, số liệu: `research3-2026-12-24.json`.*

## 1. Elliott Pro v3 beta đang có gì

Chế độ "Elliott Pro v3 beta" trong bảng Elliott Pro (`ElliottProPanelV2.tsx`, T-095) gồm:

| # | Thành phần | Mã nguồn | v4 có chưa |
|---|---|---|---|
| S1 | **Kịch bản có điểm kích hoạt và vòng đời**: chờ kích hoạt → kích hoạt (giá **đóng cửa** vượt mốc) → MT1 / MT2, vô hiệu, hoặc hết hạn (chờ 60 phiên, chạy 120 phiên). 6 mẫu: sóng 3, sóng 5, sóng C, bật khỏi tam giác, điều chỉnh sau 5 sóng, xu hướng mới sau điều chỉnh | `v3/scenarios.ts` (`ew-scn-1.0`) | **Chưa.** Bảng v4 tự ghi: "v4 chưa có điểm kích hoạt và vòng đời từng kịch bản" |
| S2 | **Chuẩn so sánh ngẫu nhiên** cho từng kịch bản (bài toán người đánh bạc phá sản) và chấm sổ bằng z | `randomWalkHitProb`, `scoreLedger` | Chưa |
| S3 | **Kỷ luật không nhìn trước**: kịch bản chỉ tồn tại từ nến xác nhận pivot; chỉ tính nến sau ngày ghi; cùng nến chạm mục tiêu và vô hiệu thì tính là vô hiệu | `evaluateLifecycle` | Có một phần (sổ `ew-v4`) |
| S4 | **Sổ ghi tiến đang chạy** và kiểm ngược EP5 hiện ngay trong bảng | `scenarioLedger.js`, `backtestResults.ts` | Sổ `ew-v4` có, nhưng chỉ ghi cách đếm, không có kích hoạt |
| S5 | **Nhiều khung, kể cả trong ngày** | `V3Frames` | v4 chỉ có Tuần và Ngày |
| S6 | **Nút Theo dõi** (chuông) nối cảnh báo | `FollowButton` | Chưa cho kịch bản |
| S7 | **Nhanh**: 1,7 ms mỗi lần dựng cây (đo ở §3) | `buildWaveTree` | v4.2: 17 ms |

Bằng chứng đã có trước vòng này:
- **EP5 (24/10, 272 mã):** đạt MT1 72,1% so với chuẩn ngẫu nhiên 66,4% (z = 13,2). Phép thử giả 69,0% so với 66,7% (z = 4,3).
- **Sổ ghi tiến thật:** 75,1% so với 68,4% (z = 3,92), đạt kiểm định EP2 đặt trước.

## 2. Câu hỏi của vòng này

1. Điểm mạnh S1–S3 có **tái lập** được trên một mẫu khác, theo cách không thể nhìn trước, không?
2. Lợi thế đến từ **đâu**: từ cây v3, hay từ bước chờ kích hoạt bằng giá đóng cửa?
3. Gắn vòng đời `ew-scn-1.0` lên **cây v4.2** (phương án tích hợp v5) thì còn lợi thế không?
4. Khi v3 và v4.2 **đồng thuận hướng**, kết quả có tốt hơn không?

## 3. Cách đo

- **Mẫu:** VNINDEX + 30 mã VN30, giá điều chỉnh. Ghi sổ từ 2016-01-01 tới trước 2025-01-01. Chia hai giai đoạn 2016–2019 và 2020–2024.
- **Đi tiến:** cứ 5 phiên dựng lại cây **chỉ trên nến tới ngày đó** (11.679 bước mỗi engine).
  - Kịch bản ghi sổ lần đầu thấy, mỗi kịch bản một lần.
  - Vòng đời chỉ tính trên nến **sau** ngày ghi.
  - Bỏ kịch bản "phương án thay thế", như sổ thật.
- **Hai chuẩn so sánh:**
  - **Ngẫu nhiên:** như EP2/EP5.
  - **Giả cùng hình học:** giữ nguyên tỉ lệ MT1 và mốc vô hiệu so với giá kích hoạt, cùng hướng, nhưng đặt ở 5 ngày ngẫu nhiên của **cùng mã**. Chuẩn này khử cả độ trôi giá lẫn hình học, nên khắt khe hơn chuẩn ngẫu nhiên.
- **t cụm:** gộp theo mã × năm (239 cụm), vì các kịch bản chồng thời gian nhau.

## 4. Kết quả

### 4.1 Tái lập v3 (A) và tích hợp lên cây v4.2 (B)

| | Kích hoạt và đã đóng (n) | Đạt MT1 | Chuẩn ngẫu nhiên | z | t cụm | So với giả cùng hình học |
|---|---|---|---|---|---|---|
| **A** · cây v3 + `ew-scn-1.0` | 5.097 | 69,9% | 66,7% | **5,38** | 5,13 | 69,9% vs 68,7%, z = **1,79** |
| A · 2016–2019 | 1.799 | 69,1% | 66,9% | 2,24 | 2,17 | |
| A · 2020–2024 | 3.298 | 70,4% | 66,7% | 5,04 | 4,77 | |
| **B** · cây v4.2 + cùng `ew-scn-1.0` | 1.864 | 52,4% | 48,5% | **3,79** | 2,91 | 52,4% vs 51,0%, z = **1,10** |
| B · 2016–2019 | 660 | 49,7% | 47,7% | 1,18 | 0,91 | |
| B · 2020–2024 | 1.204 | 53,8% | 49,0% | 3,83 | 2,93 | |

Đọc kết quả:
- **Tái lập được hướng của EP5.** v3 hơn chuẩn ngẫu nhiên ở **cả hai giai đoạn**, trên một mẫu và một cách đo khác (đi tiến từng 5 phiên, ghi lần đầu thấy).
- **Nhưng lợi thế nhỏ hơn EP5 khi so với chuẩn giả.** Phần hơn chuẩn giả chỉ còn khoảng 1,3 điểm %, z = 1,79, chưa tới ngưỡng 1,96. EP5 có z = 4,3 trên 272 mã. Có thể do mẫu nhỏ hơn (31 mã), hoặc nhóm VN30 khó hơn mã nhỏ. Vòng này **không tách được** hai khả năng đó.
- **Gắn vòng đời v3 lên cây v4.2 vẫn có lợi thế so với chuẩn ngẫu nhiên.**
  - Mỗi kịch bản hơn khoảng 3,8 điểm %, ngang v3 (3,2 điểm %).
  - z thấp hơn vì số kịch bản kích hoạt ít hơn: 1.864 so với 5.097.
  - Giai đoạn 2016–2019 yếu (z = 1,18). So với chuẩn giả thì chưa có lợi thế (z = 1,10).

Theo mẫu (z so với chuẩn ngẫu nhiên):

| Mẫu | A (v3) n · z | B (v4.2) n · z |
|---|---|---|
| Xu hướng mới sau điều chỉnh | 1.861 · **4,23** | 227 · **3,05** |
| Điều chỉnh sau 5 sóng | 378 · 2,71 | 279 · 0,10 |
| Bật khỏi tam giác | 602 · 2,38 | 415 · 1,66 |
| Sóng C | 1.178 · 1,54 | 186 · 2,36 |
| Sóng 3 | 1.037 · 0,65 | 464 · 1,68 |
| Sóng 5 | 41 · 3,67 (mẫu nhỏ) | 293 · 0,82 |

- Chỉ mẫu **"xu hướng mới sau điều chỉnh"** mạnh trên **cả hai** cây.
- Sóng 3 của v3 yếu hơn hẳn EP5 (z 0,65 so với 4,5).
- **Không lọc mẫu theo bảng này.** Chọn mẫu sau khi đã nhìn kết quả là khớp dữ liệu. Muốn lọc thì phải đặt trước và chấm trên sổ ghi tiến.

### 4.2 Lợi thế đến từ bước chờ kích hoạt bằng giá đóng cửa

Cùng các kịch bản đó, nhưng **vào ngay** tại giá đóng cửa ngày ghi, bỏ bước chờ kích hoạt:

| | n | Đạt MT1 | Chuẩn ngẫu nhiên | z | So với giả cùng hình học |
|---|---|---|---|---|---|
| A · có chờ kích hoạt | 5.097 | 69,9% | 66,7% | **5,38** | z = 1,79 |
| A · vào ngay | 9.559 | 34,2% | 32,9% | 2,93 | z = **−0,18** |
| B · có chờ kích hoạt | 1.864 | 52,4% | 48,5% | **3,79** | z = 1,10 |
| B · vào ngay | 11.305 | 8,9% | 8,7% | 0,58 | z = −0,68 |

- **Đây là điểm mạnh được chứng minh rõ nhất của v3.** Bỏ bước kích hoạt thì lợi thế mất hẳn khi so với chuẩn giả, ở cả hai cây.
- Vì vậy giá trị nằm ở **lớp kịch bản và vòng đời** (S1), không nằm riêng ở cây v3. Lớp này mang được sang v4.2 và v5.
- Bộ chiếu sóng v5 (Y-5, Y-9) hiện chỉ có mục tiêu và vô hiệu, **chưa có điểm kích hoạt**. Đó là chỗ thiếu cần vá.

### 4.3 Đồng thuận v3 × v4.2: chưa chứng minh được

| Kịch bản v3, so với hướng kịch bản chính v4.2 ở bước trước | n | Đạt MT1 | Chuẩn ngẫu nhiên | Phần hơn | So với giả |
|---|---|---|---|---|---|
| Cùng hướng | 2.489 | 71,4% | 67,8% | +3,5 điểm % | z = 2,73 |
| Ngược hướng | 2.608 | 68,6% | 65,7% | +2,9 điểm % | z = −1,33 |

- So với chuẩn giả thì trông khác nhau. Nhưng phần hơn chuẩn ngẫu nhiên chỉ chênh **0,7 điểm %**, z ≈ 0,5, không có ý nghĩa.
- Phép tách này là lần thử thứ hai, đặt ra **sau** khi lần thử đầu (lọc theo "có kịch bản v4.2 cùng hướng đang mở") vô dụng, vì 97% kịch bản đều qua lọc.
- Kết luận: **không đưa "đồng thuận" thành tín hiệu**. Chỉ hiển thị như thông tin, và nếu muốn thì đặt trước một kiểm định riêng.

### 4.4 Ổn định, độ phủ, tốc độ

| | Bước có ít nhất 1 kịch bản | Lật hướng kịch bản chính / 100 bước | ms mỗi lần dựng |
|---|---|---|---|
| A · v3 | 86,1% | 35,9 | 1,7 |
| B · v4.2 | 98,9% | **16,9** | 17,2 |

- v4.2 ổn định gấp đôi và phủ gần hết các bước. v3 nhanh gấp 10 lần và sinh nhiều kịch bản kích hoạt hơn.
- Hai engine **bổ sung cho nhau**. Không bên nào thay được bên kia.

## 5. Tích hợp vào đặc tả v5

| # | Thay đổi | Dựa trên | Ghi vào |
|---|---|---|---|
| I-1 | **Lớp kịch bản cho mỗi cách đếm.** Mỗi cách đếm trong thư viện (Y-1) có kịch bản `ew-scn-1.0` sinh bằng `scenarioFromNode` trên nút cây v4.2, gồm mốc kích hoạt (giá đóng cửa), MT1 / MT2, vô hiệu, thời hạn chờ 60 / chạy 120 phiên. Dùng lại hàm v3, không viết luật mới | §4.1–4.2 | 04 §4–5 |
| I-2 | **Bộ chiếu sóng có mốc kích hoạt.** Phương án chiếu (Y-5) và sổ `ew-proj-1` (Y-9) mang trạng thái chờ kích hoạt → kích hoạt → kết thúc như v3, thay vì chỉ "chạm mục tiêu / vô hiệu" | §4.2: không có kích hoạt thì không có lợi thế | 04 §4, 05 §1 |
| I-3 | **Hai chuẩn so sánh bắt buộc** cho mọi con số "đạt": chuẩn ngẫu nhiên và chuẩn giả cùng hình học. Thêm cổng Q4 vào PJ-r1 | §4.1: chuẩn ngẫu nhiên một mình làm lợi thế trông lớn hơn | 05 §1 |
| I-4 | **Giữ chế độ v3 beta và cây v3 làm engine thứ hai** trong thư viện: nguồn kịch bản cho khung trong ngày (v4 không có) và cho bước v4.2 không có kịch bản | §1 S5, §4.4 | 04 §1 |
| I-5 | **Nút Theo dõi cho kịch bản** dùng lại `FollowButton` của v3 | §1 S6 | 04 §2 |
| I-6 | **Kiểm định đặt trước SC-r1** cho I-1 trên sổ ghi tiến | §4.1: B mới đạt so với chuẩn ngẫu nhiên, chưa đạt so với chuẩn giả | 05 §1c |
| — | **Không làm:** lọc mẫu theo bảng §4.1; huy hiệu "đồng thuận v3 × v4.2" như tín hiệu; đổi thời hạn 60 / 120 phiên | Khớp dữ liệu (§4.1, §4.3) | |

## 6. Giới hạn

- Chỉ 31 mã lớn, so với 272 mã của EP5. Nhóm mã nhỏ có thể khác.
- Giai đoạn 2016–2024 là **dữ liệu phát triển**. Đã dùng nó để đọc kết quả, nên nó không phải ngoài mẫu.
- Các kịch bản chồng thời gian nhau. t cụm theo mã × năm giảm sai lệch nhưng không khử hết.
- Chưa trừ phí giao dịch, và tỉ lệ đạt MT1 chưa phải lợi nhuận.
- Chuẩn giả vào ngay tại giá đóng cửa ngày ngẫu nhiên. Nó không mô phỏng bước chờ kích hoạt, nên một phần chênh lệch có thể do chọn thời điểm vào.
- Nhãn "MÔ TẢ · chưa kiểm định" giữ nguyên cho v5 tới khi SC-r1 hoặc PJ-r1 đạt.
