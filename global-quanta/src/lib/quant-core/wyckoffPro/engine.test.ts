import { describe, expect, it } from "vitest";
import type { Bar } from "../math";
import { wyckoffPro, type ProResult } from "./engine";

/** Chuỗi tổng hợp theo các điểm neo (chỉ số nến → giá đóng cửa), nội suy tuyến tính + nhiễu tất định nhỏ. */
function series(anchors: [number, number][], vol: Record<number, number> = {}): Bar[] {
  const bars: Bar[] = [];
  let prev = anchors[0][1];
  const d0 = Date.UTC(2020, 0, 1);
  for (let k = 0; k < anchors.length - 1; k++) {
    const [i0, p0] = anchors[k], [i1, p1] = anchors[k + 1];
    for (let i = i0; i < i1; i++) {
      const c = p0 + ((p1 - p0) * (i - i0)) / (i1 - i0) + 0.25 * Math.sin(i * 1.7);
      bars.push({
        date: new Date(d0 + i * 86400000).toISOString().slice(0, 10),
        open: prev, close: c, high: Math.max(prev, c) + 0.3, low: Math.min(prev, c) - 0.3, volume: vol[i] ?? 1000,
      });
      prev = c;
    }
  }
  return bars;
}

// Giảm → SC (KL lớn) → AR → ST → range → Spring → SOS → markup.
const ACC = series(
  [[0, 100], [80, 56], [81, 55], [92, 68], [104, 57], [120, 65], [135, 58], [150, 65], [160, 58], [164, 53], [168, 59], [185, 66], [200, 74], [260, 100], [261, 100]],
  { 79: 4000, 80: 6000, 81: 5000, 164: 2500, 190: 3000 },
);

describe("wyckoffPro (WP1+WP2)", () => {
  it("nhận cấu trúc tích luỹ: SC ở đáy cao trào, AR, đi qua A → B → … → D/E, phía mua", () => {
    const r = wyckoffPro(ACC, "D");
    const s = r.structures.find((x) => Math.abs(x.startIndex - 80) <= 2);
    expect(s, JSON.stringify(r.structures.map((x) => [x.start, x.kind, x.phase]))).toBeTruthy();
    expect(s!.stopped).toBe("down");
    expect(s!.events.map((e) => e.type)).toEqual(expect.arrayContaining(["SC", "AR"]));
    expect(s!.side).toBe("long");
    expect(s!.kind).toBe("accumulation");
    const order = s!.phases.map((p) => p.phase);
    expect(order[0]).toBe("A");
    expect(order).toContain("B");
    expect(order).toContain("D");
    // pha theo đúng thứ tự thời gian
    for (let k = 1; k < s!.phases.length; k++) expect(s!.phases[k].fromIndex).toBeGreaterThanOrEqual(s!.phases[k - 1].fromIndex);
    // mỗi sự kiện xác nhận không trước nến của nó
    for (const e of s!.events) expect(e.confirmedIndex).toBeGreaterThanOrEqual(e.index);
  });

  it("nhân quả: sự kiện đã xác nhận trên tiền tố không đổi khi thêm dữ liệu (không vẽ lại)", () => {
    const full = wyckoffPro(ACC, "D");
    const key = (r: ProResult, L: number) =>
      r.structures.flatMap((s) => s.events.filter((e) => e.confirmedIndex < L).map((e) => `${s.id}|${e.type}|${e.index}|${e.price.toFixed(4)}|${e.confirmedIndex}`));
    const fullKeys = new Set(key(full, ACC.length));
    for (let L = 40; L <= ACC.length; L += 3) {
      const part = wyckoffPro(ACC.slice(0, L), "D");
      for (const k of key(part, L)) expect(fullKeys.has(k), `L=${L} ${k}`).toBe(true);
      // pha của cấu trúc trên tiền tố không bắt đầu sau nến cuối của tiền tố
      for (const s of part.structures) for (const p of s.phases) expect(p.fromIndex).toBeLessThan(L);
    }
  });

  it("chuỗi xu hướng đều không có cao trào → không có cấu trúc đang hoạt động ở cuối", () => {
    const up = series([[0, 50], [300, 120], [301, 120]]);
    expect(wyckoffPro(up, "D").current).toBeNull();
  });
});
