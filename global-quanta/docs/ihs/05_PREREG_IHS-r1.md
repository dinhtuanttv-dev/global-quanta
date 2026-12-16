# IHS-r1 — Đăng ký trước: Vai đầu vai ngược (`ihs-1.0.0`)

- **Ngày đăng ký:** 16/12/2026, viết **trước** khi viết script backtest và trước khi xem bất kỳ con số lợi nhuận nào.
- **Engine:** `backend/src/market/strategies/ihsV1.js`, `ihs-1.0.0`, tại commit `9f4cad58` (nhánh `research/ihs-r1`). Đặc tả: [04_DAC_TA_IH2.md](04_DAC_TA_IH2.md) (bản 2, có §12).
- **Trạng thái:** ĐÃ CHẠY 16/12/2026. Bộ kiểm tra **KHÔNG ĐẠT** (cổng b, c), xem [06_KET_QUA_IHS-r1.md](06_KET_QUA_IHS-r1.md). Quy tắc dừng §10: `ihs-1.x` giữ nhãn mô tả vĩnh viễn; bộ khoá không chạy.
- Sau khi tệp này được commit, mọi thay đổi quy tắc ở §3–§8 phải là bản đăng ký mới (IHS-r2), có lý do ghi trước.

## 1. Câu hỏi và giả thuyết

**Giả thuyết chính (quyết định nhãn): IHS-H1.** Mua khi giá đóng cửa vượt đường cổ × 1,03 theo quy tắc Kibar (§5), dừng lỗ loại 3 (LAST FULL DAY), mục tiêu chiều cao mẫu, thì sau phí và thuế có lợi suất vượt VN-Index dương, và tốt hơn mua ngẫu nhiên trên cùng mã với cùng thời gian giữ.

**Giả thuyết phụ (chỉ mô tả, không đổi quy tắc, hiệu chỉnh Holm cho 4 phép thử):**

| Mã | So sánh trên cùng tập lệnh của bộ kiểm tra |
|---|---|
| IHS-H2 | Tiếp diễn so với Đáy (bỏ nhóm Khác) |
| IHS-H3 | Dừng lỗ loại 3 so với loại 2 và loại 4 (chạy lại mô phỏng với từng loại; so loại 3 với loại tốt hơn trong hai loại kia) |
| IHS-H5 | Đường cổ ngang hoặc dốc lên (`slopeRatio ≥ 0`) so với dốc xuống |
| IHS-H8 | KL phiên phá vỡ ≥ 1,5× TB50 so với < 1,5× |

**Ngoài phạm vi IHS-r1:** IHS-H4 (lọc 3% so với đóng cửa trên đường cổ; cần biến thể bộ dò), IHS-H6 (RS), IHS-H7 (mẫu thất bại làm tín hiệu bán).

## 2. Những gì đã thấy trước khi đăng ký (khai đủ)

- 258 chart Tech Charts (IH0). Đây là nguồn quy tắc, không phải dữ liệu Việt Nam.
- **Chuỗi tổng hợp** trong test (`backend/test/ihsV1.test.js`).
- **Đếm trên ảnh chụp WY-r2** (21 mã, 2013 → 04/12/2026, **có cả giai đoạn 2025+**): 150 phá vỡ, chia theo loại và biến thể. Chỉ đếm số lượng, không tính lợi nhuận. Dùng để sửa bộ nhận biến thể Complex (quá lỏng, 79% → 39%).
- **Đếm bộ phát triển** (267 mã, dữ liệu chỉ tới 31/12/2021): 871 phá vỡ, 430 khi áp G7 xấp xỉ. Tỉ lệ KL ≥ 1,5× là 79%. Chỉ đếm (đặc tả §12.2). Dẫn tới sửa luật phá vỡ `C[bo] > C[bo−1]` (§12.1), là sửa hình học, không theo lợi nhuận.
- **Chưa xem:** bất kỳ lợi nhuận, lợi suất vượt hay tỉ lệ thắng nào của IHS trên dữ liệu Việt Nam, ở mọi giai đoạn.

## 3. Engine và lưới tham số

