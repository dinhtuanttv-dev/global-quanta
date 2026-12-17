import { describe, expect, it } from "vitest";
import { catalystByIcbFull, consensus, tickerIcbMap } from "./impactLinks";
import { catalystByIcb } from "./impactBoard";

const tax = { HPG: { l2: "1700", l3: "1750" }, HSG: { l2: "1700", l3: "1750" }, VCB: { l2: "8300", l3: "8350" }, KLB: { l2: "8300", l3: "8350" }, XYZ: { l2: "9999" } };

describe("tickerIcbMap (B1)", () => {
  it("l3 nếu thuộc bảng ngành, không thì l2, không khớp thì bỏ", () => {
    const m = tickerIcbMap(tax, ["1750", "8300"]);
    expect(Object.fromEntries(m)).toEqual({ HPG: "1750", HSG: "1750", VCB: "8300", KLB: "8300" });
    expect(tickerIcbMap(null, ["1750"]).size).toBe(0);
  });
});

describe("catalystByIcbFull (B1, sửa L3 + L4)", () => {
  const snap = {
    sectors: [{ sector: "Ngan hang", netScore: 2.5 }, { sector: "Thep", netScore: 1 }] as never,
    tickerImpacts: { KLB: { direction: "benefit", compositeScore: 40 }, VCB: { direction: "harm", compositeScore: 30 }, HSG: { direction: "benefit", compositeScore: 10 }, HPG: { direction: "benefit", compositeScore: 25 }, AAA: { direction: "benefit", compositeScore: 99 }, BBB: { direction: "none", compositeScore: 0 } } as never,
  };
  it("nối cả mã ngoài 5 thành phần lớn, xếp theo điểm, đếm mã không có phân ngành", () => {
    const { byIcb, unmatched } = catalystByIcbFull(snap, tickerIcbMap(tax, ["1750", "8300"]));
    expect(byIcb.get("8300")!.benefit).toEqual(["KLB"]);
    expect(byIcb.get("8300")!.harm).toEqual(["VCB"]);
    expect(byIcb.get("1750")!.benefit).toEqual(["HPG", "HSG"]);
    expect(unmatched).toEqual(["AAA"]);
  });
  it("netScore ngành giống hệt catalystByIcb của main", () => {
    const full = catalystByIcbFull(snap, tickerIcbMap(tax, ["1750", "8300"])).byIcb;
    const old = catalystByIcb(snap, new Map([["8300", ["VCB"]], ["1750", ["HPG"]]]));
    for (const icb of ["8300", "1750"]) expect(full.get(icb)!.netScore).toBe(old.get(icb)!.netScore);
    // main chỉ thấy mã trong danh sách thành phần lớn: KLB / HSG bị bỏ sót
    expect(old.get("8300")!.benefit).toEqual([]);
    expect(old.get("1750")!.benefit).toEqual(["HPG"]);
  });
});

describe("consensus (B3)", () => {
  const L = (id: string, direction: -1 | 0 | 1 | null, available = true) => ({ id, labelVi: id, available, direction, seal: "MÔ TẢ" });
  it("gộp xúc tác + sự kiện thành một nguồn", () => {
    const c = consensus([L("earnings", 1), L("catalyst", 1), L("events", 1), L("world_short", 1)]);
    expect(c.up).toEqual(["earnings", "world_short", "catalyst + events"]);
    expect(c.mergedNews).toBe(true);
    expect(c.verdict).toBe("agree-up");
  });
  it("mâu thuẫn, lớp thiếu, quá ít lớp", () => {
    expect(consensus([L("earnings", -1), L("world_short", 1), L("commodity", null, false)])).toMatchObject({ up: ["world_short"], down: ["earnings"], missing: 1, verdict: "conflict" });
    expect(consensus([L("earnings", 1), L("world_medium", 0)]).verdict).toBe("thin");
    expect(consensus([L("catalyst", 1), L("events", -1), L("earnings", -1)])).toMatchObject({ down: ["earnings"], flat: 1, verdict: "thin" });
  });
});
