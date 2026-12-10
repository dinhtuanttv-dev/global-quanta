# Đăng ký trước WISH-r1: "điều ước" có thêm giá trị so với danh mục Elite HL không?

**Khoá ngày:** 10/12/2026, trước khi có bản ghi đầu tiên.

**Phiên bản quy tắc:** `WISH-v1` (tệp 02, R2–R4). Sau khi khoá, không được đổi định nghĩa, ngưỡng hay kỳ hạn. Muốn đổi phải tạo WISH-r2 và đăng ký lại.

## Câu hỏi
Ba mã đứng đầu vùng mua của Elite HL (theo thứ tự R2) có hiệu suất vượt VN-Index **và** vượt chính các mã HL ở vùng mua cùng phiên không?

## Định nghĩa
- **Phiên d:** ngày của tài liệu HL (`decision.date`), chỉ tính tài liệu có `sessionsBehind = 0`.
- **Nhóm điều ước W(d):** 0–3 mã theo R2–R4.
- **Nhóm cơ sở B(d):** mọi mã HL đang giữ có `pz.state = BUY_ZONE` sau khi lọc R4, **gồm cả các mã trong W(d)**.
- **Vào lệnh:** giá đóng cửa điều chỉnh phiên d+1.
- **Ra lệnh:** giá đóng cửa điều chỉnh phiên d+1+h, với h ∈ {5, 20}.
- **Loại bỏ:** phiên d+1 tăng ≥ 6,7% so với d (coi như không mua được).
- **Lợi suất vượt** = lợi suất mã − lợi suất VN-Index cùng khoảng − 0,4% phí một vòng.

## Giả thuyết (kỳ hạn chính h = 20)
- **H1:** trung bình lợi suất vượt của W > 0, với t ≥ 2,0.
- **H2:** trung bình (W − B) theo phiên > 0, với t ≥ 2,0, chỉ tính các phiên có cả W và B. Đây là câu hỏi "chọn 3 có hơn cả rổ không".
- **H3 (độ bền):** H1 vẫn đúng dấu ở cả hai nửa thời gian của mẫu.

**Kết luận:**
- **ĐẠT** khi H1, H2 và H3 cùng đúng, với n ≥ 60 bản W đã chấm ở h = 20.
- Chưa đủ n thì ghi **CHƯA ĐỦ MẪU**.
- Đủ n nhưng có giả thuyết sai thì ghi **KHÔNG ĐẠT**.
- Nếu ĐẠT, nhãn điều ước được nâng từ THĂM DÒ lên **BẰNG CHỨNG (bậc B)**. Không có cách nâng nào khác.

## Chệch đã biết
- Mẫu chồng lấn: một mã có thể là điều ước nhiều phiên liền, nên t bị phóng đại. Vì vậy t được tính theo **cụm phiên**: trung bình theo phiên trước, rồi mới tính t trên chuỗi đó.
- Vào khoảng 12/2026 thị trường yếu (HL `WEAK`). Kết quả có thể chỉ phản ánh một chế độ thị trường, nên báo cáo sẽ ghi chế độ của từng phiên.

## Phụ lục 10/12/2026: sổ hồi cứu không thay đổi prereg
- Thêm sổ **WISH-r1h** (R20–R21, tệp 02). Sổ này dựng lại điều ước của 12/11–09/12 từ tài liệu Elite HL đã khoá và chấm bằng cùng phương pháp.
- Sổ này **chỉ mô tả**. Nó **không** được cộng vào n của WISH-r1 và không được dùng cho H1–H3.
- Phán quyết WISH-r1 vẫn chỉ dùng sổ tiến, tính từ phiên 10/12/2026.
- Không thay đổi ngưỡng nào của prereg.
