# 04. Đặc tả khách quan IHS (IH2), bản 2

**Trạng thái:** bản 2 để duyệt, đã sửa theo T-033 (bảng kiểm ở §11). Chưa có mã.

**Nguồn của từng quy tắc:**
- [01](01_QUAN_SAT_TECH_CHARTS.md): Kibar.
- [03](03_NGUON.md): LMW, Brandt, T-032.

**Ký hiệu:**
- Chỉ số phiên viết là `i_ls`, `i_hd`, `i_rs` (vai trái, đầu, vai phải). Giá thì viết rõ, ví dụ `L[i_hd]`.
- Mọi phép kiểm tại phiên `t` chỉ dùng dữ liệu `[0..t]`.
- `ATR[i]`: ATR Wilder 20 phiên. Trước phiên 20 thì dùng trung bình `H − L` của các phiên đã có.
- `ATR%[i] = ATR[i] / C[i]`.
- `depth(i) = neck(i) − L[i]`: độ sâu tại phiên i, đo từ đường cổ tại chính phiên đó.

## 0. Phạm vi và không đổi

- Engine mới `ihs-1.0.0`, mô-đun riêng `backend/src/market/strategies/ihsV1.js`.
- Hình học chạy ở frontend: `src/lib/ta-command-center/ihs/ihsGeometry.ts` và `chart/ihsScene.ts`.
- **Không sửa:**
  - `cupHandleV2.js`, `canSlimV2.js`;
  - `pring/*`;
  - `cupGeometry.ts`, `cupHandleScene.ts`;
  - các tệp `cup/*.tsx`.
- Công tắc `FEATURE_IHS`, mặc định tắt. Khi tắt, mọi API và giao diện phải y như `main`, kiểm bằng test so ảnh chụp.
- Bản đầu chỉ dùng chart ngày (D).

## 1. Điểm xoay nhân quả

1. **Zigzag trên `H/L`:**
   - Đỉnh được xác nhận khi giá thấp đã lùi ≥ `thr` từ đỉnh đó. Đáy được xác nhận khi giá cao đã vượt ≥ `thr` từ đáy đó.
   - Phiên xác nhận là `ci`. Điểm xoay chỉ được dùng ở phiên t khi `ci ≤ t − 1`.
2. **Hai bậc, dò trên cả hai:**

   | Bậc | `thr` | Độ dài mẫu `i_rs − i_ls` |
   |---|---|---|
   | Trung | `max(5%, 2,5×ATR%)` | 40–220 phiên |
   | Lớn | `max(10%, 4×ATR%)` | 180–500 phiên |

   - Độ dài mẫu tính theo `i_rs − i_ls`, không tính tới phiên t. Nhờ vậy mẫu không đổi bậc khi t trôi.
   - Khi hai bậc cùng ra một mẫu trùng đầu (`i_hd` giống nhau), giữ mẫu của bậc Trung.
3. **Vai phải không cần zigzag**, áp cho FORMING, SETUP và **cả BREAKOUT**:
   - `i_rs = argmin L` trong khoảng `[i_hd + minSep .. t − 2]`, với `minSep = 10` phiên.
   - Điều kiện: `C[t] ≥ L[i_rs] + 0,5 × depth(i_rs)`, tức giá đã hồi ít nhất nửa đường từ vai phải lên đường cổ.
   - Vai trái, đầu và các đỉnh tạo đường cổ thì phải có zigzag xác nhận (`ci ≤ t − 1`).

## 2. Đường cổ

1. **Ứng viên:**
   - (a) Đường thẳng qua mọi cặp đỉnh đã xác nhận `(pA, pB)`, với `i_ls < pA < i_hd < pB < t`.
   - (b) Với cặp có `|slopeRatio| ≤ 0,15`, tạo thêm **đường ngang** `y = trung vị H[k]`, lấy trên các đỉnh đã xác nhận trong khoảng `[i_ls, t − 1]` có `|H[k] − (H[pA] + H[pB]) / 2| ≤ tol(k)`.
