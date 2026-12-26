# MA-r1: giá cổ phiếu Việt Nam có phản ứng riêng với đường trung bình không — TIÊU CHÍ ĐẶT TRƯỚC (người dùng duyệt 2026-12-26)

Soạn 2026-12-26. **Chưa chạy backtest nào, kể cả trên bộ phát triển.** Mới chỉ đếm số lần chạm. Sau khi người dùng duyệt, tiêu chí
không được sửa; mọi sửa đổi ghi ở mục "Sửa đổi" kèm lý do, ngày và kết quả trước/sau. Bảng ý tưởng: `docs/ma-r1/README.md`.

**Công khai thiên lệch:** đã biết MTF v2 (giai đoạn B, về gần MA chậm, vượt trội 20 phiên −0,96% ngoài mẫu; V4 −1,37%), MTF v2/v3
(cờ Quá đà +0,79%; phá vỡ nền giai đoạn 2 −2,80%; H2 chạm dải EMA21–50 kèm CHoCH −1,81%, n 47), MACD cắt lên −1,03%,
meta-labeling AUC 0,51. Giai đoạn 2013–2020 đã là trong mẫu của MTF v3; 2021–2026 đã bị các kiểm định trước nhìn.
**Không kết quả lịch sử nào của MA-r1 được coi là bằng chứng sạch.**

## Câu hỏi
Sau khi giá chạm một đường EMA/SMA từ phía trên, mua ở phiên kế tiếp có tốt hơn mua một cổ phiếu **cùng ngày, cùng kiểu nhịp giá,
nhưng không có đường nào ở đó** không?

## Đường
EMA và SMA khung ngày, chia **4 vùng** (đơn vị kết luận là vùng, không phải một độ dài):

| Vùng | Độ dài | Số đường |
|---|---|---|
| Ngắn | 8, 10, 13, 20, 21 | 10 |
| Vừa | 34, 50, 65 | 6 |
| Dài | 89, 100, 130, 150 | 8 |
| Rất dài | 180, 200, 220 | 6 |

180 và 220 được thêm để 200 có hàng xóm. EMA hạt giống = SMA của `n` nến đầu. ATR 14 (Wilder).
Tuần 10/20/30/40, WMA, VWMA, KAMA, AVWAP và phía kháng cự: **chỉ mô tả**.

## Sự kiện (phía hỗ trợ; biết được ở đóng cửa phiên t)
- **Nạp:** một phiên trước đó có `close ≥ MA[s−1] + 1·ATR[s−1]`.
- **Chạm:** phiên đầu tiên sau khi nạp có `low[t] ≤ MA[t−1] + 0,25·ATR[t−1]`. Nến đâm sâu vẫn tính (loại ra là chọn mẫu bằng thông
  tin biết sau). Không đòi điều kiện giá đóng cửa.
- **Khử trùng:** theo (mã, vùng), nghỉ ≥ 10 phiên. Một nhịp giảm chạm nhiều đường trong vùng chỉ tính một lần.
- **Tập đủ điều kiện** (chỉ dùng dữ liệu đến t−1): GTGD TB 20 phiên ≥ 10 tỷ, giá danh nghĩa ≥ 5.000, ≥ 600 phiên lịch sử (chung mọi
  đường; EMA220 lúc đó còn sót khoảng vài % trọng số hạt giống).

## Đối chứng chính
Mỗi sự kiện ghép **5 mã khác cùng ngày t** (lấy lại được), mà phiên t **không tới gần đường nào của vùng đang xét** (với mọi đường:
`low > MA + 1·ATR` hoặc `high < MA − 1·ATR`). Ghép theo láng giềng gần nhất trên các biến đã chuẩn hoá trong ngày:
lợi suất phiên t/ATR, độ sâu `(C[t−1] − L[t])/ATR`, vị trí đóng cửa trong biên, lợi suất 5 và 60 phiên /ATR, ATR%, log GTGD20.
Bắt buộc chênh |lợi suất t/ATR| ≤ 0,5 và |độ sâu| ≤ 0,5. Sự kiện có < 3 đối chứng bị loại và đếm riêng.

