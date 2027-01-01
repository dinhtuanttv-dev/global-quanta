// EW-52 — bộ đếm ngữ pháp cứng v5.2, quy tắc "hai phép đo = kế hoạch" (bài 21) và công tắc.
import { afterEach, describe, expect, it } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import ElliottMapPanel from "../../src/components/MainTabs/TaVnIndex/ElliottMapPanel";
import { classifyMotive, classifyThreeLeg, classifyTriangle, type PatternTag } from "../../src/lib/quant-core/elliott/patterns";
import { buildElliottMap, isStructNode, pointsOf, type StructNode } from "../../src/lib/quant-core/elliott/v5";
import type { Bar } from "../../src/lib/quant-core/elliott/v51/series";
import { auditTree, buildElliottMap52, engineCounts52, NO_COUNT_52, rootDegree } from "../../src/lib/quant-core/elliott/v52/map";
import { closedLegal, logZigzag, parse52, reducePivots } from "../../src/lib/quant-core/elliott/v52/parser";
import { plan52, SAME_LEVEL_52 } from "../../src/lib/quant-core/elliott/v52/plan";

const rng = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
const dayAt = (i: number) => new Date(Date.UTC(2015, 0, 1 + i)).toISOString().slice(0, 10);
type Candle = Bar & { time: string; volume: number };
const candle = (i: number, o: number, c: number, wick = 0.002): Candle =>
  ({ date: dayAt(i), time: dayAt(i), open: o, close: c, high: Math.max(o, c) * (1 + wick), low: Math.min(o, c) * (1 - wick), volume: 1000 });
/** Nối các điểm xoay bằng đường thẳng, `n` nến mỗi chân. */
const zig = (pts: number[], n = 12) => {
  const out: Candle[] = []; let prev = pts[0];
  pts.slice(1).forEach((p, k) => { for (let i = 1; i <= n; i++) { const c = pts[k] + ((p - pts[k]) * i) / n; out.push(candle(out.length, prev, c)); prev = c; } });
  return out;
};
const walk = (seed: number, n = 1200) => { const r = rng(seed); let p = 100; return Array.from({ length: n }, (_, i) => { const o = p; p *= Math.exp((r() + r() + r() - 1.5) * 0.045); return candle(i, o, p, 0.004); }); };
const nodes = (s: StructNode): StructNode[] => (isStructNode(s) ? [s, ...s.children.flatMap(nodes)] : []);

describe("luật cứng dạng số khớp bộ phân loại cũ", () => {
  it("từng dạng, 20.000 hình ngẫu nhiên, có cả ca đạt lẫn không đạt", () => {
    const r = rng(11), seen: Record<string, [number, number]> = {};
    for (let t = 0; t < 20000; t++) {
      const s = t % 2 ? 1 : -1, len = t % 4 < 2 ? 5 : 3, p = [{ i: 0, x: 0, price: 1000 }];
      let L = 100;
      for (let k = 0; k < len; k++) { if (k) L = t % 8 < 4 ? L * (0.45 + r() * 1.25) : 100 * (0.2 + r() * 1.8); p.push({ i: p[k].i + 1 + Math.floor(r() * 40), x: 0, price: p[k].price + s * (k % 2 ? -1 : 1) * L }); }
      p.forEach((q) => { q.x = q.i; });
      const fits = len === 5 ? [...classifyMotive(p), ...classifyTriangle(p)] : classifyThreeLeg(p[0], p[1], p[2], p[3], { aWaves: 3, cWaves: 3 });
      for (const f of fits) {
        const mine = closedLegal(f.tag as PatternTag, p);
        if (mine !== f.valid) throw new Error(`${f.tag} ${JSON.stringify(p)}`);
        (seen[f.tag] ??= [0, 0])[mine ? 1 : 0]++;
      }
    }
    for (const tag of ["IM", "LD", "ED", "ZZ", "FL", "EX-FL", "RFL", "D3", "TR", "RTR", "ETR"]) { expect(seen[tag][0], tag).toBeGreaterThan(0); expect(seen[tag][1], tag).toBeGreaterThan(0); }
  });
});

describe("pivot", () => {
  it("zigzag đối xứng: soi gương giá qua trục log cho cùng điểm xoay", () => {
    const up = walk(3, 500), down = up.map((b) => ({ ...b, open: 1e4 / b.open, close: 1e4 / b.close, high: 1e4 / b.low, low: 1e4 / b.high }));
    const a = logZigzag(up, 0.08), b = logZigzag(down, 0.08);
    expect(a.length).toBeGreaterThan(6);
    expect(b.map((p) => [p.i, p.type === "H" ? "L" : "H"])).toEqual(a.map((p) => [p.i, p.type]));
  });
  it("rút gọn giữ hai đầu, giữ xen kẽ và giữ cực trị lớn nhất", () => {
    const p = logZigzag(walk(5), 0.03), q = reducePivots(p, 8), inner = p.slice(1, -1);
    expect(q.length).toBeLessThanOrEqual(10);
    expect([q[0], q[q.length - 1]]).toEqual([p[0], p[p.length - 1]]);
    q.slice(1).forEach((x, k) => expect(x.type).not.toBe(q[k].type));
    expect(q.map((x) => x.price)).toContain(Math.max(...inner.map((x) => x.price)));
  });
});