2. **Dung sai:** `tol(i) = max(0,015 × neck(i), 0,75 × ATR[i])`, tính tại từng phiên được kiểm.
3. **Chạm:**
   - Đỉnh đã xác nhận k chạm khi `|H[k] − neck(k)| ≤ tol(k)`. Các lần chạm cách nhau ≥ 5 phiên.
   - Bắt buộc ≥ 2 lần chạm. Với ứng viên (a), hai lần này chính là pA và pB.
   - **≥ 3 lần chạm** chỉ là tiêu chí độ chuẩn ("several tests" của Kibar), không bắt buộc.
4. **Không xuyên:**
   - Trong khoảng `[i_ls .. pB]`, không phiên nào đóng cửa trên `neck + tol`.
   - Trong khoảng `(pB .. t − 1]`, không phiên nào đóng cửa ≥ `trigger`. Được phép đóng cửa giữa đường cổ và trigger: đó là `WEAK_BREAKOUT`.
5. **Độ dốc:** `slopeRatio = (neck(i_rs) − neck(i_ls)) / depth(i_hd)`.

   | `|slopeRatio|` | Phân loại |
   |---|---|
   | ≤ 0,15 | ngang |
   | ≤ 0,40 | dốc, ghi kèm dấu |
   | > 0,40 | loại |

6. **Chọn ứng viên duy nhất cho một bộ `(i_ls, i_hd)`:** ưu tiên nhiều lần chạm hơn, rồi đường ngang trước đường dốc, rồi `pB` sớm hơn.
   - Không dùng tiêu chí "gần t nhất", vì nó làm đường cổ trôi theo thời gian.
   - Sau khi phá vỡ thì không chọn lại (§6).

## 3. Ràng buộc hình học (điều kiện cứng)

| # | Ràng buộc | Mặc định |
|---|---|---|
| G1 | Đầu là giá thấp nhất toàn mẫu | `L[i_hd] = min L[i_ls .. t]` |
| G2 | Đầu thấp hơn hai vai | `min(L[i_ls], L[i_rs]) − L[i_hd] ≥ max(3%, 1×ATR%[i_hd]) × L[i_hd]` |
| G3 | Độ sâu đầu | `depth(i_hd) / neck(i_hd) ≥ 8%` |
| G4 | Vai không quá nông | `depth(i_ls)` và `depth(i_rs)` ≥ `max(15% × depth(i_hd), 1×ATR[i], 3% × neck(i))` |
| G5 | Cân đối thời gian | `(i_rs − i_hd) / (i_hd − i_ls)` trong [0,33; 3] |
| G6 | Độ dài | `i_rs − i_ls` trong 40–500 phiên |
| G7 | Thanh khoản | Trung vị của `adClose × nmVolume` trong 20 phiên ≥ 3 tỷ đồng **tính theo giá danh nghĩa** (xem §8.3). Số phiên KL = 0 trong mẫu ≤ 10% |

Cân đối giá hai vai trong 1,5% (LMW) không bắt buộc. Nó chỉ là tiêu chí độ chuẩn.

**Tiêu chí độ chuẩn** (chỉ hiển thị, không lọc), giống "độ chuẩn mẫu" của Cốc v2:
- ≥ 3 lần chạm;
- hai vai trong 1,5% (LMW);
- đường cổ ngang;
- khối lượng vai phải < khối lượng vai trái;
- khối lượng phá vỡ ≥ 1,5× TB50;
- vai phải dạng nền (§5);
- RS (cổ phiếu / VN-Index) phá vỡ cùng lúc.

## 4. Phân loại (tính tại t; đóng băng tại phiên phá vỡ)

- Đủ dữ liệu MA200 khi `t ≥ 219`. Nếu không đủ thì `ma200Available: false` và chỉ dùng xu hướng trước.
- **Xu hướng trước:**
  - tăng = `(L[i_ls] / min L[i_ls−130 .. i_ls]) − 1`;
  - giảm = `1 − L[i_ls] / max H[i_ls−250 .. i_ls]`.
- **TIẾP DIỄN:** tăng trước ≥ 25%, `C[t] > MA200[t]` và `MA200[t] > MA200[t−20]`.
- **ĐÁY:** chỉ xét khi không phải TIẾP DIỄN. Giảm trước ≥ 20%, và thêm một trong hai điều kiện:
  - `MA200[i_hd] < MA200[i_hd−20]`;
  - hơn 50% số phiên trong `[i_ls .. i_rs]` có `C < MA200`.