- Bộ dò `detectIhs(S, t, { breakoutOnly: true })` đúng như tại commit trên. Script được phép thêm một tuỳ chọn truyền tham số lưới (ví dụ `opts.cfg`). Khi không truyền, kết quả phải giống hệt bản hiện tại; điều này phải có test trước khi chạy.
- **Lưới khai trước, 6 tổ hợp** (đặc tả §8.4). Mọi tham số khác giữ như `IHS`:

  | Tổ hợp | G3 (`headDepthMin`) | Ngưỡng zigzag bậc Trung |
  |---|---|---|
  | A1 | 6% | `max(5%, 2,5 × ATR%)` |
  | A2 (mặc định) | 8% | `max(5%, 2,5 × ATR%)` |
  | A3 | 10% | `max(5%, 2,5 × ATR%)` |
  | B1 | 6% | `max(7%, 3 × ATR%)` |
  | B2 | 8% | `max(7%, 3 × ATR%)` |
  | B3 | 10% | `max(7%, 3 × ATR%)` |

- Bậc Lớn giữ nguyên `max(10%, 4 × ATR%)`.

## 4. Dữ liệu

- **Nguồn cổ phiếu:** VNDirect `v4/stock_prices`, cùng URL và cùng cách làm sạch như `fetchVndStockAdjusted` (`backend/src/market/elliott/history.js`). Giữ các trường:
  - `adOpen/adHigh/adLow/adClose`: giá điều chỉnh, dùng cho hình học và lợi nhuận;
  - `nmVolume`: khối lượng;
  - `nmValue`: giá trị khớp lệnh danh nghĩa (VND), dùng cho G7;
  - `floor`: sàn tại ngày đó, dùng cho biên độ trần.
- **Nguồn VN-Index:** Gateway `/api/market/elliott/history?symbol=VNINDEX&tf=D` (DNSE trước 2017, VNDirect sau), đọc một lần.
- **Universe:** 267 mã trong `scanner:universe` của Gateway ngày 16/12/2026. Danh sách được lưu và băm. Không thêm, không bớt.
- **Chụp một lần:** từ 2013-01-01 tới phiên đã đóng gần nhất trước ngày chụp. Lưu ngoài repo, có mã băm SHA-256 của từng tệp và của cả bộ. Mã băm được ghi vào §11 bằng một commit riêng **trước** khi chạy bộ kiểm tra.
- **Kiểm tính hợp lệ:**
  - giá > 0, `H ≥ max(O, C)`, `L ≤ min(O, C)`;
  - ngày tăng dần, không trùng;
  - đếm và báo số phiên bị loại.
- **Cắt theo giai đoạn:** mỗi lần chạy chỉ nạp dữ liệu tới ngày cuối của giai đoạn đó. Lệnh còn mở tới ngày cuối thì đóng cưỡng bức ở giá đóng cửa ngày cuối và được đếm riêng. Không có kết quả nào của giai đoạn trước dùng giá của giai đoạn sau.

| Giai đoạn | Ngày phá vỡ `bo` | Dữ liệu nạp tới | Dùng để |
|---|---|---|---|
| Phát triển | 2013-01-01 → 2021-12-31 | 2021-12-31 | Chọn một tổ hợp lưới (§7) |
| Kiểm tra | 2022-01-01 → 2024-12-31 | 2024-12-31 | Cổng IHS-r1 (§8), chạy **đúng một lần** |
| Khoá | 2025-01-01 → nến cuối đã chụp | nến cuối | §9, chạy **đúng một lần**, cần câu cho phép đích danh |

- Hình học được dùng mọi dữ liệu trước `bo`, kể cả dữ liệu thuộc giai đoạn trước.

## 5. Tín hiệu và giao dịch (khoá)

- **Tín hiệu:** phiên `t` có `detectIhs(S, t, { breakoutOnly: true })` trả `BREAKOUT` (đặc tả §6, có điều kiện `C[bo] > C[bo−1]`).
- **G7 chính xác:** trung vị `nmValue` của 20 phiên kết thúc tại `bo` ≥ 3 tỷ đồng danh nghĩa. Thiếu `nmValue` trong cửa sổ thì không có tín hiệu.
- **Khử trùng:**
  - mỗi cặp (mã, `i_hd`) tối đa một lệnh;
  - mỗi mã tối đa một vị thế mở; tín hiệu đến khi đang có vị thế thì bỏ.
