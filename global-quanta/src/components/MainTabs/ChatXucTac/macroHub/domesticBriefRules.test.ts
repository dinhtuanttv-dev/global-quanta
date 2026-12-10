import { describe, expect, it } from "vitest";
import { buildDomesticBrief } from "./domesticBriefRules";
import type { TopbarSnapshot } from "../../../../hooks/useTopbar";
import type { PulseTile } from "./macroHubData";

const meta = { source: "x", status: "live", asOf: null, receivedAt: null, ageMs: null, staleAfterMs: null, reason: null } as const;
const tb = {
  index: { meta, data: { code: "VNINDEX", value: 1672.04, reference: 1672, change: 0.04, changePct: 0.0024, volumeShares: 1, valueVnd: 7_005e9, unit: "điểm", series: [], partialSession: false } },
  breadth: { meta, data: { universe: "HOSE", advances: 132, declines: 155, unchanged: 60, ceilings: 1, floors: 0, total: 347, advanceShare: 132 / 347, declineShare: 155 / 347, netBreadth: -23, adRatio: 0.85 } },
  liquidity: { meta, data: { measure: "value", unit: "VND", cutoff: "10:30", date: "2026-12-10", current: 3e12, history: [], n: 20, mean: 3.75e12, std: 1, deviationPct: -20, z: -1, reason: null } },
  sessions: { meta, data: { VN: { exchange: "HOSE", timezone: "x", phase: "closed", label: "", nextTransitionAt: null, calendar: "", note: null } } },
} as unknown as TopbarSnapshot;
const tile = (id: string, value: number, delta: number | null, stale = false): PulseTile => ({ id, label: id, sub: "", period: "2026-11", value, unit: "", digits: 2, delta, deltaUnit: id === "CPI" ? "pp" : "%", stale, points: [] });

describe("bản tin thị trường trong nước (quy tắc)", () => {
  it("đủ 5 câu từ số liệu thật, đúng chiều và ngưỡng", () => {
    const l = buildDomesticBrief(tb, [tile("CPI", 3.21, -0.1), tile("EX", 26150, 0.4)]);
    expect(l.map((x) => x.id)).toEqual(["index", "breadth", "liquidity", "cpi", "fx"]);
    expect(l[0].text).toBe("VN-Index 1.672,04 +0,04 điểm (+0,00%), giá trị khớp 7.005 tỷ đồng (đã đóng cửa).");
    expect(l[0].tone).toBe("up");
    expect(l[1].text).toContain("cân bằng"); // chênh −6,6 điểm % < ngưỡng 10
    expect(l[2].text).toContain("thấp hơn rõ trung bình 20 phiên");
    expect(l[3].text).toBe("Lạm phát CPI tháng 11/2026: 3,21% so cùng kỳ, giảm 0,10 điểm % so với tháng trước.");
    expect(l[4].text).toBe("Tỷ giá USD/VND cuối tháng 11/2026: 26.150 (+0,4% so với tháng trước).");
  });
  it("thiếu số liệu thì bỏ câu, số tháng cũ không dùng", () => {
    expect(buildDomesticBrief(null, [])).toEqual([]);
    expect(buildDomesticBrief(undefined, [tile("CPI", 3, null, true)])).toEqual([]);
  });
  it("độ rộng nghiêng khi chênh ≥ 10 điểm %", () => {
    const t2 = { ...tb, breadth: { meta, data: { ...tb.breadth.data!, advanceShare: 0.6, declineShare: 0.3 } } } as TopbarSnapshot;
    expect(buildDomesticBrief(t2, []).find((x) => x.id === "breadth")!.text).toContain("nghiêng về bên tăng");
  });
});
