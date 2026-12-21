# Bản chụp bộ câu "Mô hình định lượng" (Kế hoạch 0 đồng G3)

Dữ liệu mẫu **tự viết, số giả**, để kiểm đường ống công cụ `risk_forecast` / `model_card` (mô hình rủi ro RISK-r1) với bộ kiểm số của bậc D.

- `tools.json` → `quant.forecasts`: kết quả `riskService.forecast(mã)`; `quant.modelCard`: kết quả `riskService.modelCard()`. `quantFromSnapshot` dựng dịch vụ giả từ đây, không mạng.
- `vault/`: một ghi chú phiên mẫu.
- Giữ khớp với `assistant-eval-quant.jsonl` (test `quantTools` kiểm bằng mô hình giả hoàn hảo).

Chạy với mô hình thật (tốn phí, người dùng quyết): `npm run eval:assistant -- --provider=gemini --paid --set=backend/test/fixtures/assistant-eval-quant.jsonl --snapshot=backend/test/fixtures/assistant-eval-quant --quant --select --first`.
