# IA1 — KL dự phóng theo đường cong trong phiên: kết quả đo

Ngày: 05/12/2026. Bước IA1 của `00_RA_SOAT_VA_PHUONG_AN.md` (lỗi #1: "KL ngoại suy tuyến tính so với đường cong chữ U").

## 1. Cách đo (chỉ đo, không tinh chỉnh ngưỡng 1,4×)

- **Dữ liệu**: nến phút SSI FC 20 phiên (06/11–04/12/2026) qua `/api/market/ta-intraday`, 30 mã:
  - 23 HOSE (FPT, HPG, VCB, MWG, SSI, VND, TCB, MBB, ACB, VHM, VNM, GAS, DGC, DXG, PDR, KBC, HSG, GEX, VIX, MSB, VPL, VJC, VIC);
  - 4 HNX (NTP, SHS, PVS, CEO);
  - 3 UPCoM (BSR, ACV, VEA).
- **Bỏ-một-phiên**: đường cong dựng từ 19 phiên còn lại, áp cho phiên bị bỏ ra. "TB" = KL trung bình 19 phiên kia (thay cho TB50).
- **Câu hỏi quyết định**: tại phút m, dự phóng ≥ 1,4× TB thì cả phiên thật có ≥ 1,4× TB không? Có 90/600 phiên thật đạt.
- **Script**: `backend/scripts/intraday-volume-curve-eval.mjs`; module `backend/src/market/strategies/intradayVolumeCurve.js`.

## 2. Kết quả

Sai số trung vị |dự phóng / thật − 1|, tuyến tính → đường cong trung vị (đo bằng script phụ cùng dữ liệu, không đưa vào repo):

| Phút giao dịch | HOSE | HNX | UPCoM |
|---|---|---|---|
| 15 | 79% → 52% | 58% → 58% | 60% → 57% |
| 30 | 48% → 36% | 50% → 48% | 47% → 42% |
| 90 | 27% → 26% | 33% → 30% | 24% → 26% |
| 150 | 24% → 19% | 21% → 20% | 18% → 17% |
| 180 | 18% → 15% | 17% → 17% | 9% → 13% |
| 225 | 10% → 8% | 8% → 9% | 6% → 8% |

Tỉ lệ lần dự phóng ≥ 1,4× KL thật (ước cao nặng), HOSE: phút 15 là 5% (tuyến tính) và 35% (đường cong); phút 90 là 4% và 18%.

Tức là **cách tuyến tính thường ƯỚC THẤP KL buổi sáng, hiếm khi ước cao**. Điều này NGƯỢC giả thuyết ban đầu của rà soát (ATO làm ước cao). Đường cong giảm sai số trung vị ở HOSE đầu phiên, nhưng ước cao nhiều hơn hẳn. Ở HNX/UPCoM, đường cong gần như không giúp gì.

Nhưng với **quyết định "đạt 1,4×"** (precision = đúng khi báo; recall = bắt được):

| Phút | Tuyến tính | Đường cong trung vị | Đường cong p75 | Đường cong p90 |
|---|---|---|---|---|
| 60 | 59% / 57% | 44% / 68% | 55% / 53% | 79% / 41% |
| 90 | 61% / 52% | 49% / 69% | 60% / 54% | 84% / 40% |
| 150 | 88% / 57% | 60% / 78% | 77% / 60% | 87% / 52% |
| 180 | 91% / 58% | 68% / 72% | 83% / 67% | 94% / 53% |
| 225 | 90% / 72% | 84% / 84% | 88% / 76% | 94% / 69% |

"KL thực đã đủ" (KL đã khớp ≥ 1,4× TB) đúng **100%** mọi mốc có báo. Nó bắt được 0% (phút 15–30), 2% (60), 9% (150), 20% (180), 44% (225).

## 3. Kết luận

- **Không phương án đường cong nào hơn hẳn cách tuyến tính** của sách (s.270):
  - trung vị đổi độ chính xác lấy độ bao phủ;
  - p75 ≈ tuyến tính;
  - p90 chính xác hơn nhưng bỏ sót nhiều.
  - Giả thuyết (chưa kiểm): phiên có KL lớn thật thường dồn KL vào đầu phiên, nên ước thấp lại an toàn.
- Vì vậy IA1 **giữ quy tắc tuyến tính** để quyết định trạng thái, và chỉ thêm cờ **"KL đã đủ thật"**.
- Module đường cong + script đo được giữ cho IA5 (sổ tiến): đo lại trên mẫu lớn hơn, theo thời gian thực.
- Đổi quy tắc chỉ khi có bản đăng ký trước. Mẫu hiện tại nhỏ (30 mã × 20 phiên); chọn phân vị sau khi xem bảng này là dò dữ liệu.

Giới hạn: một số mã có nến phút thưa. "TB" là 19 phiên chứ không phải TB50. Chỉ một tháng thị trường.
