// T-251: mã chuyển HNX -> HOSE ngày 28/12/2026. Bất biến chính: nến TRƯỚC ngày chuyển phải cho đúng kết quả như khi mã còn ở HNX.
import { describe, expect, it } from "vitest";
import { analyzeMarketPriceAction, limitFor, venueLimitPct, venueOn } from "./market";
import { isLimitLocked } from "./math";
import { paParityBars } from "./paParityFixture";
import { buildPaView } from "./view";
import { exchangePeriods, HNX_TO_HOSE, LAST_HNX_SESSIONS, moveOf, venueOfLimits, venuesFromLimits, type PriceLimitRow } from "./venueMove";
import { eventStudy } from "./backtest";
import type { Bar, PASetup } from "./types";

const row = (symbol: string, refPrice: number, ceiling: number, floor: number): PriceLimitRow => ({ symbol, refPrice, ceiling, floor });

/** 260 phiên kết thúc 12/02/2027 (bỏ thứ Bảy, Chủ nhật và 24–25/12): có vài phiên tăng ~8% đóng cửa ở giá cao nhất khi còn ở HNX. */
function movedBars(): Bar[] {
  const src = paParityBars(7, 24_000), src2 = paParityBars(11, 24_000);
  const days: string[] = [], d = new Date(Date.UTC(2027, 1, 12));
  while (days.length < 260) {
    const iso = d.toISOString().slice(0, 10), wd = d.getUTCDay();
    if (wd && wd !== 6 && iso !== "2026-12-24" && iso !== "2026-12-25") days.unshift(iso);
    d.setUTCDate(d.getUTCDate() - 1);
  }
  const all = [...src, ...src2.slice(0, 40)];
  const out = days.map((date, i) => ({ ...all[i], date }));
  for (const i of [60, 90, 120, 150, 180]) {
    const c = Math.round(out[i - 1].close * 1.08);
    out[i] = { ...out[i], open: Math.round(out[i - 1].close * 1.01), high: c, low: out[i - 1].close, close: c, volume: 400_000 };
  }
  return out;
}
const bars = movedBars();
const cut = bars.findIndex((b) => b.date >= HNX_TO_HOSE.effective);
const run = (b: Bar[], venue: "HOSE" | "HNX" | "UPCOM", moved: typeof HNX_TO_HOSE | null = null) =>
  analyzeMarketPriceAction({ bars: b, ticker: "SHS", priceBasis: "ADJUSTED_CUMULATIVE", venue, moved, closed: true })!;

describe("venueOfLimits — đọc sàn từ giá trần / sàn đã công bố", () => {
  it("tham chiếu 20.000: ±7% là HOSE, ±10% là HNX, ±15% là UPCoM", () => {
    expect(venueOfLimits(row("A", 20_000, 21_400, 18_600))).toBe("HOSE");
    expect(venueOfLimits(row("A", 20_000, 22_000, 18_000))).toBe("HNX");
    expect(venueOfLimits(row("A", 20_000, 23_000, 17_000))).toBe("UPCOM");
  });
  it("làm tròn đúng bước giá: HNX 16.300 → 17.900 / 14.700; HOSE 16.300 → 17.400 / 15.200", () => {
    expect(venueOfLimits(row("A", 16_300, 17_900, 14_700))).toBe("HNX");
    expect(venueOfLimits(row("A", 16_300, 17_400, 15_200))).toBe("HOSE");
  });
  it("giá rất thấp: HNX và UPCoM trùng trần / sàn thì đọc là HNX; HOSE vẫn tách được", () => {
    expect(venueOfLimits(row("A", 900, 1_000, 800))).toBe("HNX");
    expect(venueOfLimits(row("A", 900, 960, 840))).toBe("HOSE");
  });
  it("biên độ đặc biệt (ngày GDKHQ, phiên chào sàn ±30%) hoặc số liệu hỏng: null, không đoán", () => {
    expect(venueOfLimits(row("A", 20_000, 26_000, 14_000))).toBeNull();
    expect(venueOfLimits(row("A", 20_000, 22_000, 18_600))).toBeNull();
    expect(venueOfLimits(row("A", 0, 0, 0))).toBeNull();
    expect(venueOfLimits({ symbol: "A", refPrice: 20_000 } as PriceLimitRow)).toBeNull();
  });
});

