# NEN4: thang mua cho bảng Nền giá — TIÊU CHÍ ĐẶT TRƯỚC (khoá 27/12/2026, T-261)

Gợi ý từ 4 ảnh "mua 4 bước". Ý kiến: 3 tác tử + GPT + Antigravity, không ai xem số của nghiên cứu này. Dữ liệu 2013–2020 (`gq-research`),
**không chạy 2021 trở đi**. Phép đo trước của bảng (T-258) dùng 2021–8/2026 và cho bước 1, 2 kém hơn thị trường: đã biết khi viết tiêu chí.
Giai đoạn 2014–2020 cũng đã dùng cho EMA-Z / EMA-RS (luật khác), nên đạt ở đây mới là **ứng viên**, phải ghi sổ tiến cứu.
Mua mở cửa phiên lịch kế tiếp (thiếu phiên thì bỏ), phí 0,3% mỗi chiều, không mua khi mở kịch trần, hoãn bán khi mở kịch sàn;
kịch trần/sàn xét theo biên độ sàn trừ 0,5 điểm %; hết dữ liệu thì lấy giá đóng cửa cuối; bootstrap khối độ dài TB 40 phiên (đều như EMA-Z).

## Phép 1. "Phá lại ở mã mạnh"
Chuỗi của mỗi mã (GTGD trung vị 60 phiên ≥ 5 tỷ, ≥ 252 phiên), tại đóng cửa phiên i:
- **A (vượt đỉnh):** C > cao nhất 120 phiên trước; lợi suất 60 phiên > VN-Index. Đỉnh P = cao nhất kể từ A.
- **B (phá lại):** đóng cửa đầu tiên trên P, khi từ phiên lập P đã qua 5–25 phiên và đáy ở giữa thấp hơn P từ 4% tới 12%.
- Vượt P trong phiên mà không đủ điều kiện B: P dời lên, đếm lại. Lùi quá 12% hoặc quá 25 phiên: bỏ chuỗi, chờ A mới. Sau B: chờ A mới.
- Mỗi mã một tín hiệu B trong 20 phiên; A cũng vậy (đếm riêng).
- Bộ lọc, chỉ dùng dữ liệu tới phiên tín hiệu: `can` GTGD TB từ sau P tới t−1 ≤ 0,7 × TB 20 phiên tới P; `khoe` lợi suất từ P tới t−1 (đóng cửa)
  ≥ VN-Index; `thitruong` VN-Index > SMA50.

**Đối chứng:** 5 mã cùng ngày gần nhất về động lượng 120 phiên, ATR/giá, GTGD (lệch hạng ≤ 0,25), không có A hay B trong 10 phiên gần nhất;
cần ≥ 3. d = lợi suất ròng 20 phiên − TB đối chứng.
**Chọn (tín hiệu 2014–2017, kết quả biết trước 2018):** trong 5 bản (không lọc, từng bộ lọc, cả ba) lấy bản có d TB lớn nhất với n ≥ 80. d ≤ 0: dừng.
**Chấm một lần (2018–2020), đạt khi đủ:** n ≥ 120; d TB ≥ +1,0 điểm %; cận dưới KTC 95% > 0 (bootstrap khối 40 phiên, 5.000 lần); lợi suất ròng
TB > 0; d > 0 ở ≥ 2/3 năm; d của B hơn d của A (mua ngay lúc vượt đỉnh).

## Phép 2. Chia tiền 5/10/25/50 so với mua một lần
Chuỗi thang 4 bước đang chạy trên bảng (`steps.ts`, nguyên luật), mọi chuỗi bắt đầu từ bước 1 trong 2014–2020, kể cả chuỗi hỏng sớm.
Bốn cách, **cùng tiền chịu mất theo kế hoạch R** (tổng phần tiền × khoảng cách tới giá hỏng, = 7,8% của kế hoạch): chia bước 5/10/25/50; mua một lần
ở bước 1 (39 phần); một lần ở bước 3 (97,5); một lần ở bước 4 (97,5). Cùng thoát: mở cửa phiên sau khi chuỗi kết thúc (phần chưa đủ T+2 thì
phiên đầu tiên bán được). Chuỗi chưa kết thúc cuối 2020: tính theo giá đóng cửa cuối, như nhau cho mọi cách. Cách không có tín hiệu: 0R.
Lãi lỗ tính bằng R; so theo cặp từng chuỗi, bootstrap theo ngày bắt đầu.
**Chia bước hơn khi:** hiệu TB so với một lần ở bước 3 **và** ở bước 1 đều có cận dưới KTC 95% > 0. Dưới 100 chuỗi: "không đủ mẫu", chỉ mô tả.
Mô tả thêm: phân bố kết quả theo số bước đạt được, lỗ xấu nhất 5%.

Kết quả ghi vào `docs/mtf-nen-gia/`. Không đạt: bảng giữ nhãn mô tả, không đổi luật để thử lại.
