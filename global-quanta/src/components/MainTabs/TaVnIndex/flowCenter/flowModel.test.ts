import { describe, expect, it } from "vitest";
import {
  atr14, foreignNet5, liquidityView, overlapRatio, priceVolumeDir, researchValue, sessionVolumeFrom, sourceRows, structureView, summarize, tapeCoverage, type FBar,
} from "./flowModel";
import type { FlowMinute } from "../../../../lib/quant-core";

const bar = (i: number, c: number, v = 1e5): FBar => ({ date: `2026-01-${String(1 + (i % 28)).padStart(2, "0")}T${i}`, open: c, high: c * 1.01, low: c * 0.99, close: c, volume: v });
const m = (date: string, minute: number, o: Partial<FlowMinute>): FlowMinute => ({ date, minute, buy: 0, sell: 0, unknown: 0, auction: 0, large: 0, ...o });

describe("flowModel", () => {
  it("atr14: null khi < 15 nến hợp lệ; đúng RMA Wilder trên nến biên độ cố định; bỏ nến hỏng", () => {
    expect(atr14(Array.from({ length: 10 }, (_, i) => bar(i, 10)))).toBeNull();
    // high − low = 2 mọi nến, không gap -> TR = 2 -> ATR = 2
    const flat = Array.from({ length: 40 }, (_, i) => ({ date: `d${i}`, open: 10, high: 11, low: 9, close: 10, volume: 1 }));
    expect(atr14(flat)).toBeCloseTo(2, 9);
    expect(atr14([...flat, { date: "x", open: 10, high: Number.NaN, low: 9, close: 10, volume: 1 }])).toBeCloseTo(2, 9);
  });

  it("tapeCoverage: mẫu số là KL phiên từ nến; đấu giá tách khỏi delta; chỉ phiên mới nhất", () => {
    const minutes = [
      m("2026-12-18T09:20", 560, { buy: 100, sell: 50 }), m("2026-12-18T09:21", 561, { buy: 80 }), m("2026-12-18T09:22", 562, { sell: 70 }),
      m("2026-12-18T10:00", 600, { unknown: 10_000 }), m("2026-12-18T14:45", 885, { auction: 5_000 }),
      m("2026-12-17T10:00", 600, { buy: 1e6 }),
    ];
    const c = tapeCoverage(minutes, { sessionVolume: 20_000 });
    expect(c.session).toBe("2026-12-18");
    expect(c.observedPct).toBeCloseTo(15_300 / 20_000, 9);
    expect(c.signedPct).toBeCloseTo(300 / 10_300, 9);
    expect(c.auctionPct).toBeCloseTo(5_000 / 15_300, 9);
    expect(c.delta).toBe(60);
    expect(c.basis).toBe("LOW");
    // thiếu KL phiên -> không bao giờ TICK dù 100% có chiều
    const noSv = tapeCoverage([m("2026-12-18T09:20", 560, { buy: 900, sell: 100 })]);
    expect(noSv.observedPct).toBeNull();
    expect(noSv.basis).toBe("LOW");
    expect(tapeCoverage([]).basis).toBe("NONE");
    expect(tapeCoverage([]).delta).toBeNull();
  });

  it("tapeCoverage: biên 50% (đạt đúng 50%, trượt ở 49,9%) cho cả độ phủ KL và tỷ lệ có chiều", () => {
    const half = [m("2026-12-18T09:20", 560, { buy: 50, unknown: 50 })];
    expect(tapeCoverage(half, { sessionVolume: 200 }).basis).toBe("TICK");
    expect(tapeCoverage(half, { sessionVolume: 200.4 }).basis).toBe("LOW");
    expect(tapeCoverage([m("2026-12-18T09:20", 560, { buy: 499, unknown: 501 })], { sessionVolume: 1000 }).basis).toBe("LOW");
    expect(tapeCoverage([m("2026-12-18T09:20", 560, { buy: 500, unknown: 500 })], { sessionVolume: 1000 }).basis).toBe("TICK");
  });

  it("tapeCoverage: phút hỏng (NaN / âm) bị bỏ, không ép thành 0; chọn phiên chỉ định", () => {
    const c = tapeCoverage([
      m("2026-12-18T09:20", 560, { buy: 100 }), m("2026-12-18T09:21", 561, { buy: Number.NaN, sell: 1e9 }), m("2026-12-18T09:22", 562, { sell: -5, buy: 1e9 }),
      m("2026-12-17T09:20", 560, { sell: 40 }),
    ], { sessionVolume: 100 });
    expect(c.buy).toBe(100);
    expect(c.sell).toBe(0);
    expect(c.delta).toBe(100);
    const d = tapeCoverage([m("2026-12-18T09:20", 560, { buy: 1 }), m("2026-12-17T09:20", 560, { sell: 40 })], { session: "2026-12-17", sessionVolume: 40 });
    expect(d.session).toBe("2026-12-17");
    expect(d.delta).toBe(-40);
    expect(d.basis).toBe("TICK");
  });

  it("sessionVolumeFrom: cộng KL nến đúng ngày; không có ngày -> null", () => {
    const bars = [{ ...bar(0, 10, 300), date: "2026-12-18" }, { ...bar(1, 10, 200), date: "2026-12-18T10:00" }, { ...bar(2, 10, 999), date: "2026-12-17" }];
    expect(sessionVolumeFrom(bars, "2026-12-18")).toBe(500);
    expect(sessionVolumeFrom(bars, "2026-12-19")).toBeNull();
    expect(sessionVolumeFrom(bars, null)).toBeNull();
  });

  it("structureView: OB/FVG trên-dưới gần nhất, vùng chứa giá, bỏ vùng hết hiệu lực, khoảng cách ATR có dấu", () => {
    expect(overlapRatio(10, 12, 11, 20)).toBeCloseTo(0.5);
    expect(overlapRatio(10, 10, 0, 1)).toBeNull();
    const bars = Array.from({ length: 80 }, (_, i) => bar(i, 100 + Math.sin(i / 5) * 5));
    const close = bars[bars.length - 1].close;
    const s = structureView(bars, [
      { top: close + 8, bottom: close + 6, dir: "bearish", status: "ACTIVE" },
      { top: close + 4, bottom: close + 3, dir: "bearish", status: "ACTIVE" },
      { top: close + 2, bottom: close + 1, dir: "bearish", status: "MITIGATED" },
      { top: close + 0.5, bottom: close - 0.5, dir: "bullish", status: "ACTIVE" },
      { top: close - 3, bottom: close - 5, dir: "bullish" },
    ], { fvgs: [{ top: close + 2, bottom: close + 1.5, dir: "bullish", status: "OPEN" }, { top: close - 1, bottom: close - 1.5, dir: "bearish", status: "FILLED" }] })!;
    expect(s.obAbove!.bottom).toBeCloseTo(close + 3);
    expect(s.obBelow!.top).toBeCloseTo(close - 3);
    expect(s.obAt!.inside).toBe(true);
    expect(s.obAt!.bottom).toBeCloseTo(close - 0.5);
    expect(s.obAbove!.distAtr!).toBeCloseTo(-3 / s.atr!, 1);
    expect(s.obBelow!.distAtr!).toBeGreaterThan(0);
    expect(s.fvgAbove!.bottom).toBeCloseTo(close + 1.5);
    expect(s.fvgBelow).toBeNull();
    expect(s.poc).not.toBeNull();
    expect(Array.isArray(s.hvn) && Array.isArray(s.lvn)).toBe(true);
    expect(s.avwap).not.toBeNull();
    expect(structureView(bars.slice(0, 10), [])).toBeNull();
  });

  it("researchValue: CHỈ Stealth = 0 là mơ hồ -> null; 0 của trường khác giữ nguyên", () => {
    const f = [{ name: "stealth20", value: 0 }, { name: "stealth5", value: 1.46 }, { name: "zLarge", value: 0 }, { name: "x", value: null }];
    expect(researchValue(f, "stealth20")).toBeNull();
    expect(researchValue(f, "stealth5")).toBe(1.46);
    expect(researchValue(f, "zLarge")).toBe(0);
    expect(researchValue(f, "x")).toBeNull();
    expect(researchValue(undefined, "stealth5")).toBeNull();
  });

  it("priceVolumeDir: đa số tuyệt đối, biên 1,1 / 0,9; OBV phẳng khi KL TB = 0 là thiếu", () => {
    expect(priceVolumeDir({ obv: "up", cmf20: 0.2, upDown20: 1.5, rvol: 1 })).toBe(1);
    expect(priceVolumeDir({ obv: "up", cmf20: -0.2, upDown20: 1.5, rvol: 1 })).toBe(1);
    expect(priceVolumeDir({ obv: "up", cmf20: -0.2, upDown20: 1, rvol: 1 })).toBe(0);
    expect(priceVolumeDir({ obv: null, cmf20: null, upDown20: 1.1, rvol: null })).toBe(1);
    expect(priceVolumeDir({ obv: null, cmf20: null, upDown20: 1.09, rvol: null })).toBe(0);
    expect(priceVolumeDir({ obv: null, cmf20: null, upDown20: 0.9, rvol: null })).toBe(-1);
    expect(priceVolumeDir({ obv: "flat", cmf20: null, upDown20: null, rvol: null, avgVolume20: 0 })).toBeNull();
    expect(priceVolumeDir({ obv: "flat", cmf20: null, upDown20: null, rvol: null, avgVolume20: 5 })).toBe(0);
    const rows = sourceRows({ priceVolume: { obv: "up", cmf20: 0.2, upDown20: 1.5, rvol: 2 } });
    expect(rows.find((r) => r.id === "priceVolume")!.members).toEqual(["OBV", "CMF20", "KL tăng/giảm 20"]);
    expect(rows.some((r) => (r.id as string) === "structure")).toBe(false);
  });

  it("dòng lớn: chỉ Stealth 20 với ngưỡng ±1,5; không lấy Stealth 5 thay; ghi rõ hai cửa sổ trái dấu", () => {
    const row = (s20: number | null, s5: number | null) => sourceRows({ large: { stealth20: s20, stealth5: s5, netIntent: null } }).find((r) => r.id === "large")!;
    expect(row(1.2, null).dir).toBe(0);
    expect(row(1.5, null).dir).toBe(1);
    expect(row(-1.5, null).dir).toBe(-1);
    expect(row(null, 2.5).dir).toBeNull();
    expect(row(null, 2.5).state).toBe("missing");
    expect(row(1.6, -1.7).detail).toContain("hai cửa sổ trái dấu");
    expect(row(1.6, 1.7).detail).not.toContain("trái dấu");
    const loading = sourceRows({ largeState: "loading" }).find((r) => r.id === "large")!;
    expect(loading.state).toBe("loading");
    expect(loading.dir).toBeNull();
  });

  it("T-058: dòng Lệnh lớn hôm nay chỉ có khi truyền largeNow; ±1 là ngưỡng; tick vượt KL nến giữ tỷ số thật", () => {
    expect(sourceRows({}).some((r) => r.id === "largeNow")).toBe(false);
    const ln = (L: number | null) => sourceRows({ largeNow: L }).find((r) => r.id === "largeNow")!;
    expect(ln(-4).dir).toBe(-1);
    expect(ln(-4).detail).toContain("mức cực đoan");
    expect(ln(1).dir).toBe(1);
    expect(ln(0.99).dir).toBe(0);
    expect(ln(null).state).toBe("missing");
    const over = tapeCoverage([m("2026-12-18T09:20", 560, { buy: 1200 })], { sessionVolume: 1000 });
    expect(over.observedPct).toBe(1);
    expect(over.observedRaw).toBeCloseTo(1.2, 12);
  });

  it("dòng lệnh: chưa bấm tải = 'chưa yêu cầu'; LOW = không chiều; TICK = chiều theo delta", () => {
    expect(sourceRows({}).find((r) => r.id === "tape")!.state).toBe("idle");
    const low = tapeCoverage([m("2026-12-18T09:20", 560, { buy: 10, unknown: 100 })], { sessionVolume: 110 });
    expect(sourceRows({ tape: low, tapeState: "ok" }).find((r) => r.id === "tape")!.dir).toBeNull();
    const tick = tapeCoverage([m("2026-12-18T09:20", 560, { sell: 90, buy: 10 })], { sessionVolume: 100 });
    expect(sourceRows({ tape: tick, tapeState: "ok" }).find((r) => r.id === "tape")!.dir).toBe(-1);
    expect(sourceRows({ tape: tick, tapeState: "error" }).find((r) => r.id === "tape")!.dir).toBeNull();
  });

  it("summarize: trái chiều khi có nhóm ngược dấu; liệt kê trung tính và chưa kết luận kèm trạng thái", () => {
    const rows = sourceRows({ foreign: { net5Val: -5e9, streakDir: "sell", streak: 3 }, large: { stealth20: 1.2, stealth5: null, netIntent: null }, priceVolume: { obv: "up", cmf20: 0.2, upDown20: 1.5, rvol: 2 } });
    const s = summarize(rows, 2.1);
    expect(s.conflict).toBe(true);
    expect(s.text).toContain("KL bất thường (RVOL 2,1)");
    expect(s.text).toContain("trung tính / lẫn lộn: Dòng lớn (research)");
    expect(s.text).toContain("chưa kết luận: Dòng lệnh quan sát (tick) (chưa yêu cầu)");
    expect(summarize([], null).text).toBe("Chưa có nguồn dòng tiền nào.");
    expect(summarize(sourceRows({ large: { stealth20: null, stealth5: null, netIntent: null } }), null).conflict).toBe(false);
  });

  it("foreignNet5: chuỗi 20 phiên rỗng / < 5 / toàn 0 -> null (thiếu, không phải cân bằng)", () => {
    const s = (n: number, v: number) => Array.from({ length: n }, () => ({ netVal: v }));
    expect(foreignNet5({ net5Val: 0, netSeries20: [] })).toBeNull();
    expect(foreignNet5({ net5Val: 3e9, netSeries20: s(4, 1e9) })).toBeNull();
    expect(foreignNet5({ net5Val: 0, netSeries20: s(20, 0) })).toBeNull();
    expect(foreignNet5({ net5Val: -5e9, netSeries20: s(20, -1e9) })).toBe(-5e9);
    expect(foreignNet5(null)).toBeNull();
    expect(sourceRows({ foreign: { net5Val: null, streakDir: null, streak: 0 } }).find((r) => r.id === "foreign")!.state).toBe("missing");
  });

  it("liquidityView: 20 phiên cuối, giữ phiên GTGD = 0, P10 đúng, Amihud trên 20 cặp; < 10 phiên -> null", () => {
    const b = Array.from({ length: 30 }, (_, i) => ({ close: 10 + (i % 2), value: (i + 1) * 1e9 }));
    const l = liquidityView(b);
    expect(l.sessions).toBe(20);
    expect(l.pairs).toBe(20);
    expect(l.avgValue20).toBeCloseTo(20.5e9, -3);
    expect(l.p10Value20).toBe(12e9);
    let exp = 0;
    for (let i = 10; i < 30; i++) exp += Math.abs(b[i].close / b[i - 1].close - 1) / (i + 1);
    expect(l.amihud!).toBeCloseTo(exp / 20, 12);
    // phiên cuối GTGD = 0: vẫn tính vào TB20 / P10 (thanh khoản thật bằng 0), bỏ khỏi Amihud
    const z = b.map((x, i) => (i === 29 ? { ...x, value: 0 } : x));
    const lz = liquidityView(z);
    expect(lz.sessions).toBe(20);
    expect(lz.p10Value20).toBe(11e9);
    expect(lz.avgValue20).toBeCloseTo((((11 + 29) * 19) / 2) * 1e9 / 20, -3);
    expect(lz.pairs).toBe(19);
    expect(liquidityView(b.slice(0, 5)).avgValue20).toBeNull();
  });
});
