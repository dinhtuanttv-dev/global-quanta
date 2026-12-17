# Nhóm cổ phiếu — đặc tả NG-v1 (17/12/2026)

Nguồn ý tưởng: GPT T-036 (đề xuất A/B, Claude đã kiểm từng điểm trong `docs/TASKS.md`). Phạm vi bản này là **phương án A**, cộng thêm một phần nhỏ của B làm được bằng dữ liệu miễn phí đang có.

## 1. Mục tiêu

Ngành ICB đã có ở tab Ngành. Tab con mới **Nhóm cổ phiếu** xếp mã theo những đặc điểm mà ngành không thể hiện: quy mô, giá, thanh khoản, sàn, rổ chỉ số, room ngoại. Với mỗi nhóm, tab cho biết:

- nhóm đó mạnh hay yếu so với VN-Index;
- sức mạnh trải rộng trong nhóm, hay chỉ do vài mã kéo;
- dòng tiền đang vào hay rút khỏi nhóm;
- thoát lệnh dễ hay khó.

Mọi số liệu gắn nhãn **"Mô tả, chưa kiểm định"**. Nhãn chỉ đổi khi giả thuyết tương ứng trong prereg NG-r1 (tệp 01) đạt.

## 2. Công tắc

- `FEATURE_STOCK_GROUPS=1` trên Gateway bật cả ba thứ:
  - job `buildStockGroups` (16:05 ngày giao dịch, chạy sau `buildSectorRotation` 15:50);
  - route `GET /api/market/groups`;
  - tab con "Nhóm cổ phiếu" trong tab Ngành.
- Khi tắt (mặc định):
  - route trả 404 kèm `disabled: true`;
  - job không đăng ký;
  - giao diện giữ nguyên như `main`.

## 3. Dữ liệu (chỉ đọc kho, không gọi nguồn ngoài mới)

| Thứ | Nguồn | Ghi chú |
|---|---|---|
| Giá, khối lượng, giá trị, trần/sàn, khối ngoại, room | `market_daily` (SSI FC v2), đọc **từng ngày** | Lịch sử chỉ từ 09/2025, nên có tối đa khoảng 320 phiên |
| Giá điều chỉnh | `closeAdj` trong `market_daily` | Dùng cho mọi chuỗi lợi suất |
| Số cổ phiếu lưu hành | KV `matrix:shares` (VNDirect finfo OUTSTANDING_SHARES, Trading Matrix làm mới mỗi 24 giờ) | Không có lịch sử theo ngày, nên nhóm quy mô có nhãn **"ước tính"** |
| Ngành | KV `sectors:icb` (VNDirect) | Nhóm ngân hàng = ICB cấp 2 "Banks" |
| Rổ chỉ số | `service.getIndexComponents` (VN30, VNMIDCAP, VNSMALLCAP) | Kho chỉ giữ bản hiện tại, nên job **tự lưu một bản mỗi ngày** vào KV `groups:index-archive` (chỉ thêm, giữ 400 bản) |
| VN-Index | `store.getBars("VNINDEX")` | Mốc so sánh RS |

Đọc kho theo từng ngày và gộp vào mảng `Float32Array` cho mỗi mã, không dựng mảng object lớn. Ước tính bộ nhớ: 1.600 mã × 330 phiên × 9 cột × 4 byte ≈ 19 MB. Gateway từng hết bộ nhớ (OOM) nên job ghi đỉnh heap vào log.

## 4. Sàn theo thời điểm (HNX → HOSE từ 28/12/2026)

- `exchangeAt` của một mã là sàn ghi trong `market_daily` **của đúng phiên đó**.
- `originExchange` là sàn ở phiên đầu tiên có trong cửa sổ dữ liệu.
- Nhóm **"Gốc HNX"** gồm các mã có `originExchange = HNX` và sàn hiện tại là `HOSE`. Luật này không cần lịch: mọi mã chuyển từ HNX sang HOSE trong cửa sổ dữ liệu đều vào nhóm. Lịch 24–28/12 (`EXCHANGE_TRANSITIONS`) chỉ dùng cho chốt chặn ghi `market_daily` ở PR #571.
  - Trước 28/12 nhóm này rỗng.
  - Nhóm rỗng hoặc quá ít mã thì giao diện ghi rõ, không ẩn.

