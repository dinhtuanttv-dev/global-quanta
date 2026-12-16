// PA1: chuỗi nến cố định để đối chiếu đầu ra Price Action trước / sau khi gom bối cảnh thị trường (market.ts).
import type { Bar } from "./types.ts";

/** 220 phiên ngày làm việc từ 2026-01-05, dao động + xu hướng + vài nến đảo chiều có khối lượng lớn (đủ sinh vùng, mẫu nến, setup). */
export function paParityBars(seed = 7, base = 24_000): Bar[] {
  let s = seed;
  const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  const out: Bar[] = [];
  const d = new Date(Date.UTC(2026, 0, 5));
  let prev = base;
  for (let i = 0; out.length < 220; i++) {
    const wd = d.getUTCDay();
    if (wd !== 0 && wd !== 6) {
      const n = out.length;
      const target = base + Math.sin(n / 9) * base * 0.08 + n * base * 0.0006;
      const open = Math.round(prev + (rnd() - 0.5) * base * 0.01);
      const close = Math.round(target + (rnd() - 0.5) * base * 0.02);
      const high = Math.round(Math.max(open, close) + rnd() * base * 0.012);
      const low = Math.round(Math.min(open, close) - rnd() * base * (n % 17 === 0 ? 0.04 : 0.012));
      const volume = Math.round(100_000 * (1 + rnd()) * (n % 17 === 0 || n % 23 === 0 ? 2.6 : 1));
      out.push({ date: d.toISOString().slice(0, 10), open, high, low, close, volume });
      prev = close;
    }
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

export const PA_PARITY_CASES = [
  { name: "HOSE đã đóng", ticker: "NAF", exchange: "HOSE", seed: 7, base: 24_000, observedAt: "2026-12-01T09:00:00Z" },
  { name: "HOSE giá < 10.000", ticker: "HQC", exchange: "HSX", seed: 11, base: 6_000, observedAt: "2026-12-01T09:00:00Z" },
  { name: "HNX", ticker: "SHS", exchange: "HNX", seed: 5, base: 18_000, observedAt: "2026-12-01T09:00:00Z" },
  { name: "UPCoM", ticker: "BSR", exchange: "UPCOM", seed: 3, base: 21_000, observedAt: "2026-12-01T09:00:00Z" },
  { name: "chưa rõ sàn", ticker: "XYZ", exchange: null, seed: 9, base: 30_000, observedAt: "2026-12-01T09:00:00Z" },
  { name: "mã chỉ số", ticker: "VNINDEX", exchange: "HOSE", seed: 2, base: 1_200, observedAt: "2026-12-01T09:00:00Z" },
] as const;
