# 23 · G6: độ giống sơ đồ theo đường giá. Kết quả âm tính, hiển thị theo yêu cầu kèm cảnh báo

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

**Bản đầu (04/12):** không hiển thị.

**Sửa ngày 04/12, theo yêu cầu người dùng** ("G6: độ giống hình vẫn hiển thị"): hiện trên chart trong lớp Wyckoff Pro, chỉ cho cấu trúc hiện tại, ở một dòng chữ nhạt phía trên range. Cách hiện được thiết kế để không gây hiểu sai:

- **Chưa rõ phía:** hiện mẫu giống nhất **của mỗi phía**, ví dụ HPG khung Ngày: `Giống hình: Tích luỹ #1 70% · Tái phân phối 73%`. Không chọn phía hộ người xem, vì trước Phase D hình dạng đoán phía kém cả đoán theo phía đa số (§2).
- **Đã rõ phía** (engine đã khẳng định): chỉ so trong các mẫu cùng phía, ví dụ GMD khung Ngày: `Tái tích luỹ (Spring) 70%`.
- Dòng chữ luôn kèm **"(chỉ hình dạng, không dự báo phía)"**.
- % là độ giống hình (1 / (1 + d̄ / 0,25)), **không phải xác suất**.
- Mã nguồn: `structureShape()` trong `shape.ts`; vẽ ở `wyckoffProScene.ts`.

Những điều không đổi:
- Phần nhận dạng mẫu "gần mẫu …" trên nhãn range vẫn là `matchSchematic` theo **chuỗi sự kiện**. Nó chỉ gán mẫu khi đã có sự kiện Phase C/D (tệp 19).
- Không chạy thêm biến thể để "cứu" kết quả trên cùng bộ nhãn. Làm vậy là tinh chỉnh tới khi đẹp.
- Độ giống hình **không** đi vào engine, Smart Note hay điểm số nào.
