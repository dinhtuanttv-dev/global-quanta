import { describe, expect, it } from "vitest";
import { analyzeStructure, sanitizeBars, toPlotPoints } from "../engine";
import { buildDataset } from "../dataset";
import { fitSoftmax } from "../model";
import { marketRegime, regimeAt } from "../regime";
import { zoneScenario } from "../scenarios";
import { simulateS1 } from "../strategy";
import { STRUCTURE_EVIDENCE, STRUCTURE_VERSION } from "../version";
import { DEFAULT_PARAMS } from "../params";
import { cycleBars, flatIndex, pathBars } from "../__fixtures__/synth";

describe("cycle3d · engine", () => {
  const bars = cycleBars(1);
  const index = flatIndex(bars);

  it("phiên bản và nhãn bằng chứng MÔ TẢ", () => {
    const r = analyzeStructure({ symbol: "SYN", bars, index });
    expect(r.version).toBe(STRUCTURE_VERSION);
    expect(r.evidence).toBe("MÔ TẢ");
    expect(STRUCTURE_EVIDENCE).toBe("MÔ TẢ");
  });
  it("làm sạch đầu vào: sắp xếp, bỏ trùng ngày, bỏ nến hỏng", () => {
    const b = [bars[2], bars[0], bars[1], { ...bars[1] }, { ...bars[3], close: NaN }];
    const s = sanitizeBars(b);
    expect(s.bars.map((x) => x.date)).toEqual([bars[0].date, bars[1].date, bars[2].date]);
    expect(s.dropped).toBe(2);
    const r = analyzeStructure({ symbol: "X", bars: b });
    expect(r.warnings.join(" ")).toContain("bỏ 2 nến");
  });
  it("chuỗi ngắn: toàn bộ giai đoạn = 0, có cảnh báo, không lỗi", () => {
    const r = analyzeStructure({ symbol: "NEW", bars: bars.slice(0, 120) });
    expect(r.stages.every((s) => s.stage === 0)).toBe(true);
    expect(r.zones).toHaveLength(0);
    expect(r.warnings.some((w) => w.includes("200 phiên"))).toBe(true);
    expect(analyzeStructure({ symbol: "EMPTY", bars: [] }).weeks).toHaveLength(0);
  });
  it("điểm 3D: X là số thứ tự phiên, Y/Z hữu hạn", () => {
    const pts = toPlotPoints(analyzeStructure({ symbol: "SYN", bars, index }));
    expect(pts.length).toBeGreaterThan(100);
    for (let k = 1; k < pts.length; k++) expect(pts[k].x).toBeGreaterThan(pts[k - 1].x);
  });
  it("vùng đang mở ở tuần cuối => có kịch bản ba nhánh; có mô hình => xác suất cộng lại ≤ 1", () => {
    // cắt ngay trong nền tích luỹ của chu kỳ giả lập
    const cut = bars.slice(0, 700), ix = index.slice(0, 700);
    const r0 = analyzeStructure({ symbol: "SYN", bars: cut, index: ix });
    expect(r0.latest.openZone).not.toBeNull();
    expect(r0.scenarios[0].branches.slice(0, 3).map((b) => b.kind)).toEqual(["forward", "extend", "reverse"]);
    expect(r0.scenarios[0].branches.every((b) => b.probability === undefined)).toBe(true);
    const all = [1, 2, 3, 4, 5, 6].flatMap((s) => analyzeStructure({ symbol: `S${s}`, bars: cycleBars(s), index }).ledger);
    const model = fitSoftmax(all, undefined, { iterations: 150 });
    const r1 = analyzeStructure({ symbol: "SYN", bars: cut, index: ix, model });
    const pr = r1.scenarios[0].branches.map((b) => b.probability ?? 0).reduce((s, v) => s + v, 0);
    expect(pr).toBeGreaterThan(0);
    expect(pr).toBeLessThanOrEqual(1 + 1e-9);
    expect(r1.latest.probabilities!.UP).toBeGreaterThanOrEqual(0);
  });
  it("kịch bản theo loại vùng có mức kích hoạt và vô hiệu", () => {
    const r = analyzeStructure({ symbol: "SYN", bars, index });
    for (const z of r.zones) {
      const sc = zoneScenario(z, r.weeks[z.endWeek], DEFAULT_PARAMS);
      expect(sc.branches.length).toBeGreaterThanOrEqual(3);
      expect(sc.checkpoint.length).toBeGreaterThan(5);
    }
  });
});

