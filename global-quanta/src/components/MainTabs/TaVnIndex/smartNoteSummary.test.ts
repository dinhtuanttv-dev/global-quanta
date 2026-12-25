// @vitest-environment node
// Smart Note v2 N0 — tóm tắt dựng từ số liệu đã tính (luôn hiện, không cần AI) + dữ kiện gửi AI trên Gateway.
import { describe, expect, it } from "vitest";
import { dataSummary, promptFacts } from "./SmartNotePanel";

const base = {
  ticker: "NAB",
  wyckoff: { status: "historical", statusReason: "cấu trúc cũ", phase: "markup", wyckoffPhase: null, confidenceScore: 40 } as never,
  smc: { obs: [{ type: "bullish", bottom: 12500, top: 12700 }], fvgs: [], bos: [], choch: [], totals: { obs: 3, fvgs: 1, bos: 2, choch: 1, liquidity: 0, sweeps: 0 } } as never,
  vsa: [{ type: "No Demand", date: "2026-11-16" }] as never,
  rsi: { latest: 35.46, flat: false } as never,
  macd: { latest: { histogram: -7.73 } } as never,
  adx: { latest: 23.7, trendStrength: "trung_binh" } as never, // mã thật của calculateADX
};

describe("Smart Note N0 — tóm tắt từ số liệu", () => {
  it("3 câu: Wyckoff (không mô tả cấu trúc cũ như pha hiện tại) · động lượng · OB / VSA", () => {
    const s = dataSummary(base);
    expect(s).toHaveLength(3);
    expect(s[0]).toMatch(/chưa xác định pha hiện tại/);
    expect(s[1]).toBe("Động lượng: RSI 14 = 35,5 (dưới 50); histogram MACD âm (-7,73); ADX 23,7 (xu hướng đang hình thành).");
    expect(s[2]).toBe("Order Block gần nhất (bullish) vùng 12.500–12.700; tín hiệu VSA gần nhất: No Demand ngày 2026-11-16.");
  });

  it("thiếu dữ liệu -> nói rõ, không bịa số", () => {
    const s = dataSummary({ ...base, rsi: { latest: null } as never, macd: { latest: { histogram: null } } as never, adx: { latest: null } as never, smc: { obs: [], fvgs: [], bos: [], choch: [], totals: { obs: 0, fvgs: 0, bos: 0, choch: 0, liquidity: 0, sweeps: 0 } } as never, vsa: [] });
    expect(s[1]).toBe("Động lượng: RSI 14 chưa đủ dữ liệu; MACD chưa đủ dữ liệu; ADX chưa đủ dữ liệu.");
    expect(s[2]).toMatch(/Chưa có Order Block; chưa có tín hiệu VSA/);
  });

  it("dữ kiện gửi AI = đúng các dòng số liệu của lời nhắc (6 dòng, không kèm chỉ dẫn)", () => {
    const f = promptFacts(base);
    expect(f).toHaveLength(6);
    expect(f[0]).toMatch(/^Wyckoff \(INFERRED\)/);
    expect(f.some((x) => /Viết đúng 3 câu/.test(x))).toBe(false);
  });
});

describe("T-236 (L11): nhãn ADX tiếng Việt, cùng ngưỡng với Bản tin", () => {
  const adx15 = { ...base, adx: { latest: 15.3, trendStrength: "trung_binh" } as never };
  it("tóm tắt không in mã thô; 15,3 là 'xu hướng yếu' như Bản tin", () => {
    const s = dataSummary(adx15);
    expect(s[1]).toContain("ADX 15,3 (xu hướng yếu)");
    expect(s.join(" ")).not.toMatch(/trung_binh|_/);
  });
  it("dữ kiện gửi AI cũng dùng nhãn tiếng Việt", () => {
    const line = promptFacts(adx15).find((x) => x.startsWith("- ADX") || x.includes("ADX(14)"))!;
    expect(line).toContain("15.3 (xu hướng yếu)");
    expect(line).not.toContain("trung_binh");
  });
});
