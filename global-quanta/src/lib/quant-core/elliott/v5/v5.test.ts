// Elliott Pro v5 · EV1 — test engine thuần (luật, chiếu sóng, thư viện, vòng đời, kịch bản, hai chuẩn).
import { describe, expect, it } from "vitest";
import { scenarioFromNode } from "../v3/scenarios";
import {
  activeCount, BANDS_V1_HASH, buildElliottMap, checkRules, countStatus, empiricalBands, hardInvalidation, LIBRARY_MAX, nextWaveSpec,
  projectBand, projectStep, reverseProject, scenariosForCount, scoreTwoBaselines, syncLibrary, toWaveNode, waveSpec,
  type StructNode, type WaveCount,
} from "./index";

const leg = (a: [string, number], b: [string, number], label: string, complete = true): StructNode => ({
  level: 0, degree: "minor", kind: "leg", pattern: null, label, token: null, dir: b[1] >= a[1] ? 1 : -1,
  start: { time: a[0], price: a[1] }, end: { time: b[0], price: b[1] }, complete, children: [],
});
/** Cấu trúc từ dãy điểm: điểm 0 + điểm cuối từng sóng con. */
function struct(kind: "motive" | "corrective", pattern: StructNode["pattern"], pts: [string, number][], labels: string[], complete = false, lastComplete = true): StructNode {
  const children = pts.slice(1).map((p, k) => leg(pts[k], p, labels[k], k < pts.length - 2 ? true : lastComplete));
  return { level: 1, degree: "intermediate", kind, pattern, label: "", token: null, dir: pts[pts.length - 1][1] >= pts[0][1] ? 1 : -1,
    start: { time: pts[0][0], price: pts[0][1] }, end: { time: pts[pts.length - 1][0], price: pts[pts.length - 1][1] }, complete, children };
}
const count = (s: StructNode, over: Partial<WaveCount> = {}): WaveCount => {
  const c: WaveCount = { id: over.id ?? "X|eng|intermediate|IM|2024-01-01", symbol: "X", frame: "D", source: "engine", title: "t", rootDegree: s.degree,
    structure: s, createdAt: "2024-03-01", keptAt: "2024-03-01", status: "developing", rank: 1, pinned: false, hardInvalidation: null, projections: [], ...over };
  return { ...c, hardInvalidation: over.hardInvalidation ?? hardInvalidation(c) };
};
const bar = (time: string, low: number, high: number, close = (low + high) / 2) => ({ time, open: close, high, low, close, volume: 1 });

// Xung lực tăng: 0=100, 1=150 (sóng 1 dài 50), 2=120 (hồi 60%)
const W12: [string, number][] = [["2024-01-01", 100], ["2024-01-20", 150], ["2024-02-10", 120]];

