# EMA-3: sổ theo dõi tiến cứu — TIÊU CHÍ ĐẶT TRƯỚC (khoá 2026-12-26, T-246)

**Mô tả, chưa kiểm định.** EMA-Z (8/8 ô) và EMA-RS đều KHÔNG ĐẠT. Sổ này chỉ để đo trên dữ liệu chưa từng xem.
Bộ quy tắc do 2 tác tử + GPT đề xuất từ kết quả 2014–2020 (đã xem), nên mọi số của giai đoạn đó không phải bằng chứng.

## Tín hiệu (mã: emaLedger.js, emaRules.js; công tắc FEATURE_EMA3_LEDGER, mặc định tắt)
- Điểm mua A/B của EMA21, EMA50, EMA80–100, MA200 như EMAZ-prereg.md; mỗi mã một tín hiệu trong 20 phiên.
- Ghi một lần sau phiên (16:25), không ghi bù, không sửa. Ghi mọi tín hiệu, kể cả không đạt quy tắc nào, kèm 15 điều kiện và số thô.
- Đối chứng (tối đa 5 mã, cần ≥ 3) và nhóm cùng đạt R1 chốt tại ngày tín hiệu. Mua mở cửa t+1, bán sau 20 phiên, phí như EMA-Z.
- Chấm khi đã qua 25 phiên; lệnh bán chưa khớp được thì chờ, tối đa 60 phiên rồi mới lấy giá đóng cuối.
- Chỉ ghi phiên của chính hôm đó (sau 15:00); không ghi khi dưới 80% rổ có nến hoặc VN-Index hổng phiên trong 30 phiên gần nhất.
- **Khác backtest:** phần gộp trùng chỉ biết các tín hiệu sổ đã ghi; chuỗi giá Gateway khoảng 3 năm; rổ theo `scanner:universe` hiện hành;
  UPCoM không có giá trần/sàn trong chuỗi nên lệnh UPCoM luôn coi là khớp.

## Quy tắc
| Mã | Vai trò | Điều kiện |
|---|---|---|
| R1 | **chính** (thang 3 điểm, 3/3) | rs20, ganDinh, adxManh |
| R2 | phụ | R1, không xacNhan |
| R3 | phụ | rs20, adxManh |
| R4 | phụ | rs20, rsDinh, adxManh, adxLen |
| R5 | thăm dò | rsDinh, adxLen, không doRong, không xacNhan |

## Phán quyết (một lần)
- Chỉ tính ngày có `generatedAt` trước 09:00 (giờ VN) của phiên kế tiếp và `rulesHash` khớp; bỏ tín hiệu có `priceBasis` khác `ADJUSTED_CUMULATIVE`.
- Thời điểm: khi R1 có **≥ 425 tín hiệu đã chấm có đối chứng** và trải **≥ 3 năm lịch**.
- R1 đạt khi đủ cả: d TB ≥ +1,0 điểm %; cận dưới KTC 95% > 0 (bootstrap khối 40 phiên, 5.000 lần, seed 20261226); hơn tín hiệu
  không đạt R1 ≥ 0,5 điểm %; lợi suất ròng 20 phiên TB > 0; d > 0 ở ≥ 2/3 số năm.
- Chỉ được nói "vùng EMA có đóng góp" khi thêm `dPeer` TB ≥ +0,5 điểm % và cận dưới KTC > 0.
- R2–R5 chỉ xét khi R1 đạt, hiệu chỉnh Holm; không đạt R1 thì R2–R5 chỉ mô tả.
- Một lần nhìn giữa kỳ cuối 2028, chỉ để dừng: nếu R1 có ≥ 150 tín hiệu và d TB ≤ 0 thì đóng sổ.
- Số trên trang/route trước phán quyết là mô tả; không dùng để đổi quy tắc.
- **Mã tính phán quyết chưa viết.** Viết khi đủ mẫu, theo đúng mục này.

## Thời gian (ước tính, chưa đo)
Nếu độ lệch chuẩn của d khoảng 11 điểm % và lợi thế thật 1,5 điểm %, cần khoảng 425 tín hiệu R1, cỡ 5 năm. Nếu lợi thế thật
1,0 điểm %, cỡ 10 năm. Tín hiệu dồn cụm theo ngày nên có thể lâu hơn.

## Ý quản trị lệnh được đề xuất (KHÔNG cài trong sổ, chưa kiểm định)
Thoát ở phiên 10 nếu thua VN-Index; bán nửa khi đạt +10%, dừng phần còn lại về giá vốn; dừng ban đầu −7%; tỷ trọng theo ATR14 và
trần rủi ro mở mới mỗi ngày. Sổ có ghi ATR/giá, r10, r20, mfe, mae; muốn chấm các ý này phải đăng ký tiêu chí riêng.
