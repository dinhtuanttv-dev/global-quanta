# 26 · G3: engine wy-pro-1.1

Ngày 05/12/2026. Quy trình theo tệp 25. Mục 1–2 được commit **trước** khi chạy bất kỳ biến thể nào.

## 1. Dữ liệu dùng để chỉnh

- **Bộ nhãn:** G4 giai đoạn 1 + 2, gồm `wp0.g4` (sha `8afd6b99…`) và `wp0s2.g4` (sha `352e7c47…`). Tổng 30 mã, chấm **toàn bộ thời gian có nhãn**.
- **Dữ liệu tới:** 03/12/2026.
- **Giai đoạn 3 không dùng ở bước này.** Engine không chạy trên 20 mã đó.
- **Cách chạy:** tiến theo thời gian như WY-r1. Mỗi bước 5 phiên (Ngày) hoặc 2 tuần (Tuần), mỗi bước chỉ thấy tối đa 750 nến.

**Điểm gộp J:**

    J = W1 + W6 + ½(W4a + W4b) − W2 − 2·W3 (+ ½·DW, chỉ khung Ngày)

- **W1–W7** giữ đúng định nghĩa ở tệp 02/08.
- **DW (thước đo mới):** tỉ lệ cấu trúc Ngày cùng phía với cấu trúc Tuần cha, trong các cặp đã rõ phía.
  - Engine chạy một lượt trên toàn bộ dữ liệu, rồi nối Ngày với Tuần bằng `linkDayWeek` (tệp 22).
  - Bộ nhãn đạt 96%.
- **Mô tả thêm, không vào J:**
  - tỉ số số cấu trúc engine / số cấu trúc nhãn;
  - tỉ lệ cấu trúc thất bại (nhãn: Ngày 4%, Tuần 2%).

## 2. Luật giữ hay bỏ (giống tệp 15 §2)

**Một hướng thay đổi được GIỮ khi đạt cả ba điều kiện:**
1. ΔJ ≥ 0,01.
2. Bỏ từng mã ra (LOSO) mà ΔJ vẫn dương ở ít nhất 80% số mã.
3. Không thước đo nào xấu đi quá 0,02:
   - W1, W6, W4a, W4b không giảm quá 0,02;
   - W2 không tăng quá 0,02;
   - W3 phải bằng 0;
   - W7 ≤ 0,01.

**Thứ tự:**
- Thêm từng hướng riêng lẻ. Mỗi hướng chọn mức có ΔJ tốt nhất.
- Bật các hướng được giữ cùng lúc.
- Bớt từng hướng; hướng nào bớt đi mà J giảm dưới 0,005 thì bỏ.
- Không có vòng thử thứ hai trên cùng dữ liệu, trừ khi sửa lỗi code. Nếu có sửa lỗi code, phải ghi lại ở đây.

**Các hướng thử:**

| Mã | Nội dung | Các mức |
|---|---|---|
| G3a | **Chống vỡ vụn.** SOS/SOW quay lại range ở Phase E, khi chưa đi đủ 1× chiều cao, thì lùi về Phase C/B. Không đóng cấu trúc thành "thất bại" nữa. | tắt / bật |
| G3b | **Phase D trong range bằng JAC / phá ICE.** Mức Creek (ICE) là trung vị ≤ 3 đỉnh (đáy) phụ cuối ở nửa trên (dưới) range trong Phase B–C, giống G2. JAC xảy ra khi giá đóng cửa vượt Creek mà vẫn trong range, với KL ≥ 1,2 × trung vị. | tắt / chỉ sau Phase C / cả Phase B |
| G3c | **Xác nhận phá vỡ chặt hơn.** | breakAtr ∈ {0; 0,25; 0,5} × confirmBars ∈ {1; 2} |
| G3d | **Bối cảnh Tuần** (chỉ khung Ngày). Lấy phía của cấu trúc Tuần đang hoạt động, chỉ từ nến Tuần đã đóng. Khi khung Ngày định chốt phía NGƯỢC với Tuần: mức 1 đòi phá vỡ chặt hơn (confirmBars + 1, breakAtr + 0,5); mức 2 vừa làm như mức 1 vừa không nhận Spring/UTAD ngược phía (chỉ ghi ST-B/UT). | tắt / 1 / 2 |

