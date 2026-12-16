# 04. Đặc tả khách quan IHS (IH2)

**Trạng thái:** bản nháp để duyệt. Chưa có mã.

**Nguồn của từng quy tắc:**
- [01](01_QUAN_SAT_TECH_CHARTS.md): Kibar.
- [03](03_NGUON.md): LMW, Brandt, và bảng kiểm T-032.

**Ký hiệu** (chuỗi ngày, chỉ dùng dữ liệu tới phiên t):
- `O H L C V`: giá và khối lượng.
- `tick(p)`: bước giá HOSE, `hoseTick`.
- `ATR%`: ATR 20 phiên chia cho giá đóng cửa.

## 0. Phạm vi và không đổi

- Engine mới `ihs-1.0.0`, mô-đun riêng `backend/src/market/strategies/ihsV1.js`.
- Hình học chạy ở frontend: `src/lib/ta-command-center/ihs/ihsGeometry.ts` và `chart/ihsScene.ts`.
- **Không sửa:**
  - `cupHandleV2.js`, `canSlimV2.js`;
  - `pring/*`;
  - `cupGeometry.ts`, `cupHandleScene.ts`;
  - các tệp `cup/*.tsx`.
- Công tắc `FEATURE_IHS`, mặc định tắt. Khi tắt, mọi API và giao diện phải y như `main`, kiểm bằng test so ảnh chụp.
- Khung: chỉ chart ngày (D) ở bản đầu. Mẫu dài hơn 1 năm thì đánh dấu và để dành cho khung tuần ở bản sau.

## 1. Điểm xoay nhân quả

1. Mỗi mức dùng hai bậc zigzag, theo đề xuất T-032 đã kiểm.

   | Bậc | Ngưỡng zigzag | Dùng cho mẫu dài | Đề xuất |
   |---|---|---|---|
   | Trung | `max(5%, 2,5×ATR%)` | 40–200 phiên | ≈ 2–9 tháng, khớp Kibar |
   | Lớn | `max(10%, 4×ATR%)` | 150–500 phiên | |

2. Một điểm xoay chỉ được dùng ở phiên t khi nó **đã xác nhận**: giá đã đảo chiều đủ ngưỡng zigzag tại một phiên `ci ≤ t`.
3. **Ngoại lệ cho vai phải đang hình thành** (trạng thái FORMING / SETUP):
   - `rsLow = min(L[hd+minSep .. t])`;
   - `rsLow` phải nằm ở `≤ t−2`;
   - giá đã hồi từ `rsLow` ít nhất 50% quãng đường lên đường cổ.

   Không cần zigzag xác nhận vai phải, vì Kibar vào lệnh ngay khi phá vỡ, trước khi vai phải "đủ chuẩn" trên zigzag.

## 2. Đường cổ

1. **Ứng viên:** mọi cặp đỉnh phản ứng đã xác nhận `(pA, pB)`, với `pA` nằm giữa vai trái và đầu, `pB` nằm giữa đầu và vai phải.
   - Mẫu complex có nhiều đỉnh hồi.
   - Ứng viên **đường ngang** lấy mức bằng trung vị của cụm đỉnh hồi nằm trong dung sai.
2. **Chạm:** đỉnh phản ứng k "chạm" khi `|H[k] − neck(k)| ≤ tol`.
   - `tol = max(1,5% × neck, 0,75 × ATR)`. Hệ số 1,5% lấy từ LMW.
   - Các lần chạm phải cách nhau ≥ 5 phiên.
   - **Tối thiểu 2 lần chạm.**
3. **Không xuyên:**
   - từ vai trái tới phiên t−1, không phiên nào **đóng cửa** trên `neck + tol`;
   - râu nến được vượt.
4. **Độ dốc:** `slopeRatio = (neck(rs) − neck(ls)) / Hh`, với `Hh = neck(hd) − L[hd]`.

   | `|slopeRatio|` | Phân loại |
   |---|---|
   | ≤ 0,15 | ngang |
   | ≤ 0,40 | dốc |
   | > 0,40 | loại |

   Ghi dấu dốc lên hay dốc xuống để kiểm IHS-H5.
5. Khi có nhiều ứng viên, chọn theo thứ tự: nhiều lần chạm nhất, rồi ngang trước dốc, rồi gần phiên t nhất.

## 3. Ràng buộc hình học (điều kiện cứng)

| # | Ràng buộc | Giá trị mặc định | Nguồn |
|---|---|---|---|
| G1 | Đầu là đáy thấp nhất của toàn mẫu | bắt buộc | LMW (E3 < E1, E3 < E5) |
| G2 | Đầu thấp hơn cả hai vai | `min(ls, rs) − hd ≥ max(3%, 1×ATR%) × hd` | Pring `headOver` 3%; T-032 |
| G3 | Độ sâu đầu so với đường cổ | `Hh / neck ≥ 8%` | T-032 (giá trị ứng viên) |
| G4 | Vai không quá nông | độ sâu vai trái và vai phải ≥ 15% của Hh | T-032; Kibar cho vai phải nông |
| G5 | Cân đối thời gian | `(rs − hd) / (hd − ls)` trong [0,33; 3] | Pring dùng 3; T-032 dùng 2,5 |
| G6 | Độ dài mẫu, từ vai trái tới phiên t | 40–500 phiên | Kibar 3–9 tháng, có mẫu 1–2 năm |
| G7 | Không phải nhiễu thanh khoản | giá trị giao dịch TB20 ≥ ngưỡng của universe; phiên KL = 0 ≤ 10% | T-032 |

