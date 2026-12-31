// EW-53 — trần sóng Y, bảng đối chiếu Fibonacci – kênh và công tắc elliottV53.
import { afterEach, describe, expect, it } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import ElliottMapPanel from "../../src/components/MainTabs/TaVnIndex/ElliottMapPanel";
import { pointsOf, positionPath, type StructNode } from "../../src/lib/quant-core/elliott/v5";
import type { Bar } from "../../src/lib/quant-core/elliott/v51/series";
import { evidence53 } from "../../src/lib/quant-core/elliott/v52/evidence";
import { buildElliottMap52 } from "../../src/lib/quant-core/elliott/v52/map";
import { CFG52, parse52, type Node52 } from "../../src/lib/quant-core/elliott/v52/parser";

const rng = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
const dayAt = (i: number) => new Date(Date.UTC(2015, 0, 1 + i)).toISOString().slice(0, 10);
type Candle = Bar & { time: string; volume: number };
const candle = (i: number, o: number, c: number): Candle => ({ date: dayAt(i), time: dayAt(i), open: o, close: c, high: Math.max(o, c) * 1.004, low: Math.min(o, c) * 0.996, volume: 1000 });
const walk = (seed: number, n = 1200) => { const r = rng(seed); let p = 100; return Array.from({ length: n }, (_, i) => { const o = p; p *= Math.exp((r() + r() + r() - 1.5) * 0.045); return candle(i, o, p); }); };
const all = (n: Node52): Node52[] => [n, ...n.children.flatMap(all)];

/** Cấu trúc từ (chỉ số phiên, ln giá). */
const tree = (pattern: string, pts: [number, number][], tokens: string[], lastOpen = false): StructNode => {
  const at = ([x, y]: [number, number]) => ({ time: dayAt(x), price: 100 * Math.exp(y) });
  const leg = (k: number) => ({ level: 0, degree: "minor", kind: "leg", pattern: null, label: tokens[k], token: tokens[k], dir: pts[k + 1][1] > pts[k][1] ? 1 : -1,
    start: at(pts[k]), end: at(pts[k + 1]), complete: !(lastOpen && k === tokens.length - 1), children: [] });
  return { level: 1, degree: "minor", kind: pattern === "IM" ? "motive" : "corrective", pattern, label: "", token: "", dir: 1, start: at(pts[0]), end: at(pts[pts.length - 1]), complete: !lastOpen, children: tokens.map((_, k) => leg(k)) } as unknown as StructNode;
};
const bars = Array.from({ length: 400 }, (_, i) => candle(i, 100, 100)), T5 = ["1", "2", "3", "4", "5"], T3 = ["A", "B", "C"];

describe("trần sóng Y (capY)", () => {
  // Đo tới điểm cuối của cả cấu trúc: sóng con của một Y đang chạy có đuôi tạm khác điểm cuối của Y.
  const over = (n: Node52) => all(n).filter((x) => x.pattern === "D3" && x.children.length === 3 && Math.abs(Math.log(x.end.price / x.children[2].start.price)) > CFG52.maxY * Math.abs(Math.log(x.children[0].end.price / x.children[0].start.price)) + 1e-12).length;
  it("bật thì không còn W-X-Y nào có Y dài quá 161,8% W; tắt thì có", () => {
    let off = 0, on = 0;
    for (let s = 1; s <= 12; s++) { const c = walk(s); off += parse52(c).roots.reduce((a, n) => a + over(n), 0); on += parse52(c, { capY: true }).roots.reduce((a, n) => a + over(n), 0); }
    expect(off).toBeGreaterThan(0);
    expect(on).toBe(0);
  });
  it("không truyền capY thì kết quả y như capY tắt", () => {
    for (const s of [1, 5]) expect(buildElliottMap52(walk(s), { symbol: "T" })).toEqual(buildElliottMap52(walk(s), { symbol: "T", capY: false }));
  });
});