Engine 1.0 giữ nguyên làm mặc định, cho tới khi WY-r2 có kết quả (tệp 25 §4).

## 3. Kết quả (chạy một lượt, 05/12/2026)

Script: `scripts/wyckoff-g3-eval.ts --ablate`. Nhật ký đầy đủ ở `g3-log.txt`.

| Hướng | Ngày | Tuần |
|---|---|---|
| G3a chống vỡ vụn | **BỎ**: ΔJ −0,113, W2 tăng 0,48 → 0,57 | **BỎ**: ΔJ −0,002 |
| G3b JAC sau Phase C | **BỎ**: ΔJ +0,004, dưới ngưỡng 0,01 | **BỎ**: ΔJ +0,004 |
| G3b JAC cả Phase B | **BỎ**: ΔJ −0,057, W4a 0,87 → 0,75 | **BỎ**: ΔJ −0,026 |
| G3c phá vỡ chặt hơn (5 mức) | **BỎ**: ΔJ tốt nhất +0,002 | **BỎ**: mọi mức đều ΔJ âm |
| G3d bối cảnh Tuần mức 1 | ΔJ +0,011 | (không áp dụng) |
| G3d bối cảnh Tuần mức 2 | **GIỮ**: ΔJ +0,025; LOSO 30/30; không thước đo nào xấu quá 0,02 | (không áp dụng) |

**wy-pro-1.1 = khung Ngày `g3Week: 2`, khung Tuần giữ như 1.0** (`PRO_PARAMS_V11` trong engine.ts).

Khung Ngày, giai đoạn 1+2, toàn thời gian:

| | 1.0 | 1.1 |
|---|---|---|
| W1 độ đúng pha | 0,348 | 0,353 |
| W2 báo nhầm cấu trúc | 0,480 | 0,486 |
| W4a đúng phía (khi đã chốt) | 0,874 | 0,884 |
| W4b độ phủ phía | 0,343 | 0,341 |
| W6 F1 sự kiện | 0,159 | 0,160 |
| **DW cùng phía Tuần** | **0,663** | **0,705** (bộ nhãn: 0,96) |
| Số cấu trúc / số nhãn | 1,88 | 1,86 |
| Tỉ lệ thất bại | 56% | 54% (bộ nhãn: 4%) |

**Đọc kết quả, nói thẳng:**
- Cải thiện **nhỏ**. DW tăng 4 điểm nhưng vẫn cách xa 96% của bộ nhãn. Engine vẫn tạo gần gấp đôi số cấu trúc so với nhãn, và hơn một nửa trong số đó thất bại.
- **Lý do G3b gần như không có tác dụng.** JAC sau Phase C chỉ kích hoạt 14 lần trên 30 mã, vì phần lớn cấu trúc vào Phase C rồi thất bại. Đây không phải lỗi code: đã kiểm số lần kích hoạt.
- **Nguồn thất bại chính.** Chạy mô tả trên khung Ngày từ 2019, có 289 cấu trúc thất bại:
  - **Spring-fail 89 + UT-fail 52 = 141, gần một nửa.** Engine nhận Spring/UTAD quá dễ, chốt sai phía, rồi giá phá ngược.
  - SOS-fail 64, SOW-fail 35.
  - Huỷ sớm ở bước AR 49.
- G3d mức 2 có ích chính vì nó chặn bớt Spring/UTAD ngược phía Tuần.
- **Theo luật ở §2, không chạy vòng thử thứ hai trên cùng dữ liệu.** Hướng "Spring/UTAD chặt hơn" chỉ được ghi làm ứng viên. Nếu WY-r2 không đạt, quy tắc dừng ở tệp 25 vẫn áp dụng.
- 1.1 **chưa** là mặc định và chưa đưa lên UI. Bước tiếp: GPT kiểm định (tệp 25 §3).

