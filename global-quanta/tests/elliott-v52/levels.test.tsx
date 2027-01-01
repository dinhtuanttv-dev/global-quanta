// EW-54 — mốc vô hiệu theo từng bậc và công tắc elliottLevels.
import { afterEach, describe, expect, it } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import ElliottMapPanel from "../../src/components/MainTabs/TaVnIndex/ElliottMapPanel";
import { hardInvalidation, positionPath, type StructNode } from "../../src/lib/quant-core/elliott/v5";
import type { Bar } from "../../src/lib/quant-core/elliott/v51/series";
import { levels52 } from "../../src/lib/quant-core/elliott/v52/levels";
import { buildElliottMap52 } from "../../src/lib/quant-core/elliott/v52/map";

const rng = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
const dayAt = (i: number) => new Date(Date.UTC(2015, 0, 1 + i)).toISOString().slice(0, 10);
type Candle = Bar & { time: string; volume: number };
const candle = (i: number, o: number, c: number): Candle => ({ date: dayAt(i), time: dayAt(i), open: o, close: c, high: Math.max(o, c) * 1.004, low: Math.min(o, c) * 0.996, volume: 1000 });
const walk = (seed: number, n = 1200) => { const r = rng(seed); let p = 100; return Array.from({ length: n }, (_, i) => { const o = p; p *= Math.exp((r() + r() + r() - 1.5) * 0.045); return candle(i, o, p); }); };

type P = [number, number];
const at = ([i, price]: P) => ({ time: dayAt(i), price });
const node = (degree: string, kind: string, pattern: string | null, token: string, a: P, b: P, complete: boolean, children: StructNode[] = []) =>
  ({ level: children.length ? 1 : 0, degree, kind, pattern, label: token, token, dir: b[1] > a[1] ? 1 : -1, start: at(a), end: at(b), complete, children }) as unknown as StructNode;
const leg = (t: string, a: P, b: P, done = true) => node("minute", "leg", null, t, a, b, done);
/** Xung lực lớn đang ở sóng 3 (gốc sóng 3 = 110); bên trong sóng 3 đang ở sóng con 4 (đỉnh sóng con 1 = 130). */
const third = node("minor", "motive", "IM", "3", [20, 110], [50, 170], false, [leg("1", [20, 110], [30, 130]), leg("2", [30, 130], [35, 118]), leg("3", [35, 118], [50, 170]), leg("4", [50, 170], [55, 150], false)]);
const root = node("intermediate", "motive", "IM", "", [0, 100], [50, 170], false, [leg("1", [0, 100], [10, 125]), leg("2", [10, 125], [20, 110]), third]);
const flat = (n: number, low: (i: number) => number) => Array.from({ length: n }, (_, i) => ({ time: dayAt(i), high: 171, low: low(i), close: 150 }));

describe("levels52", () => {
  it("từ bậc nhỏ tới gốc, mỗi bậc đúng mức của luật nó", () => {
    const L = levels52(root, flat(60, () => 140));
    expect(L.map((l) => [l.at[0].degree, l.at[0].token, l.price, l.side, l.root])).toEqual([["minor", "4", 130, "below", false], ["intermediate", "3", 110, "below", true]]);
    expect(L[0].gap).toBeCloseTo(-13.333, 2);
    expect(L.every((l) => l.broken === null)).toBe(true);
  });
  it("phá mức bậc nhỏ không làm hỏng gốc; nến trước khi sóng đang chạy bắt đầu không tính", () => {
    const L = levels52(root, flat(60, (i) => (i === 25 || i === 57 ? 120 : 140)));
    expect(L.map((l) => [l.broken, l.passed])).toEqual([[dayAt(57), null], [null, null]]);
  });
  it("xuyên ngay trong cấu trúc thì ghi riêng, không gọi là phá", () => {
    const L = levels52(root, flat(60, (i) => (i === 53 ? 120 : 140)));
    expect(L.map((l) => [l.broken, l.passed])).toEqual([[null, dayAt(53)], [null, null]]);
  });
  it("chạm đúng mức chưa phải là phá", () => { expect(levels52(root, flat(60, () => 130))[0].broken).toBeNull(); });
  it("hai bậc chung một mức thì gộp một dòng và giữ dấu gốc", () => {
    const inner = node("minor", "motive", "IM", "3", [20, 110], [50, 170], false, [leg("1", [20, 110], [50, 170], false)]);
    const L = levels52(node("intermediate", "motive", "IM", "", [0, 100], [50, 170], false, [leg("1", [0, 100], [10, 125]), leg("2", [10, 125], [20, 110]), inner]), flat(60, () => 140));
    expect(L).toHaveLength(1);
    expect(L[0].at.map((a) => a.degree)).toEqual(["minor", "intermediate"]);
    expect(L[0].root).toBe(true);
  });
  it("W-X-Y gọi đúng tên sóng của nó trong câu luật", () => {
    const d3 = node("minor", "corrective", "D3", "", [0, 100], [50, 150], false, [leg("W", [0, 100], [10, 125]), leg("X", [10, 125], [20, 110]), leg("Y", [20, 110], [50, 150], false)]);
    expect(levels52(d3, flat(60, () => 140))[0].text).toBe("sóng Y không về quá điểm kết thúc sóng X");
  });
  it("không có nến thì không bịa mức", () => { expect(levels52(root, [])).toEqual([]); });
  it("trên cách đếm thật: dòng gốc trùng mốc cứng của cách đếm và chưa bị phá", () => {
    let n = 0, inner = 0;
    for (let s = 1; s <= 8; s++) { const c = walk(s); for (const m of buildElliottMap52(c, { symbol: "T" }).counts) { const hard = hardInvalidation(m); if (!hard) continue; const L = levels52(m.structure, c), r = L.find((l) => l.root)!; n++; inner += L.length - 1; expect([r.price, r.side, r.broken]).toEqual([hard.price, hard.side, null]); expect(L.length).toBeLessThanOrEqual(positionPath(m.structure).length); } }
    expect(n).toBeGreaterThan(10);
    expect(inner).toBeGreaterThan(5);
  });
});

describe("công tắc elliottLevels", () => {
  let r: ReturnType<typeof createRoot> | null = null;
  afterEach(() => { act(() => r?.unmount()); r = null; document.body.innerHTML = ""; });
  const show = async (p: { v52?: boolean; levels?: boolean }) => {
    const box = document.createElement("div"); document.body.append(box); r = createRoot(box);
    await act(async () => { r!.render(<ElliottMapPanel ticker="TST" bars={walk(1)} study {...p} />); });
    return box;
  };
  const table = (b: Element) => b.querySelector('[data-testid="ew54-levels"]');
  it("mặc định tắt; bật mà không dùng bộ v5.2 cũng không hiện", async () => {
    expect(table(await show({ v52: true }))).toBeNull();
    expect(table(await show({ v52: false, levels: true }))).toBeNull();
  });
  it("bật: có bảng, dòng cuối là mức của cả cách đếm", async () => {
    const rows = [...table(await show({ v52: true, levels: true }))!.querySelectorAll("tbody tr")];
    expect(rows.length).toBeGreaterThan(1);
    expect(rows[rows.length - 1].textContent).toContain("(cả cách đếm)");
  });
});
