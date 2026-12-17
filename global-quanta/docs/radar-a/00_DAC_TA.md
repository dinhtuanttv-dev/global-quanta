# Radar dẫn dắt ngành A-r1 — đặc tả (17/12/2026)

- **Nguồn:** GPT T-037, phương án A. Claude đã kiểm từng điểm; kết quả ghi trong `docs/TASKS.md`.
- **Chủ dự án chọn A:** 17/12/2026.
- **Công tắc:** `FEATURE_SECTOR_RADAR`, mặc định tắt. Khi tắt, không có tính toán, không có route, không có tab con, Top 20 M1 y như `main`.
- **Nhãn:** "Mô tả, chưa kiểm định". **OOS A-r1 KHÔNG ĐẠT (17/12/2026, tệp 03)**: nhãn giữ vĩnh viễn với A-r1.

## 1. Vì sao cần

Top 20 M1 (`alpha/factors.js`) trung hoà theo ngành **mọi** yếu tố, kể cả yếu tố ngành `sectorRs63`.

- `sectorRs63` có cùng giá trị cho mọi mã trong một ngành (`factors.js:178`).
- Khi trừ trung bình ngành (`factors.js:224-231`), yếu tố này về 0.
- Trên production phiên 16/12, cả 20 mã Top 20 đều có z = 0 ở yếu tố này.

Hệ quả: M1 chỉ so mã với các mã cùng ngành, không xét ngành mạnh hay yếu. Ví dụ phiên 16/12 có 4 mã bất động sản trong Top 20, dù ngành này có RS 63 phiên −9,8 %.

M1 **giữ nguyên** làm đối chứng, vì luật dự án không cho đổi công thức có sẵn. Radar A là một bảng xếp hạng song song, trả lời ba câu hỏi:
- ngành nào mạnh và lan toả;
- mã nào dẫn dắt ngành một cách bền vững;
- mã nào là trụ đang kéo hoặc đè chỉ số.

## 2. Dữ liệu

- **Giá:** dùng đúng `prepareAlpha` của M1, tức cùng chuỗi giá điều chỉnh cộng dồn, cùng lịch VN-Index, cùng ngành ICB cấp 2.
- **Universe:** cùng điều kiện lọc với M1: ≥ 252 phiên lịch sử và GTGD TB60 ≥ 5 tỷ.
- **Cách tính:** Radar A chạy ngay sau job Top 20 lúc 16:10, trên dữ liệu đã nạp. Không nạp thêm dữ liệu, không gọi nguồn ngoài mới.
- **Trụ chỉ số** (chỉ dùng cho bản trực tiếp):
  - quyền số VN-Index = số cổ phiếu VNDirect × giá đóng cửa, lấy trên các mã HOSE;
  - đóng góp điểm 1, 5 và 20 phiên tính bằng `tradingMatrix/indexImpact.js`, từ `market_daily`;
  - trụ = 10 mã HOSE có quyền số lớn nhất.
- **Ảnh chụp theo thời điểm** (nền dữ liệu cho phương án B): mỗi phiên lưu top 60 quyền số và bảng ICB cấp 2 vào KV `radar:pit`, chỉ thêm, giữ 800 bản. ICB chỉ ghi khi có thay đổi.

## 3. Công thức (cố định, chốt trước)

**Ký hiệu chung**
- `r_h` = ln(P_t / P_{t−h}), tính theo phiên của chính mã (cùng quy ước với M1).
- `Q(x)` = phân vị 0–100, xếp hạng trung bình khi bằng nhau: Q = 100 × (hạng − 0,5) / n.

**Tầng ngành** (ICB cấp 2, chỉ tính khi ngành có ≥ 6 mã đủ điều kiện)

| Mã | Tên | Công thức |
|---|---|---|
| A1 | Sức mạnh | RS_g,h = TB(r_h của các mã trong ngành) − r_h của VN-Index. M = [Q(RS20) + Q(RS63)] / 2, xếp hạng giữa các ngành |
| A2 | Độ rộng | B50 = % mã trên MA50. ΔB = B50(t) − B50(t−20), thành phần cố định tại t. B = [Q(B50) + Q(ΔB)] / 2 |
| A3 | Lan toả | RS20 của ngành khi bỏ 3 mã có GTGD 20 phiên lớn nhất (cần còn ≥ 3 mã). D = Q(RS20 bỏ top 3). Gap = RS20 − RS20 bỏ top 3, chỉ để hiển thị |
| A4 | Điểm ngành | S = (M + B + D) / 3. Ngành dưới 6 mã: S = 50, trạng thái MỎNG |

**Tầng mã**

| Mã | Tên | Công thức |
|---|---|---|
| A5 | Dẫn dắt | RSex_h = r_h − TB(r_h của các mã khác cùng ngành). Ngành dưới 3 mã thì so với VN-Index. L = [Q(RSex20) + Q(RSex63)] / 2, xếp hạng trên toàn universe |
| A6 | Bền vững | PERSIST = 100 × tỷ lệ số phiên trong 20 phiên gần nhất có hạng RSex20 nội ngành ≥ 75. Thành phần ngành cố định tại t; ngành dưới 4 mã thì xếp hạng trên toàn universe |
| A7 | Xác nhận | T = 100 × TrendTemplate / 6, cùng 6 điều kiện với M1. U = 100 × GTGD các phiên tăng / GTGD các phiên có biến động, trong 20 phiên. C = (T + U) / 2 |
| A8 | Chống chịu | TB(r_i − r_VNI) trên các phiên VN-Index giảm trong 60 phiên gần nhất (cần ≥ 10 phiên giảm). R = Q(·) |
| A9 | Điểm mã | Stock = (L + PERSIST + C + R) / 4. Thành phần thiếu dữ liệu nhận 50 (trung tính) |
| A10 | Radar A | **A1 = 0,75 × Stock + 0,25 × S** (ứng viên). **A0 = Stock** (đối chứng không có tầng ngành) |

