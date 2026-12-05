# OBP-r1 — Đăng ký trước: Xác suất Order Block giữ vùng

Ngày đăng ký: 05/12/2026 (bước SM0). Tài liệu viết TRƯỚC khi viết engine và TRƯỚC khi đo bất kỳ tỉ lệ giữ / thủng nào.
Đã sửa theo phản biện GPT T-013 (`docs/reviews/T-013-obp-r1-gpt.md`) trước khi đo.

Phạm vi: lớp SMC của tab Kỹ thuật › 1. Phân tích kỹ thuật (`src/lib/quant-core/structure.ts`, `zones.ts`), khung Ngày.
Phương án gốc: `00_RA_SOAT_VA_PHUONG_AN.md` §3.1–3.2. Tài liệu này khoá chi tiết; chỗ nào khác §3 thì tài liệu này thắng.

**Các lựa chọn ở §5 tài liệu 00**: người dùng bảo "tiếp tục" mà chưa trả lời từng câu, nên Claude dùng các phương án đề xuất:

- GIỮ định nghĩa như dưới;
- ngưỡng 70%;
- OB thủng ẩn, hiện mờ khi bật lịch sử;
- mời GPT phản biện;
- làm SM trước IA2.

Người dùng có thể đổi bất kỳ điểm nào **trước SM2** (trước khi chạy đo). Sau SM2 thì không đổi.

## 1. Đối tượng: OB của engine hiện tại, không sửa

- **Sự kiện cấu trúc**: `computeStructure` với tham số mặc định:
  - pivot fractal 5/5, chỉ được kích hoạt từ nến i+5;
  - BOS / CHoCH = nến đóng cửa vượt pivot đã kích hoạt.
- **Đặc trưng lấy từ chính sự kiện sinh ra OB**:
  - `ev.displacementATR` (đã làm tròn 2 số, = max(thân / ATR, tổng biên độ ≤ 3 nến cùng chiều / ATR / 1,5));
  - `ev.volZ` = z của log(1+V) trên 20 nến, null khi thiếu;
  - `ev.kind`.
- **OB**: `detectOrderBlocks`; lấy trực tiếp `top`, `bottom`, `dir`, `kind`, `confirmedIndex`.
  - Nến gốc: xét từ `legStartIndex` lùi tối đa 5 nến, lấy nến ngược màu đầu tiên gặp. Không có nến ngược màu thì lấy chính `legStartIndex`.
  - Thân < 0,1×ATR(nến phá) thì lấy cả râu; bằng đúng ngưỡng thì giữ thân.
  - Nhiều sự kiện cùng nến gốc: chỉ giữ OB của sự kiện đầu tiên (`seen`).
- **KHÔNG dùng** `status`, `statusIndex`, `tests` của engine để gán nhãn. Các trường này phục vụ hiển thị: `MITIGATED` chỉ cần chạm giữa vùng, gap qua vùng có thể cho `tests = 0`.
- Không đổi tham số engine trong OBP-r1. Engine đóng gói vào Gateway phải trùng 100% với chart (test đối chiếu).

## 2. Kết cục của một OB (t = `confirmedIndex`, chỉ dùng nến sau t)

Gọi `top`, `bottom` là hai mép vùng. Với OB tăng, "mép theo hướng" là `top`; với OB giảm là `bottom`.

1. **Lần tương tác đầu**: nến k đầu tiên trong **[t+1, t+120]** thoả:
   - OB tăng: `low ≤ top`;
   - OB giảm: `high ≥ bottom`.

   Gap qua cả vùng cũng là tương tác. Những nến đã nằm trong vùng trước hoặc tại t không tính.
2. Không có tương tác trong [t+1, t+120] → **KHÔNG TƯƠNG TÁC** (không có nhãn).
3. Trong **[k, k+39]**, với A = ATR(k) cố định, xét giá đóng cửa từng nến theo thứ tự:
   - **THỦNG**: OB tăng `close < bottom`; OB giảm `close > top`.
   - **GIỮ**: OB tăng `close ≥ top + A`; OB giảm `close ≤ bottom − A`.
   - Điều kiện nào xảy ra trước là kết cục, kể cả ngay tại nến k. Trên một nến hai điều kiện loại trừ nhau.
4. Hết [k, k+39] mà chưa phân định → **HẾT HẠN 40 NẾN** (không có nhãn).
5. `resolvedIndex` = nến phân định.

Nhãn: y = 1 (GIỮ), y = 0 (THỦNG).

Con số p có nghĩa: **khả năng GIỮ trong số OB đã được giá quay lại tương tác và đã phân định trong 40 nến**. Nó không nói gì về OB giá không quay lại.

