# MA-r3: điểm xu hướng từ nhiều đường trung bình — TIÊU CHÍ ĐẶT TRƯỚC (khoá 2026-12-26)

Người dùng giao 26/12. **Viết sau khi đã biết MA-r2 và RANK-r1 không đạt** (và MTF v1–v3, MA-r1). Lúc khoá, chưa ai tính IC hay lợi
suất nào của MA-r3. Sau commit khoá, không siết cũng không nới bất kỳ cổng nào; lỗi mã sửa cho khớp tài liệu này. Kết quả sức kiểm và
kết quả chạy chỉ được điền vào phụ lục. Phản biện và lý do nhận/bác: `docs/ma-r3/01_PHAN_BIEN.md`.

S0 về bản chất **gần với động lượng** (đổi cách đo); G3 và G3b kiểm đúng chuyện đó. Khác RANK-r1: không huấn luyện S0, dấu chốt trước,
có khối lượng theo dấu, dữ liệu 2014–2020 gồm mã đã huỷ. Một phần trùng họ tín hiệu với RANK-r1 (`ma50Gap`, `valRatio`) và Radar.

## 1. Câu hỏi
1. S0 có xếp hạng được cổ phiếu Việt Nam trong 20 phiên tới không?
2. Mua nhóm điểm cao có lãi hơn rổ chung sau phí không, và hơn động lượng 6-1 không?
3. (Mô tả) Đường nào, EMA hay SMA, đi cùng lợi suất rõ nhất?

## 2. Dữ liệu
- `gq-research/pit-ohlc/px` [ngày, adO, adH, adL, adC, close, nmValue, nmVolume, ceil, floor, basic] (gộp sha `40aa6096…1462`);
  `gq-research/pa-ohlcv/raw` [ngày, o, h, l, c, basic, ceil, floor, nmVolume, nmValue, sàn] (`72ec9022…9bbe`); lịch phiên là
  `pit-ohlc/VNINDEX.json`; trạng thái huỷ niêm yết `pit-2026-11-12/stocks.json`. Sai sha thì dừng.
- **Cắt mọi nguồn sau 2020-12-31 ngay khi nạp**, trước mọi phép tính.
- Phiên của mã = dòng có giá > 0 và nmVolume > 0. SMA, ATR, đếm 252 phiên tính trên phiên của mã. Lợi suất 20 phiên tính theo lịch thị
  trường. Dòng giá ≤ 0 coi là thiếu. ATR dùng `H' = max(O,H,L,C)`, `L' = min(O,H,L,C)` giá điều chỉnh.
- Không lọc theo ngày niêm yết / huỷ; vòng đời lấy theo dòng dữ liệu. Không có dữ liệu đình chỉ.
- **Rổ tại t:** trung vị nmValue trên 60 phiên lịch gần nhất kể cả t (phiên mã không khớp tính 0) ≥ 5 tỷ; ≥ 252 phiên của mã kể cả t;
  có khớp tại t; mọi phần của điểm tính được. Dưới 60 mã: kỳ đó không có IC, sổ giữ nguyên.

## 3. Điểm (đóng cửa t). Khoảng cách = (adC − SMA_L) / ATR14
ATR14 Wilder, mồi bằng TB 14 TR đầu; SMA gồm t.

| Phần | Công thức | Dấu | Trong S0 |
|---|---|---|---|
| V | TB khoảng cách L = 50, 100 | + | có |
| D | TB khoảng cách L = 150, 200 | + | có |
| K | Σ(dấu(adC − adC trước) × nmValue) / Σ nmValue, 126 phiên của mã (đứng giá = 0) | + | có |
| N | TB khoảng cách L = 5, 10, 20 | chưa rõ | chỉ S1 |
| G | ln(TB20 / TB200 của nmValue) | chưa rõ | chỉ S1 |

Mỗi phần đổi thành hạng trong rổ ngày đó: `(hạng trung bình khi hoà − 1)/(N − 1)`. **S0 = TB đều hạng V, D, K.**
- **mom6_1** = ln(C[e−21] / C[e−126]), e là vị trí phiên của mã (như RANK-r1); chỉ mượn tín hiệu, không trần ngành.
- **S1:** mỗi ngày quyết định, hồi quy OLS có hằng số lợi suất nhãn lên 5 hạng đã trừ 0,5; lấy TB vector hệ số của tối đa 36 ngày quyết
  định **cùng lệch** gần nhất có nhãn kết thúc trước t (tối thiểu 24); chia tổng trị tuyệt đối; S1 = 0,5 × vector đó + 0,5 × (⅓,⅓,⅓,0,0).
- Đối chứng: mom6_1; rổ chung chia đều; S0 bỏ K (= TB hạng V, D).

## 4. Lịch, nhãn, IC
- t0 = phiên lịch đầu tiên rổ ≥ 60 mã. Ngày quyết định = t0 + 20k + j, j ∈ {0, 5, 10, 15}. **Một kỳ k** gồm 4 ngày đó; chỉ giữ kỳ đủ
  cả 4 IC và nhãn kết thúc ≤ 2020-12-31. Không coi 4 ngày là 4 mẫu độc lập.