describe("moveOf — chỉ mã HOSE hôm nay mà phiên cuối còn theo biên độ HNX", () => {
  const last = [row("SHS", 20_000, 22_000, 18_000), row("FPT", 100_000, 107_000, 93_000), row("BSR", 20_000, 23_000, 17_000), row("PVS", 30_000, 39_000, 21_000)];
  const prior = [row("PVS", 30_000, 33_000, 27_000), row("SHS", 20_000, 21_400, 18_600)];
  const before = venuesFromLimits([last, prior]);
  it("phiên cuối được ưu tiên; mã không đọc được ở phiên cuối lấy phiên trước đó", () => {
    expect(LAST_HNX_SESSIONS).toEqual(["2026-12-23", "2026-12-22"]);
    expect(moveOf("shs", "HOSE", before)).toBe(HNX_TO_HOSE);
    expect(moveOf("PVS", "HOSE", before)).toBe(HNX_TO_HOSE);
  });
  it("HOSE từ trước, UPCoM, mã còn ở HNX, mã lạ, chưa có số liệu: null", () => {
    expect(moveOf("FPT", "HOSE", before)).toBeNull();
    expect(moveOf("BSR", "UPCOM", before)).toBeNull();
    expect(moveOf("SHS", "HNX", before)).toBeNull();
    expect(moveOf("ZZZ", "HOSE", before)).toBeNull();
    expect(moveOf("SHS", "HOSE", undefined)).toBeNull();
    expect(moveOf("SHS", null, before)).toBeNull();
  });
  it("exchangePeriods: chuyển sàn cho 2 giai đoạn, không chuyển cho mảng rỗng (tham chiếu ổn định)", () => {
    expect(exchangePeriods(HNX_TO_HOSE).map((p) => [p.from, p.exchange])).toEqual([["0000-01-01", "HNX"], ["2026-12-28", "HOSE"]]);
    expect(exchangePeriods(null)).toHaveLength(0);
    expect(exchangePeriods(null)).toBe(exchangePeriods(null));
  });
});

describe("biên độ theo ngày", () => {
  it("venueOn đổi đúng ngày 28/12", () => {
    expect(venueOn("HOSE", HNX_TO_HOSE, "2026-12-23")).toBe("HNX");
    expect(venueOn("HOSE", HNX_TO_HOSE, "2026-12-28")).toBe("HOSE");
    expect(venueOn("HOSE", null, "2026-12-23")).toBe("HOSE");
  });
  it("+8% đóng cửa cao nhất ngày cũ: không khoá trần; +7% từ 28/12: khoá trần", () => {
    const b: Bar[] = [
      { date: "2026-12-22", open: 20_000, high: 20_000, low: 20_000, close: 20_000, volume: 1 },
      { date: "2026-12-23", open: 20_100, high: 21_600, low: 20_000, close: 21_600, volume: 1 },
      { date: "2026-12-28", open: 21_700, high: 23_100, low: 21_600, close: 23_100, volume: 1 },
    ];
    const moved = limitFor("D", "HOSE", HNX_TO_HOSE);
    expect([1, 2].map((i) => isLimitLocked(b, i, limitFor("D", "HOSE")))).toEqual([true, true]); // cách cũ: nhầm phiên 23/12
    expect([1, 2].map((i) => isLimitLocked(b, i, moved))).toEqual([false, true]);
    expect([1, 2].map((i) => isLimitLocked(b, i, limitFor("D", "HNX")))).toEqual([false, false]);
  });
  it("khung tuần hoặc chưa biết sàn: không xét khoá biên; mã không chuyển vẫn là một con số", () => {
    expect(limitFor("W", "HOSE", HNX_TO_HOSE)).toBeNull();
    expect(limitFor("D", null, HNX_TO_HOSE)).toBeNull();
    expect(limitFor("D", "HOSE", null)).toBe(venueLimitPct("HOSE"));
  });
  it("thống kê lệnh: phiên vào mở cửa +8% ngày cũ mua được, +7% từ 28/12 thì không", () => {
    const day = (date: string, open: number, close: number): Bar => ({ date, open, high: Math.max(open, close), low: Math.min(open, close), close, volume: 1 });
    const b = [day("2026-12-21", 20_000, 20_000), day("2026-12-22", 21_600, 21_600), day("2026-12-23", 21_600, 21_600), day("2026-12-28", 23_100, 23_100), day("2026-12-29", 23_100, 23_100)];
    const setup = (i: number) => ({ id: `s${i}`, direction: "bullish", state: "triggered", stateIndex: i, stateDate: b[i].date } as unknown as PASetup);
    const read = (limitPct: Parameters<typeof eventStudy>[2]["limitPct"]) =>
      [0, 2].map((i) => eventStudy(b, [setup(i)], { horizons: [1], feeBpsPerSide: 0, slippageBpsPerSide: 0, limitPct }).observations[0].reason ?? "mua được");
    expect(read(limitFor("D", "HOSE"))).toEqual(["Phiên vào mở cửa sát giá trần — không mua được", "Phiên vào mở cửa sát giá trần — không mua được"]);
    expect(read(limitFor("D", "HOSE", HNX_TO_HOSE))).toEqual(["mua được", "Phiên vào mở cửa sát giá trần — không mua được"]);
  });
});