**Kiểm ghép cặp (được chạy trước, vì không nhìn kết quả):** tỷ lệ sự kiện bị loại ≤ 30% và chênh trung bình chuẩn hoá mỗi biến ≤ 0,1.
Không đạt thì vùng đó ghi **CHƯA KẾT LUẬN**, không nới ngưỡng.

## Giao dịch giả định
- Mua ở **giá mở cửa t+1**; mở cửa kịch trần thì coi như không mua được.
- Bán ở **đóng cửa t+10**; kịch sàn thì dời sang phiên bán được (tối đa 10 phiên). Huỷ niêm yết / ngừng giao dịch: lấy giá đóng cửa
  cuối cùng, **giữ mẫu**.
- MA, ATR, lợi suất dùng giá điều chỉnh; lọc giá, thanh khoản, trần/sàn dùng giá danh nghĩa. Trần/sàn **tính lại từ giá tham chiếu**
  theo sàn và giai đoạn (không dùng cột trần/sàn HOSE 2013–2015, có dòng lệch một phiên).
- Áp y hệt cho đối chứng.

## Chỉ số chính (một)
`Δ = (lợi suất sự kiện − TB lợi suất đối chứng) / ATR% tại t`, trung bình theo vùng.

Phụ (báo cáo, không quyết định): Δ tính bằng %; xác suất chạm +1 ATR trước −1 ATR kể từ phiên bán được đầu tiên và chênh so đối
chứng (cùng nến chạm cả hai = thua; hết hạn đếm riêng); lần chạm 1/2/3+; thủng rồi lấy lại; MFE/MAE; tách VN30-proxy (hạng GTGD),
biến động, thị trường tăng/giảm/đi ngang.

## ĐẠT (mỗi vùng, đủ cả 6)
1. Δ > 0, cận dưới KTC 95% > 0, qua **Holm** trên 4 vùng (α = 0,05).
2. Chênh tính bằng % ≥ **+0,5%** mỗi lệnh.
3. Lợi suất sự kiện trừ TB tập đủ điều kiện cùng kỳ, trừ phí 0,6%: > 0 và cận dưới KTC > 0.
4. Cùng dấu ở 2015–2017 và 2018–2020, và dương ở ≥ 4/6 năm.
5. n ≥ 800 sự kiện, ≥ 150 ngày, ≥ 50 mã.
6. Qua kiểm ghép cặp.

KTC: stationary bootstrap theo tuần (khối TB 4 tuần), 5.000 lần, seed 7, p một phía. Đường dịch ±1–3 ATR báo cáo làm độ nhạy.

**Một độ dài riêng** chỉ được gọi là "nổi trội" khi vùng của nó ĐẠT **và** qua SPA/Romano–Wolf trên 26 đường. Không thì chỉ kết luận
ở mức vùng; bảng từng độ dài là mô tả, không xếp hạng trên giao diện.

**Phép phụ (1, chỉ khi có vùng ĐẠT):** Δ nhóm khối lượng cạn (KL[t] / TB20 trước đó ≤ 0,75) trừ nhóm khối lượng lớn (≥ 1,25) > 0.

**Luật dừng:** không vùng nào ĐẠT thì không xếp hạng đường, không chạy phép phụ, không đổi tham số rồi chạy lại.

**Số phép thử:** 4 (xác nhận) + 26 (từng đường, qua SPA) + 1 (phụ) = 31. Các lát mô tả không được dùng để kết luận.

## Dữ liệu và chia mẫu
- `C:\Users\HP\gq-research\pit-ohlc\px`: 1.974 tệp JSON, từ 2013-01-02; cột
  `[ngày, adO, adH, adL, adC, close, nmValue, nmVolume, ceiling, floor, basic]`. Sàn theo phiên: `pa-ohlcv\raw`.
  Mã kiểm: SHA-256 của chuỗi nối các SHA-256 (hex) từng tệp, xếp theo tên =
  `40aa60967b8a12b22d2741602946936ea048a30e92461a61f1fe921c97ad1462`.
  Bộ VNDirect của MTF v3 (`c187ab…`) không còn trên máy; không tải lại.