- Không thuộc hai loại trên: **KHÁC**.

## 5. Biến thể

- **Complex:**
  - Trong `[i_ls .. i_hd)` hoặc `(i_hd .. t − 2]`, có ≥ 2 đáy cục bộ của bậc zigzag đang dùng thoả G4, ngăn nhau bởi một đỉnh chạm đường cổ.
  - Khi đó dùng `i_ls` là đáy ngoài cùng bên trái, `i_rs` là đáy **thấp nhất** của cụm vai phải. G5 và độ dốc dùng hai mốc này.
  - Mức phủ nhận là `L[i_rs]` đó.
- **Vai phải dạng nền:** `max H − min L` trong `[i_rs .. t]` ≤ 50% × `depth(i_ls)` và dài ≥ 5 phiên. Gắn thẻ `rsShape: "base"`, chỉ để mô tả.
- **Để sau:** khung tuần, kết hợp tam giác tăng. Cờ `rsBreak` chỉ dùng để kiểm IHS-H6.

## 6. Mức giao dịch (đóng băng tại phiên phá vỡ)

- **`trigger(t) = neck(t) × 1,03`.** Trong backtest không làm tròn theo bước giá, vì chuỗi đã điều chỉnh (§8.3). Khi hiển thị trực tiếp thì làm tròn lên theo bước giá danh nghĩa của sàn.
- **Phiên phá vỡ `bo`:** phiên đầu tiên có `C[bo] ≥ trigger(bo)`, `C[bo−1] < trigger(bo−1)` **và `C[bo] > C[bo−1]`** (bổ sung 16/12, xem §12: với đường cổ dốc xuống, mức phá vỡ tự trượt xuống dưới giá đứng yên; trường hợp đó không phải phá vỡ).
- **Đóng băng tại `bo`:**
  - toàn bộ đối tượng mẫu: `i_ls`, `i_hd`, `i_rs`, đường cổ (hệ số), `trigger(bo)`, vùng mua `trigger(bo) × 1,05`, độ dài mẫu `bo − i_ls`, phân loại, biến thể;
  - ba mức dừng lỗ và mục tiêu bên dưới.

  Các phiên sau `bo` lấy lại đúng đối tượng đã lưu, giống cách `scanCupHandleV2` gọi lại bộ dò tại `bo`. Không dò lại trên `[0..t]`.
- **Dừng lỗ:**

  | Loại | Mức |
  |---|---|
  | 2 | `neck(bo)` |
  | 3 (LFD, theo Brandt) | `L[i]` của phiên `i` lớn nhất trong `[i_rs .. bo−1]` có `H[i] ≤ neck(i)`. Không có phiên nào thì dùng `L[i_rs]` |
  | 4 (phủ nhận) | `L[i_rs]` |

- **Mục tiêu** = `neck(bo) + depth(i_hd)`. **Ngày mục tiêu ước lượng** = `bo + (bo − i_ls)`.
- **Khử trùng:**
  - Mỗi bộ `(mã, i_hd)` có tối đa một lần phá vỡ.
  - Mỗi mã có tối đa một vị thế mở.
  - Nhiều mẫu cùng ở trạng thái BREAKOUT tại một phiên thì chọn mẫu nhiều lần chạm hơn, rồi bậc Trung, rồi `i_ls` muộn hơn.

**Vào lệnh và khớp lệnh (backtest), với `e` là phiên vào lệnh:**

1. `e = bo + 1`, giá vào `O[e]`, chỉ khi `O[e] ≤ trigger × 1,05`.
2. `O[e] > trigger × 1,05`: không vào, trạng thái EXTENDED.
3. **Khoá trần cả phiên** (`L[e] = H[e]` và `C[e] ≥ C[e−1] × (1 + biên độ sàn − 0,5%)`): không khớp được.
   - Thử `e + 1`, **tối đa 2 phiên**. Sau đó bỏ tín hiệu.
4. Mở cửa ở giá trần nhưng trong phiên có giao dịch dưới trần (`L < H`): coi là khớp ở `O[e]` nếu `O[e]` vẫn trong vùng mua.

