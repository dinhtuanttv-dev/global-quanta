import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { obNearScreen, type ObNear } from "./obNear";
import { analyze } from "./index";
import { atrSeries, type Bar } from "./math";
import { ObNearCell, obNearText } from "../../components/MainTabs/TaVnIndex/ObNearCell";

function series(seed: number, n = 900): Bar[] {
  let x = seed;
  const rnd = () => ((x = (x * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  let c = 30_000;
  return Array.from({ length: n }, (_, i) => {
    const o = c * (1 + (rnd() - 0.5) * 0.01);
    c = Math.max(3_000, o * (1 + Math.sin(i / 37) * 0.004 + (rnd() - 0.5) * 0.04));
    return { date: new Date(Date.UTC(2023, 0, 1 + i)).toISOString().slice(0, 10), open: o, high: Math.max(o, c) * 1.005, low: Math.min(o, c) * 0.995, close: c, volume: 1e6 };
  });
}

describe("obNearScreen (SM4b)", () => {
  it("khớp engine của chart (analyze → orderBlocks) trên cùng cửa sổ 750 nến: OB còn hiệu lực gần giá nhất", () => {
    let checked = 0;
    for (const seed of [1, 7, 42, 99, 2026]) {
      const all = series(seed);
      const bars = all.slice(-750);
      const r = obNearScreen(all);
      const close = bars[bars.length - 1].close;
      const atr = atrSeries(bars, 14)[bars.length - 1];
      const live = analyze(bars).orderBlocks.filter((z) => z.status === "ACTIVE" || z.status === "MITIGATED");
      const dist = (z: (typeof live)[number]) => (close > z.top ? close - z.top : close < z.bottom ? z.bottom - close : 0) / atr;
      if (!live.length) { expect(r).toBeNull(); continue; }
      const min = Math.min(...live.map(dist));
      expect(r).not.toBeNull();
      expect(r!.distAtr).toBeCloseTo(min, 9);
      expect(r!.activeCount).toBe(live.length);
      expect(live.some((z) => z.date === r!.date && z.top === r!.top && z.bottom === r!.bottom)).toBe(true);
      checked++;
    }
    expect(checked).toBeGreaterThan(0);
  });

  it("tất định: cùng dữ liệu cho cùng kết quả", () => {
    const all = series(5);
    const a = obNearScreen(all.slice(0, 800));
    const again = obNearScreen(all.slice(0, 800));
    expect(again).toEqual(a);
  });

  it("dữ liệu ngắn / ATR 0 -> null; nhanh đủ cho quét Gateway (< 50 ms / mã)", () => {
    expect(obNearScreen(series(3, 20))).toBeNull();
    const flat = Array.from({ length: 60 }, (_, i) => ({ date: new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10), open: 10, high: 10, low: 10, close: 10, volume: 1 }));
    expect(obNearScreen(flat)).toBeNull();
    const bars = series(11, 1500);
    obNearScreen(bars);
    const t0 = performance.now();
    for (let i = 0; i < 5; i++) obNearScreen(bars);
    expect((performance.now() - t0) / 5).toBeLessThan(50);
  });
});

describe("ObNearCell — ô Hợp lưu", () => {
  const s: ObNear = { dir: "bullish", top: 25_600, bottom: 25_100, date: "2026-11-12", confirmedDate: "2026-11-18", status: "MITIGATED", position: "below", distAtr: 1.24, activeCount: 3, version: "ob-near-1" };
  it("chữ mô tả: chiều + vị trí theo ATR; không có %", () => {
    expect(obNearText(s)).toBe("OB tăng · dưới giá 1,2 ATR");
    expect(obNearText({ ...s, dir: "bearish", position: "inside", distAtr: 0 })).toBe("OB giảm · giá trong vùng");
    const html = renderToStaticMarkup(<ObNearCell s={s} />);
    expect(html).toContain("25.100–25.600 · đã chạm");
    expect(html.replace(/title="[^"]*"/, "")).not.toMatch(/%/);
  });
  it("bản quét cũ (undefined) -> —; không có OB (null) -> Không có OB", () => {
    expect(renderToStaticMarkup(<ObNearCell s={undefined} />)).toContain("—");
    expect(renderToStaticMarkup(<ObNearCell s={null} />)).toContain("Không có OB");
  });
});
