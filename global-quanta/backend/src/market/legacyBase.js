// Địa chỉ mà Gateway gọi cho các route trước đây của Project A (đã gỡ hẳn 24/12/2026; chúng chạy ngay trên Gateway).
//  - Đặt rõ LEGACY_MARKET_API_BASE -> dùng nguyên giá trị đó (ghi đè, dùng cho thử nghiệm).
//  - Không đặt -> Gateway tự gọi chính mình (127.0.0.1:PORT). Cần FEATURE_QMS_ROUTES bật để các route đó tồn tại.

export function legacyMarketApiBase(env = process.env) {
  const explicit = String(env.LEGACY_MARKET_API_BASE ?? "").trim();
  if (explicit) return explicit.replace(/\/+$/, "");
  return `http://127.0.0.1:${env.PORT || 4000}`;
}
