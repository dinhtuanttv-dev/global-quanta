# T-232: kế hoạch kiểm định đặt trước I16WU-r1 (nêm tăng phá lên, khung ngày)

Ngày 25/12/2026. Trạng thái: **KHOÁ** (người dùng duyệt 25/12: "duyệt kế hoạch trên và hoàn thành công việc").
- Script: [`../t232/prereg-run.mjs`](../t232/prereg-run.mjs), băm SHA-256 trong [`../t232/HASH.txt`](../t232/HASH.txt). Commit khoá có trước lần chạy duy nhất.
- Mục 2, 5 và 7 được sửa ở bước khoá (cách lấy sự kiện, chi tiết PF, pitcheck đã chạy, bỏ dòng I16W đủ); ghi ở mục 9.
- Sau khi chạy chỉ được sửa lỗi đã ghi sổ, kèm băm mới. Đổi luật thì phải tạo id mới (I16WU-r2) và chấm trên sổ tiến, không chấm lại trên cùng dữ liệu.

Nguồn ý tưởng: [01_S5_I16.md](01_S5_I16.md). Nhãn hiện tại: **Mô tả, chưa kiểm định.**

## 1. Vì sao cần kiểm định riêng

- S5 đo mã sửa I16W (nêm hai chiều). Ở đó chỉ một nhóm con có lợi nhuận vượt dương ở cả hai giai đoạn: **nêm tăng (RISING_WEDGE) phá lên, khung ngày.**

| Giai đoạn S5 | n | T+20 vượt trội (trước phí) | KTC 95% | Sau phí 0,6% |
|---|---|---|---|---|
| 2014–2017 | 139 | +3,14 | [1,29; 5,40] | +2,54 |
| 2018–2021 | 356 | +2,06 | [0,69; 3,59] | +1,46 (cận dưới ≈ +0,09) |

- Nhóm này được chọn **sau khi** xem khoảng 8 ô (2 mã sửa × 2 khung × 2 hướng) trên chính 2014–2021. Vì vậy 2014–2021 không còn dùng để xác nhận được: con số trên là kết quả tìm kiếm, không phải bằng chứng.
- Hướng này **ngược sách Pring**: theo sách, nêm tăng phá xuống. Cách giải thích đơn giản hơn là "phá vỡ theo đà" (momentum). Vì vậy kiểm định phải so với một đối chứng đà thuần (H2): nếu chỉ thắng thị trường mà không thắng đà thì hình nêm không thêm gì.

## 2. Luật cố định (không dò)

- **Mã sửa mới `I16WU`** trong `pring/fixes.js`:
  - chỉ RISING_WEDGE được xét hướng tăng (bidirectional); FALLING_WEDGE giữ nguyên chỉ phá lên;
  - không vào `PSV2_DEFAULT`;
  - khi tắt, bộ máy y như main.
  - Viết và test (lỗi trên mã cũ) **trước** khi khoá.
- **Bộ mã sửa khi chạy:** `PSV2_DEFAULT` hiện tại (I01, I02, I04, I05, I06, I10, I13, I15, WARN) + `I16WU`. Không I03, không I16, không I16W.
- **Sự kiện:** CONFIRMED, `type = RISING_WEDGE`, `dir = bull`, khung D.
  - Lấy bằng `validate.extractEvents` (point-in-time, cùng cách T-050: engine chỉ thấy nến ≤ t; ngày sự kiện = phiên xác nhận).
  - Dedup 20 phiên theo mã bằng `validate.dedup`, tính **sau** khi lọc nhóm.
  - Chỉ phiên đạt `eligibility` (thanh khoản, giá).
- **Nhãn x:** lợi suất vượt trội T+20 = mở cửa T+1 tới đóng cửa T+20, trừ trung bình tập mã đủ điều kiện cùng ngày, **rồi trừ phí 0,6%**. Đây là cùng định nghĩa `x20` của khung đo psv2, sau đó trừ phí.
- Không lọc thêm (điểm, sao, KL, xu hướng lớn): không có ngưỡng nào được chọn ở đây.

## 3. Dữ liệu

