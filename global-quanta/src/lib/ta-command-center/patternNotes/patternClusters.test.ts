// @vitest-environment node
// T-233 R2 — gom mô hình chồng nhau (cờ FEATURE_SN_V3).
import { describe, expect, it } from "vitest";
import { clusterBy, sameCluster, timeOverlap, type ClusterKey } from "./patternClusters";

const k = (o: Partial<ClusterKey> & { id?: string }): ClusterKey & { id: string } =>
  ({ id: "x", kind: "SYM_TRIANGLE", timeframe: "D", dir: "bull", from: "2026-10-01", to: "2026-12-01", ...o });

describe("timeOverlap", () => {
  it("giao / hợp theo ngày; không chạm nhau → 0; trùng hoàn toàn → 1", () => {
    expect(timeOverlap({ from: "2026-01-01", to: "2026-01-10" }, { from: "2026-01-01", to: "2026-01-10" })).toBe(1);
    expect(timeOverlap({ from: "2026-01-01", to: "2026-01-10" }, { from: "2026-01-11", to: "2026-01-20" })).toBe(0);
    // [1..10] và [6..15]: giao 5 ngày, hợp 15 ngày
    expect(timeOverlap({ from: "2026-01-01", to: "2026-01-10" }, { from: "2026-01-06", to: "2026-01-15" })).toBeCloseTo(5 / 15, 9);
    expect(timeOverlap({ from: "bad", to: "2026-01-10" }, { from: "2026-01-01", to: "2026-01-10" })).toBe(0);
  });
});

describe("sameCluster", () => {
  it("tam giác đối xứng khác hướng trên cùng đoạn nến → một cụm (loại hai chiều)", () => {
    expect(sameCluster(k({ dir: "bull" }), k({ dir: "bear", from: "2026-10-10" }))).toBe(true);
  });
  it("nêm tăng khác hướng → khác cụm (không phải loại hai chiều)", () => {
    expect(sameCluster(k({ kind: "RISING_WEDGE", dir: "bull" }), k({ kind: "RISING_WEDGE", dir: "bear" }))).toBe(false);
  });
  it("khác loại / khác khung / trùng < 50% → khác cụm", () => {
    expect(sameCluster(k({}), k({ kind: "ASC_TRIANGLE" }))).toBe(false);
    expect(sameCluster(k({}), k({ timeframe: "W" }))).toBe(false);
    expect(sameCluster(k({ from: "2026-10-01", to: "2026-10-31" }), k({ from: "2026-10-20", to: "2026-12-31" }))).toBe(false);
  });
});

describe("clusterBy", () => {
  it("ba tam giác chồng nhau → một thẻ đại diện (phần tử đầu) + hai biến thể; mô hình khác giữ riêng; giữ thứ tự", () => {
    const items = [
      k({ id: "A", dir: "bull" }),
      k({ id: "W", kind: "RISING_WEDGE", from: "2026-06-01", to: "2026-07-01" }),
      k({ id: "B", dir: "bear", from: "2026-10-05", to: "2026-12-01" }),
      k({ id: "C", dir: "bear", from: "2026-10-01", to: "2026-11-25" }),
    ];
    const c = clusterBy(items, (x) => x);
    expect(c.map((x) => [x.rep.id, x.variants.map((v) => v.id)])).toEqual([["A", ["B", "C"]], ["W", []]]);
  });
  it("bắc cầu: A~B, B~C nhưng A không trực tiếp ~C → vẫn một cụm, đại diện là A", () => {
    const items = [
      k({ id: "A", from: "2026-01-01", to: "2026-01-20" }),
      k({ id: "B", from: "2026-01-06", to: "2026-01-25" }),
      k({ id: "C", from: "2026-01-12", to: "2026-01-31" }),
    ];
    expect(sameCluster(items[0], items[2])).toBe(false);
    const c = clusterBy(items, (x) => x);
    expect(c).toHaveLength(1);
    expect(c[0].rep.id).toBe("A");
    expect(c[0].variants.map((v) => v.id)).toEqual(["B", "C"]);
  });
  it("rỗng → rỗng", () => { expect(clusterBy([], (x: ClusterKey) => x)).toEqual([]); });
});