describe("checkRules (dùng lại luật của sách)", () => {
  it("sóng 2 vượt gốc sóng 1 -> vi phạm w2-origin", () => {
    expect(checkRules("motive", "IM", [{ time: "a", price: 100 }, { time: "b", price: 150 }, { time: "c", price: 95 }]).map((r) => r.id)).toEqual(["w2-origin"]);
  });
  it("sóng 4 lấn vùng sóng 1: vi phạm với xung lực, không vi phạm với nêm", () => {
    const p = [100, 150, 120, 200, 140].map((x, i) => ({ time: `2024-0${i + 1}-01`, price: x }));
    expect(checkRules("motive", "IM", p).map((r) => r.id)).toContain("w4-no-overlap");
    expect(checkRules("motive", "LD", p).map((r) => r.id)).not.toContain("w4-no-overlap");
  });
  it("đủ 6 điểm: sóng 3 ngắn nhất -> vi phạm (bộ phân loại classifyMotive)", () => {
    const p = [100, 150, 130, 160, 152, 230].map((x, i) => ({ time: `2024-0${i + 1}-01`, price: x }));
    expect(checkRules("motive", "IM", p).map((r) => r.id)).toContain("w3-not-shortest");
  });
  it("zigzag: B vượt điểm đầu A -> vi phạm", () => {
    const p = [{ time: "a", price: 100 }, { time: "b", price: 80 }, { time: "c", price: 105 }];
    expect(checkRules("corrective", "ZZ", p).map((r) => r.id)).toContain("zz-b");
  });
  // T-227 (lỗi tìm ra khi kiểm 13 sơ đồ mẫu bằng chính luật engine): hai lỗi của checkRules trước bản sửa.
  it("D3: chưa biết số sóng con của W / Y KHÔNG phải vi phạm; biết thì vẫn chấm", () => {
    const p = [100, 160, 130, 170].map((x, i) => ({ time: `2024-0${i + 1}-01`, price: x }));
    expect(checkRules("corrective", "D3", p)).toEqual([]);
    expect(checkRules("corrective", "D3", p, { aWaves: 5, cWaves: 3 }).map((r) => r.id)).toEqual(["d3-w3"]);
  });
  it("T3 (W-X-Y-X-Z) không bị chấm bằng luật tam giác mở rộng", () => {
    const p = [110, 162, 130, 172, 138, 180].map((x, i) => ({ time: `2024-0${i + 1}-01`, price: x }));
    expect(checkRules("corrective", "T3", p)).toEqual([]);
  });
  it("chiếu sóng Y của điều chỉnh kép D3 (W, X đã xong) không còn bị từ chối oan", () => {
    const s = struct("corrective", "D3", [["2024-01-01", 100], ["2024-02-01", 160], ["2024-03-01", 130]], ["W", "X"]);
    const r = projectStep(s, { kind: "ratio", ratio: 1 });
    expect(r.violations.map((v) => v.id)).toEqual([]);
    expect(r.ok).toBe(true);
  });
});

describe("waveSpec / nextWaveSpec", () => {
  it("sóng con cuối đã xong -> chiếu sóng kế tiếp (sóng 3 từ cuối sóng 2, tham chiếu = sóng 1)", () => {
    const s = struct("motive", "IM", W12, ["1", "2"]);
    expect(nextWaveSpec(s)).toMatchObject({ index: 3, token: "3", kind: "W3/W1", refLen: 50, dir: 1, running: false, from: { price: 120 } });
  });
  it("sóng con cuối đang chạy -> chiếu chính sóng đó", () => {
    const s = struct("motive", "IM", [...W12, ["2024-03-01", 170]], ["1", "2", "3"], false, false);
    expect(nextWaveSpec(s)).toMatchObject({ index: 3, token: "3", running: true });
  });
  it("sóng 4 tham chiếu sóng 3; flat không có dải B/A", () => {
    const s = struct("motive", "IM", [...W12, ["2024-03-01", 220]], ["1", "2", "3"]);
    expect(waveSpec(s, 4)).toMatchObject({ kind: "W4/W3", refLen: 100, dir: -1 });
    const fl = struct("corrective", "FL", [["2024-01-01", 100], ["2024-02-01", 80]], ["A"]);
    expect(waveSpec(fl, 2)?.kind).toBeNull();
  });
});

describe("projectStep", () => {
  const s = struct("motive", "IM", W12, ["1", "2"]);
  it("tỷ lệ -> giá đúng, kèm dải VN, mốc kích hoạt = cuối sóng 1, vô hiệu = gốc sóng 3", () => {
    const r = projectStep(s, { kind: "ratio", ratio: 1.618 });
    expect(r.ok).toBe(true);
    expect(r.step!.price).toBeCloseTo(120 + 1.618 * 50, 6);
    expect(r.step!.band).toMatchObject({ kind: "W3/W1" });
    expect(r.trigger).toEqual({ price: 150 });
    expect(r.invalidation).toMatchObject({ price: 120, side: "below" });
  });
  it("từ chối sóng 3 không vượt cuối sóng 1 (luật w3-beyond-w1)", () => {
    const r = projectStep(s, { kind: "price", price: 140 });
    expect(r.ok).toBe(false);
    expect(r.violations.map((v) => v.id)).toContain("w3-beyond-w1");
  });
  it("từ chối mức ngược hướng", () => {
    expect(projectStep(s, { kind: "price", price: 110 })).toMatchObject({ ok: false, step: null });
  });
  it("dải giá 25–75% đúng công thức", () => {
    const b = projectBand(s)!, B = empiricalBands("W3/W1")!;
    expect(b.p25).toBeCloseTo(120 + B.p25 * 50, 6);
    expect(b.p75).toBeCloseTo(120 + B.p75 * 50, 6);
  });
  it("reverseProject: giá 200 cần sóng 3 = 1,6× sóng 1", () => {
    const hits = reverseProject(200, [count(s)]);
    expect(hits[0]).toMatchObject({ token: "3" });
    expect(hits[0].ratio).toBeCloseTo(1.6, 6);
  });
});

