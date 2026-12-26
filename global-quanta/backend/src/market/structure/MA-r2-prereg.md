# MA-r2: chạm đúng đường trung bình có hơn chạm một đường giả không — TIÊU CHÍ ĐẶT TRƯỚC (người dùng duyệt 2026-12-26)

Đăng ký mới, **không sửa MA-r1** (MA-r1 dừng ở cổng ghép cặp, chưa tính lợi suất). Lúc khoá, chưa ai tính hay xem lợi suất, xác suất
của MA-r1 / MA-r2. Đề xuất và lý do: `docs/ma-r1/MA-r2-de-xuat.md`.

**Công khai thiên lệch:** đã biết kết quả MTF v1–v3 (xem MA-r1-prereg). 2013–2020 đã là trong mẫu của MTF v3. Độ lệch đường giả `u`
được chọn **theo độ cân bằng** đo trên chính bộ này (không theo kết quả), trên một lần sinh ngẫu nhiên (seed 7).

## Vùng và đường giả
EMA và SMA khung ngày. Đường giả = MA × exp(±u): mỗi (mã, chiều) một `u` cố định cả giai đoạn, lấy đều trong khoảng, hai chiều đối
xứng (hai bộ đường giả cho mỗi mã). Bộ sinh: `rng(7)`, khởi tạo lại ở mỗi vùng, rút theo thứ tự tên tệp mã tăng dần, chiều + rồi −,
chỉ các mã có > 600 phiên.

| Vùng | Độ dài | u | Vai trò |
|---|---|---|---|
| 34–65 | 34, 50, 65 | 2–6% | xác nhận |
| 89–150 | 89, 100, 130, 150 | 3–8% | xác nhận |
| 180–220 | 180, 200, 220 | 3–8% | xác nhận |
| 8–21 | 8, 10, 13, 20, 21 | 3–8% | **chỉ mô tả** (trượt cổng cân bằng), không có phán quyết |

## Sự kiện (đường thật và đường giả dùng cùng một quy tắc)
- ATR14 (Wilder), mức và ATR lấy tại t−1. **Nạp:** một phiên trước đó có `close ≥ đường + 1·ATR`. **Chạm:** phiên đầu tiên sau khi
  nạp có `low ≤ đường + 0,25·ATR`; chạm xong phải nạp lại.
- Khử trùng theo (mã, vùng, bộ đường) nghỉ ≥ 10 phiên. Bộ đường = thật, giả chiều +, hoặc giả chiều −.
- Điều kiện (dữ liệu đến t−1): GTGD TB 20 phiên ≥ 10 tỷ, giá danh nghĩa ≥ 5.000, ≥ 600 phiên lịch sử.
- Sự kiện giả trùng (mã, phiên) với sự kiện thật của vùng thì **bỏ** (báo cáo số bỏ). Hai bộ giả cùng rơi vào một (mã, phiên) thì
  tính hai lần.

## Cổng cân bằng (không nhìn kết quả; chạy trước)
Trên 7 biến tại phiên t (r1, độ sâu, vị trí đóng, r5, r60 theo ATR[t−1]; ATR%; log GTGD20 — định nghĩa như MA-r1):
`|TB thật − TB giả| / độ lệch chuẩn của thật ≤ 0,1` cho **mọi** biến. Vùng trượt: CHƯA KẾT LUẬN, **không tính lợi suất vùng đó**.

## Giao dịch giả định (như nhau cho thật và giả)
- Mua mở cửa phiên kế t+1; bỏ sự kiện nếu mở cửa kịch trần, không có phiên kế, hoặc phiên kế cách t quá 14 ngày lịch.
- Bán đóng cửa t+10 (tính theo phiên của mã); kịch sàn thì dời, tối đa 10 phiên. Mã ngừng giao dịch: bán ở giá đóng cuối.
- Phiên bán vượt 2020-12-31 thì bỏ. Dữ liệu sau ngày này không được nạp.
- Trần/sàn tính từ giá tham chiếu và sàn theo phiên (`pa-ohlcv/raw`), công thức như MA-r1; thiếu giá tham chiếu thì coi là khớp được.
- Giá điều chỉnh cho MA, ATR, lợi suất; giá danh nghĩa cho lọc giá, thanh khoản, trần/sàn.

## Chỉ số chính
`vượt trội` = lợi suất sự kiện − TB lợi suất của mọi mã đủ điều kiện ngày t (cùng quy tắc mua bán).
`y = vượt trội / (ATR14[t] / close[t])`. **Δ = TB(y của sự kiện thật) − TB(y của sự kiện giả)**, gộp toàn bộ sự kiện của vùng.

