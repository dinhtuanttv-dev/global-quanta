import { it, expect, describe } from "vitest";
import {
  anatomy,
  japanese,
  efficiency,
  volumeLab,
  valueArea,
  outcome,
  study,
  structureLab,
  limitFor,
  clampBps,
} from "../src/lib/price-action/pro";
import { frame, assess } from "../src/lib/price-action/replay";
import { paParityBars } from "../src/lib/price-action/paParityFixture";
import type { Bar, PASetup } from "../src/lib/price-action/types";

const bars = paParityBars();
const input = { ticker: "NAF", bars, priceBasis: "ADJUSTED_CUMULATIVE", venue: "HOSE" as const, closed: true };
const setups = frame(input, bars.length - 1);
const b = (open: number, close: number, low = Math.min(open, close), high = Math.max(open, close)): Bar => ({
  date: "2026-01-01",
  open,
  close,
  low,
  high,
  volume: 100,
});
const setup: PASetup = {
  ...setups[0],
  direction: "bullish",
  state: "triggered",
  stateIndex: 0,
  stateDate: bars[0].date,
  entryReference: 10,
  invalidationLevel: 9,
  targetReferences: [{ price: 12, basis: "test" }],
  volume: { patternRvol: 1, triggerRvol: 2, upDownRatio: 2, confirmed: true },
};
describe("Price Action Pro", () => {
  it("rejects invalid replay indices instead of slicing from the future", () => {
    expect(frame(input, -2)).toEqual([]);
    expect(frame(input, bars.length)).toEqual([]);
    expect(frame({ ...input, closed: false }, bars.length - 1)).toEqual([]);
  });
  it("purges crossing events before resolving overlaps within a test window", () => {
    // First test window begins at 88. A prior trade ending at 90 should not suppress 88.
    const events = [85, 88].map((i) => ({ ...setup, id: String(i), stateIndex: i, stateDate: bars[i].date }));
    const result = study(bars, events, 5, 0, null);
    expect(result.n).toBe(1);
    expect(result.folds[0].train.n).toBe(0);
    expect(result.folds[0].test.n).toBe(1);
  });
  it("rejects non-finite scenario prices", () => {
    expect(assess(setup, { omit: "", target: Infinity }, 11).rr).toBeNull();
  });
  it("does not invent geometry on zero range", () => {
    expect(anatomy(b(1, 1)).body).toBeNull();
    expect(japanese([b(1, 1)], 0)).toEqual([]);
    expect(efficiency(Array(21).fill(b(1, 1)))).toBeNull();
  });
  it("wick and body sum to one", () => {
    for (const x of bars) {
      const a = anatomy(x);
      expect(a.body! + a.lower! + a.upper!).toBeCloseTo(1);
    }
  });
  it("same shape depends on context", () => {
    const c = b(9, 11, 1, 11);
    expect(japanese([14, 13, 12, 11].map((n) => b(n, n)).concat(c), 4)).toContain("Hammer");
    expect(japanese([7, 8, 9, 10].map((n) => b(n, n)).concat(c), 4)).toContain("Hanging Man");
  });
  it("detects engulfing, inside false break and gap sequence", () => {
    expect(japanese([b(8, 6), b(6, 9)], 1)).toContain("Engulfing");
    expect(japanese([b(4, 10), b(5, 8), b(7, 9, 6, 12)], 2)).toContain("Fakey · phá giả nến mẹ");
    expect(
      japanese(
        [1, 3, 5, 7].map((n) => b(n, n + 1)),
        3,
      ),
    ).toContain("San Ku · ba gap");
  });
  it("requires full volume history and nonzero MAD", () => {
    const xs = Array(20)
      .fill(b(1, 2))
      .concat({ ...b(1, 2), volume: 200 });
    expect(volumeLab(xs, 20)).toMatchObject({ rvol: 2, z: null, rank: 1 });
    expect(volumeLab(xs, 50).rvol).toBeNull();
    expect(valueArea([...xs, { ...xs[0], volume: NaN }])).toBeNull();
    expect(valueArea(xs)?.poc).toBeCloseTo(5 / 3);
  });
  it("replay only sees the closed prefix", () => {
    const i = 170;
    const a = frame(input, i);
    expect(a.length).toBeGreaterThan(0);
    expect(a.every((s) => s.stateIndex <= i)).toBe(true);
    expect(frame({ ...input, bars: bars.slice(0, i + 1).concat(b(1, 1000000)) }, i)).toEqual(a);
    expect(frame(input, 0)).toEqual([]);
  });
  it("same bar collision is indeterminate", () => {
    expect(outcome([b(10, 11), b(10, 11, 8, 13)], setup)).toContain("chưa rõ");
    expect(outcome([b(10, 11, 8, 13)], setup)).toContain("Đang theo dõi");
  });
  it("recalculates risk without mutating the setup", () => {
    expect(assess(setup, { omit: "" }, 11)).toMatchObject({ rr: 2, issues: [] });
    expect(assess(setup, { omit: "volume" }, 11).issues).toContain("Thiếu xác nhận KL");
    expect(assess(setup, { omit: "", stop: 10 }, 11).rr).toBeNull();
    expect(assess(setup, { omit: "", target: 11 }, 11).rr).toBe(1);
    expect(setup.targetReferences[0].price).toBe(12);
    expect(
      assess({ ...setup, direction: "bearish" }, { omit: "", entry: 18050, stop: 18500, target: 17700 }, 18000).rr,
    ).toBeCloseTo(350 / 450);
  });
  it("deduplicates overlapping windows and charges two sides", () => {
    const a = study(bars, [setup, setup], 5, 0, null),
      c = study(bars, [setup], 5, 10, null);
    expect(a).toMatchObject({ n: 1, overlap: 1 });
    expect(a.avg! - c.avg!).toBeCloseTo(0.002);
    expect(a.lower).toBeGreaterThanOrEqual(0);
    expect(study(bars, [], 5, 0, null).upper).toBeNull();
  });
  it("retest uses preceding range", () => {
    const xs = Array(20)
      .fill(b(10, 11))
      .concat(b(12, 13), b(12, 12, 11, 14));
    expect(structureLab(xs, [])).toContain("Kiểm tra lại đỉnh thành công");
  });

  it("biên độ trần/sàn chỉ áp dụng cho khung Ngày (nến tuần gộp nhiều phiên không bị coi là khoá biên)", () => {
    expect(limitFor("D", "HOSE")).toBe(0.07);
    expect(limitFor("D", "HNX")).toBe(0.1);
    expect(limitFor("D", "UPCOM")).toBe(0.15);
    expect(limitFor("W", "HOSE")).toBeNull();
    expect(limitFor("D", null)).toBeNull();
  });
  it("nến tuần tăng mạnh đóng tại đỉnh không bị gắn khoá biên khi dùng limitFor", async () => {
    const { isLimitLocked } = await import("../src/lib/price-action/math");
    const wk = [b(100, 100), b(100, 109, 99, 109)];
    expect(isLimitLocked(wk, 1, 0.07)).toBe(true); // hành vi CŨ khi truyền biên độ ngày cho nến tuần
    expect(isLimitLocked(wk, 1, limitFor("W", "HOSE"))).toBe(false);
  });
  it("clampBps: giá trị không hợp lệ về 0, giới hạn 0–500", () => {
    expect(clampBps(NaN)).toBe(0);
    expect(clampBps(Infinity)).toBe(0);
    expect(clampBps(-3)).toBe(0);
    expect(clampBps(12.5)).toBe(12.5);
    expect(clampBps(9999)).toBe(500);
  });
  it("volumeLab trên chuỗi rỗng không ném lỗi và trả 'Thiếu nền'", () => {
    const v = volumeLab([], 20);
    expect(v.rvol).toBeNull();
    expect(v.tag).toBe("Thiếu nền");
  });
});
