# Prereg ANOM-r2 — Cảnh báo bất thường theo xác nhận hai thước đo (đăng ký 22/12/2026)

- **Mã engine:** `anom-r2-1.0.0`.
- **Băm cấu hình:** `ANOM2_PREREG_HASH` trong `backend/src/market/quant/anom2Defs.js`. Test `backend/test/quantR2Defs.test.js` khoá băm. Đổi bất kỳ số nào ở đây hoặc trong `anom2Defs.js` thì phải viết ANOM-r3.
- **Trạng thái:** đăng ký (băm khoá). Mã tính điểm (`anom2.js`), dịch vụ Gateway sau công tắc tắt (`anom2Service.js`), công cụ AI `anomaly2_today` và script PC (`scripts/quant-r2-validate.mjs`) đã cài ở PR T-178; **chưa bật gì, chưa có sổ tiến, chưa chạy OOS**. ANOM-r1 và băm của nó **không đổi** và vẫn là bản đang tồn tại song song.
- **0 đồng:** không API trả phí, không thư viện mới, không đổi hạ tầng. Công tắc dự kiến `FEATURE_QUANT_ANOM2`, mặc định tắt; tắt thì Gateway y như main.
- **Nhãn:** "Mô tả, chưa kiểm định" cho tới khi các cổng bên dưới đạt trên sổ tiến **và** chủ dự án duyệt đổi nhãn.

## 0. Những điều phải nói thẳng trước khi đọc tiếp

1. **Giả thuyết này sinh ra từ việc nhìn DEV.** DEV (01/07/2022 – 31/12/2024) đã bị nhìn **9 lần** cho câu hỏi này (báo cáo `docs/reviews/T-175-quant-plan-review.md` và `docs/quant-models/r2-explore/`). Số quy tắc chọn đã so sánh trên DEV: **không ít hơn 25** (`nTrialsFloor`). DEV **không còn là bằng chứng** cho ANOM-r2; nó chỉ là lý do chọn giả thuyết. Con số DEV bên dưới là mô tả, và chắc chắn lạc quan.
2. **"Gấp đôi" chỉ đúng khi so với điểm r1.** Cùng ngân sách cảnh báo mỗi ngày trên DEV: r1 xếp theo điểm trúng 32,2 % (sai 2,11 cho mỗi đúng), ANOM-r2 trúng 54,7 % (sai 0,83 cho mỗi đúng), tức tốt hơn khoảng 2,5 lần về "sai trên đúng". Nhưng **so với xếp hạng theo khối lượng cùng ngân sách (49,9 %), chỉ hơn 4,8 điểm** (KTC 95 % [1,6; 8,1] trên DEV, sau khi đã chọn quy tắc). Đối thủ thật là khối lượng, không phải r1.
3. **Không thể chứng minh "hơn khối lượng" trong một năm.** Nếu hiệu thật bằng ước tính DEV (4,8 điểm) cần khoảng **570 phiên**; nếu chỉ bằng một nửa (2,4 điểm) cần khoảng **2.300 phiên** để có công suất 80 %. Vì vậy prereg này **không** đặt "hơn khối lượng" làm điều kiện đạt (xem cổng N3 và cây quyết định §6).
4. **Số cảnh báo đúng mỗi ngày giảm.** r1: khoảng 6,6 cảnh báo đúng/ngày kèm khoảng 10,8 sai. ANOM-r2 trên DEV: khoảng 1,4 đúng/ngày kèm 1,2 sai. Đây là đánh đổi có chủ ý (chính xác hơn, ít hơn), không phải "hiệu quả gấp đôi" về mọi mặt.
5. **Kết cục không đổi.** Đổi thước đo kết cục để "tăng hiệu quả" bị cấm (§7).

## 1. Câu hỏi

Trong các mã được chấm mỗi ngày, nếu chỉ cảnh báo những mã mà **ít nhất hai** trong ba thước đo (khối lượng, biên độ, lợi suất vượt chỉ số) cùng nổi bật, thì tỷ lệ cảnh báo đúng (kết cục r1) có cao hơn rõ rệt so với (a) cách xếp hạng theo điểm r1 và (b) cách xếp hạng chỉ theo khối lượng, **ở cùng số cảnh báo mỗi ngày** không?

## 2. Điểm S2 và chính sách cảnh báo (chỉ dùng dữ liệu đến hết ngày t)