- **Nhãn:** y = adO[t+21] / adO[phiên khớp đầu tiên trong t+1…t+20] − 1 (t+k theo lịch). Không khớp phiên nào trong cửa sổ: y = 0. Không
  khớp tại t+21: dùng adC phiên khớp cuối trước đó. Mã huỷ: giá đóng cuối; biến thể độ nhạy nhân giá thoát với 0,7.
- IC = Pearson trên hạng (hoà lấy hạng TB) giữa điểm và y, mọi mã của rổ. IC_k = TB 4 IC.

## 5. Danh mục
Bốn sổ, sổ j quyết định tại t0 + 20k + j. Khớp **giá mở t+1**.
- K = floor(0,2 N); giữ mã đang nắm có thứ hạng ≤ floor(0,4 N), ưu tiên điểm cao, tối đa K; bù mã mới điểm cao nhất cho đủ K. Hoà điểm:
  mã tăng theo ABC. Mục tiêu mỗi mã = NAV/K (NAV tính tại giá mở t+1). Bán trước mua; thiếu tiền thì co đều lệnh mua; tiền không lãi.
  Không giới hạn ngành, không lô (số lượng lẻ).
- **Kịch trần / sàn:** HOSE, HNX: `adO[t]/adC[phiên trước của mã] − 1` ≥ biên − 0,5 điểm % thì không mua được, ≤ −(biên − 0,5 điểm %) thì
  không bán được (biên HOSE 7%, HNX 10%). UPCoM: giá mở danh nghĩa (adO × close/adC) so cột ceil/floor của raw; thiếu cột thì không chặn.
- Không mua được: giữ tiền, không thay mã, không thử lại. Không bán được (sàn hoặc không khớp): giữ, thử lại mỗi phiên tới kỳ sau, khi
  đó mục tiêu mới thay lệnh cũ.
- Thời hạn thanh toán: giữ ≥ 20 phiên nên không bao giờ ràng buộc; tiền bán dùng mua ngay trong phiên.
- Huỷ niêm yết (status delisted và hết dòng dữ liệu): thanh lý ở adC cuối vào phiên lịch kế, có phí. Ngừng giao dịch khác: giữ ở giá cuối.
- **Phí:** 0,3% × giá trị mỗi lệnh khớp (mua và bán), kể cả lần mua đầu. Độ nhạy 0,2% và 0,5%. Đối chứng dùng đúng bộ máy này (rổ
  chung: mục tiêu 1/N).
- **Mức đảo một chiều** mỗi lần cân = (giá trị mua + bán)/(2 × NAV), bỏ lần đầu.
- **Chuỗi lợi suất:** NAV ngày định giá theo adO; lợi suất ngày = TB 4 sổ, tính từ khi cả 4 đã vào lệnh; ghép khối 20 phiên không chồng
  theo lưới sổ 0 (khối cuối thiếu thì bỏ). Lợi suất đơn.

## 6. Sai số
Stationary bootstrap vòng tròn trên chuỗi kỳ: bắt đầu ngẫu nhiên, mỗi bước xác suất 1/6 nhảy, không thì i+1; `rng` của `ml.js`, seed
20261226, 10.000 lần, một bộ chỉ số chung cho mọi chuỗi cùng độ dài. Phân vị q = phần tử floor(q × 10.000) đã sắp. Báo thêm khối 3 và
12 (không quyết định).

## 7. Cổng sức kiểm (chạy sau khi khoá, trước khi chạy kết quả)
Chỉ xuất số kỳ, sai số chuẩn (SE = max(SE bootstrap, sd/√n)) và mức phát hiện nhỏ nhất (80%); không in, không lưu trung bình.
- IC: MDE = 2,80 × SE. **> 0,05 thì DỪNG.**
- S0 − rổ chung: MDE = 2,49 × SE. Chỉ ghi lại; nếu lớn hơn 0,8% mỗi kỳ thì ghi trước rằng G2 có thể trượt vì thiếu mẫu.

## 8. Cổng và phán quyết
| Cổng | Qua khi |
|---|---|
| G1 (chính) | IC_k trung bình của S0: cận dưới KTC 95% (phân vị 2,5%) > 0 |
| G2 | S0 − rổ chung sau phí: phân vị 5% > 0 |
| G3 | S0 − mom6_1 sau phí: trung bình > 0 và tỷ lệ mẫu lặp > 0 đạt ≥ 80% |
| G3b | IC của phần dư (hạng S0 hồi quy chéo mỗi ngày lên hạng mom6_1): cận dưới KTC 95% > 0 |
| G4 | IC trung bình S0 và TB(S0 − rổ) đều > 0 ở cả hai nửa (nửa đầu = floor(n/2) kỳ đầu) |
| G5 | IC thật > phân vị 95 của cả hai giả dược, mỗi loại 500 lần: (a) xáo điểm giữa các mã trong từng ngày; (b) giả dược bền `z_t = φ z_{t−1} + √(1−φ²) ε` theo ngày quyết định, φ = TB tương quan hạng S0 giữa hai ngày quyết định liền nhau |
| G6 | TB mức đảo một chiều của từng sổ ≤ 60% (báo thêm cực đại) |

