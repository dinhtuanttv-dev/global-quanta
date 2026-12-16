# WY-r2 · Kiểm định đặt trước, kiểm cuối Wyckoff Pro `wy-pro-1.1` trên giai đoạn 3

**Commit tệp này TRƯỚC khi chạy `scripts/wyckoff-wyr2.ts`.** Chạy **đúng một lần** (tệp 25 §2–§3). Không có WY-r3 trên nhãn (tệp 25 §4).

Script từ chối chạy khi gặp một trong các trường hợp:
- tệp này chưa commit;
- tệp này hoặc bất kỳ tệp nào trong 30 tệp mã nguồn / nhãn ở §1 có sửa chưa commit;
- đã có dấu "đã bắt đầu" hoặc đã có tệp kết quả (§6);
- một trong năm trường mã băm dưới đây không khớp **đúng tên trường**.

## 1. Đối tượng

### Mã băm (script đọc theo tên trường)

- cấu hình: `6ed72c69ab04f33d01cf313d99e7c8faee23d2cbe26b77b7c8953d863dd4d8e6`
- mã nguồn: `6f60062655e1c45d5f7dea7348310c573ddcea35adfc0238db896b5395b2757a`
- nhãn gốc: `29406f3d94e04be0eac88953e50117296c06f4a3831ca98517f97d878551c477`
- nhãn chấm: `8f1a7450a3f8e37dcb369560b9033f686f0cab7ca35f9a2c3fc7739add02b050`
- dữ liệu: `ab77798ddc2e6d275b91b0fa1f44b24b74be82f577bccdb05087281dedc1318b`

**Cách tính:**
- **Cấu hình:** sha256 của `{WY_PRO_VERSION, WY_PRO_V11_VERSION, PRO_PARAMS, PRO_PARAMS_V11, WYR2}`. Hằng `WYR2` chứa mốc cắt, tên và mã băm của hai bộ nhãn, các mốc tách thời gian, kỳ hạn, placebo, bootstrap, hạt giống, ngưỡng, dung sai và chi phí.
- **Mã nguồn:**
  - Lấy toàn bộ **bao đóng import khi chạy** từ `wyckoff-wyr2.ts` và `wyckoff-wp0-baseline.ts`, không tính `import type`. Gồm 30 tệp, xuống dòng LF.
  - Trong đó có: engine Pro, `dw.ts`, `eval/score.ts`, `eval/gold.ts`, `math.ts`, toàn bộ chuỗi v2 (`wyckoff.ts`, `wyckoffPlan.ts`, `wyckoffEvidence.ts`, `wyckoffTests.ts`, `wyckoffSignals.ts`…), v3 và bốn tệp nhãn.
  - Danh sách tính lại mỗi lần chạy và ghi vào tệp kết quả.
- **Nhãn:** script kiểm đúng `version`, đúng mã băm, hai mã băm khác nhau, cùng 20 mã, cùng `asOf` 2026-12-04.
- **Dữ liệu:**
  - sha256 của chính các hàng ≤ 2026-12-04 **đưa vào engine**, theo tên chuỗi.
  - Đọc **một lần** vào bộ nhớ. Kiểm tính hợp lệ trước khi băm: ngày tăng nghiêm ngặt, OHLC hữu hạn và > 0, KL ≥ 0, high/low bao open/close, tuần không trùng.

### Engine và bộ so sánh

- **Engine kiểm:** `wy-pro-1.1` = `PRO_PARAMS_V11` (tệp 26 §3–§4).
  - Khung Ngày: `g3Week: 2`, có bối cảnh Tuần từ ≤ 750 tuần **đã đóng** trước tuần của nến.
  - Khung Tuần: giống 1.0.
  - Đi tiến theo thời gian bằng `scripts/wyckoff-walk-g3.ts`. Đây là **đúng hàm** đã dùng khi chỉnh G3, tách nguyên văn từ `wyckoff-g3-eval.ts`. Đã đối chiếu: đầu ra cũ và mới giống hệt nhau (§2).
- **So với:**
  - **v2** (engine mặc định hiện nay), chạy cùng lần, cùng các bước. Đây là mốc của cổng (a).
  - **1.0**: chỉ mô tả.

### Nhãn

Giai đoạn 3 gồm 20 mã: CTG BVH SHB GVR HDB LPB PLX POW SAB SSB TPB VIB VJC VRE BCM NLG HCM DCM VHC PC1.

