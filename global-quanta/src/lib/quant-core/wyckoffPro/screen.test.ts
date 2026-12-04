// @vitest-environment node
// "Mẫu Wyckoff" (docs/wyckoff-pro/30): tóm tắt nhân quả, chỉ tuần đã đóng, 1.0 mặc định, đổi bằng một hằng số.
import { describe, expect, it } from "vitest";
import type { Bar } from "../math";
import { WY_SCREEN_ENGINE, nextRequiredIndex, wyckoffProScreen } from "./screen";
import { WYCKOFF_SCHEMATICS, isEngineStep } from "./schematics";

function series(n: number, seed = 11): Bar[] {
  let x = seed, p = 50;
  const rnd = () => ((x = (x * 16807) % 2147483647) / 2147483647);
  const out: Bar[] = [];
  let t = Date.UTC(2023, 0, 2);
  for (let i = 0; i < n; i++) {
    while ([0, 6].includes(new Date(t).getUTCDay())) t += 86400000;
    const o = p;
    p = Math.max(5, p * (1 + (rnd() - 0.5) * 0.05 + 0.015 * Math.sin(i / 35)));
    out.push({ date: new Date(t).toISOString().slice(0, 10), open: o, high: Math.max(o, p) * 1.01, low: Math.min(o, p) * 0.99, close: p, volume: 1000 + rnd() * 1500 + (i % 41 === 0 ? 7000 : 0) });
    t += 86400000;
  }
  return out;
}

describe("wyckoffProScreen", () => {
  const bars = series(800);
  it("mặc định engine 1.0 (1.1 chờ WY-r2)", () => {
    expect(WY_SCREEN_ENGINE).toBe("1.0");
    expect(wyckoffProScreen(bars)!.engine).toBe("wy-pro-1.0");
    expect(wyckoffProScreen(bars, "1.1")!.engine).toBe("wy-pro-1.1");
  });
  it("quá ít dữ liệu → null; asOf = nến cuối", () => {
    expect(wyckoffProScreen(bars.slice(0, 40))).toBeNull();
    expect(wyckoffProScreen(bars)!.asOf).toBe(bars[bars.length - 1].date);
  });
  it("chỉ dùng tuần đã đóng: thêm nến Ngày giữa tuần không đổi khung Tuần cho tới khi tuần đóng", () => {
    // nến cuối là thứ Ba → tuần hiện tại chưa đóng; bỏ nến thứ Hai+Ba của tuần đó cho cùng khung Tuần.
    let k = bars.length;
    while (new Date(`${bars[k - 1].date}T00:00:00Z`).getUTCDay() !== 2) k--;
    const a = wyckoffProScreen(bars.slice(0, k))!, b = wyckoffProScreen(bars.slice(0, k - 2))!;
    expect(a.weeks).toBe(b.weeks);
    expect(JSON.stringify(a.W)).toBe(JSON.stringify(b.W));
  });
  it("khung Ngày chỉ dùng 750 nến cuối: thêm lịch sử cũ phía trước không đổi kết quả Ngày", () => {
    const tail = bars.slice(-750);
    const a = wyckoffProScreen(tail)!, b = wyckoffProScreen(bars)!;
    expect(b.D).toEqual(a.D);
    expect(b.asOf).toBe(a.asOf);
  });
  it("mẫu (nếu có) là mẫu thật, khớp ≤ tổng, bước tiếp theo là nhãn trong mẫu", () => {
    for (let t = 300; t <= 800; t += 25) {
      const r = wyckoffProScreen(bars.slice(0, t))!;
      for (const f of [r.D, r.W]) {
        if (!f?.match) continue;
        const tpl = WYCKOFF_SCHEMATICS.find((x) => x.id === f.match!.id)!;
        expect(f.match.matched).toBeLessThanOrEqual(f.match.total);
        if (f.match.next) expect(tpl.steps.map((s) => s.label)).toContain(f.match.next);
        expect(f.side === null || f.side === tpl.side).toBe(true);
      }
    }
  });
});

describe("nextRequiredIndex (T-010: cùng phép khớp LCS với điểm khớp m/n)", () => {
  const req4 = WYCKOFF_SCHEMATICS.find((t) => t.id === "reacc-4")!.steps.filter((x) => !x.optional && isEngineStep(x)).map((x) => x.type as string);
  it("reacc-4 BC·AR·SOS·LPS: khớp 4/5 và đã qua bước cuối — không báo nhầm \"SoS\" như quét tham lam", () => {
    expect(req4).toEqual(["BC", "AR", "LPS", "SOS", "LPS"]);
    expect(nextRequiredIndex(req4, ["BC", "AR", "SOS", "LPS"])).toBeNull();
    expect(nextRequiredIndex(req4, ["BC", "AR", "LPS", "SOS"])).toBe(4);
  });
  it("bước Phase A/B bị bỏ qua (ST) không phải là bước tiếp theo khi đã tới Phase D", () => {
    const req = ["SC", "AR", "ST", "Spring", "SOS", "LPS"];
    expect(nextRequiredIndex(req, ["SC", "AR", "Spring", "SOS"])).toBe(5);
    expect(nextRequiredIndex(req, ["SC", "AR"])).toBe(2);
    expect(nextRequiredIndex(req, [])).toBe(0);
    expect(nextRequiredIndex(req, req)).toBeNull();
  });
});

