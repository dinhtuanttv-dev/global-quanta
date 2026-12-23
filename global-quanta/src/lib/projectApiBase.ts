// Địa chỉ API cho các route trước đây do Project A (tuan-quant-scanner) phục vụ — nay do Market Gateway phục vụ (gỡ Project A, T-217).
// - Production: Gateway (cùng địa chỉ cấu hình trong config/marketGateway). BỎ QUA biến cũ VITE_API_BASE_URL (bí mật trên Vercel, trỏ Project A).
// - Ghi đè khi cần (VD quay lại Project A trong lúc sự cố): đặt VITE_QMS_API_BASE (chuỗi rỗng = cùng origin).
// - Dev/test: giữ hành vi cũ (VITE_API_BASE_URL hoặc cùng origin) để proxy của Vite và test không đổi.
import { resolveMarketGatewayConfig } from '../config/marketGateway';

type Env = Record<string, string | boolean | undefined>;

export function resolveProjectApiBase(env: Env): string {
  const explicit = env.VITE_QMS_API_BASE;
  if (typeof explicit === 'string') return explicit.trim().replace(/\/+$/, '');
  if (env.PROD) return resolveMarketGatewayConfig(env).baseUrl;
  return String(env.VITE_API_BASE_URL ?? '').trim().replace(/\/+$/, '');
}

/** Đọc import.meta.env mỗi lần gọi (test có thể vi.stubEnv giữa chừng). */
export function projectApiBase(): string {
  return resolveProjectApiBase(import.meta.env as unknown as Env);
}
