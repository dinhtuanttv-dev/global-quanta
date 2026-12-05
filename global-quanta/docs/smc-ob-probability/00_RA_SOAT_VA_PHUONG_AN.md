# SMC tab Kỹ thuật › 1. Phân tích kỹ thuật: rà soát + phương án "Phá vỡ cấu trúc (MSB) & Xác suất Order Block"

Ngày: 05/12/2026. Người lập: Claude. Ảnh tham chiếu của người dùng: chart vàng/USD 1 giờ, có
- nhãn **MSB** kèm đoạn ngang từ đỉnh/đáy bị phá tới nến phá;
- vùng **OB (mua / bán) kèm % xác suất** (75%, 80%), có vòng tròn ở nến gốc;
- thẻ **Statistics** (Reliability 82,6%, HP-OB Count);
- chú giải bật/tắt 3 nhóm: Market Structure / Order Block / OB Probability.

Tài liệu này CHỈ là rà soát và đề xuất: không sao chép mã của script TradingView, mà dựng lại bằng engine `quant-core` sẵn có.

## 1. Hiện trạng

| Phần | Ở đâu | Đang làm gì |
|---|---|---|
| Cấu trúc BOS / CHoCH | `src/lib/quant-core/structure.ts` | Pivot fractal 5/5, chỉ dùng sau khi XÁC NHẬN (nến i+5) → không nhìn trước, không vẽ lại. Có độ "displacement" (thân ≥ 1 ATR) và z KL của nến phá |
| Order Block | `src/lib/quant-core/zones.ts` `detectOrderBlocks` | Nến ngược màu cuối trước chân phá cấu trúc; trạng thái ACTIVE / MITIGATED (chạm giữa vùng) / BREAKER (đóng cửa xuyên) / EXPIRED (120 phiên); đếm lần test; có `quality` 0–1 (displacement · KL · hằng số) nhưng **không hiển thị, chưa hiệu chuẩn** |
| FVG, thanh khoản BSL/SSL, Premium/Discount/OTE | `zones.ts` | Đầy đủ, có trạng thái theo thời gian |
| Vẽ trên chart | `chart/buildScene.ts` (lớp `smc`) | Chỉ vùng còn hiệu lực: tối đa 10 OB ACTIVE, 10 FVG mở, 6 vùng thanh khoản, dải PD/OTE. Phần trước xác nhận vẽ mờ (R2) |
| BOS / CHoCH trên chart | `TVChartPanel.tsx:520-521` | Chỉ là **mũi tên / chấm** marker; không có đoạn ngang mức bị phá, không nhãn MSB |
| Bảng SMC | `MethodPanels.tsx` | Đếm tổng OB / FVG / BOS / CHoCH |
| Kiểm định đã có | `backend/src/market/chartSignals/CHART-SIGNALS-prereg.md` (R6) | CHoCH tăng làm tín hiệu mua: **−0,95% / 10 phiên ngoài mẫu (n 451) → KHÔNG ĐẠT**. Chưa từng đo OB "giữ vùng" |

Điểm mạnh: lõi SMC đúng thời điểm (point-in-time), có test, đã sạch lỗi nhìn trước của bộ phát hiện cũ (gỡ ở R1).

## 2. Khoảng trống so với ảnh

1. **MSB không nhìn thấy được như ảnh**: chỉ có mũi tên, không biết mức nào bị phá, không phân biệt BOS (tiếp diễn) / CHoCH (đảo chiều) bằng chữ.
2. **OB không có xác suất**: `quality` là công thức tay, không phải xác suất; không có thước đo "OB như thế này trước đây giữ được bao nhiêu %".
3. **Không có thẻ thống kê** (độ tin cậy của con số xác suất, số OB xác suất cao đang mở).
4. **Một công tắc "SMC" cho tất cả**: không bật riêng Cấu trúc / OB / Xác suất như chú giải trong ảnh.
5. OB đã bị chạm (MITIGATED) biến mất ngay: không thấy được OB nào đã giữ / đã thủng (ảnh vẽ OB kéo dài tới khi bị phá).

