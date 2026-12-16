# IHS-r1: Kết quả (16/12/2026)

**Kết luận: KHÔNG ĐẠT ở bộ kiểm tra 2022–2024.** Theo quy tắc dừng của prereg (§10), `ihs-1.x` giữ nhãn mô tả vĩnh viễn: vẫn hiển thị và vẽ mẫu, nhưng không nói có lợi thế, không vào sổ tín hiệu, không vào Điểm Elite. Bộ khoá 2025+ **không chạy** (§9 chỉ chạy khi bộ kiểm tra ĐẠT), nên dữ liệu 2025 trở đi vẫn chưa bị dùng.

- Bản đăng ký: [05_PREREG_IHS-r1.md](05_PREREG_IHS-r1.md), gồm Phụ lục A viết sau rà soát T-034 và trước khi chạy.
- Engine `ihs-1.0.0`. Mã nguồn chạy (bao đóng import): `dd3904396eef35c284eacb39d707451e07886135a5600dc4df77fb3a9cdc198a`.
- Bộ dữ liệu `snap-2026-12-15-v2`:
  - `datasetHash` `0f0192ad3fd55934ddfeec69c36b21905f84a64b5e18e300372381f3f1688cd8`, đã commit ở §11 trước khi chạy (`bc3d446c`);
  - universe `69f8c620…3c4897`, 267 mã.
