import { describe, expect, it } from 'vitest';
import { resolveProjectApiBase } from './projectApiBase';
import { DEFAULT_MARKET_GATEWAY_URL } from '../config/marketGateway';

describe('resolveProjectApiBase (gỡ Project A)', () => {
  it('production mặc định là Gateway và BỎ QUA VITE_API_BASE_URL cũ (bí mật trỏ Project A trên Vercel)', () => {
    expect(resolveProjectApiBase({ PROD: true, VITE_API_BASE_URL: 'https://tuan-quant-scanner-psi.vercel.app' })).toBe(DEFAULT_MARKET_GATEWAY_URL);
    expect(resolveProjectApiBase({ PROD: true })).toBe(DEFAULT_MARKET_GATEWAY_URL);
  });
  it('production theo địa chỉ Gateway đã cấu hình, bỏ dấu / cuối', () => {
    expect(resolveProjectApiBase({ PROD: true, VITE_MARKET_API_BASE_URL: 'https://gw.example/' })).toBe('https://gw.example');
  });
  it('VITE_QMS_API_BASE ghi đè mọi thứ (kể cả chuỗi rỗng = cùng origin) — đường lùi khi sự cố', () => {
    expect(resolveProjectApiBase({ PROD: true, VITE_QMS_API_BASE: 'https://tuan-quant-scanner-psi.vercel.app/' })).toBe('https://tuan-quant-scanner-psi.vercel.app');
    expect(resolveProjectApiBase({ PROD: true, VITE_QMS_API_BASE: '' })).toBe('');
  });
  it('dev/test giữ hành vi cũ: VITE_API_BASE_URL hoặc cùng origin', () => {
    expect(resolveProjectApiBase({ PROD: false })).toBe('');
    expect(resolveProjectApiBase({ PROD: false, VITE_API_BASE_URL: 'http://localhost:3001/' })).toBe('http://localhost:3001');
  });
});