- **Vào lệnh:**
  - `e = bo + 1`, mua ở `O[e]`, chỉ khi `O[e] ≤ trigger × 1,05`. Ngược lại bỏ (EXTENDED).
  - **Khoá trần:** `L[e] = H[e]` và `C[e] ≥ C[e−1] × (1 + biên độ − 0,005)` thì không khớp, thử `e + 1`, tối đa 2 phiên, sau đó bỏ. Mỗi phiên thử lại vẫn phải thoả điều kiện vùng mua.
  - Biên độ theo `floor` ngày `e`: HOSE 7%, HNX 10%, UPCOM 15%. Giá trị lạ thì dùng 7% và đếm.
- **Mức giá:** đóng băng tại `bo` (đặc tả §6). Dừng lỗ chính là **loại 3**. Mục tiêu = `neck(bo) + depth(i_hd)`.
- **Bán sớm nhất:** lệnh vào trước 29/08/2022 bán sớm nhất ở `O[e+3]`; từ 29/08/2022 bán sớm nhất ở `C[e+2]`. Điều kiện thoát nào xảy ra trước mốc này thì bán ở đúng mốc này, với giá của mốc.
- **Thoát:** xét theo từng phiên kể từ mốc bán sớm nhất, điều kiện đến trước thắng.
  1. `H ≥ mục tiêu`: bán ở `max(O, mục tiêu)` phiên đó. Xét trước dừng lỗ trong cùng phiên.
  2. `C < dừng lỗ`: bán ở `O` phiên sau.
  3. Hết thời gian `min(2 × (bo − i_ls), 180)` phiên kể từ `e`: bán ở `C` phiên cuối.
- **Chi phí:** mua 0,15% phí + 0,1% trượt; bán 0,15% phí + 0,1% trượt + 0,1% thuế. Lợi nhuận ròng `r = (P_bán × (1 − 0,0035)) / (P_mua × (1 + 0,0025)) − 1`.
- **Tỉ trọng:** bằng nhau mỗi lệnh. Không giới hạn số mã cùng lúc.

## 6. Đo lường

- **Lợi suất vượt mỗi lệnh:** `x = r − b`. Ở đây `b` là lợi suất VN-Index từ giá đóng cửa phiên `e − 1` tới giá đóng cửa phiên bán (bán ở giá mở cửa thì lấy phiên trước đó). Thiếu chỉ số đúng ngày thì loại lệnh và đếm.
- **Danh mục theo lịch:**
  - Mỗi phiên `d`, danh mục gồm các lệnh đang mở.
  - Lợi suất vượt ngày của một lệnh = lợi suất cổ phiếu trong ngày trừ lợi suất VN-Index trong ngày. Phiên mua tính từ `O[e]` có trừ phí mua; phiên bán tính tới giá bán có trừ phí bán.
  - Lợi suất vượt của danh mục = trung bình các lệnh đang mở; ngày không có lệnh tính là 0.
  - Gộp theo tháng bằng cách nhân dồn. Thống kê trên các tháng có ít nhất một lệnh mở: trung bình, t Newey–West với độ trễ 3.
- **Giả dược:**
  - Với mỗi lệnh thật (mã, số phiên giữ `h`), rút 20 ngày vào ngẫu nhiên đều trên cùng mã, trong cùng giai đoạn, sao cho có đủ `e' − 1` và `e' + h`.
  - Mua `O[e']`, bán `O[e'+h]` (giữ `h ≥ 3` phiên), cùng chi phí, cùng cách tính `b`.
  - Hạt giống ngẫu nhiên cố định: `20261216`.
  - **Hiệu số** = trung bình `x` lệnh thật − trung bình `x` giả dược.
  - Khoảng tin cậy 95% bằng bootstrap theo cụm tháng vào lệnh, 10.000 lần lấy mẫu lại, cùng hạt giống.