LMW còn yêu cầu hai vai nằm trong 1,5% so với trung bình của chúng (rất chặt, cửa sổ 38 phiên). Kibar không yêu cầu cân đối giá hai vai. Ràng buộc này **không** đặt cứng, chỉ ghi vào checklist độ chuẩn.

**Cách chọn giá trị:**
- Các giá trị trên là mặc định viết **trước khi** xem bất kỳ kết quả nào.
- IH4 chỉ được thử **một lưới nhỏ đã khai trước** (tối đa 8 tổ hợp, gồm G3 ∈ {6%, 8%, 10%} và ngưỡng zigzag) trên bộ phát triển 2013–2021.
- Số tổ hợp đã thử được ghi vào kết quả để hiệu chỉnh kiểm định bội.

## 4. Phân loại

**TIẾP DIỄN** (H&S CONTINUATION) khi đồng thời:
- trước vai trái có nhịp tăng ≥ 25% trong 130 phiên;
- tại phiên phá vỡ `C > MA200` và MA200 đi lên, tức `MA200[t] > MA200[t−20]`.

**ĐÁY** (H&S BOTTOM) khi:
- trước vai trái có nhịp giảm ≥ 20% trong 250 phiên;
- MA200 tại đầu đi xuống, hoặc phần lớn thân mẫu nằm dưới MA200.

Ngoài hai trường hợp trên:
- `KHÁC`: vẫn hiển thị, nhưng tách nhóm riêng khi kiểm IHS-H2.
- Thiếu 220 phiên thì chỉ dùng xu hướng trước và gắn cờ `ma200Available: false`.

## 5. Biến thể

- **Complex:** bên trái hoặc bên phải đầu có ≥ 2 đáy sâu ≥ 15% Hh, ngăn bởi đỉnh hồi chạm đường cổ.
  - Gắn nhãn `variant: "COMPLEX"`.
  - Mức phủ nhận (dừng lỗ loại 4) = **đáy thấp nhất của cụm vai phải**.
- **Vai phải dạng nền:** biên độ vai phải ≤ 50% độ sâu vai trái và dài ≥ 5 phiên sát đường cổ. Gắn thẻ `rsShape: "flag" | "box"`.
  - Chỉ mô tả, không phải điều kiện.
- **Không có trong bản đầu** (ghi lại để làm sau):
  - H&S trên đường RS: chỉ tính cờ `rsBreak` để kiểm IHS-H6;
  - kết hợp với tam giác tăng;
  - khung tuần.

## 6. Mức giao dịch (đóng băng tại phiên phá vỡ)

| Mức | Định nghĩa |
|---|---|
| Mức phá vỡ (trigger) | `neck(t) × 1,03`, làm tròn lên theo `tick` |
| Phiên phá vỡ `bo` | Phiên đầu tiên có `C[bo] ≥ trigger` và `C[bo−1] < trigger` |
| Vào lệnh | Giá mở cửa phiên `bo+1`, chỉ khi `O[bo+1] ≤ trigger × 1,05` (vùng mua 5%, như Cốc v2). Quá vùng mua thì không vào, trạng thái `EXTENDED` |
| Dừng lỗ loại 2 | `neck(bo)` |
| Dừng lỗ loại 3 (LFD, theo Brandt) | Đáy của phiên `i < bo` gần nhất có cả cây nến nằm dưới đường cổ (`H[i] ≤ neck(i)`), trừ 1 bước giá |
| Dừng lỗ loại 4 (phủ nhận) | Đáy vai phải (cụm vai phải nếu complex), trừ 1 bước giá |
| Mục tiêu | `neck(bo) + Hh` |
| Ngày mục tiêu ước lượng | `bo + độ dài mẫu` |

Khi phá vỡ, các giá trị sau bị **đóng băng** và không tính lại bằng nến sau đó: đường cổ, đáy đầu, đáy vai phải, LFD, mục tiêu.

**Việt Nam:**
- **Kiểm khớp lệnh:** nếu `O[bo+1]` đã tăng trần, hoặc phiên khoá trần (`L = H` = giá trần), thì lệnh không khớp được. Chuyển sang phiên sau, vẫn trong vùng mua. Không giả định khớp ảo.
- **T+2.5:** không bán trước phiên `bo+3`, tức chiều T+2 tính từ ngày mua `bo+1`. Dừng lỗ chạm trước đó thì bán ở giá mở cửa phiên `bo+3`.
- **Phí:** giống CH-r1, gồm phí 0,15%, trượt 0,1% mỗi chiều và thuế 0,1%.