- Snapshot `C:\Users\HP\ihs-r1-data\snap-2026-12-15-v2`, 267 mã.
- **Chỉ nạp nến ≤ 31/12/2024** (`HARD_MAX` của khung đo). Không đọc dữ liệu từ 2025 (giai đoạn khoá).
- **Chặng xác nhận duy nhất:** sự kiện có `confirmDate` từ 2022-01-01 đến 2024-12-31, với T+20 (theo lịch chung) ≤ 31/12/2024.
- 2014–2021 **không** dùng để chấm. Chỉ dùng để nêu lại số S5 trong báo cáo.
- **Tình trạng của 2022–2024: bán mù.**
  - IHS-r1 đã dùng cửa sổ này (họ `hs`).
  - Chẩn đoán T-046 đã mô tả nó cho sự kiện Pring P4 theo nhóm G1–G4, trong đó có nêm (G3), nhưng chỉ chiều mà P4 sinh ra: nêm tăng **chỉ phá xuống**.
  - Sự kiện "nêm tăng phá lên" chưa từng được sinh ra trên 2022–2024 nên chưa ai xem.
  - Đây vẫn không phải mù hoàn toàn, vì bối cảnh thị trường 2022–2024 đã được xem. Báo cáo phải ghi rõ điều này.
- Sổ OOS của Pring (`validate.js`, từ 07/03/2026) **không** đụng tới ở đây.

## 4. Giả thuyết (một phía), Holm m = 2

| Mã | Nhóm thật | So với | Thống kê và p |
|---|---|---|---|
| H1 | Sự kiện mục 2 | 0 | TB x (sau phí). Bootstrap khối theo tháng ghép, 10.000 lần, hạt 20261225. p = tỷ lệ TB bootstrap ≤ 0 |
| H2 | Sự kiện mục 2 | **Đối chứng đà** (bên dưới) | Chênh TB x (thật − đối chứng), cùng bootstrap. p = tỷ lệ chênh ≤ 0 |

**Đối chứng đà** (cố định, không dò):
- Lấy các ngày-mã đủ điều kiện mà giá đóng cửa ≥ đỉnh cao nhất của **30 phiên** trước đó, hai phiên liền. Ngày thứ hai là ngày sự kiện, mô phỏng "giữ 2 thanh" của CONFIRMED.
- Bỏ ngày-mã có bất kỳ mô hình Pring tăng CONFIRMED nào trong [t − 20, t].
- Dedup 20 phiên theo mã. Dùng cùng nhãn x, cùng phí, cùng chặng.
- 30 phiên là độ rộng trung vị (`width`) của chính nhóm nêm tăng phá lên khung ngày trên sự kiện S5 2014–2021 (n = 592 trước dedup; p25 = 23, p75 = 38; 499 nêm nhỏ, 93 nêm lớn). Chọn theo hình dạng mẫu, không theo kết quả lợi nhuận. Con số này ghi cố định ở đây và không đổi sau khi xem kết quả.

Holm: p nhỏ hơn so với 0,025, p còn lại so với 0,05.

## 5. Cổng ĐẠT (đủ cả năm, trên 2022–2024)

1. n ≥ 100 sự kiện thật. Nếu ít hơn thì ghi **KHÔNG ĐỦ MẪU**, không kết luận, không chạy lại với chặng khác.
2. H1 qua Holm. TB x sau phí > 0.
3. H2 qua Holm. Chênh với đối chứng đà > 0.
4. PF luật VN > 1 trên nhóm thật.
   - Bộ mô phỏng chép nguyên từ T-046 (`docs/pring/t046/analyze.mjs`, chế độ luật): vào ở mở cửa T+1, dừng ở `failLevel` của mô hình, mục tiêu T1, giữ tối đa 60 phiên; bỏ lệnh khi trần khoá hoặc gap > 5%.
   - Luật T+ và biên độ theo sàn lịch sử như T-046: T+3 trước 29/08/2022, sau đó T+2.5. Chi phí mua 0,25%, bán 0,35%.
   - Chỉ tính sự kiện có phiên t+61 (lịch chung) ≤ 31/12/2024, để lệnh 60 phiên không cần nến sau ngày cắt. Sự kiện thiếu `failLevel` hoặc T1 bị bỏ (đếm trong kết quả).
5. Ít nhất 2/3 năm (2022, 2023, 2024) có TB x sau phí > 0.

**Báo cáo thêm, không phải cổng:**
- tỷ lệ thất bại, T1 %, MFE / MAE 20 phiên;
- số liệu theo năm;
- t Newey–West (trễ 3) của chuỗi tháng (danh mục lịch: mỗi tháng tối đa 10 sự kiện theo GTGD 20 phiên).