## 3. Phương án

### 3.1 Xác suất OB — định nghĩa (khoá ở bản đăng ký trước OBP-r1, viết TRƯỚC khi đo)

- **Kết cục của một OB** (tính từ nến xác nhận, chỉ dữ liệu sau đó):
  - **GIỮ**: lần chạm vùng đầu tiên, sau đó giá đóng cửa vượt mép xa của vùng thêm ≥ 1×ATR theo hướng OB, trước khi đóng cửa xuyên mép kia.
  - **THỦNG**: đóng cửa xuyên mép kia trước.
  - **CHƯA RÕ**: chưa chạm vùng hoặc chưa phân định trong 40 phiên → không tính.
- **Xác suất cho OB mới tại phiên t** = tỉ lệ GIỮ của các OB **đã có kết cục trước t**, co về tỉ lệ nền theo Beta-nhị thức:
  - p = (giữ + α) / (n + α + β), α / (α + β) = tỉ lệ nền;
  - tỉ lệ nền tính trên universe TRONG MẪU, theo 3 nhóm đặc trưng chốt trước: displacement ≥ 1,5 ATR (có / không), z KL nến phá ≥ 1 (có / không), BOS hay CHoCH;
  - trọng số α + β = 20 (một mã cần khoảng 20 OB đã có kết cục mới lấn được tỉ lệ nền).
- **HP-OB** (xác suất cao) = p ≥ ngưỡng chốt trước (đề xuất 70%).
- **Độ tin cậy** trong thẻ thống kê = độ hiệu chuẩn ngoài mẫu: các OB được báo p ≈ 70% thực tế giữ khoảng 70%. Hiện bằng Brier skill so với tỉ lệ nền, kèm n. Không dùng một con số "82,6%" không rõ nghĩa.
- Không nhìn trước: kết cục của OB chỉ dùng khi đã phân định trước phiên đang tính. Test bắt buộc: thêm nến tương lai không làm đổi p của quá khứ.

### 3.2 Kiểm định OBP-r1 (chạy MỘT lần, trên Gateway)

- **Dữ liệu**: universe bộ lọc, khung Ngày; chia trong / ngoài mẫu như các prereg khác.
- **ĐẠT khi**:
  - (a) ngoài mẫu n ≥ 300 OB có kết cục;
  - (b) Brier skill ngoài mẫu > 0, khoảng tin cậy bootstrap theo mã không chứa 0;
  - (c) độ dốc hiệu chuẩn 0,7–1,3;
  - (d) HP-OB ngoài mẫu giữ vùng cao hơn tỉ lệ nền ≥ 8 điểm %, n ≥ 100.
- **Phụ, chỉ mô tả**: lợi nhuận 10 phiên khi mua ở lần chạm đầu của HP-OB so với OB thường. KHÔNG dùng để đổi định nghĩa.
- **KHÔNG ĐẠT** → con số vẫn hiện nhưng ghi "tỉ lệ lịch sử — MÔ TẢ, chưa hiệu chuẩn được", và thẻ thống kê ghi KHÔNG ĐẠT.

### 3.3 Giao diện (theo ảnh, giữ chuẩn QUANTA UI v2, mọi lớp TẮT mặc định, ghim theo nến)

- **MSB**:
  - đoạn ngang mảnh từ đỉnh/đáy bị phá tới nến phá, nhãn "MSB" (BOS) hoặc "CHoCH" (đảo chiều), màu theo chiều;
  - nét đậm khi có displacement, nét mảnh khi không;
  - giới hạn 6 MSB gần nhất (như hiện nay).