## 7. Vòng đời (giống ý nghĩa CupStatus, kiểu riêng `IhsStatus`)

| Trạng thái | Điều kiện |
|---|---|
| `FORMING` | Có vai trái, đầu và ≥ 1 lần chạm đường cổ sau đầu. Vai phải đang hình thành (§1.3) |
| `SETUP` | Vai phải hợp lệ, `C` trong khoảng [đường cổ − 5%; trigger) |
| `WEAK_BREAKOUT` | `C > neck` nhưng `< trigger` (chưa qua lọc 3%) |
| `BREAKOUT` | Phiên `bo` (§6). Kèm `volRatio` (KL / TB50) để kiểm IHS-H8, không bắt buộc |
| `POST_BREAKOUT` | Sau phá vỡ, chưa chạm mục tiêu hay mức phủ nhận, còn trong vùng mua |
| `EXTENDED` | `C > trigger × 1,05`, chưa chạm mục tiêu |
| `TARGET` | `H ≥ mục tiêu` |
| `FAILED` | `C < mức phủ nhận`. Trước phá vỡ: `C < đáy đầu` thì huỷ mẫu |

Sổ tín hiệu và backtest chỉ dùng `BREAKOUT`. Các trạng thái khác chỉ để hiển thị.

## 8. Dữ liệu và chia mẫu (chuẩn bị cho IH4)

**Nguồn:**
- Giá điều chỉnh VNDirect có từ 2013, qua route Gateway `/api/market/elliott/history?tf=D`, chụp một lần và lưu ngoài repo kèm mã băm, như WY-r2.
- VN-Index lấy từ cùng route.

**Chia mẫu:**

| Giai đoạn | Thời gian | Dùng để |
|---|---|---|
| Phát triển | 2013 → 2021 | Được xem kết quả, được chọn lưới §3 |
| Kiểm tra | 2022 → 2024 | Chạy một lần sau khi chốt tham số. Không chỉnh nữa |
| Khoá | 2025-01 → nến cuối đã chụp | Chạy **đúng một lần**, cần câu cho phép đích danh |

**Rủi ro đã biết, ghi vào prereg:**
- **Chệch sống sót:** universe là danh sách mã hiện tại, không có mã đã huỷ niêm yết.
- **Giá điều chỉnh lùi:** tỉ lệ đổi giá giữ đúng, trừ ngày GDKHQ, nhưng mức giá tuyệt đối thì không.
  - Bước giá và giá trần phải tính trên giá danh nghĩa, hoặc dùng xấp xỉ: `|C/Cprev − 1| ≥ 6,5%` và đóng cửa ở giá cao nhất.
- **Ít mẫu:** CH-r1 chỉ có 6 lần phá vỡ trên 3,5 năm. Trước khi viết prereg phải **đếm số mẫu** trên bộ phát triển, chỉ đếm, không xem lợi nhuận.

## 9. Trình bày (IH5, khuôn Cốc tay cầm)

- **Sketch / checklist / badge riêng:** `IhsSketch`, `IhsChecklist`, `IhsStatusBadge`.
  - Bố cục giống các thành phần `cup/*`.
  - Sơ đồ sách giống ảnh 231: vai trái, đầu, vai phải, đường cổ.
- **Chart scene** dùng nguyên thuỷ có sẵn trong `scene.ts`:
  - `band`: các giai đoạn xu hướng trước, vai trái, đầu, vai phải;
  - `poly` qua các cực trị và các lần chạm đường cổ;
  - `segment`: đường cổ;
  - `hline`: trigger, ba mức dừng lỗ, mục tiêu;
  - `zone`: vùng mua;
  - `vline` + `ring`: phiên phá vỡ;
  - `future`: tới ngày mục tiêu ước lượng.
- **Nhãn chart giống Kibar:** "N THÁNG · VAI ĐẦU VAI NGƯỢC TIẾP DIỄN / ĐÁY", "LAST FULL DAY", "PHỦ NHẬN MẪU".
- **Nhãn kiểm định** "Mô tả, chưa kiểm định" hiện cố định cho tới khi IHS-r1 đạt.
- Một hàm hình học dùng chung cho cả SVG bảng bộ lọc và chart scene. Ảnh chụp so sánh viết trước khi nối giao diện, như SN5.

## 10. Câu hỏi cần người dùng quyết

1. **Vị trí hiển thị:** IHS là **tab riêng** trong bộ lọc CAN SLIM (cạnh Cốc tay cầm), hay **một mục mẫu hình mới** trong 2. Bộ Lọc?
2. **Phạm vi bản đầu:** chỉ khung ngày, hay làm luôn khung tuần cho mẫu dài hơn 1 năm?
3. **Khối lượng phá vỡ:** giữ đúng Kibar (không bắt buộc, chỉ ghi `volRatio` để kiểm H8), hay bắt buộc ≥ 1,5× như Cốc v2?