- **Nhãn chấm** = `wp0s3-gold-ai-2` (G4).
  - 102 cấu trúc Ngày, 152 cấu trúc Tuần.
  - Trong đó 64 cấu trúc Ngày và 102 cấu trúc Tuần có độ tin thấp.
- **Nhãn gốc** = `wp0s3-gold-ai-1`. Bản G4 dựng từ bản gốc bằng các luật R8–R13 (tệp 20), không sửa tay:
  - thêm sự kiện;
  - ở 30/254 cấu trúc, ngày bắt đầu lùi về đúng nến PS/PSY (R8);
  - phía, kết cục, độ tin, hỗ trợ và kháng cự giữ nguyên.
- Giai đoạn 1–2 cũng được chỉnh trên bản G4. Kiểm mù T-007 so với bản gốc.

### Dữ liệu

- Lịch sử dài Gateway (`/api/market/elliott/history`), chụp ngày 16/12/2026, cắt tại nến **2026-12-04**. Đó là thứ Sáu, nên nến Tuần cuối đã đóng.
- Gồm 20 mã + VNINDEX, khung Ngày + Tuần.
- Lưu ở `C:\Users\HP\wyckoff-wyr2-data\s3-hist`, ngoài repo.
- Phần ≤ 04/12 khớp từng hàng với bản đã chụp cho T-007 (7 mã × 2 khung, 0 hàng lệch).

## 2. Đã thấy gì trước (nói thẳng)

