import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

/** Market Gateway (các route Cổ tức, Siêu Quét… trước đây của Project A, đã gỡ 24/12/2026) — mặc định cho bản BUILD khi chưa khai báo VITE_API_BASE_URL. */
const DEFAULT_API_BASE_URL = 'https://gateway-production-1da0.up.railway.app';

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  // Chỉ áp cho `vite build`: dev cục bộ vẫn dùng proxy /api -> localhost:4000 khi để trống. Tránh lặp lại sự cố 10/2026
  // (dự án Vercel thiếu biến môi trường -> mất tính năng trên máy người dùng). Gateway mặc định: src/config/marketGateway.ts.
  const apiBaseDefault = command === 'build' && !env.VITE_API_BASE_URL
    ? { 'import.meta.env.VITE_API_BASE_URL': JSON.stringify(DEFAULT_API_BASE_URL) }
    : {};
  return {
    plugins: [react()],
    // T-255/253/254: chỉ bản xem thử của Vercel (VERCEL_ENV=preview) có công tắc thử ?thu=chart; bản chính luôn là "" (xem hooks/useMarketFeatures.ts).
    define: { ...apiBaseDefault, 'import.meta.env.VITE_PREVIEW_BUILD': JSON.stringify(process.env.VERCEL_ENV === 'preview' ? '1' : '') },
    server: {
      proxy: {
        '/api': {
          target: 'http://localhost:4000',
          changeOrigin: true,
        },
      },
    },
  };
});