- Thước đo và z bền: **y hệt ANOM-r1** (60 phiên trước t, trung vị + MAD, cần ≥ 40 giá trị, MAD = 0 thì bỏ thước đo). Ba thước đo được dùng: `z_volume` (đuôi trên), `z_range` (đuôi trên), `|z_excess|`.
- **Thước đo khoảng trống mở cửa KHÔNG vào điểm** (vẫn tính và ghi vào sổ để báo cáo). Lý do: trên DEV nó chiếm 6.467/10.818 cờ r1 với tỷ lệ trúng chỉ 32,5 %. Nguyên nhân chưa kiểm.
- **S2 = giá trị lớn thứ hai** trong ba z trên. Thiếu một z (null) thì dùng hai z còn lại và S2 = nhỏ hơn; thiếu hai z thì không chấm mã đó hôm đó.
- **Chính sách:** cảnh báo các mã có `S2 ≥ 3`, lấy **tối đa 4 mã mỗi ngày** theo S2 giảm dần (hoà: theo mã tăng dần). Không có ngưỡng nào khác và không tham số học từ dữ liệu.
- Hai hằng số 3 và 4 được chọn **sau khi nhìn DEV** (xem §0.1). Chúng không được đổi trong suốt đời ANOM-r2.

Trên DEV, chính sách này cho 1.593 cảnh báo trong 623 ngày (2,56/ngày; 526 ngày có ít nhất một cảnh báo), tỷ lệ trúng 54,7 % so với nền 23,2 % (lift 2,35, KTC 95 % [2,21; 2,52], chưa hiệu chỉnh cho việc chọn quy tắc). Nửa đầu DEV 57,8 %, nửa sau 52,3 %.

## 3. Kết cục (không đổi so với ANOM-r1)

Kết cục = 1 nếu trong 5 phiên t+1..t+5 của mã có phiên với |lợi suất vượt chỉ số| > 2σ, σ = độ lệch chuẩn lợi suất vượt chỉ số 60 phiên trước t. Phiên t+5 phải rơi trong 8 phiên lịch VN-Index, nếu không thì bỏ mẫu. Tỷ lệ nền = tỷ lệ kết cục của mọi mã được chấm cùng giai đoạn (DEV: 23,2 %).

## 4. Đối chứng cùng ngân sách

Tập đủ điều kiện của một ngày = các mã có S2 (≥ 2 thước đo hợp lệ); ANOM-r2, C1, C2 và tỷ lệ nền đều lấy từ tập này. Việc CHỌN cảnh báo chỉ dùng dữ liệu tại t; kết cục chỉ để đếm, mã thiếu kết cục bị loại khỏi mẫu số (không tính là sai, không bị thay thế).

Mỗi ngày t, ANOM-r2 phát `n_t` cảnh báo (0 ≤ n_t ≤ 4). Hai đối chứng phát **đúng `n_t` cảnh báo** của cùng ngày, cùng universe:

| Ký hiệu | Cách xếp hạng |
|---|---|
| C1 | `z_volume` giảm dần (hoà: mã tăng dần) |
| C2 | điểm r1 (max của bốn z) giảm dần |

Ngày `n_t = 0` không đóng góp cho cả ba. Tỷ lệ trúng gộp = tổng trúng / tổng cảnh báo.

## 5. Giai đoạn và bằng chứng

| Giai đoạn | Ngày | Vai trò |
|---|---|---|
| DEV | 01/07/2022 – 31/12/2024 | **Đã bị nhìn 9 lần.** Chỉ mô tả, không phải bằng chứng |
| OOS một lần, chung | 02/01/2025 – 30/11/2026 | **KHOÁ.** Chỉ chạy một lần, chung cho các mô hình r1 và r2 trong cùng một lệnh, khi chủ dự án nói đúng "chạy OOS ANOM-r1 và ANOM-r2 một lần" (lệnh gộp `scripts/quant-oos-joint.mjs`, cưỡng chế bằng mã từ T-180; xem §8). Không làm trước 16:00 ngày 24/12/2026 |
| **Sổ tiến (bằng chứng chính)** | Từ phiên đầu sau khi bật `FEATURE_QUANT_ANOM2` | ≥ **250 phiên** đã chốt kết cục |

**Sổ tiến phải bất biến:** mỗi ngày lưu **bản chụp** danh sách mã được chấm (có điểm, S2, z từng thước đo), tập cảnh báo của ANOM-r2, của C1 và C2 tại thời điểm t; sau này chỉ bổ sung kết cục. Không dựng lại tín hiệu quá khứ khi chấm (lỗi A02 của r1 được sửa từ đầu).

## 6. Cổng (áp cho OOS rồi cho sổ tiến) và cây quyết định

Khoảng tin cậy: bootstrap khối 20 ngày, 2.000 vòng, seed 20261222, hai phía 95 %.