- **Engine chưa từng được dùng để chỉnh hoặc chấm điểm trên 20 mã này.** G3 chỉ chỉnh trên giai đoạn 1+2, toàn thời gian có nhãn: Ngày từ 2021, Tuần từ 2013 (tệp 26 §1).
- **Hai lần engine đã chạy trên mã giai đoạn 3 mà không chấm điểm:**
  1. Ngày 16/12, khi đối chiếu hàm `walk` cũ và mới, tôi chạy cả hai bản trên SSB và PLX (1.1, từ 06/2024). Tôi chỉ so xem hai đầu ra có giống nhau không. Tôi không đọc đầu ra, không tính thước đo và không so với nhãn.
  2. Dòng "thử nghiệm" trên giao diện (#456) hiện kết quả 1.0 cho mã đang xem. Khi kiểm E2E của SN5-D đã mở chart HCM và VJC. Không có tham số nào được chỉnh sau đó.
- **Kiểm mù GPT (T-007, tệp 27 §3): mức TIN ĐƯỢC.** Đồng ý phía 94%, độ phủ 82%. Có 4 cặp ngược phía, đã ghi lại và không sửa nhãn.
  - GPT gán dày gần gấp đôi: độ chính xác 44%. Vì vậy W2 có thể phạt engine ở chỗ người gán nhãn thứ hai cho là có cấu trúc.
  - Mốc SOS/SOW chỉ khớp 56%, nên W6 có nhiễu nhãn.
- **Lợi suất của 20 mã này chưa từng được dùng** để chỉnh hay chọn bất cứ thứ gì. Lần duy nhất từng xem lợi suất Wyckoff Pro là cổng (b) của WY-r1, trên giai đoạn 1–2 (Ngày từ 2024, Tuần từ 2022).
- **Ngoài mẫu theo mã, không ngoài mẫu theo thời gian.** Engine được chỉnh trên cùng các giai đoạn thị trường của 30 mã khác. Phần tách theo thời gian ở §3 chỉ để mô tả. Kết luận chỉ là "khái quát sang mã mới", **không** phải "dự báo tương lai".
- **Rà soát trước khi chạy:** GPT T-030. Claude kiểm từng phát hiện, kết quả ở tệp 31.

## 3. Cổng (a): mô tả, quyết định engine mặc định cho lớp chart

- **Phạm vi:** gộp 20 mã, **toàn bộ thời gian có nhãn** (Ngày từ 2021-01-01, Tuần từ 2013-01-01, tới 2026-12-04). Khung Ngày **và** khung Tuần đều phải đạt.
- **Cách chấm:**
  - Bước 5 phiên (Ngày) / 2 tuần (Tuần), mỗi bước thấy ≤ 750 nến. Thước đo theo tệp 07/08.
  - **Không làm tròn ở bất kỳ bước nào** (`scoreFrame(…, {exact: true})` và `poolScores(…, false)`; T-030 #1).
  - So ngưỡng với dung sai số thực 1e-9, như WY-r1.
  - Quy ước gộp giữ như WY-r1: W6 là trung bình F1 từng khung, trọng số TP+FP+FN; W7 là trung bình tỉ lệ vẽ lại của các khung có mẫu.
- **Ngưỡng giống hệt WY-r1 §3, không nới:**

| Thước đo | Điều kiện đạt |
|---|---|
| W1 độ đúng pha | ≥ v2 + 0,15 |
| W3 range cũ | ≤ 0,05 **và** ≤ ½ v2 |
| W2 dương tính giả | ≤ v2 |
| W6 F1 sự kiện | ≥ v2 + 0,10 |
| W7 vẽ lại | ≤ 0,01 |
| W4a đúng hướng khi đã chốt | ≥ 0,75 **và** ≥ v2 + 0,15 |
| W4b độ phủ hướng | ≥ 0,40 |

**Chỉ mô tả, không dùng để quyết định:**
- **Tách theo thời gian:** Ngày trước/từ 2024-01-01, Tuần trước/từ 2022-01-01.
  - W6 ở các đoạn này lọc theo ngày **xảy ra** sự kiện, nên là thước đo hồi cứu.
  - W7 ở các đoạn này là số toàn kỳ, không đọc.
- Tập độ tin vừa + cao. Ở tập này chỉ đọc W1, W4a, W4b, W6.
- Engine 1.0.
- DW (hồi cứu, tệp 26 §4), số cấu trúc / số nhãn, tỉ lệ thất bại.
- **W3 = 0 của Pro là hệ quả của cách dựng** (tệp 26 §4), không chứng minh tính nhân quả.

## 4. Cổng (b): lợi suất, quyết định có được đề xuất vào điểm hay không

- **Tập mã:** 20 mã giai đoạn 3.
- **Tín hiệu:** engine 1.1 chạy ở **mọi nến** trong cửa sổ nhãn (Ngày từ 2021-01-01, Tuần từ 2013-01-01). Mỗi lần engine thấy ≤ 750 nến tới hết nến đó; khung Ngày dùng bối cảnh Tuần như §1.
- **Nến đủ điều kiện:** ngày nến **và** ngày cuối kỳ hạn đều ≤ 2026-12-04.
- **Một tín hiệu xuất hiện khi:**
  - cấu trúc hiện tại ở **Phase D**;
  - phía mua **và** đã có SOS hoặc LPS xác nhận tới nến đó; với phía bán là SOW hoặc LPSY;
  - mỗi cấu trúc chỉ tính **lần đầu trong cửa sổ** (khoá theo phía + ngày bắt đầu, giống WY-r1). Một cấu trúc đã có tín hiệu trước ngày đầu cửa sổ vẫn có thể được tính một lần trong cửa sổ.
- **Lợi suất vượt:**
  - Đóng cửa nến tín hiệu → đóng cửa sau **20 nến** (Ngày) / **4 nến** (Tuần) quan sát được của mã đó.
  - Trừ lợi suất VN-Index giữa **đúng hai ngày đó**, lấy từ khung **Ngày** của VN-Index, kể cả khi tín hiệu ở khung Tuần (T-030 #8: WY-r1 lấy giá Tuần "gần nhất ≤ ngày", có thể lệch tuần).
  - Thiếu giá VN-Index đúng ngày thì tín hiệu bị loại và được đếm (`dropped`).
  - Phía bán đổi dấu.
- **Placebo:**
  - Mỗi tín hiệu lấy **đúng 20** nến, có hoàn lại, từ các nến đủ điều kiện **có lợi suất tính được** của cùng mã, cùng khung, cùng cửa sổ, cùng kỳ hạn.
  - Lấy trung bình 20 nến đó cho từng tín hiệu, rồi gom theo ngày tín hiệu **giống hệt** tín hiệu thật, để hai bên cùng trọng số (T-030 #10; WY-r1 lấy trung bình mọi lượt rút).
  - Hạt giống: `seed`.
- **Kiểm định:**
  - Trung bình theo ngày tín hiệu, rồi trung bình các ngày.
  - **Circular block bootstrap** trên chuỗi ngày có tín hiệu: đơn vị khối là ngày có tín hiệu, không phải phiên lịch; lấy mẫu có hoàn lại. Độ dài khối ⌈n^(1/3)⌉, tối thiểu 2. Lặp 10.000 lần.
  - Hạt giống: seed + 1 (Ngày), + 2 (Tuần), cộng thêm 10 cho phía bán.
  - p một phía = (1 + số lần trung bình ≤ 0) / 10.001.
  - Lợi suất 20 phiên của các tín hiệu gần nhau có chồng lấn. p **không** phải bằng chứng chắc chắn về lợi thế giao dịch.
- **Một kiểm định đạt khi** đủ cả: ≥ 30 tín hiệu; ≥ 15 ngày khác nhau; trung bình > 0; p < 0,05; trung bình − placebo ≥ 1 điểm %.
- **Giả thuyết:**
  - H1: mua · Ngày
  - H2: mua · Tuần
  - H3: bán · Ngày
  - H4: bán · Tuần
- **Phía mua đạt** khi H1 **và** H2 cùng đạt. **Phía bán đạt** khi H3 **và** H4 cùng đạt.
- **Báo trước:**
  - Chỉ có 20 mã. Thử ống trên giai đoạn 1 (10 mã, trong mẫu) cho 3 tín hiệu bán Tuần. Vậy H4 nhiều khả năng **thiếu mẫu**. Điều này đã biết trước và không đổi quy tắc.
  - Lợi suất sau chi phí khứ hồi 0,3% chỉ để tham khảo.
  - Tệp kết quả ghi theo từng mã × khung: ngày nến đầu, số nến, số tín hiệu, số tín hiệu bị loại, cỡ nguồn placebo.

## 5. Quyết định: bảng đầy đủ, chốt trước (tệp 25 §4)

**WY-r2 ĐẠT** nghĩa là **cổng (a) ĐẠT**, tức cả Ngày và Tuần. Cổng (a) có **quyền phủ quyết**: khi (a) không đạt, kết quả (b) không mở được việc gì.

| (a) | (b) mua | (b) bán | Hệ quả |
|---|---|---|---|
| ✗ | bất kỳ | bất kỳ | **Quy tắc dừng.** Không giai đoạn 4, không WY-r3 trên nhãn. Wyckoff Pro giữ **vĩnh viễn** nhãn "mô tả", không vào điểm Elite / Hợp lưu / Smart Note. v2 vẫn mặc định. Phía nào của (b) đạt chỉ được ghi làm **giả thuyết cho sổ ghi tiến** (cổng ghi trước, tệp 07 §2), không có hệ quả nào khác. |
| ✓ | ✗ | ✗ | 1.1 **đủ điều kiện** thành engine mặc định của **lớp chart Wyckoff Pro** (PR riêng + cho phép đích danh). Không vào điểm. |
| ✓ | ✓ | ✗ | Như trên. Thêm: phía mua được **đề xuất** vào điểm. Chỉ tính điểm thật sau khi sổ ghi tiến xác nhận, kèm cho phép riêng. |
| ✓ | ✗ | ✓ | Như dòng 2. Thêm: phía bán được đề xuất theo cùng điều kiện. Phía mua trượt **không** chặn phía bán, và ngược lại; mỗi phía xét riêng. |
| ✓ | ✓ | ✓ | Như dòng 2. Thêm: cả hai phía được đề xuất theo cùng điều kiện. |

- **Không công bố lợi thế giao dịch** chỉ từ khớp nhãn. (b) là lợi suất trước chi phí, trên 20 mã.
- **Không chỉnh engine rồi chạy lại dưới tên WY-r2.**

## 6. Chạy đúng một lần

- Sau khi kiểm hết đầu vào, **trước lần gọi engine đầu tiên**, script tạo dấu `C:\Users\HP\wyckoff-wyr2-data\WY-r2-DA-BAT-DAU.json` bằng thao tác **độc quyền** (`wx`).
  - Dấu ghi commit, các mã băm và thư mục chạy.
  - Dấu nằm cạnh thư mục dữ liệu, nên dùng chung mọi worktree. Không bao giờ xoá dấu.
- Tệp kết quả cũng ghi độc quyền.
- **Lần chạy bị gián đoạn** (có dấu, không có kết quả) **vẫn tính là đã dùng.**
  - Muốn chạy lại thì phải ghi vào tệp 31: nguyên nhân (lỗi máy hoặc lỗi chương trình), xác nhận không có số nào đã được xem, và có cho phép đích danh của người dùng.
  - Không được sửa mã hay tham số giữa hai lần chạy, trừ khi sửa đúng lỗi gây gián đoạn. Khi đó phải có tệp đặt trước mới với mã băm mới.

## 7. Kết quả

- Script ghi `src/lib/quant-core/wyckoffPro/eval/wy-r2-result.json`, kèm commit của tệp này, các mã băm và danh sách tệp mã nguồn.
- Báo cáo viết ở `docs/wyckoff-pro/32_WY_R2_KET_QUA.md`.
