// @vitest-environment node
// F4 (16/12/2026, docs/price-action-dock): inside bar / NR7 là mẫu HAI CHIỀU nhưng pa-book-2.0.0 đặt kích hoạt = đỉnh, cắt lỗ = đáy
// cho mọi chiều -> setup BÁN tiếp diễn bị ngược (kích hoạt trên, cắt lỗ dưới) và "vô hiệu"/"kích hoạt" sai ngay phiên sau.
// Sửa ở pa-book-2.0.1: chiều bán lấy kích hoạt = đáy mẫu hình (nến mẹ với inside bar), cắt lỗ = đỉnh. Chiều mua GIỮ NGUYÊN:
// vân tay chiều mua (setup mua, mẫu nến, vùng, đỉnh/đáy, xu hướng) của 45 chuỗi trùng bản 2.0.0 (__fixtures__/paBullish.pa-book-2.0.0.json).
import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { analyzeMarketPriceAction, venueTickSize } from "./market.ts";
import { paParityBars, PA_PARITY_CASES } from "./paParityFixture.ts";
import { setupLevelsConsistent } from "./view.ts";

const FIXTURE = resolve(process.cwd(), "src/lib/price-action/__fixtures__/paBullish.pa-book-2.0.0.json");
const SERIES = [
  ...PA_PARITY_CASES.filter((c) => c.ticker !== "VNINDEX").map((c) => ({ key: c.name, seed: c.seed, base: c.base, venue: c.exchange === "HNX" ? "HNX" as const : c.exchange === "UPCOM" ? "UPCOM" as const : c.exchange ? "HOSE" as const : null })),
  ...Array.from({ length: 40 }, (_, k) => ({ key: `seed ${k + 1}`, seed: k + 1, base: 20_000, venue: "HOSE" as const })),
];
const run = (s: (typeof SERIES)[number], closed = true) => analyzeMarketPriceAction({ bars: paParityBars(s.seed, s.base), ticker: "X", priceBasis: "A", venue: s.venue, closed })!;

describe("F4 — setup bán từ mẫu hai chiều", () => {
  it("mọi setup (mọi chiều, 45 chuỗi × đã đóng / chưa đóng) có cắt lỗ đúng phía của kích hoạt", () => {
    let bear = 0;
    for (const s of SERIES) for (const closed of [true, false]) {
      const r = run(s, closed);
      const bad = r.setups.filter((x) => !setupLevelsConsistent(x));
      expect(bad.map((x) => `${s.key}:${x.patternId}:${x.direction}@${x.confirmedIndex}`)).toEqual([]);
      bear += r.setups.filter((x) => x.direction === "bearish" && (x.patternId === "INSIDE_BAR" || x.patternId === "NR7")).length;
    }
    expect(bear).toBeGreaterThan(0); // có thật setup bán từ mẫu hai chiều để kiểm
  });
  it("inside bar chiều bán: kích hoạt = đáy nến mẹ − đệm tick, cắt lỗ trên đỉnh nến mẹ", () => {
    const s = SERIES.find((x) => x.key === "seed 7")!;
    const bars = paParityBars(s.seed, s.base), r = run(s);
    const st = r.setups.find((x) => x.direction === "bearish" && x.patternId === "INSIDE_BAR" && x.confirmedIndex === 219)!;
    expect(st).toBeTruthy();
    const mother = bars[218];
    expect(st.entryReference).toBe(mother.low - venueTickSize("HOSE", mother.low));
    expect(st.invalidationLevel!).toBeGreaterThan(mother.high);
    expect(st.state).toBe("forming");
  });
  it("chiều mua + mẫu nến + vùng + đỉnh/đáy + xu hướng giữ nguyên như pa-book-2.0.0 (45 chuỗi)", () => {
    const out: Record<string, string> = {};
    for (const s of SERIES) for (const closed of [true, false]) {
      const r = run(s, closed);
      const bull = { setups: r.setups.filter((x) => x.direction === "bullish"), patterns: r.patterns, zones: r.zones, swings: r.swings, trend: r.trend, summaryTrend: r.latestSummary?.trend };
      out[`${s.key}|${closed ? "đóng" : "mở"}`] = createHash("sha256").update(JSON.stringify(bull)).digest("hex");
    }
    if (process.env.PA_WRITE_FIXTURE) writeFileSync(FIXTURE, JSON.stringify(out, null, 1));
    const want = JSON.parse(readFileSync(FIXTURE, "utf8"));
    expect(Object.keys(want)).toHaveLength(90);
    expect(out).toEqual(want);
  });
});