- **OB**:
  - vùng kéo dài tới khi bị thủng (BREAKER) hoặc hết hạn;
  - vòng tròn ở nến gốc; nhãn "OB mua 75%" / "OB bán 80%";
  - OB đã chạm mà còn giữ: viền nét đứt; đã thủng: ẩn (hoặc mờ nếu bật "lịch sử").
- **Thẻ "Thống kê OB"** góc trên phải chart:
  - độ tin cậy (hiệu chuẩn OBP-r1) và nhãn ĐẠT / MÔ TẢ;
  - số HP-OB đang mở;
  - n OB có kết cục của mã này, tỉ lệ nền.
- **Chú giải góc dưới trái** với 3 công tắc con: Cấu trúc (MSB) · Order Block · Xác suất OB. Lớp `smc` thành nhóm có 3 lớp con; FVG / thanh khoản / PD giữ trong "SMC nâng cao".
- **Khung**: Ngày, Tuần và 1H (nến phút đã có). Xác suất tính riêng từng khung.

### 3.4 Tích hợp

- **Smart Note**: thẻ "OB xác suất cao" cho mã đang xem (điểm gốc, vùng, p, kết cục các OB trước), có nút Vẽ lên chart và mốc cảnh báo (chạm vùng / thủng vùng).
- **Cảnh báo trong phiên** (IA3): trigger "giá chạm HP-OB" và "thủng OB" (chiều giảm = cảnh báo rủi ro, theo quyết định 05/12).
- **Hợp lưu v2**: thêm cột mô tả "p OB gần nhất". KHÔNG vào điểm cho tới khi OBP-r1 ĐẠT.

## 4. Lộ trình (mỗi bước 1 PR, tóm tắt trước khi làm)

| Bước | Nội dung | Kiểm tra |
|---|---|---|
| SM0 | Đăng ký trước OBP-r1 (mục 3.1–3.2), trước khi đo bất kỳ tỉ lệ nào | Mời GPT phản biện định nghĩa (tuỳ người dùng) |
| SM1 | Engine `quant-core`: `obOutcome`, `obProbability` (Beta-nhị thức theo thời điểm), đặc trưng nhóm | Test không nhìn trước, test hiệu chuẩn trên dữ liệu tổng hợp |
| SM2 | Gateway: job tỉ lệ nền (trong mẫu) + chạy OBP-r1 một lần, lưu KV | Kết quả ghi vào prereg |
| SM3 | Chart: MSB đoạn + nhãn, OB + %, thẻ thống kê, chú giải 3 công tắc | E2E bản build 1920 + 390 px, ảnh so với tham chiếu |
| SM4 | Smart Note OB, trigger trong phiên (cùng IA3), cột Hợp lưu | E2E |

## 5. Cần người dùng quyết

1. Định nghĩa "GIỮ vùng" (vượt mép xa ≥ 1×ATR trước khi đóng cửa xuyên mép kia, trong 40 phiên): đồng ý hay muốn khác?
2. Ngưỡng HP-OB 70%?
3. OB đã thủng: ẩn hẳn (mặc định) hay hiện mờ khi bật "lịch sử"?
4. Có mời GPT phản biện bản đăng ký OBP-r1 (SM0) không?
5. Thứ tự: làm SM0–SM4 sau IA1 (như yêu cầu), hay xen kẽ với IA2–IA5?

## 6. Lựa chọn áp dụng (05/12/2026)

Người dùng bảo "tiếp tục làm" mà chưa trả lời từng câu ở §5. Claude dùng các phương án đề xuất:

1. Định nghĩa GIỮ như §3.1, chi tiết khoá ở `01_PREREG_OBP-r1.md`.
2. Ngưỡng HP-OB 70%.
3. OB đã thủng: ẩn mặc định, hiện mờ khi bật "lịch sử".
4. Mời GPT phản biện bản đăng ký (T-013).
5. Làm SM0–SM4 trước, IA2 sau.

Người dùng đổi được bất kỳ điểm nào trước SM2 (trước khi chạy đo).