**Nhãn vai trò**, chỉ để hiển thị, không cộng điểm:

| Nhãn | Điều kiện |
|---|---|
| Dẫn dắt ngành | Hạng RSex20 nội ngành ≥ 75 và PERSIST ≥ 50 |
| Trụ | Thuộc top 10 quyền số VN-Index |
| Trụ dẫn dắt | Đạt cả hai điều kiện trên |
| Trụ gây áp lực | Trụ và đóng góp 5 phiên < 0 |
| Kéo chỉ số, ngành hẹp | Trụ, đóng góp 5 phiên > 0 và B50 của ngành < 50 % |

Mỗi mã có tối đa một nhãn chính (Trụ dẫn dắt / Dẫn dắt ngành / Trụ), cộng thêm nhãn phụ nếu có. "Dẫn dắt ngoài trụ" là bộ lọc trên giao diện (dẫn dắt ngành và không phải trụ), không phải nhãn riêng.

**Không cộng điểm cho vốn hoá lớn.** Mã HNX / UPCoM có đóng góp VN-Index ghi "không áp dụng" và vẫn được xếp hạng như mọi mã khác.

**Bối cảnh thị trường** (chỉ để mô tả và chia nhóm kết quả, không đổi trọng số):
- **TĂNG:** VN-Index > MA50 > MA200 và ≥ 55 % mã trên MA50.
- **YẾU:** VN-Index < MA200, hoặc < 35 % mã trên MA50.
- **TÍCH LUỸ:** các trường hợp còn lại.
- **Phân kỳ 20 phiên** = r20 của VN-Index − TB r20 của universe (bình quân đều).

## 4. Danh mục (cho sổ và kiểm định)

**Cân bằng và giới hạn**
- Cân bằng mỗi 20 phiên, theo lịch cố định tính từ bản ghi đầu tiên.
- 20 mã, mỗi mã 5 %.
- Tối đa 3 mã mỗi ngành ICB cấp 2. Mã thiếu ngành gom thành một nhóm "chưa phân loại", cũng tối đa 3 mã.
- Tối đa 5 mã trụ. Chỉ áp ở bản trực tiếp, vì chưa có lịch sử quyền số theo thời điểm.

**Cách chọn**
1. Giữ các mã đang nắm nếu còn trong top 30 và không vi phạm giới hạn.
2. Thêm mã theo điểm giảm dần.
3. Thiếu mã đủ điều kiện thì giữ tiền mặt, không nới giới hạn.

**Cách chấm**
- Lợi suất từ đóng cửa t+1 tới đóng cửa t+21, trừ VN-Index cùng kỳ.
- Phí = 0,30 % × tỷ lệ thay mã, giống T3 để so sánh được.
- Mã không còn giá ở t+21 lấy giá cuối có, và vẫn nằm trong mẫu số.

## 5. Giao diện (tab con "Radar dẫn dắt" trong tab Ngành)

- **Dải bối cảnh:** trạng thái thị trường, phân kỳ, độ rộng.
- **Bảng ngành:** S, M, B, D, Gap, số mã, trạng thái.
- **Bảng mã:** hạng, mã, ngành, A1, hạng nội ngành (ví dụ 2/18), PERSIST, xu hướng, nhãn vai trò, M1 (hạng), cảnh báo.
- **Ngưỡng cảnh báo** (chỉ hiển thị): khối ngoại 20 phiên < 0; gia tốc LNST < 0; ΔB ngành < 0; U < 50 %; Gap ngành > 5 điểm %.
- **Thẻ một mã:**
  - vì sao được chọn: đóng góp từng thành phần;
  - bằng chứng ngược chiều: khối ngoại (z foreign20 của M1), LNST giảm tốc (z npAccel), độ rộng ngành giảm, GTGD phiên tăng không xác nhận, ngành phụ thuộc top 3;
  - đóng góp VN-Index.
- **Danh mục hôm nay:** kèm danh sách mã bị loại vì đủ trần ngành hoặc trần trụ.
- **Sổ A-r1:** số cửa sổ, trung bình, các cổng đạt.

## 6. Giới hạn

- Kho chuỗi giá 5 năm bắt đầu khoảng 12/2021. Giai đoạn phát triển (trước 2025) chỉ có khoảng 2 năm sau phần khởi tạo, tức khoảng 24 cửa sổ 20 phiên.
- Quyền số trụ dùng số cổ phiếu hiện tại, nên lịch sử trụ chưa đúng theo thời điểm. Ảnh chụp `radar:pit` lưu từ ngày bật công tắc.
- Universe là danh sách mã hiện tại, nên có thiên lệch sống sót, giống T3.