describe("bands-v1", () => {
  it("đủ 6 loại, có độ phủ kiểm ngược và mã băm", () => {
    for (const k of ["W2/W1", "W3/W1", "W4/W3", "W5/W1", "B/A", "C/A"] as const) {
      const b = empiricalBands(k)!;
      expect(b.n).toBeGreaterThanOrEqual(30);
      expect(b.p10).toBeLessThan(b.p25); expect(b.p25).toBeLessThan(b.p50); expect(b.p50).toBeLessThan(b.p75); expect(b.p75).toBeLessThan(b.p90);
      expect(b.coverage).toBeGreaterThan(0.4); expect(b.coverage).toBeLessThan(0.6);
    }
    expect(BANDS_V1_HASH).toMatch(/^[0-9a-f]{16}$/);
  });
});

describe("vòng đời cách đếm", () => {
  const s3 = struct("motive", "IM", [...W12, ["2024-03-01", 170]], ["1", "2", "3"], false, false);
  it("vô hiệu cứng = cuối sóng 2 khi sóng 3 đang chạy; phá -> invalidated", () => {
    const c = count(s3);
    expect(c.hardInvalidation).toMatchObject({ price: 120, side: "below" });
    expect(countStatus(c, [bar("2024-03-05", 118, 160)]).status).toBe("invalidated");
    expect(countStatus(c, [bar("2024-03-05", 125, 165)]).status).toBe("developing");
  });
  it("nến TRƯỚC pivot cuối không tính vô hiệu (không nhìn ngược)", () => {
    expect(countStatus(count(s3), [bar("2024-02-15", 110, 130)]).status).toBe("developing");
  });
  it("sóng đang chạy vượt p90 dải VN -> stretched", () => {
    const p90 = empiricalBands("W3/W1")!.p90;
    expect(countStatus(count(s3), [bar("2024-03-05", 130, 120 + (p90 + 0.2) * 50)]).status).toBe("stretched");
  });
  it("đã đủ sóng -> finished, KHÔNG bị vô hiệu bởi giá sau đó (lỗi đã gặp khi kiểm ngược)", () => {
    const done = struct("motive", "IM", [...W12, ["2024-03-01", 220], ["2024-03-20", 190], ["2024-04-10", 260]], ["1", "2", "3", "4", "5"], true);
    expect(countStatus(count(done), [bar("2024-05-01", 150, 200)]).status).toBe("finished");
  });
});

