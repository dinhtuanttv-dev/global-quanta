# Radar dẫn dắt v2: vốn hoá, định hình giá và giao diện (17/12/2026)

**Trạng thái:** chỉ **mô tả**. Không đổi điểm A1/A0, danh mục, sổ A-r1 hay băm prereg `302d03341bc6719e`. Có test khoá: A1, A0 và hạng giống hệt khi có hay không có vốn hoá. Kiểm định OOS A-r1 KHÔNG ĐẠT (tệp 03), nên nhãn "Mô tả, chưa kiểm định" giữ nguyên. Các chỉ số dưới đây giúp **đọc** thị trường, không phải tín hiệu đã kiểm định.

**Quyết định (17/12/2026):** chủ dự án giao Claude quyết.
- Làm R1, R2 và R4. **Chưa làm R3** (A-r2 đưa vốn hoá và giai đoạn vào điểm), vì chưa có bằng chứng các lớp này tạo thêm lợi thế, và A-r2 chỉ kiểm được bằng sổ ghi tiến.
- Nhóm vốn hoá chia theo tỷ lệ **1/3**.

## 1. Lỗ hổng đã đo (production, phiên 16/12/2026, 168 mã)

| Lỗ hổng | Số liệu |
|---|---|
| RS mã nhỏ dao động gấp 3 lần mã lớn, nhưng xếp hạng chung một thang | Độ lệch RS so ngành 20 phiên: nhỏ 21 %, vừa 12 %, lớn 6,9 % |
| RS ngành chỉ tính bình quân đều | Ngân hàng: bình quân đều +4,0 %, theo vốn hoá −0,6 %. Mã nhỏ (KLB, NVB) dẫn, VCB và VPB đè. Bảng cũ không thấy điều này |
| Vốn hoá VNDirect đã nạp (`it.mcap`, 168/168 mã, cả HNX và UPCoM) nhưng không dùng | — |
| Không có giai đoạn giá, nền, đường RS hay tiến triển hạng | — |

## 2. R1: lớp vốn hoá (`radarEngine.js`)

**Nguồn vốn hoá:** VNDirect `MARKETCAP` tại phiên. Nếu thiếu, dùng số cổ phiếu (`matrix:shares`) × giá đóng cửa. Không có cả hai thì để trống, không đoán.

**Chia nhóm theo thời điểm:** sắp universe theo vốn hoá giảm dần.
- Hạng i < n/3: **Lớn**.
- Hạng i < 2n/3: **Vừa**.
- Còn lại: **Nhỏ**.

**RS trong nhóm:**
- `rsz20` = RS so ngành 20 phiên / độ lệch chuẩn RS của nhóm.
- `qTier` = trung bình phân vị (RS so ngành 20 và 63 phiên) **trong cùng nhóm**.
- Hạng trong nhóm = `tierRank` / `tierN`.

**RS ngành theo vốn hoá:**
- RS20 theo vốn hoá = Σ(vốn hoá × r20) / Σ vốn hoá − r20 VN-Index. RS63 tính tương tự.
- Nhãn đọc:

| RS20 bình quân đều | RS20 theo vốn hoá | Nhãn |
|---|---|---|
| > 0 | > 0 | Rộng |
| ≤ 0 | > 0 | Trụ kéo |
| > 0 | ≤ 0 | Mã nhỏ dẫn, trụ đè |
| ≤ 0 | ≤ 0 | Yếu |

- Ngành mỏng (dưới 6 mã) không có nhãn đọc.

**Ai kéo ngành:** đóng góp của mã = (vốn hoá / tổng vốn hoá ngành) × (r20 − r20 VN-Index). Tổng các đóng góp đúng bằng RS20 theo vốn hoá; có test. Hiển thị 2 mã kéo lên nhiều nhất và 2 mã đè xuống nhiều nhất.

## 3. R2: lớp định hình giá (`radarDescribe.js`)