Sai số: stationary bootstrap theo tuần của t (khối TB 4 tuần, 5.000 lần, seed 7), **lấy chung tuần cho thật và giả**, tính lại hiệu hai
trung bình mỗi lần. KTC 95% phân vị. p một phía = (số mẫu lặp Δ ≤ 0 + 1) / 5.001. **Holm** trên 3 vùng xác nhận (α = 0,05).

## ĐẠT (mỗi vùng xác nhận, đủ cả 6)
1. Δ > 0, cận dưới KTC > 0, p sau Holm ≤ 0,05.
2. Chênh vượt trội thật − giả ≥ **+0,5 điểm %** mỗi lệnh.
3. Vượt trội của sự kiện thật trừ phí 0,6% > 0, cận dưới KTC > 0.
4. Δ > 0 ở cả 2015–2017 và 2018–2020, và ở ≥ 4/6 năm.
5. Sự kiện thật: n ≥ 800, ≥ 150 ngày, ≥ 50 mã.
6. Qua cổng cân bằng.

Phán quyết: ĐẠT / KHÔNG ĐẠT; trượt cổng 5 hoặc 6 thì CHƯA KẾT LUẬN.

## Chỉ khi có vùng ĐẠT
- **Chọn đường:** với mỗi đường của vùng đạt, sự kiện của riêng đường đó (nghỉ 10 phiên) so với đường giả của chính nó (cùng hệ số);
  Δ_đường. Romano–Wolf bước xuống trên mọi đường của các vùng đạt, cùng cách lấy tuần, thống kê định tâm, chia độ lệch chuẩn
  bootstrap; α = 0,05. Đường qua được gọi là "hơn đường giả"; nhiều đường qua thì không xếp hạng "tốt nhất". Không đường nào qua thì
  chỉ kết luận ở mức vùng.
- **Phép phụ (1):** trong các vùng đạt, y của sự kiện thật có khối lượng cạn (KL[t] / TB20 trước đó ≤ 0,75) trừ khối lượng lớn (≥ 1,25),
  dùng khối lượng khớp lệnh (cổ phiếu); bootstrap lấy lại tổng và đếm của từng nhóm theo tuần.

## Định nghĩa chi tiết (khoá cùng tiêu chí)
- **Dữ liệu:** như MA-r1 kể cả "Sửa đổi" 1–2: `pit-ohlc/px` (gộp sha `40aa6096…1462`) và `pa-ohlcv/raw` (`72ec9022…9bbe`), sai sha thì
  dừng. Sự kiện 2015-06 → 2020-12. Mã được dùng: còn > 600 dòng sau khi bỏ dòng có low hoặc close ≤ 0 và cắt ở 2020-12-31; thứ tự
  theo `sort()` của tên tệp.
- **Đường giả:** `k = exp(±(lo + (hi−lo)·R()))`; một `k` cho mọi đường của (mã, vùng, chiều). Bảng `k` được lưu trong báo cáo; OOS và
  sổ ghi tiến dùng lại, mã mới sẽ có quy tắc đăng ký riêng.
- **Sự kiện:** mỗi đường có trạng thái nạp riêng, chạy từ đầu chuỗi; trong một phiên xét chạm trước, nạp sau; nạp so `close[s]` với
  `đường[s−1] + ATR[s−1]`. Gộp mọi đường rồi áp nghỉ `i − last ≥ 10`; phiên không đủ điều kiện không đặt lại đồng hồ.
- **Bỏ trùng:** khử trùng từng bộ trước, rồi bỏ sự kiện giả trùng (mã, phiên) với sự kiện thật đã khử trùng và đủ điều kiện.
- **Cổng cân bằng:** trên mọi sự kiện sau khử trùng và bỏ trùng, trước lọc mua bán, không ghép ngày; độ lệch chuẩn chia n. Kết quả
  `--check` của mã đã khoá quyết định, kể cả khi khác bảng đề xuất.
- **Tập so sánh:** TB mọi mã đủ điều kiện ngày t và giao dịch được (kể cả mã sự kiện), cùng quy tắc mua bán. Sau 10 phiên dời vẫn sàn
  thì bán ở đóng cửa phiên đó; thiếu sàn hoặc giá tham chiếu thì coi là khớp.