Thứ tự: sức kiểm → trượt G1 hoặc G5: **KHÔNG ĐẠT**, dừng hướng → trượt G2: **xếp hạng được, chưa chứng minh vượt rổ sau phí, chỉ mô
tả** → trượt G3 hoặc G3b: **chưa chứng minh hơn mom6_1, không dùng điểm MA** → trượt G4 hoặc G6: **CHƯA KẾT LUẬN** → qua hết: **ĐẠT
DEV** (chưa phải đã kiểm định). S1 chỉ được nêu hơn S0 khi cận dưới KTC 95% của hiệu IC > 0 (trên các kỳ chung); S1 không cứu S0.

**Số phép thử xác nhận:** 1 (S0). Kết quả mô tả không được dùng để đổi S0 hay đề cử đường trên cùng DEV.

## 9. Phần mô tả (không phán quyết, ghi "Mô tả, chưa kiểm định")
1. IC riêng (khoảng cách tới đường / ATR14) của SMA và EMA, L = 5, 10, 20, 34, 50, 65, 100, 150, 200 (18 đường; EMA hệ số 2/(L+1), mồi
   SMA_L). Model Confidence Set mức 10%, thống kê T_max, tổn thất = −IC_k, cùng bootstrap: ra nhóm không phân biệt được với tốt nhất.
2. Bỏ lần lượt V, D, K: hiệu IC và hiệu TB lợi suất so S0, kèm KTC 95%.
3. Hệ số S0 khi hồi quy chéo y lên hạng S0 và hạng mom6_1 (TB theo kỳ, KTC).
4. Năm mức điểm S0 (ngũ phân vị): tỷ lệ y > trung vị rổ, KTC 95%, cỡ mẫu, tần suất nền.
5. Tách thanh khoản (trên / dưới trung vị GTGD60 của rổ) và VN-Index trên / dưới SMA200: IC của S0, BH-FDR q = 0,10 trên 4 lát.
6. Báo cáo: số mã mỗi năm, số mã huỷ trong rổ, tỷ lệ thiếu, số lệnh không khớp, độ nhạy phí và huỷ.

## 10. Không làm
Không chạy 2021–2026 (cần người dùng nói "chạy OOS MA-r3 một lần"). Không đổi định nghĩa để qua cổng. Sau KHÔNG ĐẠT không chuyển S1
hay một đường ở mục mô tả thành ứng viên trên cùng DEV. Không gộp PR, không triển khai.

## Đã sửa gì so với bản đề xuất
Không đổi câu hỏi, S0, hay nới cổng. Siết: thêm G3b; G5 thêm giả dược bền; khoá tiêu chí **trước** khi đo sức kiểm. Chốt định nghĩa: lịch
phiên, nhãn mở-mở, 4 sổ và cách ghép, sổ tiền, phí theo lệnh khớp, kịch trần/sàn theo giá điều chỉnh (cột `basic` hỏng ở một số ngày),
ATR, hạng, bootstrap. G6 đọc là trung bình từng sổ. Tín hiệu đầu tiên khoảng 01/2014, không phải 2013.

## Phụ lục: sức kiểm và kết quả
### Cổng sức kiểm (26/12/2026, `scripts/ma-r3.mjs <gq-research> --power`, mã ở commit 847f95c3)

| Chuỗi | Số kỳ | SE | MDE | Ngưỡng | Kết quả |
|---|---|---|---|---|---|
| IC của S0 | 86 | 0,02345 | **0,0657** | ≤ 0,05 | **KHÔNG QUA** |
| S0 − rổ chung | 85 khối | 0,00332 | 0,83% mỗi kỳ | 0,8% (chỉ cảnh báo) | G2 có thể trượt vì thiếu mẫu |

**Phán quyết: DỪNG ở cổng sức kiểm (mục 7). Kiểm định DEV không chạy.** Chưa ai tính hay xem IC, lợi suất, giả dược hay phần mô tả
(mục 9) của MA-r3 trên dữ liệu thật. Đây không phải "S0 không có tác dụng": mẫu 2014–2020 không đủ để phân biệt IC dưới khoảng 0,066.
Ước tính (giả định phương sai giữ nguyên): cần khoảng 148 kỳ, tức thêm chừng 5 năm, để MDE xuống 0,05.

Số liệu kèm theo: tín hiệu đầu 13/01/2014; 348 ngày quyết định, không ngày nào thiếu 60 mã; trung vị số mã mỗi năm 74–133; 27 mã đã
huỷ niêm yết từng nằm trong rổ. Dòng giá bị loại khoảng 41%, gần như toàn bộ là phiên không khớp (chỉ 7 dòng có khớp nhưng giá hỏng).
