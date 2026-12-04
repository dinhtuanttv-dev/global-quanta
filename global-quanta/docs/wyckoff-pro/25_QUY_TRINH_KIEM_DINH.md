# 25 · Quy trình kiểm định Wyckoff Pro: tách tập và quy tắc dừng

Ngày 05/12/2026. Tài liệu này được viết và commit **trước** khi viết dòng code G3 nào, và trước khi engine chạy trên giai đoạn 3.

## 1. Vì sao cần tài liệu này

Người dùng hỏi: tại sao không tạo quy tắc chung, mà lại dán nhãn thêm 15 mã, rồi 20 mã mới?

Trả lời ngắn:
- **Engine là quy tắc chung.** Bộ nhãn là **đáp án để chấm** engine, không phải quy tắc.
- **Mã mới là cần thiết.** Một engine đã được chỉnh trên mã nào thì không thể chấm khách quan trên chính mã đó.

Phần chưa chuyên nghiệp, ghi lại thẳng thắn:
1. **Không chốt việc tách tập từ đầu (WP0).** Bộ nhãn tăng dần 10 → 30 → 50 mã. Phần ngoài mẫu của 30 mã đầu đã bị dùng hết ở WY-r1.
2. **Có nguy cơ "kiểm tới khi đạt".** Mỗi lần không đạt lại làm bộ mã mới, thì sớm muộn sẽ có một lần đạt do may mắn.
3. **Người gán nhãn không độc lập.** Cùng một AI vừa gán nhãn vừa viết engine.
4. **Nhãn nhiễu.** Wyckoff mang tính chủ quan; 166/254 cấu trúc giai đoạn 3 có độ tin thấp.

## 2. Tách tập (cố định)

| Tập | Mã | Dùng để |
|---|---|---|
| Học / chỉnh | Giai đoạn 1 + 2 (30 mã, tệp g4) | Chỉnh G3 (wy-pro-1.1). Được chạy nhiều lần. |
| Kiểm cuối | Giai đoạn 3 (20 mã, sha `29406f3d…`, g4 `8f1a7450…`) | Chạy **đúng một lần**, theo prereg WY-r2. |
| Ghi tiến | Sổ ghi tiến (dữ liệu sau ngày khoá) | Kiểm sau cùng. Không thể học thuộc đề. |

## 3. Thứ tự bắt buộc

1. **G3:** chỉ dùng tập học. Engine 1.0 giữ nguyên để so sánh.
2. **GPT kiểm định độc lập** (người dùng giao ngày 05/12):
   - Gán nhãn mù khoảng 30% số cấu trúc giai đoạn 3. GPT không thấy nhãn của Claude và không thấy engine. Đo độ đồng thuận về phía, loại và mốc SOS/SOW.
   - Rà soát code và cách đo của G3.
3. **Báo cáo rà soát.** Claude quyết định cuối cùng (người dùng giao ngày 05/12):
   - Có chạy WY-r2 hay không.
   - Có cần ghi chú độ tin của cổng (a) hay không.
   - **Không được sửa nhãn giai đoạn 3** dựa trên kết quả GPT để làm engine đẹp hơn. Chỉ được ghi chú lại; nếu sửa thì phải có tệp mới, mã băm mới, và lý do được ghi **trước khi** chạy engine.
4. **Prereg WY-r2:** commit trước khi chạy. Prereg ghi cổng đạt/không đạt, hai mã băm nhãn, mã băm engine và kết quả GPT.
5. **Chạy WY-r2 đúng một lần.** Báo cáo trung thực, kể cả khi không đạt.

## 4. Quy tắc dừng

- **WY-r2 KHÔNG ĐẠT:**
  - Không làm giai đoạn 4 và không làm WY-r3 trên nhãn.
  - Wyckoff Pro giữ vĩnh viễn nhãn **"mô tả"**.
  - Kiểm định duy nhất còn lại là **sổ ghi tiến**, với cổng ghi trước.
- **WY-r2 ĐẠT:** engine 1.1 có thể thành mặc định cho lớp chart. Việc dùng nó trong điểm số hay Smart Note vẫn phải qua sổ ghi tiến.
- **Trong mọi trường hợp:** không công bố lợi thế giao dịch nào chỉ dựa trên khớp nhãn.