describe("Price Action trên mã chuyển sàn", () => {
  const old = bars.slice(0, cut), asHnx = run(old, "HNX"), asMoved = run(old, "HOSE", HNX_TO_HOSE), asHose = run(old, "HOSE");
  const { context: _a, ...hnx } = asHnx, { context: _b, ...moved } = asMoved, { context: _c, ...hose } = asHose;
  it("dữ liệu thử có phiên bị ảnh hưởng: xét cả chuỗi theo HOSE cho kết quả khác", () => {
    expect(old.filter((_, i) => isLimitLocked(old, i, 0.07)).length).toBeGreaterThanOrEqual(5);
    expect(hose).not.toEqual(hnx);
  });
  it("nến trước 28/12: vùng, setup, đỉnh đáy, mẫu nến y như khi mã còn ở HNX", () => {
    expect(moved).toEqual(hnx);
    expect(moved.setups.length).toBeGreaterThan(0);
  });
  it("chuỗi đi qua ngày chuyển: setup sinh trước 28/12 không đổi giá vào / dừng lỗ so với lúc còn ở HNX", () => {
    const pick = (r: typeof asHnx) => r.setups.filter((s) => s.stateDate < HNX_TO_HOSE.effective).map((s) => [s.id, s.kind, s.state, s.stateDate, s.entryReference, s.invalidationLevel]);
    expect(pick(run(bars, "HOSE", HNX_TO_HOSE))).toEqual(pick(run(bars, "HNX")));
    expect(pick(run(bars, "HOSE"))).not.toEqual(pick(run(bars, "HNX")));
  });
  it("bối cảnh ghi biên độ hiện tại, không lộ hàm; view cho cùng thống kê với HNX", () => {
    expect(asMoved.context.limitPct).toBe(0.07);
    expect("limitAt" in asMoved.context).toBe(false);
    expect(JSON.stringify(buildPaView(asMoved, old, true, limitFor("D", "HOSE", HNX_TO_HOSE)))).toBe(JSON.stringify(buildPaView(asHnx, old, true, 0.1)));
  });
  it("mã không chuyển: có hay không truyền moved = null đều như cũ, cả 3 sàn", () => {
    for (const v of ["HOSE", "HNX", "UPCOM"] as const)
      expect(run(bars, v, null)).toEqual(analyzeMarketPriceAction({ bars, ticker: "SHS", priceBasis: "ADJUSTED_CUMULATIVE", venue: v, closed: true }));
  });
});
