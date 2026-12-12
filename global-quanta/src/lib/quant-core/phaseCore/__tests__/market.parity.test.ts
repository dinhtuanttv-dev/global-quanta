// So khớp bộ lọc thị trường chuẩn (TS, quant-core) với bản JS của Gateway (research/regime.js) trên chuỗi giả lập và VN-Index thật 5 năm
// có sẵn trong repo. Đây là test cài đặt (hai nơi ra cùng nhãn), không phải kiểm định giả thuyết, nên dùng cả đoạn sau 2025 không vi phạm tập khóa.
import { describe, expect, it } from "vitest";
import { regimeByDate } from "../market";
// @ts-expect-error — mô-đun JS của Gateway, không có kiểu
import { buildRegimeSeries } from "../../../../../backend/src/market/research/regime.js";
import vnindex5y from "../../../elite10/__fixtures__/ohlcv-VNINDEX-5y.json";

function rng(seed: number) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }
function synthIndex(seed: number, n = 1500) {
  const r = rng(seed); let p = 1000; const out: { date: string; close: number }[] = [];
  const d = new Date(Date.UTC(2012, 0, 2));
  for (let i = 0; i < n; i++) {
    p = Math.max(200, p * (1 + Math.sin(i / (40 + seed)) * 0.004 + (r() - 0.5) * 0.024));
    out.push({ date: d.toISOString().slice(0, 10), close: Math.round(p * 100) / 100 });
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}
function mismatches(bars: { date: string; close: number }[]) {
  const ts = regimeByDate(bars);
  const js: { date: string; regime: string }[] = buildRegimeSeries(bars, new Map());
  let bad = 0;
  for (const row of js) if (ts.get(row.date) !== row.regime) bad++;
  return { bad, n: js.length };
}

describe("bộ lọc thị trường chuẩn = research/regime.js", () => {
  it("chuỗi giả lập: trùng từng phiên", () => {
    for (const seed of [1, 2, 3, 7, 11, 19]) {
      const { bad, n } = mismatches(synthIndex(seed));
      expect(n).toBeGreaterThan(1400);
      expect(bad).toBe(0);
    }
  });
  it("VN-Index thật 2021-10 → 2026-10 trong repo: trùng từng phiên", () => {
    const bars = (vnindex5y as { date: string; close: number }[]).map((b) => ({ date: b.date, close: b.close }));
    const { bad, n } = mismatches(bars);
    expect(n).toBe(bars.length - 59);
    expect(bad).toBe(0);
  });
  it("60 phiên đầu là SIDEWAY (Gateway không có dòng cho chúng)", () => {
    const m = regimeByDate(synthIndex(5, 80));
    expect([...m.values()].slice(0, 59).every((r) => r === "SIDEWAY")).toBe(true);
  });
});
