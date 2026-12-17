import { describe, expect, it } from "vitest";
import { dialectic, marketRead, sortRows, signedPct } from "./read";
import { groupRow } from "./fixture";

describe("dialectic — Nhóm cổ phiếu", () => {
  it("mạnh, độ rộng tốt, không phụ thuộc trụ -> Mạnh, lan toả; có cả lập luận ủng hộ", () => {
    const d = dialectic(groupRow({ id: "A" }));
    expect(d.verdict).toBe("Mạnh, lan toả");
    expect(d.pros.some((x) => x.includes("Mạnh hơn VN-Index"))).toBe(true);
    expect(d.pros.some((x) => x.includes("Khối ngoại mua ròng bền"))).toBe(true);
  });
  it("RS dương nhưng do top 3 kéo -> Mạnh nhưng hẹp, phản biện nêu tên 3 mã", () => {
    const g = groupRow({ id: "B", concentration: { nEff: 3, top3Share: 0.7, top3: ["VIC", "VHM", "VRE"], rs20Ex3: -0.02, leadershipGap: 0.04 } });
    const d = dialectic(g);
    expect(d.verdict).toBe("Mạnh nhưng hẹp");
    expect(d.cons.find((x) => x.includes("vài mã kéo"))).toContain("VIC, VHM, VRE");
    expect(d.cons.some((x) => x.includes("Dòng tiền tập trung"))).toBe(true);
  });
  it("RS âm, độ rộng hẹp -> Yếu; ít mã -> Ít mã", () => {
    const weak = groupRow({ id: "C", rs: { 5: -0.01, 20: -0.04, 65: -0.05, 130: -0.1 }, breadth: { ma50: 0.2, ma200: 0.3, nh52: 0, nl52: 6, window52: 250, shortWindow: false, ceiling: 0, floor: 2 }, rrg: null });
    expect(dialectic(weak).verdict).toBe("Yếu");
    expect(dialectic(weak).cons.some((x) => x.includes("lập đáy"))).toBe(true);
    expect(dialectic(groupRow({ id: "D", thin: true, n: 3 })).verdict).toBe("Ít mã");
  });
  it("hồi phục sớm: RS20 âm nhưng RS5 dương và RRG Cải thiện", () => {
    const g = groupRow({ id: "E", rs: { 5: 0.02, 20: -0.01, 65: -0.03, 130: -0.05 }, rrg: { quadrant: "IMPROVING", ratio: 99, momentum: 101, heading: 60, velocity: 0.3, tail: [] } });
    expect(dialectic(g).verdict).toBe("Hồi phục sớm");
  });
});

describe("marketRead + sortRows", () => {
  const rows = [
    groupRow({ id: "CAP_LON", label: "Lớn", rs: { 5: 0, 20: 0.01, 65: 0, 130: 0 }, foreign: { netBn: 1, net20Bn: 300, netToValue20: 0.01, persistence10: 8, breadth: 0.6 } }),
    groupRow({ id: "CAP_NHO", label: "Nhỏ", rs: { 5: 0, 20: 0.05, 65: 0, 130: 0 }, foreign: { netBn: -1, net20Bn: -80, netToValue20: -0.01, persistence10: 2, breadth: 0.3 } }),
    groupRow({ id: "PENNY", label: "Penny", rs: { 5: 0, 20: -0.03, 65: 0, 130: 0 } }),
    groupRow({ id: "X", label: "X", thin: true, rs: { 5: 0, 20: 0.5, 65: 0, 130: 0 } }),
    groupRow({ id: "EX_GOC_HNX", label: "Gốc HNX", n: 0, rs: { 5: null, 20: null, 65: null, 130: null } }),
  ];
  it("bỏ nhóm ít mã khỏi mạnh/yếu nhất; câu xoay vòng quy mô và khối ngoại đúng chiều", () => {
    const r = marketRead(rows);
    expect(r.strongest[0].id).toBe("CAP_NHO");
    expect(r.strongest.map((g) => g.id)).not.toContain("X");
    expect(r.weakest[0].id).toBe("PENNY");
    expect(r.size).toContain("Vốn hoá nhỏ đang mạnh hơn vốn hoá lớn 4,0 %");
    expect(r.foreign).toContain("mua ròng nhiều nhất ở Lớn (300 tỷ)");
    expect(r.foreign).toContain("bán ròng nhiều nhất ở Nhỏ (-80 tỷ)");
    expect(r.transfer).toBeNull();
  });
  it("sắp xếp giảm dần, ô trống xuống cuối", () => {
    expect(sortRows(rows, "rs20").map((g) => g.id)).toEqual(["X", "CAP_NHO", "CAP_LON", "PENNY", "EX_GOC_HNX"]);
    expect(sortRows(rows, "rs20", false).map((g) => g.id)).toEqual(["PENNY", "CAP_LON", "CAP_NHO", "X", "EX_GOC_HNX"]);
    expect(signedPct(0.0123)).toBe("+1,2 %");
  });
});