## 5. Định nghĩa nhóm (cố định, không tinh chỉnh)

| Họ | Nhóm | Luật |
|---|---|---|
| Rổ chỉ số | VN30, VNMidCap, VNSmallCap | Thành phần hiện tại; chỉ số nhóm là **bình quân đều** các thành phần (không phải chỉ số chính thức) |
| Quy mô (ước tính) | Lớn / Vừa / Nhỏ / Siêu nhỏ | Xếp hạng vốn hoá = số cổ phiếu × giá đóng cửa danh nghĩa. Lớn: hạng 1–30; Vừa: 31–100; Nhỏ: 101–300; Siêu nhỏ: > 300 |
| Giá | Penny | Giá đóng cửa danh nghĩa < 10.000 đ |
| Thanh khoản (trung vị 20 phiên GTGD) | ≥ 50 tỷ / 10–50 / 5–10 / 1–5 / < 1 tỷ | |
| Sàn | HOSE / HNX / UPCoM / Gốc HNX | Theo mục 4 |
| Nhóm dẫn dắt | Ngân hàng ("nhóm vua") | ICB cấp 2 Banks |
| Room ngoại | Hết room / Gần hết room | Hết room: `foreignRoom ≤ 0` **và** có giao dịch khối ngoại trong 60 phiên gần nhất (sửa 17/12: SSI trả room = 0 cho mã không có số liệu; bản đầu đếm 1.532/1.809 mã là hết room). Gần hết room: room / số cổ phiếu < 2 % |

### Hai phạm vi tính

- **Toàn thị trường:** mọi mã có dữ liệu ở phiên cuối.
- **Giao dịch được:** trung vị GTGD 20 phiên ≥ 5 tỷ, có giao dịch ≥ 15/20 phiên gần nhất, và có ≥ 60 phiên lịch sử.

Nhóm có ít hơn 5 mã trong một phạm vi thì vẫn hiện, kèm cờ **"ít mã"**, và không vào sổ giả thuyết.

## 6. Chỉ báo của mỗi nhóm

### Sức mạnh
- **Lợi suất** 5/20/65/130 phiên của chỉ số nhóm (bình quân đều theo `closeAdj`, đổi rổ mỗi phiên theo thành phần hiện tại).
- **RS** = lợi suất nhóm − lợi suất VN-Index, cùng kỳ.
- **RRG tuần:** dùng lại đúng `sectors/rrg.js` (`RRG_PARAMS`), gồm góc phần tư, hướng và vận tốc.

### Độ rộng
- % mã trên MA50 và trên MA200 (mã thiếu 200 phiên không tính vào MA200).
- Số mã lập đỉnh/đáy 52 tuần. Cửa sổ là `min(250, số phiên có)`; khi chưa đủ 250 phiên thì có cờ "cửa sổ ngắn".
- Số mã chạm trần / sàn trong phiên cuối (so `close` với `ceiling` / `floor` của SSI).

### Tập trung (A1, A2)
- **N_eff** = 1 / Σ wᵢ², với wᵢ là tỷ trọng giá trị giao dịch 20 phiên.
- **Top3Share:** tỷ trọng giá trị giao dịch của 3 mã lớn nhất.
- **RS20 bỏ top 3** (3 mã có giá trị giao dịch lớn nhất).
- **LeadershipGap** = RS20 − RS20 bỏ top 3. Gap lớn nghĩa là sức mạnh do vài mã kéo.

