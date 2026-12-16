// @vitest-environment node
// PA1 (16/12/2026): bối cảnh thị trường VN cho Price Action — một nguồn; Phòng họp AI giữ nguyên đầu ra so với main.
import { describe, expect, it } from "vitest";
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { analyzePriceAction } from "./index.ts";
import { analyzeMarketPriceAction, isDailyBarClosed, isIndexTicker, normalizeVenue, venueLimitPct, venueTickLabel, venueTickSize } from "./market.ts";
import { paParityBars, PA_PARITY_CASES } from "./paParityFixture.ts";
import { observeResearchPrice } from "../evidenceBrain/priceObservation";

describe("sàn, bước giá, biên độ", () => {
  it("chuẩn hoá tên sàn", () => {
    expect(["HOSE", "hsx", " HSX ", "HNX", "UpCoM", "UPCO", "HN-X"].map(normalizeVenue)).toEqual(["HOSE", "HOSE", "HOSE", "HNX", "UPCOM", "UPCOM", "HNX"]);
    expect([null, undefined, "", "OTC"].map(normalizeVenue)).toEqual([null, null, null, null]);
  });
  it("bước giá HOSE theo mốc 10.000 / 50.000; HNX, UPCoM 100 đ", () => {
    expect([9_990, 10_000, 49_950, 50_000].map((p) => venueTickSize("HOSE", p))).toEqual([10, 50, 50, 100]);
    expect([venueTickSize("HNX", 5_000), venueTickSize("UPCOM", 80_000)]).toEqual([100, 100]);
    expect([venueLimitPct("HOSE"), venueLimitPct("HNX"), venueLimitPct("UPCOM")]).toEqual([0.07, 0.1, 0.15]);
    expect([venueTickLabel("HOSE"), venueTickLabel("HNX")]).toEqual(["10/50/100 đ", "100 đ"]);
  });
  it("mã chỉ số không phân biệt hoa thường", () => {
    expect([isIndexTicker("vnindex"), isIndexTicker("VN30"), isIndexTicker("HPG")]).toEqual([true, true, false]);
  });
});

describe("nến ngày đã đóng (giờ Việt Nam)", () => {
  it("hôm nay từ 15:15 mới đóng; ngày trước luôn đóng; ngày sau / sai định dạng / giờ hỏng = chưa", () => {
    expect(isDailyBarClosed("2026-12-16", "2026-12-16T08:14:00Z")).toBe(false); // 15:14
    expect(isDailyBarClosed("2026-12-16", "2026-12-16T08:15:00Z")).toBe(true); // 15:15
    expect(isDailyBarClosed("2026-12-15", "2026-12-16T01:00:00Z")).toBe(true);
    expect(isDailyBarClosed("2026-12-16", "2026-12-15T18:00:00Z")).toBe(false); // 01:00 sáng 16/12 giờ VN: phiên 16/12 chưa đóng
    expect(isDailyBarClosed("2026-12-17", "2026-12-16T10:00:00Z")).toBe(false);
    expect(isDailyBarClosed("16/12/2026", "2026-12-17T10:00:00Z")).toBe(false);
    expect(isDailyBarClosed("2026-12-15", "không phải giờ")).toBe(false);
  });
});

describe("analyzeMarketPriceAction", () => {
  it("bằng engine với context cũ (bước giá + biên độ theo sàn); null cho mã chỉ số / không nến", () => {
    const bars = paParityBars(7, 24_000);
    const got = analyzeMarketPriceAction({ bars, ticker: "naf", priceBasis: "ADJUSTED_CUMULATIVE", venue: "HOSE", closed: true });
    const legacy = analyzePriceAction(bars, { symbol: "NAF", timeframe: "D", priceBasis: "ADJUSTED_CUMULATIVE", source: "Market Gateway /api/market/ta-series",
      asOf: bars[bars.length - 1].date, isIndex: false, limitPct: 0.07, isClosed: true, tickSize: (p) => (p < 10_000 ? 10 : p < 50_000 ? 50 : 100) });
    expect(got).toEqual(legacy);
    expect(got!.setups.length).toBeGreaterThan(0);
    expect(got!.warnings.some((w) => w.includes("tick size"))).toBe(false);
    const noVenue = analyzeMarketPriceAction({ bars, ticker: "NAF", priceBasis: null, venue: null, closed: false });
    expect(noVenue!.context).toMatchObject({ limitPct: null, priceBasis: "unknown", isClosed: false });
    expect(noVenue!.warnings.some((w) => w.includes("tick size"))).toBe(true);
    expect(analyzeMarketPriceAction({ bars, ticker: "VNINDEX", priceBasis: null, venue: "HOSE", closed: true })).toBeNull();
    expect(analyzeMarketPriceAction({ bars: [], ticker: "NAF", priceBasis: null, venue: "HOSE", closed: true })).toBeNull();
  });
});

// pa-book-2.0.1 (F4) sinh lại mẫu chuẩn: bằng chứng + setup (chiều mua) trùng bản 2.0.0 ở 24/24 ca ngoài chuỗi phiên bản;
// dấu băm kết quả đầy đủ đổi ở 20 ca vì có setup BÁN từ inside bar / NR7 (đúng phạm vi F4).
describe("Phòng họp AI (observeResearchPrice) giữ nguyên đầu ra so với main 6b2b0395", () => {
  it("24 trường hợp (6 mã × đã đóng / 14:00 / 15:15 / nến dở) trùng mẫu chuẩn", () => {
    const FIXTURE = resolve(process.cwd(), "src/lib/price-action/__fixtures__/priceObservation.main.json");
    const out: Record<string, unknown> = {};
    for (const c of PA_PARITY_CASES) {
      const bars = paParityBars(c.seed, c.base);
      const last = bars[bars.length - 1].date;
      for (const [tag, observedAt, partial] of [["closed", c.observedAt, false], ["sameDay14h", `${last}T07:00:00Z`, false], ["sameDay1515", `${last}T08:15:00Z`, false], ["partial", c.observedAt, true]] as const) {
        const raw = partial ? bars.map((b, i) => (i === bars.length - 1 ? { ...b, partial: true } : b)) : bars;
        const o = observeResearchPrice({ ticker: c.ticker, rawBars: raw, priceBasis: "ADJUSTED_CUMULATIVE", instrument: { ticker: c.ticker, exchange: c.exchange, name: null }, observedAt, repairDates: [] });
        // Kết quả engine đầy đủ (~200 KB / trường hợp) lưu bằng dấu SHA-256; bằng chứng + setup so nguyên văn.
        const { result, ...rest } = o as typeof o & { result?: unknown };
        out[`${c.name}|${tag}`] = { ...rest, resultSha256: createHash("sha256").update(JSON.stringify(result ?? null)).digest("hex") };
      }
    }
    if (process.env.PA_WRITE_FIXTURE) writeFileSync(FIXTURE, JSON.stringify(out, null, 1));
    const want = JSON.parse(readFileSync(FIXTURE, "utf8"));
    expect(Object.keys(want)).toHaveLength(24);
    expect(JSON.parse(JSON.stringify(out))).toEqual(want);
  });
});