describe("cycle3d · chế độ thị trường", () => {
  it("mọi mã tăng trên MA30w và chỉ số tăng => chế độ 2; mọi mã giảm => chế độ 4", () => {
    const upU = [1, 2, 3, 4, 5].map((s) => pathBars([[500, 0.002, 0.006, 1]], s));
    const upIx = pathBars([[500, 0.0015, 0.004, 1]], 9);
    const reg = marketRegime(upIx, upU, 3);
    expect(reg[reg.length - 1].regime).toBe(2);
    expect(regimeAt(reg, upIx[upIx.length - 1].date)).toBe(2);
    expect(regimeAt(reg, "1990-01-01")).toBe(1);
    const dnU = [1, 2, 3, 4, 5].map((s) => pathBars([[500, -0.002, 0.006, 1]], s));
    const dnIx = pathBars([[500, -0.0015, 0.004, 1]], 9);
    const r4 = marketRegime(dnIx, dnU, 3);
    expect(r4[r4.length - 1].regime).toBe(4);
  });
});

describe("cycle3d · dataset và chiến lược mẫu S1", () => {
  it("dựng tập nhiều mã: có sổ, chế độ, lợi suất vượt trội", () => {
    const uni = [1, 2, 3, 4].map((s) => ({ symbol: `S${s}`, bars: cycleBars(s) }));
    const ds = buildDataset(uni, flatIndex(uni[0].bars));
    expect(ds.ledger.length).toBeGreaterThan(50);
    expect(Object.keys(ds.stages)).toHaveLength(4);
    expect(ds.ledger.some((l) => Number.isFinite(l.fwdEx))).toBe(true);
  });
  it("S1: vào sau tín hiệu, dừng lỗ dưới giá vào và không xa hơn 8%, có phí", () => {
    // xu hướng tăng → nền tái tích luỹ KL cạn → bứt nền với KL gấp 3
    const mk = (s: number) => pathBars([[260, 0.0012, 0.008, 1], [300, 0.002, 0.008, 1], [70, 0, 0.006, 0.6], [10, 0.01, 0.006, 3], [120, 0.002, 0.008, 1]], s);
    const trades = [1, 2, 3, 4, 5, 6].flatMap((s) => simulateS1(analyzeStructure({ symbol: `S${s}`, bars: mk(s), index: flatIndex(mk(s)) })));
    expect(trades.length).toBeGreaterThan(0);
    for (const t of trades) {
      expect(t.entryDate > t.signalDate).toBe(true);
      expect(t.stop).toBeLessThan(t.entry);
      expect(t.stop).toBeGreaterThanOrEqual(t.entry * 0.92 - 1e-9);
      if (t.exit !== null) expect(t.ret).toBeCloseTo(t.exit / t.entry - 1 - 0.006);
    }
    // KHÔNG NHÌN TRƯỚC: lệnh đã đóng trên tiền tố trùng với lệnh tương ứng trên toàn chuỗi
    const full = simulateS1(analyzeStructure({ symbol: "S1", bars: mk(1), index: flatIndex(mk(1)) }));
    const pre = simulateS1(analyzeStructure({ symbol: "S1", bars: mk(1).slice(0, 700), index: flatIndex(mk(1)).slice(0, 700) }));
    for (const t of pre.filter((q) => q.exit !== null)) expect(full).toContainEqual(t);
  });
  it("hiệu năng: 16 năm dữ liệu ngày phân tích trong thời gian ngắn", () => {
    const long = pathBars(Array.from({ length: 16 }, (_, k) => [250, k % 4 < 2 ? 0.0015 : -0.0012, 0.01, 1] as [number, number, number, number]), 8);
    const t0 = performance.now();
    const r = analyzeStructure({ symbol: "LONG", bars: long, index: flatIndex(long) });
    expect(r.weeks.length).toBeGreaterThan(780);
    expect(performance.now() - t0).toBeLessThan(3000);
  });
});

describe("asOf cắt dữ liệu tương lai", () => {
  it("phân tích với asOf giữa chuỗi = phân tích trên phần đầu chuỗi", async () => {
    const { cycleBars } = await import("../__fixtures__/synth");
    const bars = cycleBars(3);
    const asOf = bars[900].date;
    const a = analyzeStructure({ symbol: "X", bars, asOf });
    const b = analyzeStructure({ symbol: "X", bars: bars.slice(0, 901), asOf });
    expect(a.bars.length).toBe(901);
    expect(a.stages.map((s) => s.sub)).toEqual(b.stages.map((s) => s.sub));
    expect(a.zones.map((z) => z.id)).toEqual(b.zones.map((z) => z.id));
    expect(a.warnings.some((w) => w.includes("sau ngày đánh giá"))).toBe(true);
  });
});