### Dòng tiền (A3, A6)
- **Thị phần giá trị:** giá trị nhóm / giá trị toàn thị trường, phiên cuối và trung bình 20 phiên.
- **FlowBreadth:** % mã có giá trị phiên cuối > 1,5 × trung vị 20 phiên **và** giá tăng.
- **FlowGain** = tổng giá trị phiên cuối / tổng trung vị 20 phiên.
- **FlowConcentration:** HHI của giá trị phiên cuối.
- **Khối ngoại:**
  - ròng phiên cuối và tổng ròng 20 phiên (tỷ đồng);
  - ròng / giá trị nhóm;
  - số phiên ròng mua trong 10 phiên gần nhất;
  - % mã được ròng mua trong phiên cuối.

### Thanh khoản thoát lệnh (A4, A5)
- **Số phiên thoát 10 tỷ** = 10 / (20 % × trung vị GTGD 20 phiên), lấy trung vị của nhóm.
- **Amihud** = trung vị |r| / GTGD (tỷ) của 20 phiên.
- **DealShare** = giá trị thoả thuận / tổng giá trị, 20 phiên.

### Chất lượng dữ liệu
- Số mã có đủ dữ liệu / số mã của nhóm.
- Số mã thiếu số cổ phiếu (với nhóm quy mô).
- Ngày dữ liệu cuối.

## 7. Sổ ghi tiến (N5)

Mỗi phiên, job ghi tín hiệu của 6 giả thuyết (tệp 01) vào KV `groups:ledger`, chỉ thêm. Mỗi bản ghi là tập nhóm được chọn tại ngày t, chỉ dùng dữ liệu tới t. Khi đủ h phiên sau, job chấm:

> lợi suất vượt trội = trung bình lợi suất h phiên của các nhóm được chọn − trung bình lợi suất h phiên của mọi nhóm đủ điều kiện.

Giao diện hiện số bản ghi, trung bình, tỷ lệ thắng và trạng thái **ĐANG THEO DÕI**. Không có số nào dùng để chỉnh tham số.

## 8. Ngoài phạm vi (phần B), kèm lý do

- **Áp lực ETF và lịch tái cơ cấu:** không có nguồn miễn phí, đáng tin cho tỷ trọng ETF theo ngày. B-H7 cần khoảng 30 cụm tái cơ cấu, tức nhiều năm.
- **Lịch sử free-float:** không có nguồn mở. Nhóm quy mô dùng số cổ phiếu lưu hành và ghi rõ "ước tính".
- **Mua/bán chủ động:** SSI trả 0 cho mọi mã (đã kiểm ở T-036), nên không tính.

## 9. Giới hạn đã biết

- Nhóm quy mô dùng số cổ phiếu **hiện tại** cho cả lịch sử của chỉ số nhóm. Chuỗi lịch sử có thiên lệch sống sót, nên chỉ dùng để mô tả. Sổ ghi tiến không bị lỗi này vì mỗi bản ghi lấy đúng thành phần ở ngày ghi.
- Rổ chỉ số chỉ có bản hiện tại cho tới khi kho lưu trữ hằng ngày (mục 3) đủ dài.
- `market_daily` chỉ có từ 09/2025, nên RS130 và RRG tuần có ít điểm.

## 10. Kiểm trên dữ liệu thật (17/12/2026, phiên 16/12)

- 1.809 mã, 298 phiên từ 07/10/2025; rổ VNMID / VNSML lấy được từ SSI.
- **Số cổ phiếu chỉ có cho khoảng 425 mã** (KV `matrix:shares` chỉ phủ universe Trading Matrix). Nhóm Lớn / Vừa / Nhỏ xếp hạng trên các mã đó, nên nhóm Siêu nhỏ thiếu nhiều mã. Giao diện có cảnh báo.
- **Sửa lỗi:** nhóm rỗng từng hiện RS và RRG giả, vì chỉ số phẳng bị so với VN-Index. Nay mọi số liệu của nhóm rỗng để trống.
- **Điểm yếu đã biết của H5 (giữ nguyên vì prereg đã chốt):** trung vị 60 phiên của tỷ lệ chạm trần thường bằng 0, nên nhóm nhỏ chỉ cần 1 mã chạm trần là đạt 5 %. Ứng viên NG-r2 có thể thêm điều kiện tối thiểu 2 mã chạm trần.
