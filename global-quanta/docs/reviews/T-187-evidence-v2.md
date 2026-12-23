# T-187 — Giải pháp 2: ràng buộc từng con số với nguồn (FEATURE_BRAIN_ASSIST_EVIDENCE_V2)

Trạng thái: cài xong trên nhánh cục bộ `feat/brain-evidence-v2`, **cờ mặc định TẮT**, chưa đẩy, chưa bật ở đâu. Nguồn gốc: giải pháp 2 trong `T-185-ai-genie-review.md`.

## Làm gì
- `backend/src/market/brain/evidenceV2.js` (mới, tất định, 0 lượt gọi mô hình): làm phẳng kết quả công cụ tab thành các "sự kiện" (trường, giá trị, đơn vị, mã, ngày) rồi kiểm từng con số của câu: khớp trong sai số làm tròn đúng số chữ số người viết; đổi thang ×100 chỉ cho trường tỷ lệ viết bằng %; dấu phải khớp (trường không âm bị viết âm là sai); trường được nhắc tên phải đúng trường chứa số; mã được nhắc phải là mã của số; ngày dd/mm phải có trong nguồn; số ≤ 12 chỉ được miễn khi không có %, không thập phân, không đứng sau hạng / thứ tự; số chỉ có trong câu hỏi không phải bằng chứng (trừ cửa sổ thời gian nhắc lại).
- `assistant.js`: khi cờ bật, nguồn tab mang theo `facts`; `verifyAnswer` dùng V2 nếu mọi nguồn câu trích là tab (có nguồn ghi chú thì dùng bộ cũ); `composeD` V2 quyết định độ dài và trần nguồn TRƯỚC khi ghi nguồn: không còn nguồn mồ côi, không cắt bớt nguồn của câu đã kiểm (câu vượt trần nguồn bị bỏ cả câu và tính vào "Đã bỏ n câu").
- Cờ `brainAssistEvidenceV2` / `FEATURE_BRAIN_ASSIST_EVIDENCE_V2`, nối ở `server.js` cạnh `select` / `first`; `eval-assistant.mjs --evidence`.
- `numberAudit.js` (dùng chung bậc C) KHÔNG đổi. Cờ tắt = hành vi như `main` (có test).

## Đo (0 đồng, không mô hình thật)
| Chỉ số | Bộ cũ | V2 |
|---|---|---|
| Câu sai dựng tay (10 loại: đổi dấu, ×100, ÷100, nhầm trường, số mã khác, số nhỏ gắn hạng, 9% ↔ 9,8, số do câu hỏi cài, ngày sai, số bịa) lọt | thử cho thấy lọt ≥ 5/10 | 0/10 |
| Câu đúng dựng tay bị bỏ nhầm | 0/5 | 0/5 |
| Sinh hàng loạt (5 mã × 4 trường × 4 biến đổi = 80 câu sai) lọt | 62/80 | 0/80 |
| Câu đúng sinh hàng loạt bị bỏ nhầm (20) | 0/20 | 0/20 |
| Mô hình giả hoàn hảo trên bản chụp định lượng (10 câu), cờ bật: trích nguồn, nội dung, số câu bị bỏ | — | như cờ tắt, 0 câu bị bỏ |
| Toàn bộ test backend | — | 1916 / 0 lỗi / 0 hủy |

## Giới hạn — nói thẳng
- Bộ câu sai là do tôi dựng và sinh ra từ cùng bản chụp định lượng; V2 được viết sau khi biết các kiểu sai nên 0/80 là chặn cận trên, không phải tỷ lệ lọt ngoài đời. Chưa đo trên câu trả lời thật của Gemini / Claude (cần ~720 lượt gọi, có phí) nên chưa có cơ sở nói AI "mạnh gấp đôi"; chỉ nói được: một lớp lỗi số cụ thể đã bị chặn tất định.
- Bảng tên trường ↔ cụm từ (`FIELD_ALIASES`) mới phủ `risk_forecast` (biến động, xác suất sụt mạnh, các mô hình biến động). Công cụ khác vẫn được kiểm giá trị, dấu, thang, mã, ngày nhưng chưa kiểm "nhầm trường" theo tên.
- Nguy cơ bỏ nhầm câu đúng ở các công cụ chưa thử (cách viết số lạ, trường lồng nhau). Cờ tắt mặc định; nếu bật thử, theo dõi số "Đã bỏ n câu" trong sổ bậc D.
- Chưa làm: dọn bộ chấm (eval thoát 0 dù trượt ngưỡng, chấm bằng chuỗi con), vá hai lỗ riêng tư (lịch sử → Gemini miễn phí, `case_examples`). Đó là việc nên làm trước khi tin số đo.
