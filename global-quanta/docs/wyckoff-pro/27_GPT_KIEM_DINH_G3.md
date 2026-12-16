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

### T-008: rà soát code G3 (báo cáo GPT ở tệp 28), Claude kiểm chứng

| # | Phát hiện của GPT | Mức | Claude kiểm | Xử lý |
|---|---|---|---|---|
| 1 | Bối cảnh Tuần nhìn trước, do `endIndex` ghi lùi | Cao | **Đúng.** `close("done", eMaxIdx)` và `close("done", pv.index)` ghi ngày kết thúc trước nến phát hiện | Sửa: thêm `closedIndex` (tệp 26 §4) |
| 2 | Cửa sổ Tuần khi chấm khác chart; có tuần dở dang | Cao | **Đúng.** VNINDEX có 1.357 tuần > 750; giai đoạn 1 có nến tuần 03/12, ngày Thứ Năm | Sửa |
| 3 | Đọc KL nến i+1 khi xét climax (lỗi có từ 1.0) | Cao | **Đúng.** `slice(pv.index − 1, pv.index + 2)` khi pivot là nến hiện tại | Sửa cho cả hai phiên bản; J của 1.0 đổi 0,001 |
| 4 | DW là thước đo hồi cứu | Ghi chú | Đúng | Ghi vào tệp 26 §4 và vào prereg |
| 5 | So ngưỡng bằng số đã làm tròn | Trung bình | Đúng | Sửa |
| 6 | W3 = 0 do cách dựng; W7 phạm vi hẹp | Trung bình | Đúng | Ghi chú; công bố số sự kiện W7 đã kiểm (khung Ngày 28.742, khung Tuần 23.588) |
| 7 | G3a lùi về B mà `bFrom = −1` | Trung bình | Đúng | Sửa |
| 8 | G3b thiếu điều kiện "cắt qua"; pivot trước Phase B | Trung bình | Đúng | Sửa; G3b vẫn bị BỎ |
| 9 | `sosIdx = −1` sau JAC; phá ngược ghi SOS-fail | Trung bình | Đúng, nhưng chỉ ảnh hưởng G3b (đã tắt) | Để sau |
| 10 | `PRO_PARAMS_V11` thiếu bối cảnh thì chạy âm thầm như 1.0 | Ghi chú | Đúng | Sửa: báo lỗi + phiên bản `wy-pro-1.1` + test đường gọi thật |
| 11 | Tệp 26 §3 đọc kết quả quá mức | Trung bình | Đúng | Thu hẹp lời đọc ở tệp 26 §4 |

Không có phát hiện nào bị bác. Sau khi sửa và chạy lại một lần, mọi quyết định giữ/bỏ không đổi (tệp 26 §4).

### T-007: gán nhãn mù

**05/12, lần 1:** GPT chạm hạn mức sử dụng giữa chừng (mở lại 10:12), chưa có nhãn. Sẽ chạy lại cùng lời giao việc, trên cùng bản checkout mù.

**16/12, lần 2:** chạy xong. Thông tin lần chạy:
- Cùng lời giao việc (các điều cấm đọc như §1).
- Cùng bản checkout mù `4dec3e93`. Dữ liệu giá xuất từ Gateway, cắt đúng cửa sổ ở §1.
- GPT thoát mã 0. Repo mù không đổi.
- Nhãn GPT: `t007-gpt-nhan-mu.json`, sha256 `330ac81f…`. Nhật ký so: `t007-log.txt`.

**Sửa script so (trước khi đọc số):**
- `scripts/wyckoff-t007-compare.ts` lỗi "object is not iterable".
- Nguyên nhân: tệp nhãn ghi sự kiện dạng `{type, date, price}`, còn GPT trả `[type, date]`.
- Đã thêm bước chuẩn hoá về một dạng. Cách ghép cặp và ngưỡng không đổi.

| Khung | Nhãn Claude | Nhãn GPT | Độ phủ | Độ chính xác | Đồng ý phía | Đồng ý kiểu | SOS/SOW |
|---|---|---|---|---|---|---|---|
| Ngày | 35 | 87 | 74% (26/35) | 30% | 90% (19/21) | 58% | 46% |
| Tuần | 50 | 72 | 88% (44/50) | 61% | 95% (39/41) | 77% | 62% |
| **Gộp** | 85 | 159 | **82%** (70/85) | 44% | **94%** (58/62) | 70% | 56% |

**Mức theo ngưỡng đặt trước ở §1: TIN ĐƯỢC** (đồng ý phía 94% ≥ 85%, độ phủ 82% ≥ 60%). Hệ quả: cổng (a) của WY-r2 được báo bình thường.

**Bốn cặp ngược phía.** Chỉ ghi lại, **không sửa nhãn** (tệp 25 §3):

| Mã · khung | Claude | GPT |
|---|---|---|
| PLX · Ngày | phân phối 11/01/2021 → 12/05/2022 | tái tích luỹ 27/04 → 17/11/2021 |
| GVR · Ngày | tái tích luỹ 18/03/2024 → 23/03/2026 | phân phối 18/03/2024 → 01/07/2025 |
| GVR · Tuần | tái tích luỹ 22/03/2024 → 20/03/2026 | phân phối 22/03/2024 → 18/04/2025 |
| CTG · Tuần | tái phân phối 13/05 → 07/10/2022 | tích luỹ 24/06/2022 → 24/02/2023 |

**Đọc kết quả, nói thẳng:**
- **Hai bên đồng ý về phía**, khi cùng nhìn thấy một cấu trúc. Đây là phần quan trọng nhất cho W4a.
- **Hai bên không đồng ý về độ dày.** GPT gán gần gấp đôi số cấu trúc: độ chính xác 44%, khung Ngày chỉ 30%.
  - Phần lớn là các range ngắn mà nhãn Claude gộp vào một cấu trúc dài, hoặc bỏ qua.
  - Hệ quả cho WY-r2: thước đo **W2 (báo nhầm cấu trúc)** chấm theo nhãn Claude, nên có thể **phạt engine ở những chỗ một người gán nhãn thứ hai coi là có cấu trúc**. Số W2 phải được đọc kèm ghi chú này. Ngưỡng W2 không được nới.
- **Mốc SOS/SOW chỉ khớp 56%.** Thước đo sự kiện W6 vì vậy có nhiễu nhãn đáng kể.
- **GVR khác nhau ở cả hai khung**, nên đây là bất đồng có hệ thống, không phải nhiễu.
- Vẫn chỉ có **một người gán nhãn chuẩn**. GPT chỉ kiểm khoảng 33% số cấu trúc. Mức "tin được" là về phía, không phải về ranh giới hay mốc ngày.