describe("ngữ pháp", () => {
  it("mọi nút của mọi cách đếm đạt bộ kiểm v5.1, trên giá ngẫu nhiên; bộ cũ thì không", () => {
    let counts = 0, oldBad = 0;
    for (let s = 1; s <= 8; s++) {
      const d = walk(s);
      for (const c of engineCounts52(d, "T")) { counts++; expect(auditTree(c.structure, d)).toEqual([]); }
      const old = buildElliottMap(d, { symbol: "T" }).counts[0];
      if (old && auditTree(old.structure, d).length) oldBad++;
    }
    expect(counts).toBeGreaterThan(8);
    expect(oldBad).toBeGreaterThan(0); // nguyên nhân v5.1 sai: cách đếm hạng 1 vi phạm luật ở nút con
  });
  it("sóng 3 luôn là xung lực, sóng 2 và 4 không bao giờ là năm, nêm chỉ ở đầu hoặc cuối", () => {
    let third = 0, react = 0;
    for (let s = 20; s < 32; s++) for (const c of engineCounts52(walk(s), "T")) for (const n of nodes(c.structure)) {
      n.children.forEach((k, i) => {
        if (n.pattern === "IM" && i === 2 && k.kind !== "leg") { third++; expect(k.pattern).toBe("IM"); }
        if (n.kind === "motive" && i % 2 && k.kind !== "leg") { react++; expect(k.kind).toBe("corrective"); }
        if (k.pattern === "LD") expect(i).toBe(0);
        if (k.pattern === "ED") expect(i).toBe(n.kind === "motive" ? 4 : 2);
      });
    }
    expect(third).toBeGreaterThan(3); expect(react).toBeGreaterThan(3);
  });
  it("nhận ra xung lực năm sóng đang ở sóng 5", () => {
    const d = zig([100, 112, 107, 124, 117, 130, 116, 126, 119, 124, 112.5, 124, 119, 150, 141, 172, 160, 190, 172, 181, 166, 180, 173, 205]);
    const im = parse52(d).roots.find((n) => n.pattern === "IM" && n.start.i === 0);
    expect(im).toBeDefined();
    expect(im!.children.length).toBeGreaterThanOrEqual(3);
    expect(im!.children[2].pattern === "IM" || im!.children[2].kind === "leg").toBe(true);
  });
  it("chỉ dùng dữ liệu tới nến cuối, chạy lại cho cùng kết quả", () => {
    const d = walk(9), e = engineCounts52(d.slice(0, 900), "T");
    expect(JSON.stringify(engineCounts52(d.slice(0, 900), "T"))).toBe(JSON.stringify(e));
    for (const c of e) for (const n of nodes(c.structure)) for (const p of pointsOf(n)) expect(p.time <= d[899].date).toBe(true);
  });
  it("không có cách đếm thì nói thẳng, không dán nhãn", () => {
    const flat = Array.from({ length: 200 }, (_, i) => candle(i, 100, 100 + (i % 2) * 0.2));
    const m = buildElliottMap52(flat, { symbol: "T" });
    expect(m.counts).toEqual([]); expect(m.activeId).toBeNull(); expect(m.error).toBe(NO_COUNT_52);
  });
  it("không trộn cách đếm máy của bộ cũ, giữ cách đếm người dùng và cách đã ghim", () => {
    const d = walk(2), [a, ...rest] = buildElliottMap(d, { symbol: "T" }).counts;
    const m = buildElliottMap52(d, { symbol: "T", prev: [a, { ...a, id: "ghim", pinned: true }, { ...a, id: "toi", source: "user" }, ...rest] });
    const ids = m.counts.map((c) => c.id);
    expect(ids).not.toContain(a.id); expect(ids).toContain("ghim"); expect(ids).toContain("toi");
  });
  it("bậc gốc đặt theo thời lượng (bài 13)", () => {
    expect([10, 60, 200, 900, 4000, 12000].map(rootDegree)).toEqual(["minute", "minor", "intermediate", "primary", "cycle", "supercycle"]);
  });
});