**Bán sớm nhất:**
- Lệnh mua trước 29/08/2022: thoát sớm nhất ở `O[e+3]`. Hàng về sáng T+3 (trước 2016) hoặc 16h30 T+2 (2016–2022).
- Từ 29/08/2022: thoát sớm nhất ở `C[e+2]`, tức phiên chiều T+2.
- Dừng lỗ chạm trước mốc đó thì bán tại mốc đó.

**Thoát lệnh:** lấy điều kiện đến trước.
- Đạt mục tiêu: bán tại `max(O, mục tiêu)` của phiên chạm.
- Dừng lỗ: đóng cửa dưới mức dừng thì bán ở mở cửa phiên sau.
- Hết thời gian: `min(2 × độ dài mẫu, 180)` phiên.

**Phí:** giống CH-r1, gồm phí 0,15%, trượt 0,1% mỗi chiều và thuế 0,1%.

## 7. Vòng đời (`IhsStatus`, cùng ý nghĩa CupStatus)

| Trạng thái | Điều kiện, xét theo thứ tự từ dưới lên |
|---|---|
| `FORMING` | Có `i_ls`, `i_hd` đã xác nhận và ≥ 1 đỉnh chạm sau đầu. Vai phải chưa thoả §1.3 |
| `SETUP` | Vai phải thoả §1.3 và `neck × 0,95 ≤ C ≤ neck` |
| `WEAK_BREAKOUT` | `neck < C < trigger` |
| `BREAKOUT` | `t = bo` |
| `POST_BREAKOUT` | Sau `bo`, `C ≤ vùng mua`, chưa chạm mục tiêu hay mức phủ nhận |
| `EXTENDED` | `C > trigger × 1,05`, chưa chạm mục tiêu |
| `TARGET` | `H ≥ mục tiêu` |
| `FAILED` | Sau `bo`: `C < L[i_rs]`. Trước `bo`: `C < L[i_hd]` thì huỷ mẫu |

Sổ tín hiệu và backtest chỉ dùng `BREAKOUT`.

## 8. Dữ liệu và chia mẫu (chuẩn bị cho IH4)

### 8.1 Nguồn

- Gateway `/api/market/elliott/history?tf=D`: cổ phiếu dùng giá điều chỉnh VNDirect từ 2013, VN-Index dùng cùng route.
- Chụp một lần, lưu ngoài repo kèm mã băm, như WY-r2.

### 8.2 Chia theo ngày phá vỡ `bo`

| Giai đoạn | `bo` trong | Dùng để |
|---|---|---|
| Phát triển | 2013-01 → 2021-12 | Xem kết quả, chọn **một** cấu hình từ lưới khai trước |
| Kiểm tra | 2022-01 → 2024-12 | Chạy một lần với cấu hình đã chốt |
| Khoá | 2025-01 → nến cuối đã chụp | Chạy **đúng một lần**, cần câu cho phép đích danh |

- Hình học được dùng dữ liệu trước mốc. Ví dụ: mẫu bắt đầu năm 2021 mà phá vỡ năm 2022 thì thuộc bộ kiểm tra.
- Một lệnh còn mở qua mốc giai đoạn thì tính theo ngày vào lệnh.

### 8.3 Giá điều chỉnh

Đã kiểm `elliott/history.js:62-73`: route chỉ trả `adOpen/adHigh/adLow/adClose` (đơn vị nghìn đồng) và `nmVolume` (khối lượng chưa điều chỉnh).

- Không dùng `hoseTick` trên chuỗi này.
- Biên độ trần lấy theo sàn hiện tại của mã: HOSE 7%, HNX 10%, UPCoM 15%. Trước 15/01/2013 HOSE là 5%, nhưng nằm ngoài kỳ dữ liệu.
- Mã đã chuyển sàn: **rủi ro đã biết**, ghi lại số mã bị ảnh hưởng.
- G7 dùng `adClose × nmVolume`, lệch thấp với mã đã chia tách hay thưởng nhiều trong quá khứ. Ước tính mức lệch bằng tỉ số `close` danh nghĩa / `adClose` tại các ngày có cả hai nguồn (SSI từ 2020). Nếu lệch > 20% thì dùng ngưỡng xếp hạng thanh khoản theo năm thay cho ngưỡng tuyệt đối.