## 4. Sửa lỗi sau T-008 và chạy lại một lần (05/12/2026)

GPT rà soát code (tệp 28). Claude đã kiểm từng phát hiện trong code và dữ liệu (tệp 27 §3). Các lỗi có thật đã được sửa:

1. **Nhìn trước ở bối cảnh Tuần.**
   - `endIndex` của cấu trúc Tuần có thể ghi lùi về nến đỉnh, trước nến mà engine phát hiện kết thúc.
   - Sửa: thêm trường `closedIndex` (nến phát hiện); `weekSideFn` dùng trường này.
2. **Cửa sổ Tuần khi chấm khác chart.**
   - Lúc chấm dùng tới 1.357 tuần (VNINDEX), cố định tới asOf. Production chỉ dùng 750 tuần.
   - Sửa: mỗi bước chỉ dùng tối đa 750 tuần **đã đóng trước tuần của bước**.
   - Khung Tuần bỏ nến tuần dở dang (giai đoạn 1 có nến 03/12, ngày Thứ Năm).
3. **Đọc trước KL nến i+1 khi xét climax.** Lỗi này có **từ 1.0**. Sửa: không đọc quá nến đang xử lý.
   - Mốc 1.0 công bố ở WY-r1 giữ nguyên qua tag `wy-r1-prereg`.
   - Trên giai đoạn 1–2, J của 1.0 chỉ đổi 0,967 → 0,966.
4. **Lỗi nhỏ ở các hướng bị bỏ:**
   - G3a: đặt mốc `bFrom` khi lùi về Phase B.
   - G3b: giá phải **cắt qua** Creek/ICE (nến trước còn ở phía bên kia), và chỉ dùng đỉnh/đáy phụ từ Phase B, như G2.
5. **So ngưỡng bằng số chưa làm tròn** (`poolScores(…, false)`).
6. **Không còn chạy âm thầm như 1.0:**
   - `g3Week` mà thiếu `ctx.weekSide` thì báo lỗi.
   - Phiên bản ghi `wy-pro-1.1`.

**Chạy lại luật §2 một lần.** Nhật ký: `g3-log-sua-loi.txt`. Mọi quyết định **giữ nguyên**:
- Chỉ giữ G3d mức 2 cho khung Ngày: ΔJ +0,025, LOSO 30/30.
- DW 0,663 → 0,705. Tỉ lệ thất bại 0,56 → 0,54.
- G3a, G3b, G3c đều vẫn bị bỏ.
- Như vậy, lỗi nhìn trước gần như không ảnh hưởng tới kết quả. Dù vậy, nó vẫn phải được sửa trước WY-r2.

**Lời đọc kết quả được thu hẹp lại, theo T-008:**
- Kết luận chỉ là **"G3d mức 2 đạt luật trên tập chỉnh"**.
  - Khoảng +0,021 trong ΔJ +0,025 đến từ DW.
  - W2 xấu thêm 0,006.
  - LOSO 30/30 nghĩa là bỏ bất kỳ một mã nào thì ΔJ gộp vẫn dương. Điều đó **không** có nghĩa cả 30 mã đều tốt lên.
- **DW là thước đo hồi cứu.** Nó so phía cuối cùng của cấu trúc Ngày với cấu trúc Tuần cha, không so tại thời điểm ra quyết định. Mốc 96% của bộ nhãn tính trên tập cặp khác.
- **141/289 là tỉ trọng trong các cấu trúc đã thất bại.** Không suy ra "phần lớn cấu trúc vào Phase C đều thất bại".
- **Kết luận BỎ của G3a/G3b chỉ đúng cho biến thể đã đo.** Câu "không phải lỗi code" ở §3 được rút lại. Bản G3b đầu thiếu điều kiện cắt qua; sau khi sửa, kết luận vẫn là BỎ.
- **W3 = 0 là hệ quả của cách biểu diễn**: range đang hoạt động luôn kết thúc ở ngày chấm. Vì vậy W3 không phải bằng chứng cho tính nhân quả.

