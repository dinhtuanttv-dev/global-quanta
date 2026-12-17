# 03 — IMP-r1 (BẢN NHÁP, CHƯA KHOÁ)

> **17/12/2026:** bản khoá nằm ở [`backend/src/market/research/impact/IMP-r1-prereg.md`](../../backend/src/market/research/impact/IMP-r1-prereg.md) (mã băm trong `backend/test/impPrereg.test.js`). Ba câu hỏi §7 chốt theo đề xuất; bản khoá có thêm chi tiết bootstrap, hạt giống, ngành < 3 mã và biểu thức lọc. Khi bản khoá và tệp này khác nhau, **bản khoá thắng**.
>
> **Trạng thái cũ:** bản nháp để chủ dự án đọc. Chưa có mã băm, chưa có mã chấm và chưa xem lợi suất nào. Sau khi bản này được duyệt, PR C-lite sẽ khoá các mục §2–§6: đưa vào `backend/src/market/research/impact/IMP-r1-prereg.md` kèm test khoá mã băm.

## 1. Giả thuyết

Tín hiệu xúc tác **trực tiếp ở cấp doanh nghiệp** (`propagationDistance = "direct"`, gắn đúng mã) có chiều đúng **sau khi trừ ảnh hưởng chung của ngành**.

Tức là mã được báo "hưởng lợi" vượt chính ngành ICB của nó, còn mã "bất lợi" thì kém ngành.

Câu hỏi này khác X6-F. X6-F so với VN-Index đã khử beta, nên một tin tốt cho cả ngành ngân hàng cũng có thể đạt chỉ vì ngành tăng. IMP-r1 hỏi riêng phần **chọn mã trong ngành**. Đây đúng là phần mà tab Tác động muốn dùng để phân biệt mã tăng với mã giảm.

## 2. Dữ liệu

- **Nguồn:** sổ tín hiệu `catkv/ledger` của Gateway, cùng sổ với X6-F.
- **Phạm vi:** chỉ bản ghi có `scannedAt` ≥ ngày khoá IMP-r1. Sổ ghi tiến thuần, không dùng các tín hiệu cũ mà X6-F đang bịt mắt.
- **Lọc tín hiệu:** chỉ thẻ trực tiếp, `direction ∈ {benefit, harm}`, đúng một mã.
- **Khử trùng:** mỗi cặp (`sourceId`, mã) chỉ lấy lần thấy đầu tiên.
- **Ngành:** taxonomy ICB tại ngày tín hiệu. Lấy `l3` nếu thuộc 22 ngành của strategy, nếu không thì lấy `l2`. Bản chụp taxonomy được lưu cùng bản ghi để không dùng phân ngành của tương lai.
- **Lợi suất ngành:** trung bình gia quyền vốn hoá các mã cùng ngành trong vũ trụ `universeAt` tại ngày tín hiệu, **trừ chính mã đó**. Giá điều chỉnh.

## 3. Nhãn

- AR^sector(i, h) = R(i, h) − R(ngành(i) trừ i, h). Tính từ đóng cửa phiên **sau** ngày tín hiệu, kỳ hạn chính h = 20 phiên.
- SAR = d × AR^sector, với d = +1 nếu hưởng lợi, −1 nếu bất lợi.
- Ngày tín hiệu là phiên chứa `firstSeenAt`. Nếu `firstSeenAt` sau 14:45 thì lấy phiên kế tiếp.

## 4. Cổng ĐẠT (đề xuất)

Phải đạt **tất cả** các điều kiện sau:

1. Có ít nhất 150 cụm `sourceId` đủ 20 phiên.
2. Trung bình SAR(20) > 0,45%. Đây là ngưỡng chi phí chung của họ IMPACT.
3. Cận dưới KTC95 bootstrap theo cụm > 0.
4. Hai nửa thời gian cùng dấu dương.
5. Kiểm định giả: tráo mã trong **cùng ngành** cùng ngày (≥ 500 lần), p ≤ 0,05.

Nhãn hiển thị:
- Trước khi đủ mẫu: "ĐANG TÍCH LUỸ n/150".
- Sau lần chấm: ĐẠT, THĂM DÒ (đạt 1–3 nhưng trượt 4 hoặc 5), hoặc KHÔNG ĐẠT.

## 5. Quan hệ với họ IMPACT

- IMP-r1 **không** được thêm vào họ 8 thành viên đã đăng ký. Thêm vào sẽ làm đổi ngưỡng Holm của các thành viên kia sau khi đã đăng ký.
- IMP-r1 là một kiểm định riêng, α = 0,05 một phía. Kết quả được ghi kèm cảnh báo: dùng chung nguồn tín hiệu với X6-F, nên không phải bằng chứng độc lập với X6-F.
- Đạt IMP-r1 cũng chỉ cho phép hiện nhãn "chọn mã trong ngành: ĐẠT" ở tab Tác động. Muốn đưa vào Elite vẫn phải qua INC-r1 và chủ dự án quyết định riêng.

## 6. Chạy

- Job ghi sổ chạy hằng ngày, chỉ thêm bản ghi mới: lưu ngành và bản chụp vũ trụ tại ngày tín hiệu.
- Chấm một lần duy nhất khi đủ 150 cụm. Script từ chối chạy lại nếu đã có báo cáo.
- Ước tính thời gian: sổ hiện có khoảng 134 sự kiện chuyển được mỗi lượt quét, nhưng số cụm trực tiếp, một mã, mới mỗi ngày chưa đo. Sẽ đo trong PR C-lite rồi ghi mốc dự kiến. Đây là ước tính, không phải cam kết.

## 7. Câu hỏi cần chốt trước khi khoá

1. Kỳ hạn chính 20 phiên, hay thêm 5 phiên làm phân tích phụ?
2. Ngưỡng 150 cụm: giữ bằng X6-F vững, hay hạ xuống để có kết quả sớm hơn? Hạ xuống thì độ tin cậy giảm.
3. Có loại tin trái phiếu hoặc tin không phải cổ phiếu, như trường hợp BVB ở [01](01_HIEN_TRANG.md) §3.4, ngay ở bước lọc không? Đề xuất: có, bằng quy tắc từ khoá cố định khi khoá prereg.