- **Hệ số lợi nhuận (PF)** = tổng `r` dương / |tổng `r` âm|, tính trên lợi nhuận ròng.
- **Báo kèm (mô tả):**
  - tỉ lệ thắng, trung vị `r`, số phiên giữ;
  - lý do thoát (mục tiêu / dừng lỗ / hết giờ / cưỡng bức);
  - số tín hiệu bị bỏ: EXTENDED, khoá trần, đang có vị thế, G7;
  - kết quả theo năm, theo loại, theo biến thể.

## 7. Chọn tổ hợp trên bộ phát triển

- Chạy cả 6 tổ hợp trên bộ phát triển. Công bố đủ 6 kết quả, ghi "đã thử 6 tổ hợp".
- **Đủ điều kiện:** số lệnh (sau G7 và khử trùng) ≥ 100.
- **Chọn:** tổ hợp đủ điều kiện có trung bình `x` lớn nhất. Hoà (chênh < 0,05 điểm %) thì chọn A2 nếu A2 nằm trong nhóm hoà; nếu không thì chọn tổ hợp có nhiều lệnh hơn.
- **Dừng sớm, để giữ nguyên bộ kiểm tra:**
  - không tổ hợp nào đủ 100 lệnh; hoặc
  - tổ hợp được chọn có trung bình `x ≤ 0`.

  Khi đó IHS-r1 kết thúc ở mức **KHÔNG ĐẠT (bộ phát triển)**, không chạy bộ kiểm tra.

## 8. Cổng IHS-r1: bộ kiểm tra (trials = 1)

Chạy tổ hợp đã chọn **một lần** trên bộ kiểm tra. **ĐẠT** khi đồng thời:

| Cổng | Điều kiện |
|---|---|
| (a) | Số lệnh ≥ 50 |
| (b) | Trung bình `x` > 0 **và** danh mục theo lịch: trung bình tháng > 0 với t Newey–West ≥ 2,0 |
| (c) | Hiệu số so với giả dược > 0 **và** cận dưới khoảng tin cậy 95% > 0 |
| (d) | PF ≥ 1,2 |

- (a) trượt → **CHƯA ĐỦ MẪU**, coi như không đạt.
- Một trong (b)–(d) trượt → **KHÔNG ĐẠT**.
- Không có cổng nào được nới sau khi thấy kết quả.
- Giả thuyết phụ (§1) tính trên cùng tập lệnh. Giá trị p hai phía lấy bằng bootstrap theo cụm tháng, hiệu chỉnh Holm cho 4 phép thử. Chỉ ghi "ủng hộ / không ủng hộ", không đổi quy tắc.

## 9. Bộ khoá (chỉ khi §8 ĐẠT, cần câu cho phép đích danh)

- Chạy tổ hợp đã chọn một lần trên 2025-01-01 → nến cuối đã chụp.
- **ĐẠT** khi: số lệnh ≥ 30, trung bình `x` > 0, hiệu số so với giả dược > 0 (ước lượng điểm), và PF ≥ 1,0.
- Số lệnh < 30 → **CHƯA ĐỦ MẪU**: giữ nhãn mô tả, theo dõi bằng sổ ghi tiến từ ngày chụp.

## 10. Hệ quả

| Kết quả | Hệ quả |
|---|---|
| §8 và §9 đều ĐẠT | Đề xuất với chủ dự án đổi nhãn thành "Đã kiểm định IHS-r1". Đưa vào Điểm Elite hay sổ tín hiệu là quyết định riêng |
| §8 ĐẠT, §9 chưa đủ mẫu | Giữ nhãn mô tả, ghi "đạt bộ kiểm tra", mở sổ ghi tiến |
| §7 dừng sớm, §8 KHÔNG ĐẠT, chưa đủ mẫu, hoặc §9 KHÔNG ĐẠT | **Quy tắc dừng:** `ihs-1.x` giữ nhãn mô tả vĩnh viễn. Vẫn hiển thị và vẽ, không nói có lợi thế. Thử lại chỉ bằng IHS-r2 với lý do ghi trước, và chỉ chấm trên dữ liệu chưa dùng (sổ ghi tiến từ ngày chụp) |