## 6. Kết quả được dùng thế nào

- **KHÔNG ĐẠT** (trượt bất kỳ cổng nào):
  - I16W / I16WU giữ tắt;
  - ghi "nêm tăng phá lên không có lợi thế xác nhận trên 2022–2024";
  - không dò lại ngưỡng, không đổi chặng.
- **ĐẠT** không tự bật gì. Nó chỉ cho phép:
  1. xin một suất trong registry Pring (T-051, e-LOND) để chấm trên **sổ tiến** (dữ liệu sau ngày khoá);
  2. sau đó người dùng mới quyết định có thêm `I16WU` vào `PSV2_FIXES` trên Gateway hay không, bằng câu cho phép riêng.
- Dù ĐẠT, nhãn giao diện vẫn là "Mô tả, chưa kiểm định" cho tới khi sổ tiến đạt.

## 7. Sai lệch đã biết

- **Thiên lệch sống sót:** snapshot chỉ có mã còn niêm yết.
- **Chọn sau khi xem:** giả thuyết chọn sau khi xem khoảng 8 ô trên 2014–2021. Chặng 2022–2024 là để chống lại đúng điều này.
- **2022–2024 bán mù** (mục 3).
- **Chế độ thị trường:** 2022 giảm mạnh, 2023–2024 hồi. Ba năm là cửa sổ ngắn; kết quả có thể phụ thuộc chế độ. Cổng 5 giảm phần rủi ro này nhưng không loại bỏ.
- `meanVol` nhìn trước 3 phiên (`patterns.js:13`): chỉ ảnh hưởng điểm, không ảnh hưởng vòng đời hay sự kiện CONFIRMED.
- Kiểm nhìn trước (`pitcheck.mjs`) đã chạy trước khoá trên **2014–2021** (không đụng 2022–2024), bộ máy repo + I16WU: 22.439 sự kiện; quét 98/98, sự kiện 120/120, validate 5/5 khớp, **0 lệch**. Riêng 1.514 sự kiện nêm tăng phá lên: 120/120 khớp.

## 8. Các bước (mỗi bước có câu cho phép thì mới làm)

| Bước | Việc | Cần |
|---|---|---|
| P0 | Người dùng đọc và sửa bản nháp này (luật, cổng, đối chứng) | ý kiến người dùng |
| P1 | Viết mã sửa `I16WU` (tắt mặc định) + test lỗi trên mã cũ; viết `prereg-run.mjs` (H1, H2, cổng, đối chứng đà); commit tài liệu + script + `HASH.txt` → **KHOÁ** | duyệt P0 |
| P2 | Chạy pitcheck trên sự kiện I16WU (0 lệch), rồi chạy `prereg-run.mjs` **một lần** | câu duyệt của người dùng (25/12, xem đầu tệp) |
| P3 | Ghi `ket-qua.md` + TASKS, báo người dùng | — |
| P4 | (Chỉ khi ĐẠT) xin suất registry / sổ tiến | câu duyệt riêng |

Không chạy OOS (sổ tiến từ 07/03/2026), không đặt biến duyệt OOS, không đổi `PSV2_FIXES` trên Gateway trong suốt kế hoạch này.

## 9. Ghi chép lúc khoá (25/12/2026)

- Sửa so với bản nháp #799: (a) lấy sự kiện bằng `validate.extractEvents` thay cho "như bt.mjs/refilter"; (b) pitcheck chạy trên 2014–2021; (c) PF: chép bộ mô phỏng T-046 và thêm điều kiện t+61 ≤ ngày cắt; (d) bỏ dòng "báo cáo thêm I16W đủ". Không đổi giả thuyết, cổng, đối chứng hay chặng.
- **Chạy thử mã trước khoá** (`I16WU_DRYRUN=1`, chỉ 2018–2021, đã xem ở S5): mục đích là bắt lỗi script. Kết quả chạy thử: n = 350 (S5: 356), TB x sau phí +1,47 (S5: +1,46); H2 chênh +0,61, p 0,24 (không qua); PF 1,99. Số này nằm trên dữ liệu phát triển, không phải kết quả kiểm định, và không dẫn tới thay đổi luật nào.
