# T-269 · Rà soát ngược bảng Nền giá và ý tưởng nâng cấp (27/12/2026)

Số dưới đây là **thống kê mô tả**, chạy đúng bộ tính `engine.ts` trên giá điều chỉnh 2013–2020 (`gq-research`), không phải kiểm định và không phải lợi thế lãi.

## Điểm yếu đã đo / đã kiểm trong mã
1. Nền thất bại bị xoá im lặng (`engine.ts:229`): 732 nền đủ 4 tuần của 103 mã thanh khoản, 524 (71,6%) phá lên, 208 (28,4%) mất; bảng chỉ liệt kê 524 nền phá lên.
2. Cắt lỗ tham chiếu (đáy nến − 0,5 ATR) bị xuyên trung bình 7,5 phiên một lần, cách giá trung vị 2,0%, nửa số phiên dưới 2%.
3. "Đang có nền" không nói vị trí: trong 11 mã / chỉ số đang có nền ngày 25/12, 8 ở một phần ba dưới của nền. VN-Index ở 4% bề cao nền, cách đáy 1,1%.
4. `StepMap.tsx:35` kéo vạch cắt lỗ mới nhất về tận đầu nền.
5. Nhiều lệnh khác giá hỏng: ô "Sai khi" in mức cao nhất (`mineCalc.ts:30`) nhưng tiền tính theo từng mức riêng.
6. Mốc +20% / +30% (`engine.ts:214`) tính là đã chạm kể cả sau khi đã giảm sâu. Sau 465 lần phá vỡ, 60 phiên: +20% trước 38,3%, −8% trước 43,4%.

## Kết cục theo tình trạng (phá lên trước khi mất, 2014–17 / 2018–20, 1.226 nền)
| Độ sâu tới lúc đó | Giá ở 1/3 dưới | 1/3 giữa | 1/3 trên |
|---|---|---|---|
| dưới 15% | 77 / 62 | 84 / 76 | 93 / 87 |
| 15–25% | 62 / 44 | 75 / 58 | 92 / 82 |
| 25–50% | 36 / 21 | 48 / 35 | 78 / 66 |

Gần pivot thì dễ chạm pivot là điều cơ học; lợi suất 20 phiên trung vị chỉ 0–2,5%.

## Hạn sống của nền
Nền mất khi giai đoạn rời 2/3, tức SMA150 dốc dưới −2% trong 20 phiên. Giả sử giá đứng yên thì tính được chính xác số phiên còn lại (phép tính, không phải dự báo).
25/12/2026: VN-Index 4 phiên (nối nến phẳng vào bộ tính ra cùng số), ACB 17, TCB 30, VPB 31, SSB 78; VIC, HDB, SAB, STB, VNM, VJC trên 150.
Tại phiên thứ 30 của nền, giá ở nửa dưới: hạn ≤ 40 phiên phá lên 29% / 19% (n 17 / 16, rất ít); hạn > 80: 65% / 47% (n 417 / 266).

Hiệu năng 750 nến: nền D+W 1,5 ms, thang 1,7 ms, bản đồ 0,01 ms.

## Bản mẫu đợt 1 (`mau-T269/index.html`)
Giá thật VN-Index, VIC, ACB, TCB tới 25/12/2026. Hạn sống đối chiếu với `engine.ts` (nối 150 nến phẳng) ở 5 mức giá mỗi mã: 20/20 khớp. Số nền phá lên của sổ đời nền khớp `doc.bases` ở cả bốn mã.
Bộ tính KHÔNG có mức giá nào làm hỏng nền ngay (thủng đáy chỉ làm nền sâu thêm), nên bản mẫu dùng đáy nền, hạn sống và "giá cần đứng từ X để còn nền sau 20 phiên" thay cho một mức hỏng.