## 11. Toàn vẹn khi chạy

- **Script:** `backend/scripts/ihs-r1.mjs` (viết sau đăng ký này). GPT rà soát cả tệp này và script trước khi chạy bộ kiểm tra (T-034).
- **Mã băm:**
  - dữ liệu chụp;
  - danh sách universe;
  - bao đóng import của script, tính tự động.

  Cả ba được ghi vào kết quả. Mã băm dữ liệu ghi vào mục này bằng commit riêng trước khi chạy bộ kiểm tra.
- **Chạy một lần:**
  - mỗi giai đoạn kiểm tra / khoá có một tệp dấu "đã bắt đầu", tạo độc quyền ngoài repo, không xoá;
  - kết quả ghi độc quyền, không ghi đè;
  - chương trình chết giữa chừng thì ghi nhận là gián đoạn; chỉ chạy lại khi lỗi thuộc hạ tầng (mạng, hết bộ nhớ) và chưa in con số nào, kèm ghi chú.
- Bộ phát triển được chạy lại khi sửa lỗi script. Mọi lần chạy đều được ghi vào nhật ký thử nghiệm ([02_THU_VIEN_Y_TUONG.md](02_THU_VIEN_Y_TUONG.md)).

**Mã băm dữ liệu chụp:** `0f0192ad3fd55934ddfeec69c36b21905f84a64b5e18e300372381f3f1688cd8`

- Bộ `snap-2026-12-15-v2` (Phụ lục A12): chụp 16/12/2026, phiên cuối 15/12/2026, 267 mã, 269 tệp, không mã nào tải lỗi.
- Mã băm universe: `69f8c62005b314b9840ba1aaca2e19587d4bf6d8b3df8c1b73e81212fa3c4897`.
- Chất lượng:
  - 691.014 dòng nguồn: 0 dòng sai, 0 ngày trùng, 72 dòng sửa H/L, 0 `nmValue` thiếu, 0 dòng bị loại khi kiểm;
  - VN-Index thiếu 2 phiên 23/01/2018 và 24/01/2018 (136 nến cổ phiếu). Lệnh đi qua hai ngày này bị loại và đếm `noIndex` (A5).

## 12. Rủi ro đã biết

- **Chệch sống sót:** universe là mã còn niêm yết ngày 16/12/2026.
- **Cụm thời gian:** 2020–2021 chiếm 42% phá vỡ của bộ phát triển. Bộ kiểm tra 2022–2024 có cú sập 2022, chế độ thị trường khác hẳn.
- **G7 tuyệt đối:** ngưỡng 3 tỷ danh nghĩa làm thiên mẫu về các năm gần đây, khi thanh khoản thị trường cao hơn.
- **Giả dược không loại trừ:** ngày ngẫu nhiên có thể trùng giai đoạn mẫu IHS thật trên cùng mã. Điều này làm hiệu số nghiêng về 0, tức là thận trọng.
- **Lệch nhỏ khi tính lợi suất chỉ số:** phiên mua lấy lợi suất chỉ số từ giá đóng cửa hôm trước, cổ phiếu tính từ giá mở cửa.
- **Bộ khoá ngắn** (khoảng 2 năm): dễ chưa đủ mẫu.
- **Đã thấy số đếm** của bộ phát triển trước khi đăng ký (§2). Lưới và cổng đã khai từ IH2 (đặc tả §8), không đổi theo số đếm.

## Phụ lục A. Quy ước triển khai sau rà soát T-034 (16/12/2026, trước khi chạy bộ phát triển)

GPT rà soát prereg và script ([T-034-ihs-r1-gpt.md](T-034-ihs-r1-gpt.md)). Claude xác minh từng điểm trên mã. Phụ lục này viết **trước** khi có bất kỳ con số lợi nhuận nào, ở mọi giai đoạn.

Phụ lục chỉ làm hai việc:
- sửa mã cho khớp chữ của §3–§8;
- chốt những chỗ §3–§8 không nói rõ.

Không quy tắc nào đã ghi ở §3–§8 bị đổi.

**Sửa mã cho khớp quy tắc đã đăng ký**

