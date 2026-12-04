# 27 · GPT kiểm định trước WY-r2 (T-007, T-008)

Ngày 05/12/2026. Thực hiện bước 2 của tệp 25 §3. Mục 1–2 được commit **trước** khi nhận kết quả GPT.

## 1. T-007: GPT gán nhãn mù trên mẫu giai đoạn 3

**Cách chọn mẫu (cố định):**
- Xếp 20 mã theo `sha256(mã + "|WY-r2-blind")`.
- Lấy nhóm mã đầu tiên ngắn nhất có tổng số cấu trúc ≥ 30%.
- Kết quả: **SSB, PC1, PLX, VIB, GVR, CTG, VRE**, cả hai khung Ngày và Tuần. Đây là 85/254 cấu trúc (33%).

**Đảm bảo tính mù:**
- GPT chạy trên một bản checkout của `origin/main` (`4dec3e93`). Bản này **không có** tệp nhãn giai đoạn 3, tệp mô tả `spec-s3.ts`, nhật ký hay tệp 24.
- Lời giao việc cấm đọc thêm:
  - thư mục `gold/`;
  - `scripts/wyckoff-wp0-review/`;
  - các worktree khác;
  - lịch sử git;
  - chạy engine.
- GPT chỉ có tiêu chí (tệp 02 §3, 10 §3, 12 §2, 16 §2) và dữ liệu giá. Cửa sổ dữ liệu giống nhãn: Ngày từ 2021-01-01, Tuần từ 2013-01-01, tới 04/12/2026.

**Cách so sánh** (Claude chấm bằng script, so với `wp0s3-gold-ai-1`):
- **Ghép cặp:** cùng mã, cùng khung; độ trùng thời gian (giao / hợp, tính theo ngày) ≥ 0,3; ghép tham lam theo độ trùng giảm dần, mỗi cấu trúc ghép tối đa một lần. Cấu trúc đang mở lấy ngày kết thúc là 04/12/2026.
- **Thước đo:**
  - **Độ phủ:** số cặp / số nhãn Claude; **độ chính xác:** số cặp / số nhãn GPT.
  - **Đồng ý phía:** trong các cặp mà cả hai đã rõ phía.
  - **Đồng ý kiểu:** gồm 4 kiểu cộng "chưa rõ phía".
  - **Đồng ý SOS/SOW:** cùng loại và lệch ≤ 5 phiên (Ngày) hoặc ≤ 2 tuần (Tuần).

**Ngưỡng đọc kết quả, đặt trước:**

| Mức | Điều kiện | Hệ quả cho WY-r2 |
|---|---|---|
| **Tin được** | Đồng ý phía ≥ 85% và độ phủ ≥ 60% | Báo cổng (a) bình thường |
| **Độ tin thấp** | Đồng ý phía 70–85%, hoặc độ phủ 40–60% | Vẫn chạy WY-r2. Cổng (a) ghi kèm "nhãn độ tin thấp". Kết quả ĐẠT không đủ để đổi mặc định nếu chưa có sổ ghi tiến. |
| **Không dùng được** | Đồng ý phía < 70%, hoặc độ phủ < 40% | **Không chạy cổng (a) của WY-r2** trên nhãn này. Chỉ còn sổ ghi tiến (tệp 25 §4). Không gán nhãn lại để "cứu". |

**Không sửa nhãn giai đoạn 3 theo kết quả GPT** (tệp 25 §3). Bất đồng chỉ được ghi lại ở đây.

## 2. T-008: GPT rà soát code và cách đo G3

- **Phạm vi:**
  - `engine.ts`: các tuỳ chọn G3, `PRO_PARAMS_V11`;
  - `dw.ts`: `weekSideFn`;
  - `scripts/wyckoff-g3-eval.ts`;
  - tệp 26.
- **Câu hỏi:**
  - Có nhìn trước không (bối cảnh Tuần, mốc nến xác nhận)?
  - Có lỗi làm sai thước đo không?
  - Luật giữ/bỏ có được áp đúng không?
  - Kết quả có bị đọc quá lên không?
- Claude kiểm chứng từng phát hiện trước khi chấp nhận.
- **Nếu có lỗi code làm sai kết quả G3:** sửa lỗi, chạy lại luật giữ/bỏ **một lần**, và ghi lại ở đây (tệp 26 §2 cho phép trường hợp này).

## 3. Kết quả

(điền sau khi có kết quả)