**Giai đoạn và nền:** **dùng nguyên engine SEPA** (`classifyStage`, `scanVcp`, `scanAllBases`, `bestPattern`), không đổi công thức, để trùng với Bộ lọc SEPA.
- Giai đoạn: GĐ1 tích luỹ, GĐ2 tăng, GĐ3 phân phối, GĐ4 giảm.
- Nền: tên mô hình kèm trạng thái: Phá nền, Gần điểm mua, Rũ bỏ sau phá nền, Đang tạo nền, Đã chạy xa nền, Nền hỏng.
- Chạy trên chuỗi điều chỉnh mà job Top 20 đã nạp sẵn.

**Đường RS** = giá / VN-Index.
- "Đường RS lập đỉnh": RS ≥ 99,5 % đỉnh của nó trong 250 phiên.
- **"RS dẫn trước giá"**: đường RS lập đỉnh trong khi giá còn dưới đỉnh 52 tuần ít nhất 3 %.
- Sparkline 60 phiên, bằng 100 tại đầu cửa sổ.

**Tiến triển hạng:** hạng A1 tại phiên t−5 và t−20 tính bằng cùng engine. Δ dương nghĩa là đã lên hạng. Mã chưa có trong universe ở phiên đó ghi "mới".

**Ngành:** ΔS 5 phiên.

**Ngưỡng 99,5 % và 3 %** là ngưỡng kinh nghiệm, chỉ dùng để hiển thị.

## 4. R4: giao diện (chuẩn QUANTA, kính)

1. **Dải KPI** (`GlassKpiStrip`): bối cảnh, độ rộng, phân kỳ, số mã dẫn dắt theo Lớn · Vừa · Nhỏ, số mã RS dẫn trước giá, số mã phá nền.
2. **Bản đồ dẫn dắt × vốn hoá** (điểm nhấn), SVG thuần:

| Thành phần | Ý nghĩa |
|---|---|
| Trục ngang | Hạng RS so ngành trong cùng nhóm vốn hoá |
| Ba dải dọc | Lớn / Vừa / Nhỏ; trong mỗi dải, mã vốn hoá lớn ở trên |
| Cỡ chấm | Giá trị giao dịch TB60 |
| Màu chấm | Giai đoạn SEPA |
| Vòng sáng | RS dẫn trước giá |
| Viền đôi | Phá nền / gần điểm mua |

   - Bản đồ luôn vẽ toàn universe. Mã ngoài bộ lọc bị làm mờ.
   - Bấm chấm: mở thẻ mã (tự bỏ lọc nếu mã đang bị ẩn) và cuộn tới mã đó.
3. **Ai kéo ngành:** hai thanh RS20 (bình quân đều / theo vốn hoá), nhãn đọc, ΔS 5 phiên, chip mã kéo / đè (bấm mở thẻ mã). Bảng điểm ngành chi tiết đặt trong phần mở rộng.
4. **Danh sách mã:**
   - Lọc theo nhóm vốn hoá (Mọi cỡ / Lớn / Vừa / Nhỏ) cùng các bộ lọc cũ.
   - Máy tính: bảng thêm các cột vốn hoá, hạng trong cỡ, giai đoạn, nền SEPA, Δ hạng, đường RS 60 phiên.
   - Điện thoại (≤ 720 px): **thẻ** thay cho bảng. Chỉ render một kiểu, nên không có phần tử trùng.
5. **Thẻ mã:** thêm mục "Vốn hoá và định hình giá". Bằng chứng ngược chiều thêm hai trường hợp: GĐ4, và nền hỏng.
6. Thanh điểm vẽ bằng SVG, bỏ style viết trực tiếp. Không viết cứng màu; chữ ≥ 10 px.

## 5. Hiệu năng (đo trên 168 mã, chuỗi thật)

| Mục | Giá trị |
|---|---|
| Tổng thời gian dựng | 31 ms → 522 ms (chủ yếu do SEPA trên 168 mã, cộng 2 lần tính hạng cũ) |
| Tài liệu trả về | khoảng 94 KB → 162 KB |
| Thời điểm chạy | Một lần mỗi ngày, sau job Top 20 lúc 16:10 |
