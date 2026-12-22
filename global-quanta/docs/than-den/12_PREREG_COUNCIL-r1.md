# PREREG COUNCIL-r1 — Hội đồng phương pháp (BẢN NHÁP, CHƯA KHOÁ BĂM)

> Trạng thái: **nháp**. Chưa khoá băm, chưa chạy. Mọi con số dưới đây chỉ được sửa TRƯỚC khi khoá băm.
> Người duyệt khoá băm: người dùng. Chạy một lần duy nhất sau khi khoá. Kết quả được ghi kể cả khi không đạt.

## 1. Câu hỏi

Khi nhiều phương pháp trong Hội đồng (Wyckoff, Elliott, Weinstein, chu kỳ thời gian, Ichimoku) cùng mô tả một hướng
ở khung tuần, mã đó có vượt VN-Index nhiều hơn các bảng còn lại không? Đây là câu hỏi về **sự đồng thuận**, không phải
về một phương pháp riêng lẻ (các phương pháp riêng lẻ đã có phán quyết của chúng: WY-r1, EW-r1, PA-VOL-r1…).

## 2. Nhóm (giống hệt `council/ledger.js`, `consensusOf`)

| Nhóm | Định nghĩa (khung tuần) |
|---|---|
| `dong-thuan-len` | ≥ 3 phương pháp mô tả TĂNG/TÍCH LUỸ, 0 phương pháp mô tả GIẢM/PHÂN PHỐI |
| `dong-thuan-xuong` | ≥ 3 xuống, 0 lên |
| `mau-thuan` | có cả lên lẫn xuống |
| `khac` | còn lại (có dữ liệu) |

Phương pháp bậc C (kỷ luật) và price-action khung ngày không bỏ phiếu khung tuần.

## 3. Dữ liệu và thời đoạn (CẦN NGƯỜI DÙNG CHỐT)

- Rổ: _(chốt: VN100 theo danh sách tại từng thời điểm, hay rổ hiện tại?)_.
- Thời đoạn kiểm: _(chốt; phải nằm trước 2025 nếu dùng để chỉnh tham số — tham số hiện tại đã cố định, không chỉnh)_.
- Tần suất: một bảng / mã / tuần, phiên cuối tuần, giá điều chỉnh.
- Kỳ hạn: 5 và 20 phiên. Thước đo chính: lợi suất vượt VN-Index 20 phiên.

## 4. Giả thuyết và ngưỡng đạt

- **H1**: trung bình vượt 20 phiên của `dong-thuan-len` − của `khac` > 0, khoảng tin cậy 95% (bootstrap theo khối tuần) không chứa 0.
- **H2**: tương tự cho `dong-thuan-xuong` (dấu âm).
- **H3**: `mau-thuan` không khác `khac` (kiểm tra độ hợp lý, không phải điều kiện đạt).
- Đạt COUNCIL-r1 khi H1 **và** H2 đạt. Chỉ H1 hoặc chỉ H2 → "đạt một phần", nhãn vẫn là "Mô tả, chưa kiểm định".
- Mỗi nhóm cần ≥ _(chốt, gợi ý 200)_ quan sát; thiếu → "không đủ dữ liệu", không phải "đạt".

## 5. Điều không làm

- Không chỉnh tham số phương pháp sau khi thấy kết quả.
- Không bỏ mã, bỏ giai đoạn hay bỏ ca sai.
- Sổ chấm trực tiếp (`_state/council-ledger.json`) là **mô tả** đi kèm, không thay cho lần chạy này.

## 6. Việc còn lại trước khi khoá

1. Người dùng chốt mục 3 và ngưỡng ở mục 4.
2. Viết kịch bản chạy (đọc dữ liệu cũ, dựng bảng như `buildCouncil`, gom nhóm như `consensusOf`), kèm test.
3. Khoá băm tệp này (sha256) vào `docs/TASKS.md`.
