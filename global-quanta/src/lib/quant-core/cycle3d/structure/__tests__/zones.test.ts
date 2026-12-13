import { describe, expect, it } from "vitest";
import { analyzeStructure } from "../engine";
import { DEFAULT_PARAMS } from "../params";
import { classifyZone, contractionsOf, isContracting, tightAt } from "../zones";
import { cycleBars, flatIndex, pathBars } from "../__fixtures__/synth";
import type { WeekRow } from "../types";

describe("cycle3d · vùng củng cố và sổ ghi tiến", () => {
  const bars = cycleBars(1);
  const r = analyzeStructure({ symbol: "SYN", bars, index: flatIndex(bars) });

  it("tìm thấy nền tích luỹ A phá lên sau giai đoạn giảm, và vùng tái tích luỹ R trong giai đoạn tăng", () => {
    expect(r.zones.some((z) => z.type === "A" && z.status === "broke_up")).toBe(true);
    expect(r.zones.some((z) => z.type === "R")).toBe(true);
  });
  it("mỗi thời điểm chỉ một vùng mở; vùng không chồng lấn; biên hợp lệ", () => {
    for (let k = 1; k < r.zones.length; k++) expect(r.zones[k].startWeek).toBeGreaterThanOrEqual(r.zones[k - 1].exitWeek ?? Infinity);
    for (const z of r.zones) {
      expect(z.top).toBeGreaterThan(z.bottom);
      expect(z.depth).toBeLessThanOrEqual(DEFAULT_PARAMS.zoneMaxDepthFirst + 1e-9);
      expect(z.weeks).toBeGreaterThanOrEqual(DEFAULT_PARAMS.zoneMinWeeks);
      expect(z.box3d.yMin).toBeLessThanOrEqual(z.box3d.yMax);
      expect(z.pivot).toBeLessThanOrEqual(z.top + 1e-9);
    }
  });
  it("kết cục trong sổ khớp định nghĩa: UP = tuần đóng > đỉnh × 1,03 trong ≤ 13 tuần sau t", () => {
    const m = DEFAULT_PARAMS.zoneMargin;
    for (const l of r.ledger) {
      const z = r.zones.find((q) => q.id === l.zoneId)!;
      if (l.outcome === "UP") expect(r.weeks[l.t + l.weeksToOutcome].close).toBeGreaterThan(z.top * (1 + m));
      if (l.outcome === "DN") expect(r.weeks[l.t + l.weeksToOutcome].close).toBeLessThan(z.bottom * (1 - m));
      if (l.outcome === "HOLD") expect(l.weeksToOutcome).toBe(13);
      // tuần còn sống thì đóng ≥ đáy × (1 − m) => pos ≥ −m·đáy/(đỉnh − đáy)
      expect(l.pos).toBeGreaterThanOrEqual((-m * z.bottom) / (z.top - z.bottom) - 1e-9);
    }
  });
  it("dòng cuối của chuỗi chưa đủ 13 tuần là CENS (hoặc D nếu mã đã dừng)", () => {
    const last = r.ledger.filter((l) => l.t > r.weeks.length - 14);
    expect(last.every((l) => l.outcome === "CENS" || l.outcome === "UP" || l.outcome === "DN")).toBe(true);
    const d = analyzeStructure({ symbol: "SYN", bars, delisted: true });
    expect(d.ledger.some((l) => l.outcome === "D")).toBe(true);
  });
  it("KHÔNG NHÌN TRƯỚC: đặc trưng của dòng sổ không đổi khi cắt bớt tương lai", () => {
    const pre = analyzeStructure({ symbol: "SYN", bars: bars.slice(0, 1100), index: flatIndex(bars).slice(0, 1100) });
    const lastT = pre.weeks.length - 2;
    const pick = (l: (typeof r.ledger)[number]) => [l.zoneId, l.type, l.age, l.depth, l.pos, l.contr, l.volDry, l.y, l.z, l.s30, l.top, l.bottom, l.pivot];
    expect(pre.ledger.filter((l) => l.t <= lastT).map(pick)).toEqual(r.ledger.filter((l) => l.t <= lastT).map(pick));
  });
  it("vùng chỉ tồn tại từ tuần được nhận ra (openedWeek), không gán ngược về quá khứ", () => {
    for (const z of r.zones) {
      expect(z.openedWeek).toBeGreaterThanOrEqual(z.startWeek + DEFAULT_PARAMS.zoneMinWeeks - 1);
      const first = r.ledger.find((l) => l.zoneId === z.id)!;
      expect(first.t).toBe(z.openedWeek);
    }
  });
  it("nhịp co hẹp và nền chặt", () => {
    expect(isContracting([0.2, 0.12, 0.06], 0.75)).toBe(true);
    expect(isContracting([0.2, 0.18], 0.75)).toBe(false);
    const hs = [10, 9, 9.5, 8.6, 9.2, 8.9, 9.1];
    const w = hs.map((h, i) => ({ i, high: h, low: h - (i % 2 ? 0.2 : 1), close: h - 0.1 })) as unknown as WeekRow[];
    expect(contractionsOf(w, 0, 6).depths.length).toBeGreaterThan(0);
    const flat = pathBars([[30, 0, 0.001, 1]], 2);
    expect(tightAt(flat, 29, 15, 0.12)).toBe(true);
  });
  it("phân loại: cờ giảm F khi MA30w còn dốc xuống, nền A khi đã giảm lâu và phẳng dần", () => {
    const st = [...Array(30).fill(4)] as (0 | 1 | 2 | 3 | 4)[];
    expect(classifyZone(st, 20, 29, -1.2, -0.3)).toBe("F");
    expect(classifyZone(st, 20, 29, -0.2, -0.3)).toBe("A");
    expect(classifyZone([...Array(30).fill(2)], 20, 29)).toBe("R");
    expect(classifyZone([...Array(25).fill(2), 3, 3, 3, 3, 3], 25, 29)).toBe("T");
  });
});