**Ca biên khoá bằng test (SM1)** — ví dụ cho OB tăng:

- gap `high < bottom` ở t+120 → THỦNG ngay;
- cùng gap ở t+121 (đã 120 nến không tương tác) → KHÔNG TƯƠNG TÁC;
- k = t+120, đóng đúng `top + A` ở k+39 → GIỮ; ở k+40 → HẾT HẠN;
- gốc trùng;
- thân đúng 0,1×ATR;
- giá đã ở trong vùng trước t.

## 3. Xác suất tại thời điểm xác nhận

Mốc chia **C = 2025-07-01**.

- **Nhóm đặc trưng** (8 ô, chốt trước):
  - D = `ev.displacementATR ≥ 1,5` (giá trị đã làm tròn);
  - V = `ev.volZ ≥ 1` (null tính là không);
  - K = BOS hay CHoCH.
- **Tập nền**: mọi OB của universe có `resolvedIndex` (ngày phân định) **trước C**.
  - Bất kỳ kết cục nào phân định từ C trở đi KHÔNG vào tập nền, kể cả khi OB xác nhận trước C.
  - r₀ = tỉ lệ GIỮ của tập nền.
  - r_cell = tỉ lệ GIỮ của ô trong tập nền.
  - Gộp: ô có < 50 nhãn thì dùng D × V (gộp hai loại K); vẫn < 50 thì dùng r₀; tập nền không có nhãn thì ghi "không đủ dữ liệu" và OBP-r1 KHÔNG ĐẠT.
- **Tiên nghiệm**: α = 20·r_cell, β = 20·(1 − r_cell).
- **Lịch sử mã**: g, h = số OB GIỮ / THỦNG của chính mã (mọi ô) có `resolvedIndex < t`.
- **p = (g + α) / (g + h + α + β)**, chốt tại t. So ngưỡng bằng giá trị chưa làm tròn.
- **HP-OB**: p ≥ 0,70. Điều kiện tương đương là 0,3·g ≥ 14 − 20·r_cell + 0,7·h.
  - Ví dụ chưa có lần THỦNG nào: nền 0,50 cần 14 lần GIỮ; nền 0,60 cần 7; nền ≥ 0,70 thì mọi OB của ô đều là HP.
- **p cho OB trước C (chỉ hiển thị trên chart, không chấm)**: nền tính từ các nhãn có `resolvedIndex < t`, toàn universe, theo đúng quy tắc gộp.

**Test bắt buộc (SM1)**:

- (i) Thêm nến tương lai không đổi p của OB đã xác nhận.
- (ii) Rò rỉ qua mốc chia: một OB xác nhận trước C và phân định sau C. Đổi riêng kết cục của nó thì `r_cell`, `r₀` và p của phiên ngoài mẫu đầu tiên phải giữ nguyên. Dựng lại nền từ dữ liệu bị cắt tại C phải cho cùng kết quả.
- (iii) Bộ tổng hợp, hạt giống cố định, nhiều mức xác suất thật, đủ cả hai kết cục: độ dốc hiệu chuẩn trong 0,7–1,3.
- (iv) Đối chiếu engine Gateway với chart.

## 4. Dữ liệu và chia mẫu

- **Universe**: universe các bộ lọc tab Kỹ thuật trên Gateway (≈ 273 mã, như CH-r1).
- **Nến**: nến Ngày điều chỉnh SSI, từ đầu lịch sử có (06/2023) tới phiên cuối trước ngày chạy L.
- **Khởi động**: bỏ OB có t < 30.
- **Tập chấm ngoài mẫu**: OB có t ≥ C VÀ **t + 159 ≤ L**, tức đủ 120 + 40 nến theo dõi bất kể phân định sớm hay muộn. Như vậy OB phân định nhanh và OB còn chờ cùng ngày được đối xử như nhau. Trong tập này, chỉ OB có nhãn mới vào (a)–(d).
- Cơ chế chạy (SM2, `backend/src/market/strategies/obpR1.js`): job tự chạy 15 phút sau khi Gateway khởi động. Kết quả ghi KV `prereg:obp-r1`; đã có kết quả thì không bao giờ chạy lại. Nến lấy từ kho nến điều chỉnh của các bộ lọc (`screenerSeries`, 1.500 ngày lịch), chỉ các phiên đã đóng trước ngày chạy. Kết quả xem ở `GET /api/market/research/obp-r1`.
- Chạy **MỘT lần** (trials = 1) trên Gateway. Ghi vào §9:
  - mã băm engine, ngày L, danh sách mã, mã băm ảnh chụp dữ liệu;
  - hạt giống bootstrap = 20261205.