describe("evidence53", () => {
  it("C vừa bằng A vừa chạm đường song song: một dòng, đạt", () => {
    // Nền (0;0)→(20;0,1); A ở phiên 10 cao 0,2 nên bề rộng 0,15. C bằng A ở 0,3; phiên 30 cho nền 0,15 → đúng đường song song.
    const e = evidence53([tree("ZZ", [[0, 0], [10, 0.2], [20, 0.1], [30, 0.3]], T3)], bars);
    expect(e.checks.map((c) => c.token)).toEqual(["B", "C"]);
    expect(e.checks[1]).toMatchObject({ fib: true, channel: true, fit: true, level: 1, of: "A" });
    expect(e.checks[1].q).toBeCloseTo(1, 9);
    expect([e.pass, e.fail, e.mixed]).toEqual([2, 0, 0]);
  });
  it("đúng tỷ lệ nhưng sai thời gian: kênh trượt, ghi trái nhau chứ không tính là đạt", () => {
    const c = evidence53([tree("ZZ", [[0, 0], [10, 0.2], [20, 0.1], [60, 0.3]], T3)], bars).checks[1];
    expect(c).toMatchObject({ fib: true, channel: false, fit: null });
  });
  it("kéo kênh quá xa hai điểm neo thì không dựng kênh", () => {
    expect(evidence53([tree("ZZ", [[0, 0], [10, 0.2], [20, 0.1], [90, 0.3]], T3)], bars).checks[1]).toMatchObject({ q: null, channel: null, fit: true });
  });
  it("sóng 3 vượt hẳn kênh 0-2 là đạt; sóng 5 vượt như vậy thì không", () => {
    const e = evidence53([tree("IM", [[0, 0], [10, 0.2], [20, 0.1], [40, 0.6], [50, 0.45], [60, 1.5]], T5)], bars), by = (t: string) => e.checks.find((c) => c.token === t)!;
    expect(by("3").q!).toBeGreaterThan(1.15);
    expect(by("3").channel).toBe(true);
    expect(by("5").q!).toBeGreaterThan(1.15);
    expect(by("5").channel).toBe(false);
  });
  it("sóng đang chạy, tam giác và ngày thiếu không sinh phép đo sai", () => {
    expect(evidence53([tree("ZZ", [[0, 0], [10, 0.2], [20, 0.1], [30, 0.3]], T3, true)], bars).checks.map((c) => c.token)).toEqual(["B"]);
    expect(evidence53([tree("TR", [[0, 0], [10, 0.2], [20, 0.1], [30, 0.17], [40, 0.12], [50, 0.15]], ["A", "B", "C", "D", "E"])], bars).checks).toEqual([]);
    expect(evidence53([tree("ZZ", [[0, 0], [10, 0.2], [20, 0.1], [30, 0.3]], T3)], bars.filter((_, i) => i !== 20)).checks[1].channel).toBeNull();
  });
  it("trên cách đếm thật chỉ dùng điểm đã có tới nến cuối", () => {
    let n = 0;
    for (let s = 1; s <= 6; s++) { const c = walk(s); for (const m of buildElliottMap52(c, { symbol: "T", capY: true }).counts) { const path = positionPath(m.structure), e = evidence53(path, c); n += e.checks.length; const known = new Set(path.flatMap((p) => pointsOf(p).map((q) => q.time))); expect(e.checks.every((k) => known.has(k.time))).toBe(true); expect(e.pass + e.fail + e.mixed).toBe(e.checks.length); } }
    expect(n).toBeGreaterThan(5);
  });
});

describe("công tắc elliottV53", () => {
  let root: ReturnType<typeof createRoot> | null = null;
  afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });
  const open = async (v53?: boolean) => {
    const box = document.createElement("div"); document.body.append(box); root = createRoot(box);
    await act(async () => { root!.render(<ElliottMapPanel ticker="TST" bars={walk(1)} v52 v53={v53} study />); });
    await act(async () => { (box.querySelector('[data-testid="ew5-tab-study"]') as HTMLElement).click(); });
    for (let i = 0; i < 40 && !box.querySelector('[data-testid="ew52-plan"]'); i++) await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(box.querySelector('[data-testid="ew52-plan"]')).not.toBeNull();
    return box;
  };
  it("mặc định tắt: không có bảng đối chiếu", async () => { expect((await open()).querySelector('[data-testid="ew53-evidence"]')).toBeNull(); });
  it("bật: có bảng, đóng sẵn, nói rõ không dùng để xếp hạng", async () => {
    const d = (await open(true)).querySelector('[data-testid="ew53-evidence"]') as HTMLDetailsElement;
    expect(d.open).toBe(false);
    expect(d.textContent).toContain("Không dùng để xếp hạng");
  });
});