- **DEV:** sự kiện 2015-06 → 2020-12 (cần 600 phiên làm nóng). Phép chính không khớp tham số nào nên không có vòng walk-forward;
  mọi mô hình có khớp tham số (nếu thêm sau) phải walk-forward với purge 13 phiên.
- **2021–2026:** chỉ tham khảo, chạy một lần khi người dùng nói đúng câu "chạy OOS MA-r1 một lần".
- **Sổ ghi tiến (bằng chứng sạch):** ghi từ ngày chốt (commit + sha dữ liệu + sha mã), chỉ thêm dòng; chấm một lần khi đủ ≥ 6 tháng
  **và** ≥ 200 sự kiện mỗi vùng. 200 sự kiện chỉ đủ xác nhận dấu hoặc hiệu ứng lớn. Chạy tự động trên Gateway cần cho phép riêng.

**Kiểm trước khi chạy:** giá điều chỉnh theo hệ số nhân (không phải cộng trừ); đối chiếu quy chế về biên độ, bước giá, T+3/T+2
(mốc 29/08/2022).

## Quyết định
- Vùng ĐẠT trên DEV = **ứng viên**. Giao diện vẫn ghi "Mô tả, chưa kiểm định" cho tới khi sổ ghi tiến xác nhận.
- Không vùng nào ĐẠT: ghi rõ "chưa thấy giá phản ứng riêng với đường trung bình"; đường trên biểu đồ chỉ mô tả xu hướng.
- Hiển thị (làm sau, sau cờ mặc định tắt): khối gấp trong bảng Nền giá với chênh so đối chứng, KTC, cỡ mẫu, kết luận bằng chữ
  (ĐẠT / KHÔNG ĐẠT / CHƯA KẾT LUẬN); không tô nổi, không xếp hạng.

## Cỡ mẫu (đã đếm) và sức phát hiện (ước tính)

| Vùng | Sự kiện DEV | Số ngày | Số mã | Chênh nhỏ nhất thấy được (ước tính) |
|---|---|---|---|---|
| Ngắn | 4.715 | 1.133 | 246 | 0,5–0,7% |
| Vừa | 3.150 | 986 | 230 | 0,6–0,85% |
| Dài | 2.283 | 914 | 199 | 0,7–1,0% |
| Rất dài | 1.509 | 716 | 174 | 0,9–1,2% |

Số đếm chưa trừ sự kiện không ghép được đối chứng. Cột cuối là **giả định** (độ lệch lợi suất 10 phiên 7%, hệ số thiết kế 2–4,
α 0,0125 một phía, công suất 80%), chưa đo. Vùng dài và rất dài khó đạt dù có hiệu ứng nhỏ thật.

Thời gian máy (ước tính từ lượt đếm 5 giây): dưới 30 phút cho toàn bộ DEV.