| # | Quy tắc | Sửa |
|---|---|---|
| A1 | §5 "mỗi cặp (mã, `i_hd`) tối đa một **lệnh**" | Đầu chỉ bị tiêu thụ khi có lệnh khớp. Bản trước tiêu thụ đầu ngay khi phát hiện phá vỡ, nên một tín hiệu trượt G7, EXTENDED hay đang có vị thế làm mất tín hiệu sau cùng đầu. Đếm riêng `dupHead`. |
| A2 | §5 G7 "thiếu `nmValue` thì không có tín hiệu" | Nguồn trả `null`, rỗng hay giá trị lạ thì lưu là thiếu, không còn thành 0. Giá trị 0 thật (phiên không khớp lệnh) vẫn là 0. Vì vậy dữ liệu được chụp lại (A12). |
| A3 | §4 kiểm tính hợp lệ, cắt giai đoạn | Cắt tới ngày cuối giai đoạn **trước** khi kiểm. Bỏ điều kiện tự thêm "≥ 60 nến". Kiểm VN-Index (ngày tăng dần, không trùng, giá dương). Đếm thêm ở nguồn: dòng sai, ngày trùng, dòng sửa H/L, `nmValue` thiếu. |
| A4 | §5 biên độ theo `floor`, "giá trị lạ dùng 7% và đếm" | Chuẩn hoá khoảng trắng và chữ hoa. Đếm `bandUnknown`. So sánh khoá trần có dung sai số thực (giá đúng 106,5 trên nền 100 ở HOSE là khoá trần). |
| A5 | §6 "thiếu chỉ số đúng ngày thì loại lệnh và đếm" | Áp cho **mọi** ngày nến cổ phiếu từ `e − 1` tới `x`, không chỉ hai đầu. Bản trước coi lợi suất chỉ số của ngày thiếu là 0%. |
| A6 | §8 IHS-H3 "trên cùng tập lệnh" | Loại 2 và loại 4 dùng **đúng các lệnh vào** của loại 3, chỉ tính lại phần thoát. Bản trước chạy lại cả mô phỏng, nên tập lệnh có thể khác. |
| A7 | §9 bộ khoá | Không tính giả thuyết phụ trên bộ khoá. Giả thuyết phụ chỉ tính ở bộ kiểm tra. |
| A8 | §11 toàn vẹn | Xem A11 và A12. |

**Chốt chỗ chưa nói rõ (chọn phương án đơn giản, không theo kết quả)**