describe("syncLibrary + activeCount", () => {
  const s = struct("motive", "IM", W12, ["1", "2"]);
  it("giữ ghim, phương án chiếu, createdAt; engine bỏ -> rank null", () => {
    const old = count(s, { pinned: true, createdAt: "2024-02-10", projections: [{ id: "p" } as never] });
    const other = count(s, { id: "Y" });
    const lib = syncLibrary([old], [{ ...other, rank: 1 }], [], "2024-04-01");
    const o = lib.find((x) => x.id === old.id)!;
    expect(o).toMatchObject({ pinned: true, createdAt: "2024-02-10", rank: null });
    expect(o.projections).toHaveLength(1);
    expect(lib.find((x) => x.id === "Y")).toMatchObject({ rank: 1, keptAt: "2024-04-01" });
  });
  it("cách đếm ghim còn chạy là cách đếm đang theo dõi", () => {
    const a = count(s, { id: "A", pinned: true, rank: null }), b = count(s, { id: "B", rank: 1 });
    expect(activeCount([b, a])?.id).toBe("A");
  });
  it("cách đếm ghim đã XONG không giữ vai đang theo dõi (lỗi đã gặp: cấu trúc 2009→2018 vẫn là câu chuyện chính tới 2024)", () => {
    const a = count(s, { id: "A", pinned: true, rank: null, status: "finished" }), b = count(s, { id: "B", rank: 1 });
    expect(activeCount([a, b])?.id).toBe("B");
  });
  it(`tối đa ${LIBRARY_MAX} cách đếm, bỏ cái engine cũ không ghim trước`, () => {
    const many = Array.from({ length: LIBRARY_MAX + 5 }, (_, i) => count(s, { id: `E${i}`, rank: null, keptAt: `2024-01-${String(i + 1).padStart(2, "0")}` }));
    const lib = syncLibrary([...many, count(s, { id: "PIN", pinned: true, rank: null, keptAt: "2023-01-01" })], [], [], "2024-04-01");
    expect(lib).toHaveLength(LIBRARY_MAX);
    expect(lib.some((x) => x.id === "PIN")).toBe(true);
    expect(lib.some((x) => x.id === "E0")).toBe(false);
  });
});

describe("lớp kịch bản (I-1) + hai chuẩn (I-3)", () => {
  it("cùng nút cho cùng kịch bản như scenarioFromNode của v3 (không viết luật mới)", () => {
    const s = struct("motive", "IM", [...W12, ["2024-03-01", 170]], ["1", "2", "3"], false, false);
    const v5 = scenariosForCount(count(s), "X");
    const v3 = scenarioFromNode(toWaveNode(s), null, "primary", "X")!;
    expect(v5[0]).toMatchObject({ template: "wave3", trigger: v3.trigger, targets: v3.targets, invalidation: v3.invalidation, provisional: false });
  });
  it("scoreTwoBaselines: tỉ lệ đạt + kỳ vọng ngẫu nhiên đúng; chuẩn giả có mẫu", () => {
    const bars = Array.from({ length: 400 }, (_, i) => bar(`2020-${String(Math.floor(i / 28) + 1).padStart(2, "0")}-${String((i % 28) + 1).padStart(2, "0")}`, 99 + Math.sin(i / 5) * 10, 101 + Math.sin(i / 5) * 10, 100 + Math.sin(i / 5) * 10));
    const rows = [
      { symbol: "X", loggedAt: "2020-01-05", dir: 1 as const, triggerPrice: 100, target1: 110, invalidation: 90, outcome: "hit" as const },
      { symbol: "X", loggedAt: "2020-02-05", dir: 1 as const, triggerPrice: 100, target1: 110, invalidation: 90, outcome: "miss" as const },
      { symbol: "X", loggedAt: "2020-03-05", dir: 1 as const, triggerPrice: null, target1: 110, invalidation: 90, outcome: null },
    ];
    const r = scoreTwoBaselines(rows, new Map([["X", bars]]), { k: 3 });
    expect(r.random).toMatchObject({ n: 2, hits: 1, hitRate: 0.5, expectedRate: 0.5 });
    expect(r.placebo.nPlacebo).toBeGreaterThan(0);
  });
});

describe("buildElliottMap", () => {
  it("thiếu dữ liệu -> lỗi rõ ràng, giữ thư viện cũ", () => {
    const prev = [count(struct("motive", "IM", W12, ["1", "2"]))];
    const m = buildElliottMap([bar("2024-01-01", 1, 2)], { symbol: "X", prev });
    expect(m.error).toMatch(/Thiếu dữ liệu/);
    expect(m.counts).toBe(prev);
  });
});