## 5. Tiêu chí ĐẠT (tập chấm ngoài mẫu, tất cả đồng thời)

- (a) n ≥ 300 OB có nhãn.
- (b) Brier skill = 1 − Brier(p) / Brier(r₀) > 0, tính trên cùng các OB, cùng trọng số.
  - Bootstrap theo mã: 2.000 lần; mỗi lần rút mã có hoàn lại và lấy toàn bộ OB của mã được rút; giữ nguyên p và r₀.
  - **Cận dưới khoảng 95% (phân vị) > 0.**
- (c) Độ dốc hiệu chuẩn: hồi quy logistic y ~ a + b·logit(p), yêu cầu 0,7 ≤ b ≤ 1,3.
- (d) HP-OB: n ≥ 100 và tỉ lệ GIỮ của HP-OB ≥ tỉ lệ GIỮ của toàn tập chấm + 8 điểm %.

**Chi tiết tính toán** (khoá thêm ở SM1 theo GPT T-014, vẫn trước khi đo):

- Phân vị bootstrap theo hạng: phần tử thứ ⌈f·n⌉ của dãy đã sắp. Với 2.000 lượt là thứ 50 và thứ 1.950.
- Có bất kỳ lượt bootstrap nào mà Brier đối chứng = 0 thì (b) KHÔNG ĐẠT.
- So HP (p ≥ 0,70) và chênh 8 điểm % ở (d) bằng phép nhân chéo số nguyên, không dùng số thực.
- n ở (a) đếm mọi OB đủ điều kiện có nhãn, kể cả khi không tính được p.

Bất kỳ chỉ số bắt buộc nào không xác định được thì KHÔNG ĐẠT. Ví dụ: mẫu số Brier = 0, p hằng, p = 0/1, hoặc hồi quy logistic không hội tụ / phân tách hoàn toàn.

**ĐẠT** →

- con số trên chart ghi "Khả năng giữ vùng (OBP-r1 ĐẠT)";
- thẻ thống kê hiện Brier skill, b, n;
- được xét đưa vào Hợp lưu bằng một prereg riêng.

**KHÔNG ĐẠT** →

- con số vẫn hiện, ghi "Ước tính mô tả · chưa đạt kiểm định";
- thẻ ghi KHÔNG ĐẠT;
- không vào điểm nào;
- định nghĩa mới là OBP-r2 với prereg mới.

## 6. Báo cáo phụ (chỉ mô tả, KHÔNG dùng để đổi gì)

- **Đếm mẫu**: số OB, KHÔNG TƯƠNG TÁC, HẾT HẠN 40 NẾN, bị cắt cuối dữ liệu. Tách theo 8 ô, trong và ngoài mẫu.
- **Nền từng ô**: số nhãn trong tập nền, và nguồn nền (ô gốc / gộp K / r₀).
- **HP-OB**: số HP đã phân định, số mã đóng góp, số HP có g + h = 0.
- **Hiệu chuẩn**: hệ số chặn a, biểu đồ hiệu chuẩn 5 thùng p, Brier skill theo từng quý ngoài mẫu (độ nhạy theo khối thời gian).
- **Lợi nhuận**: mua ở giá mở cửa sau nến tương tác đầu của OB tăng, giữ 10 phiên; so HP-OB với OB thường, phí như backtest bộ lọc.
- **Khung Tuần và 1H**: KHÔNG kiểm. Nếu hiện % thì luôn ghi MÔ TẢ.

## 7. Rủi ro đã biết (ghi trước)

- **Chệch chọn mẫu**: OB không bao giờ được chạm, hoặc chạm mà không phân định trong 40 nến, bị loại. p chỉ có nghĩa có điều kiện (§2).
- **(d) có thể KHÔNG ĐẠT do thiết kế**: với α + β = 20, đạt 70% cần lịch sử GIỮ dài, trừ khi nền ô ≥ 0,70. Không hạ ngưỡng sau khi xem.
- **Ô thưa**: cần ≥ 400 nhãn trước C để 8 ô cùng đủ 50, và còn ít hơn thế nếu phân bố lệch. Phần gộp sẽ được công bố.
- **Tương quan**: bootstrap theo mã không xử lý cú sốc chung theo phiên, nên khoảng tin cậy có thể hẹp hơn thực. Báo cáo theo quý ở §6 là kiểm tra bổ sung.
- **Giá điều chỉnh SSI** dựng lại sau sự kiện quyền. Dùng một ảnh chụp dữ liệu duy nhất.
- **Phiên trần / sàn**: không xử lý riêng.

## 8. Giao diện: câu chữ (khoá cùng prereg)