- Tệp kết quả nằm ngoài repo:
  - `~/ihs-r1-state/`: `dev-selection.json`, `started-check.json`, `check-result.json`;
  - `C:\Users\HP\ihs-r1-dev\`: 6 tệp của bộ phát triển.

## 1. Bộ phát triển 2013–2021 (§7)

Đã thử 6 tổ hợp, mỗi tổ hợp chạy một lần với cùng mã nguồn.

| Tổ hợp | Số lệnh | TB lợi suất vượt / lệnh | PF |
|---|---|---|---|
| A1, A2, A3 | 528 | +2,48% | 2,02 |
| B1, B2, B3 | 375 | +2,64% | 2,28 |

- **G3 (`headDepthMin` 6 / 8 / 10%) không có tác dụng.** Mọi lệnh đều có đầu sâu ≥ 10,3%, vì G2 (đầu thấp hơn vai ≥ 3%) cộng G4 (vai sâu ≥ 3% đường cổ) và ngưỡng zigzag đã buộc đầu đủ sâu. Trên A3, bộ dò chỉ bỏ thêm 2 tín hiệu, và cả hai vốn đã trượt G7.
- Vì vậy lưới thực chất chỉ có 2 tổ hợp: A và B (ngưỡng zigzag bậc Trung).
- B hơn A 0,17 điểm %, lớn hơn mức hoà 0,05 điểm %. Ba tổ hợp B giống hệt nhau, nên chọn theo tên tổ hợp (Phụ lục B12): **B1**.
- Bộ phát triển là trong mẫu. Con số dương ở đây không phải bằng chứng.

## 2. Bộ kiểm tra 2022–2024, B1, chạy một lần (§8)

| Cổng | Điều kiện | Kết quả | Đạt |
|---|---|---|---|
| (a) | Số lệnh ≥ 50 | 201 | ✔ |
| (b) | TB lợi suất vượt > 0 **và** danh mục theo lịch: TB tháng > 0, t NW ≥ 2 | TB/lệnh +3,67%; danh mục theo lịch **−0,88%/tháng, t −0,69** (35 tháng) | ✘ |
| (c) | Hơn giả dược > 0 **và** cận dưới KTC 95% > 0 | +1,15 điểm %; KTC **[−1,36; +3,92]**; p hai phía 0,39 | ✘ |
| (d) | PF ≥ 1,2 | 1,55 | ✔ |

**Mô tả:**
- **Lệnh:**
  - tỉ lệ thắng 38,8%;
  - lợi nhuận ròng: trung vị **−7,3%**, trung bình +3,7%;
  - giữ trung bình 54,7 phiên.
- **Lý do thoát:** mục tiêu 50, dừng lỗ 116, hết giờ 24, cưỡng bức cuối kỳ 11. Có 3 lệnh bị dời giá bán tới mốc T+.
- **Theo năm** (số lệnh · TB vượt · PF):
  - 2022: 31 · −4,6% · 0,12;
  - 2023: 90 · +7,7% · 2,65;
  - 2024: 80 · +2,4% · 1,51.
- **Theo loại:** Đáy 129 · +5,9%; Tiếp diễn 41 · +0,6%; Khác 31 · −1,6%. Theo biến thể: Đơn 146 · +3,6%; Phức hợp 55 · +4,0%.
- **Tín hiệu bị bỏ:** G7 87, đang có vị thế 152, cùng đầu đã có lệnh 86, EXTENDED 23, khoá trần 0, thiếu chỉ số 0.
- **Giả dược:** 4.020 lượt (20 × 201, không lệnh nào thiếu ứng viên), `h` trung bình 55,1 phiên, TB vượt +2,52%.

**Vì sao trung bình theo lệnh dương mà danh mục theo lịch âm:**
- Lợi nhuận lệch phải: vài lệnh thắng lớn kéo trung bình lên, trong khi đa số lệnh lỗ.
- Danh mục theo lịch gánh mỗi tháng như nhau. Các tháng 2022 có nhiều vị thế lỗ cùng lúc.
- Đã kiểm hàm lợi suất ngày: nhân dồn các ngày của từng lệnh ra đúng lợi nhuận lệnh đó, sai số tối đa 3·10⁻¹⁵. Chênh lệch là tính chất của mẫu, không phải lỗi tính.

## 3. Giả thuyết phụ (chỉ mô tả, Holm 4 phép thử)

| Mã | So sánh | Hiệu | KTC 95% | p Holm | Kết luận |
|---|---|---|---|---|---|
| IHS-H2 | Tiếp diễn − Đáy | −5,3 điểm % | [−12,1; +3,1] | 0,82 | Không ủng hộ |
| IHS-H3 | Loại 3 − max(loại 2, loại 4), cùng 201 lệnh vào | −0,9 điểm % | [−2,6; +0,5] | 0,82 | Không ủng hộ (loại 2 +2,2%, loại 3 +3,7%, loại 4 +4,6%) |
| IHS-H5 | Cổ ngang/dốc lên − dốc xuống | −2,6 điểm % | [−8,7; +2,3] | 0,82 | Không ủng hộ |
| IHS-H8 | KL phá vỡ ≥ 1,5× − < 1,5× | −2,1 điểm % | [−7,4; +3,8] | 0,82 | Không ủng hộ |

## 4. Chất lượng dữ liệu

- 691.014 dòng nguồn: 0 dòng sai, 0 ngày trùng, 72 dòng sửa H/L, 0 `nmValue` thiếu.
- VN-Index thiếu 2 phiên (23/01/2018 và 24/01/2018). Hai phiên này thuộc bộ phát triển; ở bộ phát triển có 3 lệnh bị loại vì thiếu chỉ số.
- Ở bộ kiểm tra, 16 mã chưa có nến tới 31/12/2024 (niêm yết sau). Danh sách nằm trong `check-result.json`.

## 5. Hệ quả và việc tiếp theo

- Nhãn bộ lọc giữ "Mô tả, chưa kiểm định". Lý do bằng chứng trên Gateway ghi rõ IHS-r1 KHÔNG ĐẠT.
- Bộ lọc vẫn có ích để **nhìn** mẫu (bảng, hình vẽ theo Tech Charts), sau công tắc `FEATURE_IHS`.
- Muốn thử lại thì chỉ bằng IHS-r2, với lý do ghi trước, và chỉ chấm trên dữ liệu chưa dùng: sổ ghi tiến từ 16/12/2026. Bộ khoá 2025+ chưa bị nhìn, vẫn dùng được cho một prereg mới.
- Không chỉnh tham số theo kết quả này. Các mô tả ở §2 (Đáy tốt hơn, năm 2023 tốt) **không** được dùng làm quy tắc.
