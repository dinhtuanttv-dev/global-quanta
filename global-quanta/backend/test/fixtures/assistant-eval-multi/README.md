# Bản chụp bộ câu "Nhiều nguồn" (T-123, phương án A PR A6)

Dữ liệu mẫu **tự viết, số giả**, để kiểm đường ống của sổ đường dữ liệu (A1): mỗi câu cần 2–3 công cụ (Cycle3D, Elliott, cấu trúc, áp lực dòng tiền, cổ tức, chu kỳ, Cổng 0, Top 20, Siêu Quét, SEPA, ma trận giao dịch, RRG, tin, chào mua, nhận định CTCK, trước giờ mở cửa, rủi ro danh mục).

- `tools.json` → `routes`: khoá là đường dẫn Gateway (kèm query như công cụ tạo ra), giá trị là JSON mà route trả. `routesFromSnapshot` trả 404 cho đường dẫn không có trong bản chụp.
- `vault/`: một ghi chú phiên mẫu.
- Sinh lại: script ngoài repo của phiên làm T-123; sửa tay được, nhưng giữ khớp với `assistant-eval-multi.jsonl` (test `brain-eval-multi` kiểm).

Chạy với mô hình thật (tốn phí, người dùng quyết): `npm run eval:assistant -- --provider=gemini --paid --set=backend/test/fixtures/assistant-eval-multi.jsonl --snapshot=backend/test/fixtures/assistant-eval-multi --routes --select --first`.