## Sửa đổi
1. (2026-12-26, sau khi duyệt, TRƯỚC khi viết mã kiểm định; chưa tính lợi suất hay xác suất nào) Làm rõ các chi tiết để ngỏ:
   - **Biến ghép cặp:** ATR = ATR14 tại t−1. r1 = (C[t]−C[t−1])/ATR; độ sâu = (C[t−1]−L[t])/ATR; vị trí đóng = (C−L)/(H−L) (H=L thì
     0,5); r5, r60 = (C[t]−C[t−5 | t−60])/ATR; ATR% = ATR/C[t−1]; log GTGD20 tính đến t−1. Chuẩn hoá z trên mọi mã đủ điều kiện trong
     ngày t; khoảng cách Euclid; lấy 5 mã gần nhất, không lấy chính mã đó; một mã có thể làm đối chứng cho nhiều sự kiện.
   - "Không tới gần đường": với mọi đường của vùng, `low[t] > MA[t−1] + ATR` hoặc `high[t] < MA[t−1] − ATR`.
   - `ATR% tại t` dùng để chia Δ = ATR14[t] / C[t] của mã sự kiện.
   - **Khớp:** ghép ở đóng cửa t, sau đó loại đối chứng không mua được ở t+1 (còn ≥ 3). Giá mở cửa danh nghĩa = adO × close / adC.
     Trần/sàn tính từ `basicPrice` và sàn theo phiên của `pa-ohlcv/raw` (biên HOSE 7%, HNX 10%, UPCoM 10% trước 01/07/2015, 15% sau;
     bước giá HOSE đổi 12/09/2016). Bán bị sàn khoá: đóng cửa ≤ giá sàn thì sang phiên sau, tối đa 10 phiên.
   - **Ranh giới DEV:** chỉ nhận sự kiện có phiên bán ≤ 2020-12-31; dữ liệu sau ngày này không được nạp vào phép tính. Mã ngừng giao
     dịch trước đó thì bán ở giá đóng cửa cuối cùng.
   - **Tập so sánh (tiêu chí 3):** TB mọi mã đủ điều kiện ngày t, mua và bán theo đúng quy tắc trên.
   - **Kiểm ghép cặp:** tỷ lệ bị loại = sự kiện có < 3 đối chứng / tổng sự kiện. Chênh chuẩn hoá mỗi biến = |TB (sự kiện − TB đối chứng
     của nó)| / độ lệch chuẩn của biến trên các sự kiện.
   - **Bootstrap:** theo tuần của ngày t; p một phía = tỷ lệ mẫu lặp có trung bình ≤ 0; Holm trên p của 4 vùng.
   - **Số phụ:** lần chạm = số sự kiện cùng vùng của mã trong 60 phiên trước + 1 (1, 2, 3+); "thủng rồi lấy lại" = trong t+1…t+10 có
     đóng cửa < đường chạm − ATR rồi đóng cửa lại trên đường; MFE/MAE theo ATR từ giá mua, t+1…t+10; xác suất ±1 ATR tính từ phiên bán
     được đầu tiên (mua t+1 thì từ t+4 với T+2,5 của giai đoạn DEV) đến t+10; biến động = tam phân ATR% trong ngày; VN30-proxy = hạng
     GTGD20 trong ngày (≤30, 31–100, còn lại); thị trường = VNINDEX so SMA200 và độ dốc 20 phiên của SMA200.
   - **Đường dịch (độ nhạy):** đường + δ·ATR, |δ| ~ đều [1;3], dấu ngẫu nhiên, cố định theo (mã, quý), seed 7.
2. (2026-12-26, kiểm dữ liệu trước khi chạy) Giá điều chỉnh của `px` theo hệ số nhân (tỷ lệ mở/đóng khớp giá danh nghĩa ở ≥ 99,8%
   dòng mỗi năm). Công thức trần/sàn khớp cột của HOSE 2017–2020 ở ≥ 99,8% dòng. Mốc 12/09/2016 và 29/08/2022 lấy theo mã sẵn có của dự
   án, chưa đối chiếu được văn bản của sở.

## Kết quả (2026-12-26)
**Cả bốn vùng: CHƯA KẾT LUẬN** vì trượt kiểm ghép cặp. Theo luật đã khoá: không nới ngưỡng, **không chạy `--run`**; chưa ai tính hay
xem lợi suất, xác suất nào của MA-r1. Lệnh: `node scripts/ma-r1-validate.mjs <gq-research> --check` (sha `pa-ohlcv/raw` gộp
`72ec9022ee3ad9fbff44ec730af8dff3724ac20300055d7856370568e250b9be`).

| Vùng | Sự kiện | Bị loại (ngưỡng ≤ 30%) | Biến lệch > 0,1 |
|---|---|---|---|
| 8–21 | 4.718 | 75% | r5 1,02 · ATR% 0,25 · độ sâu 0,14 · vị trí đóng 0,14 |
| 34–65 | 3.153 | 25% | r5 0,27 · độ sâu 0,18 |
| 89–150 | 2.283 | 22% | r60 0,26 · độ sâu 0,19 · r5 0,11 |
| 180–220 | 1.510 | 19% | độ sâu 0,19 · r60 0,15 |

Đã thử thêm ba cách ghép chặt hơn hoặc có trọng số (chỉ đo độ cân bằng, ngoài tiêu chí): không cách nào đạt cả hai điều kiện ở vùng
nào. Nguyên nhân: mã "không gần đường nào" vốn có nhịp giá khác mã vừa chạm đường.