| Cổng | Điều kiện |
|---|---|
| N1 | Lift của ANOM-r2 (tỷ lệ trúng / tỷ lệ nền) có cận dưới KTC ≥ **1,4** (DEV 2,35: ngưỡng là khoảng 60 % để chừa chỗ cho thiên lệch chọn quy tắc) |
| N2 | Hiệu tỷ lệ trúng ANOM-r2 − C2 có cận dưới KTC > 0 |
| N3 | Hiệu ANOM-r2 − C1 có cận dưới KTC > **−3 điểm phần trăm** (không kém hơn mốc khối lượng quá 3 điểm). **Tuyên bố "vượt khối lượng" chỉ được nói khi cận dưới > 0** |
| N4 | ≥ 300 cảnh báo, rơi vào ≥ 8 cụm 20 phiên khác nhau |
| N5 | Lift ≥ 1,3 trong mỗi nửa của giai đoạn đánh giá (mỗi nửa ≥ 150 cảnh báo) |

**Cây quyết định (đăng ký trước, không đổi theo kết quả):**

1. Qua N1–N5 **và** cận dưới của N3 > 0 → kết luận "ANOM-r2 vượt mốc khối lượng"; công cụ AI dùng xếp hạng S2.
2. Qua N1–N5 nhưng cận dưới N3 ≤ 0 (chỉ không kém hơn) → kết luận "xác nhận hai thước đo **không phân biệt được** với khối lượng đơn thuần"; công cụ AI dùng **xếp hạng theo khối lượng (đơn giản hơn)**. Đây là kết quả bình thường được dự kiến.
3. Trượt N1, N2, N4 hoặc N5 → KHÔNG ĐẠT; giữ nhãn "Mô tả, chưa kiểm định"; công cụ AI vẫn có thể trả số kèm nhãn đó nhưng không nói là đã kiểm định.
4. Trượt N3 (kém hơn khối lượng quá 3 điểm) → KHÔNG ĐẠT; dùng khối lượng.

Báo cáo luôn ghi thêm (không phải cổng): tỷ lệ "sai cho mỗi đúng" của ba nhóm, số cảnh báo đúng và sai mỗi ngày, và **kiểm soát dai dẳng**: cùng tập cảnh báo nhưng đo kết cục của khối 5 phiên t−24..t−20 của chính các mã đó (nếu lift ở đây cũng lớn thì một phần tín hiệu chỉ là "mã này lúc nào cũng biến động").

## 7. Quy tắc chống tự lừa

- **Cấm đổi thước đo để tuyên bố tăng hiệu quả.** Mọi so sánh với ANOM-r1 dùng đúng kết cục §3 và đối chứng cùng ngân sách §4. Câu hỏi mới (ví dụ kết cục theo ngưỡng lợi suất tuyệt đối) phải là prereg riêng, không được dùng để nói "tốt hơn r1".
- **Không đổi** S2, ngưỡng 3, trần 4, kết cục, cổng hay đối chứng theo kết quả DEV / OOS / sổ tiến. Muốn đổi thì viết ANOM-r3.
- **Không dùng dữ liệu từ 2025 trở đi để chỉnh tham số.**
- **Một lần nhìn OOS.** Không chạy lại OOS. Kết quả OOS và sổ tiến đều phải ghi cả số cảnh báo, không chỉ tỷ lệ.
- **Thiên lệch sống sót:** universe chỉ gồm mã đang niêm yết lúc tải; mã bất thường rồi huỷ niêm yết không có trong mẫu. Mọi báo cáo phải ghi câu này.

## 8. Việc triển khai (mục 1–4 đã cài ở PR T-178, sau công tắc tắt; bật trên Railway cần câu cho phép riêng; OOS chung với r1 chưa có lệnh gộp)

1. Hàm tính S2 + chính sách + đối chứng cùng ngân sách (hàm thuần, có test: không nhìn tương lai, null, hoà).
2. Dịch vụ Gateway sau `FEATURE_QUANT_ANOM2`: bản chụp bất biến mỗi ngày, bổ sung kết cục khi đủ 5 phiên, KV `local:quant:anom2:*`.
3. Công cụ AI `anomaly_today` trả **ba trạng thái** (có cảnh báo / đã chấm nhưng không cảnh báo / không đủ dữ liệu hoặc ngoài universe), sửa lỗi A06 của r1 (mã ngoài universe không được báo "không có cờ"). Cần lưu **tập mã đã chấm**, không chỉ số đếm.
4. Script PC `anom2-r1-validate`: pha `dev` mô tả và pha `oos` khoá. OOS chạy chung với r1 trong một lệnh duy nhất.

Bật trên Railway (đặt biến, `railway up`) là việc cần câu cho phép riêng theo `CLAUDE.md`.