| # | Điểm | Quy ước |
|---|---|---|
| B1 | Đếm thời gian giữ (§5.3) | Bán ở `C[e + min(2 × (bo − i_ls), 180)]`, tức `e` là phiên 0. |
| B2 | Hết dữ liệu giai đoạn trước mốc T+ | Bán cưỡng bức ở `C` nến cuối của giai đoạn, kể cả khi chưa tới mốc T+ (không dùng giá kỳ sau). Đếm riêng `forcedEarly`. Mã ngừng có nến trước ngày cuối thì bán cưỡng bức ở nến cuối của chính mã đó. Đếm `tickersEndedEarly`. |
| B3 | `tplus` | Là số lệnh có giá bán bị **dời** tới mốc T+. |
| B4 | "Phiên `e − 1`" trong `b` (§6) | Là nến trước đó **của cổ phiếu**. |
| B5 | Danh mục theo lịch (§6) | Dùng lịch VN-Index. Ngày thị trường mở mà cổ phiếu không có nến: cổ phiếu 0% (giữ giá), chỉ số theo thực tế. Ngày vào: chỉ số từ phiên thị trường liền trước. Ngày bán ở giá mở cửa: chỉ số 0%, khớp với `b` của lệnh. |
| B6 | Khử trùng giữa các giai đoạn | Tính riêng trong từng lần chạy, vì mỗi giai đoạn là một lần chạy độc lập trên dữ liệu đã cắt. |
| B7 | `h` của giả dược (§6) | Quy đổi mở cửa → mở cửa: bán mở cửa thì `x − e`; bán trong phiên hoặc đóng cửa thì `x − e + 1`; tối thiểu 3. Báo cả số phiên giữ thật và `h` trung bình. |
| B8 | Ứng viên giả dược | Ngày vào `e'` trong giai đoạn. `e' − 1` được phép thuộc giai đoạn trước (không nhìn trước). Phải có VN-Index tại `e' − 1` và `e' + h − 1`. Rút đúng 20 lượt **có hoàn lại** từ ứng viên hợp lệ. Không có ứng viên thì đếm `noCand`; lệnh thật vẫn ở mọi phép đo. |
| B9 | Thứ tự và hạt giống | Một luồng `mulberry32(20261216)`. Lệnh sắp theo ngày vào, rồi theo mã (so mã ký tự, không theo locale). |
| B10 | Bootstrap | Theo cụm tháng vào của **lệnh thật**; giả dược đi cùng lệnh thật của nó. Phân vị lấy theo vị trí `⌊p × số lần hữu hạn⌋`. Báo số lần thử và số lần hữu hạn. |
| B11 | Giả thuyết phụ | p hai phía bằng `2 × min(P(≤ 0), P(≥ 0))` trên bootstrap. Holm cho 4 p; p không xác định coi là 1. "Ủng hộ" khi p Holm < 0,05 **và** hiệu > 0. H3 dùng thống kê `TB loại 3 − max(TB loại 2, TB loại 4)`, tính lại trong từng lần lấy mẫu. H8 dùng tỉ lệ KL không làm tròn trên đúng 50 phiên trước `bo`; thiếu 50 phiên thì không vào nhóm nào. |
| B12 | Hoà ở §7 | Chênh **nhỏ hơn hẳn** 0,05 điểm %, có dung sai 10⁻¹². Không có A2 và cùng số lệnh thì chọn theo tên tổ hợp (A1 < … < B3). |
| B13 | Newey–West | Chuỗi là các tháng có lệnh theo thứ tự thời gian; tháng trống bị bỏ, không chèn 0. |
| B14 | Khoá trần | Tối đa 3 lần thử (`e`, `e + 1`, `e + 2`). Với 3 sàn và vùng mua 5%, nhánh này không thể xảy ra (T-034 xác nhận), nên không ảnh hưởng r1. Đếm thêm `extendedLocked`. |
| B15 | PF | Có lãi, không có lỗ thì PF = vô hạn, ghi là `"Infinity"`, đạt cổng. Đại lượng không hữu hạn khác thì cổng trượt. |

**Toàn vẹn**

- **A11. Trạng thái chạy:**
  - thư mục trạng thái **bắt buộc** là `~/ihs-r1-state`; script từ chối thư mục khác;
  - trước khi tạo dấu, kiểm hết các điều kiện kỹ thuật (không cần tính lợi nhuận để kiểm):
    - mã băm dữ liệu bằng mã băm **đã commit** ở dòng dưới, và tệp prereg không có thay đổi chưa commit;
    - mã nguồn bằng mã nguồn lúc chọn tổ hợp;
    - đủ 6 kết quả bộ phát triển, khớp mã băm từng tệp;
    - tính lại §7 ra cùng lựa chọn;
  - lỗi sau khi tạo dấu thì ghi tệp `interrupted-*`;
  - bộ khoá kiểm kết quả bộ kiểm tra cùng dữ liệu, mã nguồn và tổ hợp, rồi lưu nguyên văn câu cho phép.
- **A12. Chụp lại dữ liệu:**
  - bộ chụp đầu (`snap-2026-12-15`) được giữ nguyên nhưng không dùng: nó lưu `nmValue` thiếu thành 0 và không ghi thống kê nguồn;
  - bộ chụp dùng cho IHS-r1 là `snap-2026-12-15-v2`, cùng universe, cùng ngày cuối 15/12/2026;
  - mã băm bộ dữ liệu gồm cả `asOf`;
  - chụp chỉ đóng dấu khi đủ 267 mã, không mã nào tải lỗi, và VN-Index có phiên cuối.
- **A13. Bộ phát triển** chạy sau khi phụ lục này và mã sửa được commit. Mỗi tổ hợp chạy một lần với mã nguồn đó.
