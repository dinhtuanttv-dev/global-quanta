# 23 · G6: độ giống sơ đồ theo đường giá. Kết quả âm tính, không đưa lên giao diện

Ngày 04/12/2026. Đây là bước 4/5 (tệp 19 §4).

## 1. Cách làm

Mã nguồn: `src/lib/quant-core/wyckoffPro/shape.ts`.
- **Chuẩn hoá đường giá đóng cửa trong cấu trúc:**
  - giá → (giá − hỗ trợ) / (kháng cự − hỗ trợ);
  - thời gian → 0..1;
  - lấy mẫu lại thành 48 điểm.
- **Đường lý tưởng của mẫu:** lấy từ thư viện cấu trúc mẫu (tệp 19), chỉ phần tới pha hiện tại.
- **So sánh:** DTW với cửa sổ ¼. Độ giống = 1 / (1 + d̄ / 0,25), trong đó d̄ là khoảng cách trung bình mỗi bước.
- **Lọc mẫu:** chỉ theo chiều điểm dừng (SC hay BC). Phía được để ẩn, để xem hình dạng có tự nhận ra phía không.

## 2. Đo trên bộ nhãn G4

Chỉ các cấu trúc nhãn đã xong, thuộc phần trong mẫu. Script: `scripts/wyckoff-g6-eval.ts`.

| Đường giá đưa vào | Khung | Đúng phía | Mốc: luôn đoán phía đa số | Đúng số sơ đồ #1/#2 | Mốc: đoán đa số |
|---|---|---|---|---|---|
| Cả cấu trúc (đã chứa cú phá vỡ, **biết kết cục**) | Ngày | 99% | 71% | 81% | 87% |
| | Tuần | 98% | 76% | 73% | 83% |
| **Chỉ tới trước Phase D** (chưa biết phía) | Ngày | **37%** | 71% | 69% | 87% |
| | Tuần | **31%** | 77% | 73% | 83% |

**Đọc kết quả:**
- 98–99% ở dòng "cả cấu trúc" là **ảo**: đường giá đã chứa cú phá vỡ, nên hướng phá vỡ cho biết luôn phía.
- Trước Phase D, tức đúng lúc thông tin này có ích, hình dạng đoán phía **kém cả việc luôn đoán theo phía đa số**, và kém cả tung đồng xu.
- Đoán số sơ đồ cũng kém mốc đa số ở mọi trường hợp.
- Nguyên nhân có thể:
  - Phase A–C của tích luỹ và phân phối gần như đối xứng trong một range ngang. Sơ đồ chuẩn phân biệt chúng bằng **khối lượng và bối cảnh** (xu hướng trước, cao trào), không bằng đường giá.
  - Đường giá thật nhiễu hơn nhiều so với đường lý tưởng.

## 3. Quyết định

- **Không hiển thị** "độ giống hình" trên chart hay trong thẻ, vì sẽ gây hiểu sai.
- Giữ module và script đo để làm mốc, ví dụ nếu sau này thêm khối lượng vào phép so.
- Phần nhận dạng mẫu đang hiển thị vẫn là `matchSchematic` theo **chuỗi sự kiện**. Nó chỉ gán mẫu khi đã có sự kiện Phase C/D (tệp 19).
- Không chạy thêm biến thể để "cứu" kết quả trên cùng bộ nhãn. Làm vậy là tinh chỉnh tới khi đẹp.
