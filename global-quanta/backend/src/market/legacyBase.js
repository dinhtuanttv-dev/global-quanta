// Địa chỉ "Project A" mà Gateway gọi (LEGACY_MARKET_API_BASE). Gỡ Project A (T-217):
//  - Đặt rõ LEGACY_MARKET_API_BASE -> dùng nguyên giá trị đó (ghi đè mọi thứ, kể cả để quay lại Project A khi sự cố).
//  - Không đặt và FEATURE_QMS_ROUTES bật -> Gateway tự gọi chính mình (các route đó đã chạy trên Gateway, không cần Project A nữa).
//  - Không đặt và cờ tắt -> Project A như trước (hành vi y như main khi công tắc ở mặc định).
export const PROJECT_A_URL = "https://tuan-quant-scanner-psi.vercel.app";
const truthy = (v) => ["1", "true", "on", "yes"].includes(String(v ?? "").trim().toLowerCase());

export function legacyMarketApiBase(env = process.env) {
  const explicit = String(env.LEGACY_MARKET_API_BASE ?? "").trim();
  if (explicit) return explicit.replace(/\/+$/, "");
  if (truthy(env.FEATURE_QMS_ROUTES)) return `http://127.0.0.1:${env.PORT || 4000}`;
  return PROJECT_A_URL;
}
