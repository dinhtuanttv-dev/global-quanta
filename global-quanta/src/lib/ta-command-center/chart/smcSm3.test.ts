import { describe, expect, it } from "vitest";
import { smcSm3Items, buildScene } from "./buildScene";
import { EMPTY_SMC, toSmcState, type SmcState } from "../AnalysisController";
import { DEFAULT_LAYER_STATE, type LayerState } from "../LayerManager";
import { analyze, type Bar } from "../../quant-core";
import { summarizeObpR1 } from "../../../hooks/useObpR1";

const L = (o: Partial<LayerState>): LayerState => ({ ...DEFAULT_LAYER_STATE, ...o });
const smc: SmcState = {
  ...EMPTY_SMC,
  msb: [
    { date: "2026-11-10", pivotDate: "2026-11-02", type: "bullish", level: 100, kind: "BOS", displaced: true },
    { date: "2026-11-20", pivotDate: "2026-11-14", type: "bearish", level: 95, kind: "CHoCH", displaced: false },
  ],
  obMap: [
    { date: "2026-11-05", confirmedDate: "2026-11-10", type: "bullish", top: 98, bottom: 96, mitigated: false, mitigatedAt: null, status: "ACTIVE", kind: "BOS", endDate: null, broken: false },
    { date: "2026-11-12", confirmedDate: "2026-11-20", type: "bearish", top: 104, bottom: 102, mitigated: true, mitigatedAt: "2026-11-25", status: "BREAKER", kind: "CHoCH", endDate: "2026-11-25", broken: true },
  ],
};

describe("SM3 — cảnh vẽ MSB / Order Block", () => {
  it("mặc định (mọi lớp tắt) không vẽ gì", () => {
    expect(smcSm3Items(smc, L({}))).toEqual([]);
    expect(smcSm3Items(smc, null)).toEqual([]);
  });

  it("MSB: đoạn từ đỉnh/đáy bị phá tới nến phá, nhãn MSB / CHoCH, nét đậm khi có displacement", () => {
    const items = smcSm3Items(smc, L({ smcMsb: true }));
    expect(items).toHaveLength(2);
    const [a, b] = items as Extract<(typeof items)[number], { kind: "hline" }>[];
    expect([a.kind, a.t1, a.t2, a.price, a.width, a.dash, a.label?.text]).toEqual(["hline", "2026-11-02", "2026-11-10", 100, 2, undefined, "MSB"]);
    expect([b.width, b.dash, b.label?.text]).toEqual([1, [4, 3], "CHoCH"]);
  });

  it("OB: vùng + vòng tròn nến gốc, nhãn KHÔNG có %; OB đã thủng ẩn trừ khi bật lịch sử", () => {
    const on = smcSm3Items(smc, L({ smcOb: true }));
    const zones = on.filter((i) => i.kind === "zone") as Extract<(typeof on)[number], { kind: "zone" }>[];
    // Đoạn trước xác nhận (nến gốc → nến xác nhận) vẽ riêng, rồi vùng mở tới mép phải.
    const active = zones.find((z) => z.top === 98 && z.t2 === null)!;
    expect(active.t1).toBe("2026-11-10");
    expect(active.label?.text).toBe("OB tăng");
    expect(zones.some((z) => z.top === 104)).toBe(false);
    expect(on.some((i) => i.kind === "ring" && i.t === "2026-11-05")).toBe(true);
    for (const z of zones) expect(z.label?.text ?? "").not.toMatch(/%/);
    const hist = smcSm3Items(smc, L({ smcOb: true, smcObHist: true }));
    const broken = hist.find((i) => i.kind === "zone" && i.top === 104) as Extract<(typeof hist)[number], { kind: "zone" }>;
    expect([broken.t1, broken.t2, broken.label?.text]).toEqual(["2026-11-12", "2026-11-25", "OB giảm · đã thủng"]);
  });

  it("bật Order Block thì lớp SMC cũ không vẽ OB trùng; tắt thì lớp SMC cũ giữ nguyên", () => {
    const bars = ["2026-11-02", "2026-11-05", "2026-11-10", "2026-11-25"].map((date) => ({ date, open: 100, high: 101, low: 99, close: 100, volume: 1 }));
    const withObs = { ...smc, obs: [smc.obMap[0]] };
    const base = { bars, smc: withObs, wyckoff: null, primitives: [], draft: null, elliottDraft: [], fibExtension: false, highlight: null };
    const old = buildScene({ ...base, layers: L({ smc: true }) }).items.filter((i) => i.kind === "zone" && i.label?.text === "OB ▲");
    expect(old).toHaveLength(1);
    const both = buildScene({ ...base, layers: L({ smc: true, smcOb: true }) }).items.filter((i) => i.kind === "zone" && i.top === 98 && i.t2 === null);
    expect(both).toHaveLength(1);
  });
});

describe("SM3 — toSmcState: MSB / OB mọi trạng thái từ quant-core", () => {
  it("MSB có ngày đỉnh/đáy bị phá trước nến phá; obMap khớp trạng thái; đếm khớp tổng", () => {
    let x = 1;
    const rnd = () => ((x = (x * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
    let c = 50_000;
    const bars: Bar[] = Array.from({ length: 500 }, (_, i) => {
      const o = c * (1 + (rnd() - 0.5) * 0.01);
      c = Math.max(5_000, o * (1 + Math.sin(i / 40) * 0.004 + (rnd() - 0.5) * 0.045));
      return { date: new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10), open: o, high: Math.max(o, c) * 1.006, low: Math.min(o, c) * 0.994, close: c, volume: 1e6 };
    });
    const a = analyze(bars);
    const s = toSmcState(a, (i) => bars[i]?.date ?? null);
    expect(s.msb.length).toBeGreaterThan(0);
    for (const m of s.msb) expect(m.pivotDate < m.date).toBe(true);
    for (const o of s.obMap) {
      expect(o.endDate == null).toBe(o.status === "ACTIVE" || o.status === "MITIGATED");
      expect(o.broken).toBe(o.status === "BREAKER");
    }
    const n = s.obCounts.active + s.obCounts.mitigated + s.obCounts.breaker + s.obCounts.expired;
    expect(n).toBe(a.orderBlocks.length);
  });
});

describe("thẻ Thống kê OB — tóm tắt kết quả OBP-r1 từ Gateway", () => {
  it("PENDING / DONE", () => {
    expect(summarizeObpR1({ rule: "OBP-r1", status: "PENDING" })?.status).toBe("PENDING");
    const s = summarizeObpR1({ runAt: "2026-12-05T05:59:23.693Z", data: { tickers: 273 }, verdict: { pass: false, n: 1902, holdRate: 0.5131, skill: -0.0078, calib: { b: 0.1739 } } })!;
    expect(s).toMatchObject({ status: "DONE", pass: false, n: 1902, holdRate: 0.5131, tickers: 273, calibB: 0.1739 });
    expect(summarizeObpR1(null)).toBeNull();
  });
});