/** Cây hai bậc: sóng 3 của cha đang chạy, trong đó sóng 5 của con đang chạy. */
function tree(sub: number[]): StructNode {
  const D = (i: number) => dayAt(i * 10);
  const leg = (a: { time: string; price: number }, b: { time: string; price: number }, label: string, complete = true): StructNode =>
    ({ level: 0, degree: "minor", kind: "leg", pattern: null, label, token: label as never, dir: b.price > a.price ? 1 : -1, start: a, end: b, complete, children: [] });
  const w0 = { time: D(0), price: 100 }, w1 = { time: D(1), price: 150 }, w2 = { time: D(2), price: 120 };
  const ps = sub.map((price, i) => ({ time: D(i + 2), price }));
  const kids = ps.slice(1).map((p, i) => leg(ps[i], p, String(i + 1), i < ps.length - 2));
  const top = ps[ps.length - 1];
  const third: StructNode = { ...leg(w2, top, "3", false), level: 1, kind: "motive", pattern: "IM", children: kids };
  return { ...leg(w0, top, "", false), level: 2, degree: "intermediate", kind: "motive", pattern: "IM", children: [leg(w0, w1, "1"), leg(w1, w2, "2"), third] };
}
const barsOf = (s: StructNode): Bar[] => {
  const ps = [...pointsOf(s).slice(0, 2), ...pointsOf(s.children[2])], prices: number[] = [];
  ps.slice(1).forEach((p, k) => { for (let i = 0; i < 10; i++) prices.push(ps[k].price + ((p.price - ps[k].price) * i) / 10); });
  prices.push(ps[ps.length - 1].price);
  return prices.map((v, i) => ({ date: dayAt(i), open: v, high: v, low: v, close: v, volume: 1 }));
};

describe("bài 21: kế hoạch hay giả thuyết", () => {
  // Sóng 3 cha = 1,000 × sóng 1 trên log: 120 × 1,5 = 180. Sóng 5 con = 1,000 × sóng 1 con: đáy 4 × (p1/p0).
  const plan = (sub: number[]) => { const s = tree(sub); return plan52(s, barsOf(s)); };
  it("hai phép đo độc lập cùng một mức là kế hoạch, không đòi trùng thời gian", () => {
    const p1 = 132, p4 = 180 / (p1 / 120), out = plan([120, p1, 126, 168, p4, 168.5]);
    expect(out.plans.length).toBeGreaterThan(0);
    expect(out.plans[0].measures.length).toBe(2);
    expect(out.plans[0].lo).toBeCloseTo(180, 6); expect(out.plans[0].hi).toBeCloseTo(180, 6);
  });
  it("lệch quá dung sai thì chỉ là giả thuyết", () => {
    const out = plan([120, 126, 123, 170, 160, 164]); // 5 con: 168 / 173,0 / 181,6; cha: 180
    for (const p of out.plans) expect(p.hi / p.lo - 1).toBeLessThanOrEqual(SAME_LEVEL_52);
    const single = plan([120, 125, 122, 160, 150, 152]);
    expect(single.plans).toEqual([]); expect(single.hypotheses.length).toBeGreaterThan(1);
  });
  it("cây sai luật thì không có phép đo nào (No count, no target)", () => {
    const s = tree([120, 132, 126, 168, 130, 168.5]); // sóng 4 con lấn sóng 1 con
    expect(plan52(s, barsOf(s))).toMatchObject({ plans: [], hypotheses: [] });
  });
});

describe("công tắc", () => {
  let root: ReturnType<typeof createRoot> | null = null;
  afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });
  const show = async (v52?: boolean) => {
    const box = document.createElement("div"); document.body.append(box); root = createRoot(box);
    await act(async () => { root!.render(<ElliottMapPanel ticker="TST" bars={walk(1)} v52={v52} study />); });
    return box;
  };
  it("mặc định tắt: danh sách đúng như bộ cũ và không có chữ v5.2", async () => {
    const box = await show(), want = buildElliottMap(walk(1), { symbol: "TST" }).counts.map((c) => c.title);
    expect([...box.querySelectorAll('[data-testid="ew5-count"] button[aria-pressed]')].map((b) => b.textContent).filter((t) => t !== "Ghim")).toEqual(want);
    expect(box.textContent).not.toContain("v5.2");
  });
  it("bật: dùng bộ v5.2, thẻ Nghiên cứu hiện khối kế hoạch thay khối hội tụ cũ", async () => {
    const box = await show(true), want = buildElliottMap52(walk(1), { symbol: "TST" }).counts.map((c) => c.title);
    expect(want.length).toBeGreaterThan(0);
    for (const t of want) expect(box.textContent).toContain(t);
    await act(async () => { (box.querySelector('[data-testid="ew5-tab-study"]') as HTMLElement).click(); });
    for (let i = 0; i < 40 && !box.querySelector('[data-testid="ew52-plan"]'); i++) await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(box.querySelector('[data-testid="ew52-plan"]')).not.toBeNull();
    expect(box.querySelector('[data-testid="ew51-confluence"]')).toBeNull();
  });
});