- Nhãn: "OB tăng 75%" / "OB giảm 80%", KHÔNG dùng "OB mua / OB bán".
- Chú thích: "Ước tính khả năng GIỮ vùng trong số OB đã được giá quay lại và phân định trong 40 phiên. Không phải tín hiệu mua / bán."
- Mọi lớp TẮT mặc định.

## 9. Kết quả — KHÔNG ĐẠT

Chạy MỘT lần trên Gateway lúc 05/12/2026 05:59 UTC (lần thử 1, trials = 1, job `obpR1.js`, PR #489). Kết quả gốc: `GET /api/market/research/obp-r1` (KV `prereg:obp-r1`).

- **Engine**: `ob-prob-1.0.0`, mã băm bản đóng gói `cc0f92641822b14425f081c9d5dc6ba1015eda62a3cc5a7c149b51a8ccfde59e`.
- **Dữ liệu**:
  - 273 mã (0 mã bị bỏ), nến từ 2022-10-26 tới L = 2026-12-04, 10.958 OB;
  - mã băm ảnh chụp `cc732bb10c5555b8394c826fe43fcf9a1f0eaf6b5f94bffe8841a5c2694326bb`;
  - hạt giống bootstrap 20261205.
- **Sai lệch so với văn bản §4**: §4 ghi "từ đầu lịch sử có (06/2023)". Thực tế khung 1.500 ngày lịch (chốt ở SM2, trước khi chạy) lấy nến từ 2022-10-26. Con số "06/2023" là ước lượng sai của Claude khi viết prereg. Sai lệch này chỉ làm tập nền trong mẫu dài hơn, không chọn theo kết quả.

| Tiêu chí | Kết quả | |
|---|---|---|
| (a) n ngoài mẫu ≥ 300 | 1.902 OB có nhãn (không OB nào thiếu nền) | ĐẠT |
| (b) Brier skill > 0, cận dưới KTC 95% > 0 | −0,0078; KTC [−0,0174; +0,0016]; 0 lượt không xác định | KHÔNG ĐẠT |
| (c) độ dốc hiệu chuẩn 0,7–1,3 | b = 0,17 (a = 0,06) | KHÔNG ĐẠT |
| (d) HP-OB: n ≥ 100, giữ ≥ toàn tập + 8 điểm % | 0 OB có p ≥ 0,70 | KHÔNG ĐẠT |

**Phán quyết: OBP-r1 KHÔNG ĐẠT.**

- Con số % của OB chỉ được hiện kèm nhãn "Ước tính mô tả · chưa đạt kiểm định".
- Không vào điểm / bộ lọc nào.
- Mọi định nghĩa mới là OBP-r2 với prereg mới.

**Báo cáo phụ (chỉ mô tả)**:

- **Tập nền** (phân định trước 2025-07-01): 5.135 nhãn, r₀ = 48,4%.
  - Cả 8 ô đều ≥ 409 nhãn (không phải gộp), tỉ lệ GIỮ 46,4–51,2%.
  - Đặc trưng D / V / K gần như không tách được kết cục.
- **Ngoài mẫu**: tỉ lệ GIỮ 51,3%.
  - p dồn vào 40–60% (1.752 / 1.902). Thùng 60–80% (n = 48) giữ 47,9%; thùng 20–40% (n = 102) giữ 50,0%.
  - Tức lịch sử OB của chính mã không dự báo được OB sau.
- **Skill theo quý**: 2025-Q3 −0,021 · Q4 +0,003 · 2026-Q1 −0,003 · Q2 −0,043 (n = 70).
- **Không có HP-OB**: rủi ro đã ghi trước ở §7 xảy ra. Nền ô ≈ 0,48 nên cần ≈ 15 lần GIỮ liên tiếp mới tới 0,70.
- **Lợi nhuận 10 phiên** mua ở lần chạm đầu của OB tăng (ròng 0,6%): n = 1.013, trung bình +0,12%. Không có nhóm HP để so.
- **Đếm**: KHÔNG TƯƠNG TÁC ≈ 20%; HẾT HẠN 40 NẾN rất ít (< 1%); CENSORED chỉ ở ngoài mẫu (OB gần cuối dữ liệu, đã bị loại khỏi tập chấm theo t + 159 ≤ L).

**Hệ quả cho SM3 (giao diện)**: vẫn có thể vẽ MSB + OB (mô tả). Nhưng % "giữ vùng" ≈ 48–52% cho mọi OB và không mang thông tin. Đề xuất KHÔNG hiện % trên nhãn OB mà chỉ ghi trong thẻ thống kê "OBP-r1 KHÔNG ĐẠT · tỉ lệ giữ vùng lịch sử ≈ 50%". Cần người dùng quyết.
