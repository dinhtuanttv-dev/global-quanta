# T-050: ghi trước BT-BR-r1 (bẫy giảm BT-1, BT-2 và lọc độ rộng BR-1)

Ngày 18/12/2026. Trạng thái: **KHOÁ trước khi chạy**. Người dùng duyệt ngày 18/12 ("làm 4 việc T-046/T-047").

Tệp này và [prereg-run.mjs](prereg-run.mjs) được commit **trước** lần chạy đầu tiên. Băm SHA-256 của script ghi ở [HASH.txt](HASH.txt). Sau khi chạy, chỉ được sửa lỗi đã ghi sổ kèm băm mới. Đổi logic thì phải tạo id mới (BT-BR-r2) và chấm trên sổ tiến.

Nguồn định nghĩa: [t047/bay-giam-do-rong-chuoi-mo-hinh.md](../t047/bay-giam-do-rong-chuoi-mo-hinh.md) mục D, cùng các sửa ở [tu-nang-cap-pring.md](../tu-nang-cap-pring.md) mục 8. Các sửa đó là: một p chính cho mỗi giả thuyết, giả dược khớp độ trễ, BR-1 so danh mục.

## 1. Dữ liệu

- Snapshot `C:\Users\HP\ihs-r1-data\snap-2026-12-15-v2`, 267 mã. **Chỉ nạp nến ≤ 31/12/2021.** Không dùng 2022+ và không dùng giai đoạn khoá 2025+.
- Engine `pring/P4` trên main 82a22caf. Sự kiện lấy bằng `validate.extractEvents` trên phiên đạt `eligibility`, từ 01/01/2014, rồi `dedup` 20 phiên.
- **Bỏ họ `hs` ở cả hai vai** (tín hiệu mua và tín hiệu bán làm bối cảnh), vì họ này đã dùng trong IHS-r1 trên 2014–2021.
- Nhãn x là lợi suất vượt trội T+20 sau phí 0,6%: mở cửa T+1 tới đóng cửa T+20, trừ trung bình tập mã đủ điều kiện cùng ngày (`validate.excessOf`).
- Một sự kiện thuộc chặng chỉ khi phiên T+20 (theo lịch chung) còn nằm trong chặng. Mô phỏng PF cần T+61 trong chặng.

| Chặng | Khoảng | Vai trò |
|---|---|---|
| S1 | 2014-01-01 .. 2017-12-31 | lọc, áp quy tắc dừng |
| S2 | 2018-01-01 .. 2021-12-31 | xác nhận, Holm |

## 2. Giả thuyết (một phía)

| Mã | Nhóm thật | Đối chứng | p chính |
|---|---|---|---|
| BT-1 | Tín hiệu mua CONFIRMED có tín hiệu bán CONFIRMED cùng mã, trễ L = 1–20 phiên (lấy tín hiệu bán gần nhất) | Giả dược khớp độ trễ: ngày-mã đủ điều kiện t = b.t + L (L = 1–20) sau mỗi tín hiệu bán, **không** có tín hiệu mua Pring trong [t−20, t]. Trọng số = n_thật(L) / n_giả(L) | Chênh TB x (thật − giả dược), bootstrap tháng ghép 10.000 lần, hạt 20261218. p = tỷ lệ chênh ≤ 0 |
| BT-2 | Như BT-1, chỉ L = 1–5. Chọn sau khi xem 2022–2024 | Giả dược như trên, L = 1–5 | Như BT-1 |
| BR-1 | Danh mục lịch chỉ gồm tín hiệu mua có breadthChg10 > 0 | Danh mục lịch gồm mọi tín hiệu mua, cùng tháng, cùng phí | TB chênh tháng (có lọc − không lọc), bootstrap tháng. p = tỷ lệ TB ≤ 0 |

Định nghĩa cố định:
- **Độ rộng** br(d) = tỷ lệ mã đạt `eligibility` có đóng cửa > MA50 tại ngày d. breadthChg10(d) = br(d) − br(d − 10 phiên). Ngưỡng duy nhất là > 0, không dò.
- **Danh mục lịch** theo tháng vào lệnh:
  - mỗi tháng lấy tối đa 10 tín hiệu, ưu tiên GTGD TB20 cao hơn, rồi theo mã;
  - lợi suất tháng = TB x của các tín hiệu được lấy;
  - tháng không có tín hiệu = 0 (tiền mặt, tương đương thị trường trung tính).

## 3. Cổng ĐẠT (đủ cả bốn, xét ở S2)

1. Đúng dấu ở cả S1 và S2: chênh > 0 (BR-1: TB chênh > 0).
2. Qua Holm m = 3, α = 0,05, ngưỡng 0,0167 / 0,025 / 0,05 trên p chính của S2.
3. PF luật VN > 1 trên nhóm thật ở S2 (BR-1: nhóm giữ lại sau lọc). Mô phỏng dùng `simulateVnTrade`: dừng ở failLevel, mục tiêu T1, giữ tối đa 60 phiên. Đây là hàm hiện tại, chưa có sửa PR-0.
4. t Newey–West (trễ 3) của chuỗi danh mục lịch ≥ 2 ở S2.

## 4. Quy tắc dừng

- BT-1 **và** BT-2 cùng sai dấu ở S1: dừng họ bẫy giảm, p của chúng ở S2 tính là 1. Vẫn giữ m = 3.
- BR-1 sai dấu ở S1: dừng BR-1, p = 1.
- Cả ba trượt thì ghi "bẫy giảm và độ rộng không có lợi thế mua trên 2014–2021". Hai hướng này chỉ còn được hiển thị (Pring Insight) với nhãn "Mô tả, chưa kiểm định".

## 5. Kết quả được dùng thế nào

- ĐẠT ở đây **không** tự thăng hạng gì. Nó chỉ cho phép giả thuyết vào registry PRL-v1 với nhãn "ứng viên có bằng chứng lịch sử".
- Thăng hạng vẫn cần sổ tiến (mục 6) cộng câu cho phép đích danh của người dùng.
- Sai lệch đã biết:
  - thiên lệch sống sót: snapshot chỉ có mã còn niêm yết;
  - 2014–2021 là bán mù: T-046 đã chạy chẩn đoán tổng quát trên 2014–2021, nhưng chưa chia theo bẫy giảm hay độ rộng;
  - `meanVol` nhìn trước 3 phiên (`patterns.js:13`), chỉ ảnh hưởng điểm, không ảnh hưởng vòng đời.

## 6. Luật tiến (việc 2 của T-046/T-047, Claude chọn 18/12)

Chọn **gộp vào registry e-LOND** của PRL-v1 (đề xuất của tác nhân B), không chạy Holm 24 tháng riêng.

- **Lý do:** nếu chạy riêng, tổng sai lầm của cả dòng Pring lên khoảng 0,10. Gộp lại thì một sổ α chung, α = 0,05.
- **Suất e-LOND** γ = (0,25; 0,20; 0,15; 0,10; 0,10; 0,05 ×4), cấp theo ngày merge registry:
  - suất 1–3: ba giải pháp T-046;
  - suất 4–6: BT-1, BT-2, BR-1, chỉ khi ĐẠT ở đây hoặc người dùng cho vào thẳng sổ tiến.
- Mỗi suất chia α_j: 0,6 cho một lần nhìn cố định sau 24 tháng, 0,4 cho e-process aGRAPA chấm liên tục.
- Người dùng có thể đổi lựa chọn này trước khi merge registry (L4).
