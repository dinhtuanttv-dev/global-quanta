import { describe, expect, it } from 'vitest';
import { buildCyclePathsUrl, resolveCotucApiBase } from './cycle-paths.api';

// Gộp tuan-quant-scanner vào dinhtuan-ck: bản build cùng tên miền phải gọi /api/... tương đối, không về địa chỉ cũ.
describe('resolveCotucApiBase khi API chạy cùng tên miền', () => {
  it('trả chuỗi rỗng khi VITE_API_SAME_ORIGIN=1, kể cả còn VITE_API_BASE_URL cũ', () => {
    const base = resolveCotucApiBase({ VITE_API_SAME_ORIGIN: '1', VITE_API_BASE_URL: 'https://tuan-quant-scanner-psi.vercel.app' });
    expect(base).toBe('');
    expect(buildCyclePathsUrl('VNM', base)).toBe('/api/cotuc/cycle-paths?ticker=VNM');
  });

  it('giữ cách cũ khi không bật cùng tên miền', () => {
    expect(resolveCotucApiBase({})).toBe('https://tuan-quant-scanner-psi.vercel.app');
    expect(resolveCotucApiBase({ VITE_API_BASE_URL: 'https://x.test/' })).toBe('https://x.test');
    expect(resolveCotucApiBase({ VITE_COTUC_API_BASE: 'https://c.test', VITE_API_BASE_URL: 'https://x.test' })).toBe('https://c.test');
  });
});