### 8.4 Lưới khai trước (tối đa 6 tổ hợp, liệt kê tại prereg)

- `G3 ∈ {6%, 8%, 10%}` × `thr` bậc Trung ∈ {`max(5%, 2,5×ATR%)`, `max(7%, 3×ATR%)`}.
- Chọn **một** cấu hình trên bộ phát triển theo tiêu chí viết trước: n ≥ 100, rồi lợi suất vượt trung bình lớn nhất.
- Bộ kiểm tra và bộ khoá dùng `trials = 1`. Kết quả bộ phát triển báo kèm số tổ hợp đã thử.

### 8.5 Đo lường (chi tiết trong prereg)

- Lợi nhuận lệnh sau phí.
- Lợi suất vượt VN-Index cùng kỳ giữ lệnh.
- Danh mục theo thời gian lịch (gom theo tháng), để tránh tương quan chéo khi nhiều mã phá vỡ cùng lúc.
- So với giả dược: ngày vào lệnh ngẫu nhiên trên cùng mã, cùng thời gian giữ.

### 8.6 Rủi ro đã biết

- Chệch sống sót: chỉ có mã hiện còn niêm yết.
- Chế độ thị trường khác nhau giữa các giai đoạn: 2013–2021 phần lớn là xu hướng tăng; 2022 sập mạnh; 2025 có cú sập tháng 4.
- Bộ khoá ngắn (khoảng 2 năm) nên dễ thiếu mẫu. Nếu n < 30 thì kết luận "chưa đủ mẫu" và chỉ theo dõi tiếp.
- **Đếm mẫu trước prereg:** chỉ đếm số phá vỡ trên bộ phát triển, không xem lợi nhuận.

## 9. Trình bày (IH5, khuôn Cốc tay cầm)

- **Thành phần:** `IhsSketch`, `IhsChecklist`, `IhsStatusBadge` (bố cục như `cup/*`). Sơ đồ sách theo ảnh 231.
- **Chart scene** (nguyên thuỷ có sẵn trong `scene.ts:23-70`):
  - `band`: các giai đoạn;
  - `poly`: qua các cực trị và các lần chạm;
  - `segment`: đường cổ;
  - `hline`: trigger, ba mức dừng lỗ, mục tiêu;
  - `zone`: vùng mua;
  - `vline` + `ring`: phiên phá vỡ;
  - `future`: tới ngày mục tiêu.
- **Nhãn:**
  - "N THÁNG · VAI ĐẦU VAI NGƯỢC TIẾP DIỄN / ĐÁY";
  - "LAST FULL DAY", "PHỦ NHẬN MẪU";
  - nhãn kiểm định "Mô tả, chưa kiểm định".
- Một hàm hình học dùng chung cho SVG bảng bộ lọc và chart. Ảnh chụp so sánh viết trước khi nối giao diện.

## 10. Quyết định của người dùng (16/12/2026)

1. **Vị trí hiển thị:** tab con riêng "Vai đầu vai ngược" trong bộ lọc CAN SLIM, cạnh "Cốc tay cầm". Dùng chung khuôn bảng, sketch, checklist và chart. Không sửa Cốc tay cầm v2.
2. **Khung:** bản đầu chỉ dùng khung Ngày. Khung Tuần làm sau khi bản Ngày đã kiểm định.
3. **Khối lượng phá vỡ:** không bắt buộc, đúng cách của Kibar. Tỉ lệ khối lượng được ghi lại để kiểm riêng giả thuyết IHS-H8.

## 11. Kiểm lại T-033 (Antigravity, 23 dòng, [`../reviews/T-033-ihs-dac-ta-agy.md`](../reviews/T-033-ihs-dac-ta-agy.md))