- **Thống kê:** danh sách tuần là hợp các tuần có sự kiện thật hoặc giả; seed 7 khởi tạo lại mỗi vùng; phân vị lấy chỉ số
  `floor(0,025·B)`, `floor(0,975·B)`. Tiêu chí 2 là hiệu TB vượt trội (%). Tiêu chí 3 là TB(vượt trội thật − 0,6). Tiêu chí 4 chia
  theo năm của t.
- **Phán quyết:** Holm luôn với m = 3, vùng trượt cổng gán p = 1. Xét cổng 6, rồi cổng 5 (đếm trên sự kiện thật sau lọc mua bán),
  rồi 1–4.
- **Chọn đường:** mỗi đường khử trùng và bỏ trùng theo chính đường đó, dùng `k` của vùng; `t = Δ/se_bootstrap`, phân phối của max
  `(Δ* − Δ)/se`, cùng tuần cho mọi đường.
- **Phép phụ:** khối lượng là `nmVolume`, TB20 lấy t−20…t−1; gộp các vùng đạt; đạt khi cận dưới KTC 95% > 0.

## Số phụ (báo cáo, không quyết định)
Xác suất chạm +1 ATR[t] trước −1 ATR[t] từ phiên t+4 đến t+10 (cùng nến = thua), thật trừ giả kèm KTC; MFE/MAE; số sự kiện bỏ; tỷ lệ
ngày trùng; Δ khi không bỏ sự kiện trùng; Δ riêng cho đường giả phía trên (+u) và phía dưới (−u); **độ nhạy:** Δ với 20 seed đường giả khác (8–27), chỉ báo cáo phân bố.

## Luật dừng
Không chạy lại với tham số khác. Không vùng nào ĐẠT thì không chọn đường, không chạy phép phụ. 2021–2026 chỉ chạy khi người dùng nói
"chạy OOS MA-r2 một lần". Sổ ghi tiến mới là bằng chứng sạch; vùng ĐẠT vẫn ghi "Mô tả, chưa kiểm định" cho tới khi sổ xác nhận.

## Giới hạn đọc kết quả
Nếu giá phản ứng theo một dải quanh MA chứ không đúng đường, Δ sẽ gần 0 dù vùng quanh MA vẫn có tác dụng. KHÔNG ĐẠT nghĩa là "chưa
thấy đúng đường MA hơn đường lân cận", không phải "đường MA vô dụng". Đường giả có thể gần một đường thật khác độ dài, và kỳ giữ
của sự kiện +u có thể chứa lần chạm đường thật, làm Δ lệch về 0.

**Số phép thử:** 3 (xác nhận) + tối đa 20 đường (chọn đường) + 1 (phụ).

## Sửa đổi
1. (2026-12-26, sau soát mã, TRƯỚC khi chạy; chưa tính lợi suất nào) 8–21 trượt cổng nên **không tính lợi suất, xác suất**; chỉ báo số
   đếm và độ lệch. Giải quyết chỗ hai câu "chỉ mô tả" và "vùng trượt không tính lợi suất" đọc được khác nhau.

## Kết quả (2026-12-26, chạy MỘT lần; mã ở commit 173770eb; số đầy đủ: `MA-r2-report.json`)
**Cả ba vùng xác nhận KHÔNG ĐẠT.** Không chọn đường, không chạy phép phụ. 8–21 không được tính. 2021–2026 chưa chạy.

| Vùng | Sự kiện thật / giả | Δ (ATR%) [KTC 95%] | Thật − giả, điểm % | Thật: vượt trội sau phí, % | Chạm +1 ATR trước: thật / giả |
|---|---|---|---|---|---|
| 34–65 | 3.119 / 4.447 | −0,051 [−0,135; 0,026] | −0,11 | −0,71 | 48,8 / 49,7 |
| 89–150 | 2.272 / 3.460 | −0,043 [−0,126; 0,044] | −0,12 | −1,06 | 47,4 / 47,8 |
| 180–220 | 1.503 / 2.508 | −0,092 [−0,227; 0,039] | −0,37 | −1,31 | 49,0 / 47,9 |

- Δ âm ở cả hai nửa của cả ba vùng; 20 seed đường giả khác (8–27) đều cho Δ âm; giữ lại sự kiện trùng cũng âm.
- Mô tả (cân bằng không được kiểm cho từng phía, không kết luận): đường giả phía trên (+u) cho kết quả tốt hơn đường thật, phía dưới
  kém hơn.
- Kiểm chéo độc lập (viết lại từ tiêu chí, không đọc mã): khớp số đếm và ba chỉ số, lệch ≤ 0,003 điểm %, khác 1 sự kiện giả do cách làm
  tròn kịch trần.
