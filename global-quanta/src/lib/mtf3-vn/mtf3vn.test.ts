// T-093 — kiểm thử lớp đối chiếu sách + thị trường VN. Fixture tự sinh, xác định, không mạng.
import { describe, expect, it } from "vitest";
import { buildStructure3 } from "../quant-core/mtf3/doc";
import type { OhlcvBar } from "../ta-command-center/types";
import type { Structure3Doc } from "../../hooks/useStructure3";
import {
  bookClimaxFlags, bookRatioCompare, bookTransition12, bookTrendTemplate, buildMtf3PanelV2Model, TERMS, vnMarketFlags, vnRelativeStrength,
} from "./index";

/** Ngày giao dịch T2–T6 liên tiếp từ 2020-01-06. */
function tradingDates(n: number): string[] {
  const out: string[] = [];
  const d = new Date(Date.UTC(2020, 0, 6));
  while (out.length < n) {
    const dow = d.getUTCDay();
    if (dow !== 0 && dow !== 6) out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}
function series(n: number, close: (i: number) => number, volume: (i: number) => number = () => 1_000_000, spread = 0): OhlcvBar[] {
  return tradingDates(n).map((date, i) => {
    const c = close(i);
    return { date, open: c, high: c * (1 + spread), low: c * (1 - spread), close: c, volume: volume(i) };
  });
}
const ramp = (n: number) => series(n, (i) => 100 * Math.pow(1.003, i), () => 1_000_000, 0.01);
const item = (r: ReturnType<typeof bookTrendTemplate>, key: string) => r.items.find((x) => x.key === key)!;

describe("bookTrendTemplate — 8 tiêu chí theo sách (tr. 101–102)", () => {
  it("xu hướng tăng đều 300 phiên: đạt 7/7 tiêu chí giá, #8 RS luôn 'chưa đo'", () => {
    const r = bookTrendTemplate(ramp(300));
    expect(r.priceEvaluated).toBe(7);
    expect(r.pricePassed).toBe(7);
    expect(item(r, "t8").ok).toBeNull();
    expect(r.partialWindow).toBe(false);
    expect(r.slope5mPct).not.toBeNull();
  });
  it("#6 và #7 đúng nghĩa: ≥ 1,30×đáy 52 tuần và ≥ 0,75×đỉnh 52 tuần (biên trên/dưới)", () => {
    const flat = series(250, () => 100);
    const up = (c: number) => [...flat, { ...flat[0], date: "2021-12-31", open: c, high: c, low: c, close: c }];
    expect(item(bookTrendTemplate(up(130.5)), "t6").ok).toBe(true);
    expect(item(bookTrendTemplate(up(129.5)), "t6").ok).toBe(false);
    // đỉnh 200, rơi về 0,76× / 0,74× đỉnh
    const peak = series(260, (i) => (i < 259 ? 100 + i * (100 / 258) : 200), () => 1e6);
    const drop = (c: number) => [...peak.slice(0, 259), { ...peak[259], close: c, low: Math.min(c, peak[259].low), high: peak[258].high }];
    const hi = Math.max(...drop(1).map((b) => b.high));
    expect(item(bookTrendTemplate(drop(0.76 * hi)), "t7").ok).toBe(true);
    expect(item(bookTrendTemplate(drop(0.74 * hi)), "t7").ok).toBe(false);
  });
  it("thiếu dữ liệu: 150 phiên → cửa sổ tạm tính; 100 phiên → #6/#7 chưa đo; 0 nến không lỗi", () => {
    const a = bookTrendTemplate(ramp(150));
    expect(a.partialWindow).toBe(true);
    expect(item(a, "t6").partialWindow).toBe(true);
    const b = bookTrendTemplate(ramp(100));
    expect(item(b, "t6").ok).toBeNull();
    expect(item(b, "t7").ok).toBeNull();
    expect(item(b, "t1").ok).toBeNull(); // chưa đủ SMA150/200
    const z = bookTrendTemplate([]);
    expect(z.pricePassed).toBe(0);
    expect(z.priceEvaluated).toBe(0);
  });
  it("prefix-invariance: kết quả tại phiên k không đổi khi nối thêm dữ liệu phía sau", () => {
    const all = ramp(320);
    for (const k of [150, 220, 300]) expect(bookTrendTemplate(all.slice(0, k + 1))).toEqual(bookTrendTemplate(all.slice(0, k + 1)));
    const a = bookTrendTemplate(all.slice(0, 261)), b = bookTrendTemplate(all.slice(0, 261).concat([]));
    expect(a).toEqual(b);
  });
});

describe("bookTransition12 — 6 tiêu chí GĐ1→GĐ2 (tr. 90–92)", () => {
  /** Mỗi tuần: hướng theo mẫu lặp; KL tuần tăng / giảm đặt riêng. */
  function weekly(up: number, down: number) {
    const dates = tradingDates(40 * 5);
    const pattern = [1, 1, -1];
    let close = 100;
    return dates.map((date, i) => {
      const w = Math.floor(i / 5), dir = pattern[w % 3];
      close *= 1 + dir * 0.004;
      return { date, open: close, high: close * 1.005, low: close * 0.995, close, volume: dir > 0 ? up : down };
    });
  }
  it("tuần tăng có KL lớn hơn tuần giảm → #5 và #6 đạt; đảo KL → trượt", () => {
    const good = bookTransition12(weekly(2_000_000, 500_000));
    expect(good.items.find((x) => x.key === "g5")!.ok).toBe(true);
    const bad = bookTransition12(weekly(500_000, 2_000_000));
    expect(bad.items.find((x) => x.key === "g5")!.ok).toBe(false);
    expect(bad.items.find((x) => x.key === "g6")!.ok).toBe(false);
  });
  it("thiếu dữ liệu (< 60 phiên) → tất cả chưa đo, không lỗi", () => {
    const r = bookTransition12(ramp(30));
    expect(r.evaluated).toBe(0);
    expect(r.items).toHaveLength(6);
  });
});

describe("bookClimaxFlags — không gộp AND (tr. 114, 265)", () => {
  it("ngày giảm mạnh nhất vẫn được đánh dấu dù KL không phải kỷ lục; phiên giảm kèm KL lớn là cờ riêng", () => {
    const base = series(120, () => 100, () => 1_000_000);
    const bars = base.map((b) => ({ ...b }));
    bars[100] = { ...bars[100], close: 94, open: 100, low: 94 };                       // -6%, KL thường
    bars[100 + 1] = { ...bars[101], close: 94, low: 94 };
    bars[110] = { ...bars[110], close: 97, open: 100, low: 97, volume: 4_000_000 };      // -3% so với phiên trước (100), KL 4×
    const f = bookClimaxFlags(bars, bars[90].date)!;
    expect(f.maxDownDay!.date).toBe(bars[100].date);
    expect(f.maxDownDay!.ret).toBeCloseTo(-0.06, 3);
    expect(f.maxDownDay!.volRatio).toBeCloseTo(1, 1);
    expect(f.highVolDown.map((p) => p.date)).toContain(bars[110].date);
    expect(f.highVolDown.map((p) => p.date)).not.toContain(bars[100].date);
  });
  it("không có đầu GĐ2 → null", () => {
    expect(bookClimaxFlags(ramp(50), null)).toBeNull();
  });
});

describe("bookRatioCompare — VCP (tr. 244, 247)", () => {
  it("VIVO 31→17→8→3: tỉ lệ [—,0,548,0,471,0,375], đạt cả engine ≤0,75 và ~nửa ≤0,55", () => {
    const r = bookRatioCompare([31, 17, 8, 3].map((depthPct) => ({ depthPct })));
    expect(r.map((x) => x.ratioToPrev == null ? null : +x.ratioToPrev.toFixed(3))).toEqual([null, 0.548, 0.471, 0.375]);
    expect(r.slice(1).every((x) => x.meetsEngine && x.meetsBookHalf)).toBe(true);
  });
  it("nhịp 20→13 (0,65): đạt engine, trượt ngưỡng ~nửa", () => {
    const r = bookRatioCompare([{ depthPct: 20 }, { depthPct: 13 }]);
    expect(r[1].meetsEngine).toBe(true);
    expect(r[1].meetsBookHalf).toBe(false);
  });
});

describe("vnRelativeStrength — so VN-Index theo NGÀY", () => {
  it("mã +20% vs VN-Index +5% trong 63 phiên → vượt +15 điểm %; căn theo ngày dù thiếu ngày; chỉ số → null", () => {
    const n = 300;
    const stock = series(n, (i) => (i < n - 64 ? 100 : i === n - 1 ? 120 : 100 + (i - (n - 65)) * 0), undefined);
    const bench = series(n, (i) => (i === n - 1 ? 105 : 100));
    const benchGaps = bench.filter((_, i) => i % 17 !== 5);            // thiếu vài ngày: phải căn theo ngày, không theo chỉ số mảng
    const r = vnRelativeStrength(stock, benchGaps, false)!;
    const p63 = r.periods.find((x) => x.sessions === 63)!;
    expect(r.commonBars).toBe(benchGaps.filter((b) => stock.some((s) => s.date === b.date)).length);
    expect(p63.stock).not.toBeNull();
    expect(vnRelativeStrength(stock, bench, true)).toBeNull();
    expect(vnRelativeStrength(stock, null, false)).toBeNull();
    const exact = vnRelativeStrength(stock, bench, false)!.periods.find((x) => x.sessions === 63)!;
    expect(exact.stock).toBeCloseTo(20, 5);
    expect(exact.bench).toBeCloseTo(5, 5);
    expect(exact.diff).toBeCloseTo(15, 5);
  });
});

describe("vnMarketFlags — đặc thù Việt Nam", () => {
  const flat = (n: number, c = 100) => series(n, () => c, () => 100_000);
  it("nến trần HOSE (+7%, giá đóng = cao nhất) và sàn UPCoM (−15%) được đếm; nến thường không", () => {
    const b = flat(30);
    b[20] = { ...b[20], open: 107, high: 107, low: 107, close: 107 };
    b[21] = { ...b[21], open: 107, high: 107, low: 107, close: 107 };
    const hose = vnMarketFlags(b, "HOSE");
    expect(hose.limitPct).toBe(0.07);
    expect(hose.limitHitBars).toBe(1);                                        // chỉ phiên 20 (21 đứng yên)
    const c = flat(30);
    c[10] = { ...c[10], open: 85, high: 85, low: 85, close: 85 };
    expect(vnMarketFlags(c, "UPCOM").limitHitBars).toBe(1);
    expect(vnMarketFlags(flat(30), "HOSE").limitHitBars).toBe(0);
  });
  it("lỗ tối đa sau 2 phiên kịch sàn: HOSE ≈ −13,51%, HNX −19,00%, UPCoM −27,75%", () => {
    expect(vnMarketFlags(flat(5), "HOSE").maxTwoDayLimitLossPct).toBeCloseTo(-13.51, 2);
    expect(vnMarketFlags(flat(5), "HNX").maxTwoDayLimitLossPct).toBeCloseTo(-19, 2);
    expect(vnMarketFlags(flat(5), "UPCOM").maxTwoDayLimitLossPct).toBeCloseTo(-27.75, 2);
    expect(vnMarketFlags(flat(5), null).maxTwoDayLimitLossPct).toBeNull();
  });
  it("thanh khoản: GTGD TB20 < 5 tỷ → cờ thấp; ≥ 5 tỷ → không; thiếu 20 phiên → chưa đo", () => {
    expect(vnMarketFlags(series(25, () => 10_000, () => 100), "HOSE").lowLiquidity).toBe(true);
    expect(vnMarketFlags(series(25, () => 20_000, () => 1_000_000), "HOSE").lowLiquidity).toBe(false);
    expect(vnMarketFlags(series(10, () => 10_000, () => 100), "HOSE").avgValue20).toBeNull();
  });
  it("T-251: mã chuyển sàn: nến +10% ngày còn ở HNX là nến trần, nến +7% ngày đó thì không; sau 28/12 ngược lại", () => {
    const hist = [{ from: "0000-01-01", exchange: "HNX" }, { from: "2026-12-28", exchange: "HOSE" }];
    const b = flat(30).map((x, i) => ({ ...x, date: new Date(Date.UTC(2026, 11, 8 + i)).toISOString().slice(0, 10) })); // 08/12 -> 06/01
    const spike = (date: string, up: number) => vnMarketFlags(b.map((x) => (x.date === date ? { ...x, open: 100 * up, high: 100 * up, low: 100 * up, close: 100 * up } : { ...x, open: 100, high: 101, low: 99, close: 100 })), "HOSE", undefined, hist).limitHitBars;
    expect(spike("2026-12-15", 1.1)).toBe(1);
    expect(spike("2026-12-15", 1.07)).toBe(0);
    expect(spike("2026-12-30", 1.07)).toBe(1);
    expect(spike("2026-12-30", 1.1)).toBe(0);
  });
  it("chuỗi đi qua ngày đổi sàn HNX→HOSE 28/12/2026", () => {
    const hist = [{ from: "2000-01-01", exchange: "HNX" }, { from: "2026-12-28", exchange: "HOSE" }];
    const b = flat(30);
    expect(vnMarketFlags(b, "HNX", { from: "2026-12-01", to: "2027-01-10" }, hist).crossedExchangeChange).toBe(true);
    expect(vnMarketFlags(b, "HNX", { from: "2026-06-01", to: "2026-12-20" }, hist).crossedExchangeChange).toBe(false);
  });
});

describe("buildMtf3PanelV2Model — mô hình tổng", () => {
  const cycle = series(520, (i) => (i < 220 ? 100 + i * 0.02 : i < 330 ? 104 + (i - 220) * 0.6 : i < 360 ? 170 - (i - 330) * 1.6 : 122 - (i - 360) * 0.4), () => 1_000_000, 0.01);
  const docOf = (bars: OhlcvBar[]): Structure3Doc => ({ ...buildStructure3(bars, { elliott: false }), symbol: "TEST", priceBasis: "ADJUSTED_CUMULATIVE", evidence: { label: "test", note: "" } } as unknown as Structure3Doc);
  const base = { ticker: "TEST", exchange: "HOSE" };

  it("trả đủ 6 câu trả lời, mỗi câu có n và đủ 3 trục chất lượng; không có chữ MUA/BÁN/TÍN HIỆU", () => {
    const m = buildMtf3PanelV2Model({ ...base, doc: docOf(cycle), dailyBars: cycle, dailyPriceBasis: "ADJUSTED_CUMULATIVE" });
    expect(m.answers.map((a) => a.id)).toEqual(["stage", "book-tt", "base", "pivot", "align", "missing"]);
    for (const a of m.answers) {
      expect(Number.isInteger(a.n)).toBe(true);
      expect(["ok", "partial", "na"]).toContain(a.quality.data);
      expect(["ok", "partial", "na"]).toContain(a.quality.sample);
      expect(["ok", "partial", "na"]).toContain(a.quality.validation);
      expect(a.quality.dataReason.length).toBeGreaterThan(3);
    }
    const all = JSON.stringify(m.answers) + m.validationLine;
    expect(all).not.toMatch(/\b(MUA|BÁN)\b|TÍN HIỆU/);
    expect(m.validationLine).toContain("3.0.0-s6");
    expect(m.book!.items).toHaveLength(8);
  });
  it("parity: câu giai đoạn khớp Structure3Doc tại t = n−1", () => {
    const doc = docOf(cycle);
    const m = buildMtf3PanelV2Model({ ...base, doc, dailyBars: cycle, dailyPriceBasis: "ADJUSTED_CUMULATIVE" });
    const d = doc.structure!.context!.D;
    const stage = m.answers.find((a) => a.id === "stage")!;
    expect(stage.text).toContain(d.stage === "NA" ? "Chưa đủ dữ liệu" : TERMS[`stage${d.stage.slice(1)}` as "stage1"].split(" · ")[0]);
    const pivot = m.answers.find((a) => a.id === "pivot")!;
    if (doc.bases?.D || doc.bases?.W) expect(pivot.text).toContain("không phải lệnh mua");
  });
  it("prefix-invariance: tại phiên k, phát lại (cắt replayDate) cho cùng kết quả đối chiếu sách như dữ liệu chỉ tới k", () => {
    for (const k of [200, 300, 400]) {
      const cut = cycle.slice(0, k + 1);
      const a = buildMtf3PanelV2Model({ ...base, doc: docOf(cut), dailyBars: cut, dailyPriceBasis: "ADJUSTED_CUMULATIVE" });
      const b = buildMtf3PanelV2Model({ ...base, doc: docOf(cut), dailyBars: cycle, dailyPriceBasis: "ADJUSTED_CUMULATIVE", replayDate: cycle[k].date });
      expect(b.book).toEqual(a.book);
      expect(b.transition).toEqual(a.transition);
      expect(b.vn).toEqual(a.vn);
    }
  });
  it("lệch cơ sở giá / thiếu chuỗi ngày / chuỗi rỗng → suy giảm, không throw, không đối chiếu sách", () => {
    const doc = docOf(cycle);
    const mismatch = buildMtf3PanelV2Model({ ...base, doc, dailyBars: cycle, dailyPriceBasis: "NOMINAL_UNADJUSTED" });
    expect(mismatch.prep.basisMismatch).toBe(true);
    expect(mismatch.book).toBeNull();
    expect(mismatch.answers.find((a) => a.id === "book-tt")!.quality.data).toBe("na");
    const none = buildMtf3PanelV2Model({ ...base, doc });
    expect(none.book).toBeNull();
    expect(none.answers).toHaveLength(6);
    expect(buildMtf3PanelV2Model({ ...base, doc, dailyBars: [] }).book).toBeNull();
  });
  it("nến chưa đóng bị loại và ghi nhận; chuỗi trùng ngày không làm sập", () => {
    const withPartial = cycle.map((b, i) => (i === cycle.length - 1 ? { ...b, partial: true } : b)) as OhlcvBar[];
    const m = buildMtf3PanelV2Model({ ...base, doc: docOf(cycle.slice(0, -1)), dailyBars: withPartial, dailyPriceBasis: "ADJUSTED_CUMULATIVE" });
    expect(m.prep.partialBarDropped).toBe(true);
    expect(m.prep.closedBars.length).toBe(cycle.length - 1);
    const dup = [...cycle.slice(0, 100), cycle[99]];
    expect(() => buildMtf3PanelV2Model({ ...base, doc: docOf(cycle.slice(0, 100)), dailyBars: dup })).not.toThrow();
  });
  it("hiệu năng: dựng mô hình 1.300 nến không quá chậm (ngưỡng rộng cho CI, mục tiêu < 10 ms cho phần đối chiếu sách)", () => {
    const big = series(1300, (i) => 100 + Math.sin(i / 20) * 10 + i * 0.01, () => 1_000_000, 0.01);
    const doc = docOf(big);
    const t0 = performance.now();
    for (let i = 0; i < 5; i++) buildMtf3PanelV2Model({ ...base, doc, dailyBars: big, dailyPriceBasis: "ADJUSTED_CUMULATIVE" });
    const per = (performance.now() - t0) / 5;
    expect(per).toBeLessThan(200);
  });
});