| Ý của Antigravity | Claude kiểm | Quyết định |
|---|---|---|
| §2.3 cũ (không đóng cửa trên `neck + tol` tới t−1) chặn mọi mẫu đi từ WEAK_BREAKOUT sang BREAKOUT | Đúng, lỗi logic của bản 1 | **Sửa** §2.4: tách hai khoảng |
| Ứng viên (a) qua pA, pB luôn tự có 2 lần chạm | Đúng | **Sửa** §2.3: ghi rõ; 3 lần chạm chuyển thành tiêu chí độ chuẩn |
| Vai ≥ 15% × 8% ≈ 1,2% giá, quá nông | Đúng về số học | **Sửa** G4: thêm sàn `1×ATR` và `3%` |
| "Gần t nhất" làm đường cổ trôi, sinh phá vỡ lần hai | Đúng | **Sửa** §2.6 và khử trùng §6 |
| Vai phải: BREAKOUT cũng cần ngoại lệ không dùng zigzag | Đúng | **Sửa** §1.3 |
| LFD thiếu cận dưới | Đúng | **Sửa**: tìm trong `[i_rs .. bo−1]` |
| Danh sách đóng băng thiếu trường; phải lấy lại đối tượng tại `bo` | Đúng, đối chiếu `cupHandleV2.js:323-340` | **Sửa** §6 |
| Kiểm khoá trần cần tách các trường hợp và giới hạn số phiên chờ | Đúng | **Sửa** §6: tối đa 2 phiên |
| Xấp xỉ trần 6,5% sai với HNX/UPCoM | Đúng | **Sửa**: biên độ theo sàn |
| T+2.5: không bán được ở `O[bo+3]` (sáng T+2); trước 2022 là "T+3" | Claude tra lại: từ 01/01/2016 đã là T+2 nhưng hàng về 16h30, nên bán sớm nhất ở phiên T+3; từ 29/08/2022 bán được chiều T+2. Kết luận thực tế đúng, chỉ gọi tên sai | **Sửa** §6 theo mốc 29/08/2022 |
| VNDirect: đơn vị, `hoseTick`, KL chưa điều chỉnh làm lệch G7 | Đúng, đã kiểm `elliott/history.js:62-73` và tệp chụp (BCM 32,45 nghìn đồng) | **Sửa** §8.3 |
| `refreshTail` dựng lại cả chuỗi bằng hệ số mới, gọi là "hệ số tương lai" | Chuỗi điều chỉnh lùi giữ đúng tỉ lệ đổi giá, nên lợi nhuận không bị nhìn trước. Chỉ mức giá tuyệt đối bị ảnh hưởng | **Một phần**: xử lý mức giá tuyệt đối ở §8.3 |
| Chồng lấn bậc zigzag, thiếu `minSep`, `tol` không ghi chỉ số phiên, ký hiệu lẫn chỉ số với giá | Đúng | **Sửa** §1, §2, phần ký hiệu |
| Lưới chưa liệt kê; chưa có thời hạn giữ lệnh; chia theo `bo`; tương quan chéo; chệch sống sót | Đúng | **Sửa** §6, §8 |
| Phân loại: thứ tự ưu tiên, MA200 cần 220 phiên | Đúng | **Sửa** §4 |
| Bước giá HOSE trước 09/2016 khác | Đúng, nhưng không còn dùng bước giá trong backtest | **Không cần sửa thêm** |

## 12. Ghi chú cài đặt IH3 (16/12)

Bộ dò `ihsV1.js` (engine `ihs-1.0.0`) cài theo §1–§7, có các điểm cần biết:

- **G7 ngưỡng 3 tỷ đồng mặc định TẮT trong bộ dò** (`IHS.minMedValue20 = 0`). Lý do: đơn vị giá của chuỗi đưa vào khác nhau (nghìn đồng ở VNDirect, đồng ở nguồn khác) và §8.3 còn mở về KL chưa điều chỉnh. Ngưỡng thanh khoản sẽ áp ở lớp vũ trụ mã của backtest IHS-r1 và ghi trong prereg. Điều kiện ≤ 10% phiên KL = 0 vẫn bật.
- **Cụm vai (§5)** giới hạn bởi lần chạm đường cổ sát đầu nhất. Đáy nằm giữa lần chạm đó và đầu thuộc vùng đầu, không tính vào vai. Một đáy được tính là dạng vai khi thoả G4 và cao hơn đầu theo G2.
- **Tiền lọc khi backtest** (`breakoutOnly`): chỉ xét phiên đóng cửa cao hơn phiên trước, đúng bằng điều kiện của phá vỡ. Bản đầu dùng "cao hơn 2 phiên trước" và bỏ sót 9 phiên so với chạy đầy đủ; sau khi sửa, hai cách chạy khớp hoàn toàn (0 phiên lệch trên 381.960 phiên).
- **Trạng thái hiển thị sau phá vỡ** (`scanIhs`) dùng đúng đối tượng dò tại phiên `bo` và theo dõi tối đa 20 phiên.
- **Đếm thử (không tính lợi nhuận)** trên ảnh chụp WY-r2, 21 mã khung Ngày, 59.284 phiên: 150 lần phá vỡ (72 Đáy, 43 Tiếp diễn, 35 Khác; 58 Complex). Ước tính chưa kiểm cho cả vũ trụ khoảng 0,6 lần / mã / năm. Số đếm chính thức sẽ chỉ lấy bộ phát triển 2013–2021.

