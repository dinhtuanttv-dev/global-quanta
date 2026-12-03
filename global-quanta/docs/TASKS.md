# Sổ giao việc đa AI

Luật: xem [AGENTS.md](../../AGENTS.md) §4. Chủ sở hữu tệp này: **Claude**. Cố vấn không ghi vào đây.

- **Trạng thái:** Đã giao / Xong / Một phần / Bác bỏ / Lỗi.
- **Kết quả:** Claude ghi sau khi kiểm lại: chấp nhận gì, bác bỏ gì, vì sao, và đường dẫn tệp kết quả.

| ID | Việc | Người nhận | Trạng thái | Kết quả |
|---|---|---|---|---|
| T-001 | Thử nghiệm: review `src/lib/quant-core/elliott/v4/liveLedger.ts` (đúng đắn, nhìn trước, hiệu năng) | Gemini | Tạm dừng | 04/12, lần 1: thoát mã 55 vì thư mục chưa được tin cậy. Người dùng đã tin cậy `gq-pa`, nên lỗi này đã xử lý xong. 04/12, lần 2: thoát mã 1 với thông báo "This client is no longer supported for Gemini Code Assist for individuals… migrate to Antigravity": Google đã ngừng đăng nhập bằng tài khoản Google cá nhân cho Gemini CLI. Chưa có báo cáo, chưa có phát hiện nào để kiểm. Chờ người dùng chọn cách xác thực khác (khoá Gemini API do người dùng tự đặt vào biến môi trường, không vào repo) rồi giao lại; nội dung việc giữ nguyên. |
| T-003 | Thay T-001: review `src/lib/quant-core/elliott/v4/liveLedger.ts` (đúng đắn, nhìn trước, hiệu năng, kiểu/null). NGOẠI LỆ PHÂN VAI do người dùng cho phép 04/12, vì Gemini đang mất xác thực | GPT | Xong | 04/12: Codex chạy ~95 giây, trả 10 phát hiện. Kiểm chứng ở `docs/reviews/T-003-liveLedger-gpt.md`: **#2 chấp nhận (Cao)**: chuỗi giá điều chỉnh được dựng lại sau sự kiện quyền, trong khi kịch bản lưu giá cũ, nên bị chấm `miss` sai. #1 chấp nhận một phần (bỏ qua `stale`; không phải nhìn trước). #3, #4, #5, #7 bác bỏ (#3 theo prereg; #4 để khớp M5 ngoại tuyến; #5 vì frame đổi theo `off`; #7 chi phí nhỏ). #6, #8, #9, #10 ghi chú. Chưa sửa mã, chờ duyệt. |
| T-002 | Thử nghiệm: viết test vitest cho `tokenOf` / `relativeWeights` trong `src/lib/quant-core/elliott/v4/panelModel.ts` | GPT | Xong | 04/12: Codex CLI chạy ~21 giây. Kết quả `tests/T-002-panelModel.test.ts`, 34/34 đạt. Claude đối chiếu từng giá trị với `panelModel.ts:48-57` và `:128-132`: đều đúng, giữ nguyên không sửa. Test ghi nhận hai hành vi: chữ số La Mã viết hoa (`IV`) trả về `null`, vì bảng ROMAN chỉ có chữ thường, khớp với nhãn cây; và có `NaN` thì chia đều trọng số. Không cần sửa mã. |