### 12.1 Bổ sung luật phá vỡ (16/12)

- Khi so chạy có và không có tiền lọc trên bộ phát triển, có 9 phiên "phá vỡ" mà giá đóng cửa bằng phiên trước (ví dụ ACB 12/08/2020, NVB 15/11/2018, PAN 18/09/2017). Tất cả đều có đường cổ dốc xuống (độ dốc −0,18 đến −0,34): mức phá vỡ hạ dần rồi trượt xuống dưới giá đang đứng yên.
- Theo Kibar, phá vỡ là giá đóng cửa vượt lên trên mức phá vỡ, nên trường hợp này không phải phá vỡ. Đã thêm điều kiện `C[bo] > C[bo−1]` (§6), kèm test tái hiện lỗi trên mã cũ.
- Đây là sửa định nghĩa hình học, không dựa trên lợi nhuận. Số phá vỡ không đổi (871), vì mẫu được ghi nhận ở phiên tăng thật sau đó.

### 12.2 Đếm mẫu bộ phát triển (chỉ đếm, không tính lợi nhuận)

- **Dữ liệu:** giá điều chỉnh VNDirect qua đúng hàm `fetchVndStockAdjusted` của Gateway, tải từ máy cục bộ (không qua Gateway), **chỉ tới 31/12/2021**. Universe là 267 mã của Gateway hiện nay, nên có **chệch sống sót**: mã đã huỷ niêm yết không có mặt.
- **Quy mô:** 267/267 mã tải được, 381.960 phiên.
- **Kết quả:** 871 lần phá vỡ, mỗi cặp (mã, đầu) chỉ đếm một lần.
  - Theo loại: 389 Đáy, 311 Tiếp diễn, 171 Khác.
  - Theo biến thể: 541 Simple, 330 Complex. Theo bậc: 817 bậc Trung, 54 bậc Lớn.
  - Theo năm: 2013: 25; 2014: 83; 2015: 61; 2016: 63; 2017: 98; 2018: 81; 2019: 96; 2020: 209; 2021: 155.
- **Áp G7 xấp xỉ** (trung vị 20 phiên `adClose × 1000 × nmVolume` ≥ 3 tỷ đồng): còn 430 (187 Đáy, 166 Tiếp diễn, 77 Khác). Con số này lệch thấp với mã từng chia tách hoặc thưởng cổ phiếu (§8.3), nên số thật nằm giữa 430 và 871.
- **KL phá vỡ ≥ 1,5× TB50:** 691/871 (79%). Nhóm KL thấp chỉ có khoảng 180 mẫu, nên kiểm IHS-H8 sẽ có độ chính xác thấp.
- **Kết luận cho prereg:** với cấu hình mặc định (G3 8%, ngưỡng bậc Trung `max(5%, 2,5·ATR%)`), điều kiện n ≥ 100 đạt, kể cả khi tách Đáy / Tiếp diễn và áp G7 xấp xỉ. **Chưa đếm** các ô lưới chặt hơn (G3 10%, ngưỡng `max(7%, 3·ATR%)`); việc này để cho bước chấm lưới theo §8. Rủi ro chính là cụm thời gian: 2020–2021 chiếm 42% mẫu, nên prereg phải dùng danh mục theo lịch (calendar-time) và sai số chuẩn theo cụm ngày.
- Lưu ý: tôi đã thấy số đếm của bộ phát triển trước khi viết prereg. Ngưỡng và lưới §8 đã chốt từ IH2 và không đổi theo số đếm này.
