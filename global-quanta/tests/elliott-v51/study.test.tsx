import { it, expect, afterEach } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import ElliottMapPanel from "../../src/components/MainTabs/TaVnIndex/ElliottMapPanel";
import {
  normalize,
  aggregate,
  momentum,
  duration,
  retest,
  type Bar,
} from "../../src/lib/quant-core/elliott/v51/series";
import {
  audit,
  channel,
  measurement,
  sensitivity,
  intersection,
  readNumber,
  priceAt,
} from "../../src/lib/quant-core/elliott/v51/geometry";
import { assess, verdict, fingerprint, readJournal, type Revision } from "../../src/lib/quant-core/elliott/v51/journal";
import { projectStep, type StructNode } from "../../src/lib/quant-core/elliott/v5";
import { compare, clockComparison, hypotheses } from "../../src/lib/quant-core/elliott/v51/review";

const bar = (date: string, low: number, high: number, close: number): Bar => ({
  date,
  low,
  high,
  close,
  open: close,
  volume: 10,
});
const date = (m: number) => new Date(Date.UTC(2000, m + 1, 0)).toISOString().slice(0, 10);
const monthly = (data: number[][]) =>
  aggregate(
    data.map(([l, h, c], i) => bar(date(i), l, h, c)),
    "M",
    null,
  );
const node = (values: number[]): StructNode => {
  const pts = values.map((price, i) => ({ time: date(i * 2), price }));
  const children = pts
    .slice(1)
    .map(
      (end, i): StructNode => ({
        start: pts[i],
        end,
        level: 0,
        dir: end.price > pts[i].price ? 1 : -1,
        token: null,
        label: String(i + 1),
        complete: true,
        children: [],
        pattern: null,
        degree: "minor",
        kind: "leg",
      }),
    );
  return { ...children[0], children, end: pts[pts.length - 1], kind: "motive", pattern: "IM", complete: false };
};
it.each(["0", "abc", "-2", "Infinity", "1e309", "0,0", "2..5"])("rejects %s instead of substituting a median", (t) =>
  expect(readNumber(t, 1)).toBeNull(),
);
it("handles VN input and only defaults for blanks", () => {
  expect(readNumber("1,618")).toBe(1.618);
  expect(readNumber(" ", 1)).toBe(1);
});
it.each([
  [100, 120, 110, 142.36],
  [120, 100, 110, 77.64],
])("measures W3 from the orthodox anchor %d", (a, b, c, t) => {
  const root = node([a, b, c]);
  expect(measurement(root, 1.618, false)?.price).toBeCloseTo(t);
  expect(sensitivity(root, 1.618, false, 1)?.valid).toBe(6);
  expect(root.children[0].start.price).toBe(a);
});
it("enforces impulse rules, wicks, and diagonal placement", () => {
  const n = node([100, 120, 110]);
  const prices = monthly([
    [100, 101, 101],
    [102, 119, 110],
    [118, 120, 120],
    [99, 116, 115],
    [110, 112, 110],
  ]);
  expect(audit(n, prices, null).errors.join()).toContain("Râu");
  expect(audit(n, prices, date(3)).pending.length).toBeGreaterThan(0);
  const bad = node([100, 120, 110, 140]);
  bad.children[2].pattern = "LD";
  expect(audit(bad, [], null).errors.join()).toContain("xung lực");
});
it("separates display from arithmetic and rejects impossible targets", () => {
  expect(priceAt(40, 10, 20, -1, 1, false)).toBeNull();
  expect(priceAt(40, 10, 20, -1, 1, true)).toBeCloseTo(5);
  expect(priceAt(10, 40, 40, -1, 0.5, true)).toBeCloseTo(20);
  expect(priceAt(10, 40, 40, -1, 0.5, false)).toBe(25);
  expect(priceAt(10, 40, 20, 1, 1, true)).toBeCloseTo(80);
  expect(priceAt(0, 40, 20, 1, 1, true)).toBeNull();
});
it("requires full intersection including tick lattice", () => {
  expect(intersection([142.36, 142.4], 0.05, 0.05)?.first).toBeCloseTo(142.35);
  expect(intersection([142.37, 142.38], 0.02, 0.05)).toBeNull();
  expect(intersection([2, 3, 5], 1, 1)).toBeNull();
});
it("measures moving rails using their own date", () => {
  const line = channel(
    [
      { x: 0, price: 10 },
      { x: 1, price: 12 },
      { x: 0, price: 20 },
    ],
    false,
  )!;
  expect(line(0, 9)!.q).toBeLessThan(0);
  expect(line(1, 11)!.q).toBeLessThan(0);
  expect(
    channel(
      [
        { x: 0, price: 10 },
        { x: 1, price: 12 },
        { x: 2, price: 14 },
      ],
      false,
    ),
  ).toBeNull();
});
it("rejects infinity in both project modes", () => {
  expect(projectStep(node([100, 120, 110]), { kind: "price", price: Infinity }).ok).toBe(false);
  expect(projectStep(node([100, 120, 110]), { kind: "ratio", ratio: Infinity }).ok).toBe(false);
});
it("derives nine hypothetical targets from the same initial wave", () => {
  const branches = hypotheses(node([100, 120]), false);
  expect(branches.map((b) => b.p2)).toEqual([112.36, 110, 107.64]);
  expect(branches[1].targets[1]).toBeCloseTo(142.36);
});
it("never cycles rankings on different sets of criteria", () => {
  const result = compare([
    { id: "A", tests: { a: true, b: null, c: false } },
    { id: "B", tests: { a: false, b: true, c: null } },
    { id: "C", tests: { a: null, b: false, c: true } },
  ]);
  expect(result.shared).toEqual([]);
  expect(result.ranked.map((t) => t.score)).toEqual([0, 0, 0]);
});
it("compares calendar and bar duration separately and rejects incomplete anchors", () => {
  const rows = monthly(Array.from({ length: 12 }, () => [1, 2, 1]));
  expect(clockComparison(rows, "M", 4, 8, 4, 1)).toMatchObject({ earliest: 3, latest: 5, relative: 1 });
  rows[4].missing = 1;
  expect(clockComparison(rows, "M", 4, 8, 4, 1)).toBeNull();
});
it("keeps actual 242 intervals, marks calendar gaps and avoids synthetic bars", () => {
  const rows = monthly(Array.from({ length: 243 }, () => [1, 2, 2]));
  expect(duration(rows, "M", 0, 242)?.bars).toBe(242);
  rows.splice(5, 1);
  expect(duration(rows, "M", 0, 241)?.missing).toBe(1);
  expect(momentum(rows, "M").rsi[200]).toBeNull();
});
it("checks dates, duplicate prices, partial month, calendar, close-only", () => {
  const a = bar("2024-03-01", 1, 4, 2),
    b = bar("2024-03-05", 1, 5, 3);
  expect(normalize([a, b, a]).duplicates).toBe(1);
  expect(() => normalize([a, { ...a, close: 3 }])).toThrow();
  expect(() => normalize([{ ...a, date: "2024-02-30" }])).toThrow();
  expect(aggregate([a, b], "M", a.date, ["2024-03-04"], { today: "2024-03-12", closed: true })[0]).toMatchObject({
    missing: 1,
    high: 5,
    provisional: true,
    volume: 20,
    closeOnly: true,
  });
});
const zone = { low: 47, high: 49, side: 1 as const, lock: date(0), limit: 3 };
const initial = [
    [47, 49, 48],
    [47, 52, 51],
  ],
  out = [50, 51, 51],
  inside = [48, 50, 48.5];
const cases: [number[][], string][] = [
  [[], "broken"],
  [[inside], "testing"],
  [[[49, 52, 50]], "held"],
  [[[46, 52, 50]], "held"],
  [[[44, 46, 45]], "gap"],
  [[inside, [44, 46, 45]], "failed"],
  [[out, inside, out], "held"],
  [[out, out, out], "expired"],
  [[inside, inside, inside], "expired"],
];
for (const side of [1, -1] as const)
  for (const [rest, state] of cases)
    it("region " + side + " " + state, () => {
      const data = [...initial, ...rest];
      const rows = monthly(side === 1 ? data : data.map(([l, h, c]) => [100 - h, 100 - l, 100 - c]));
      expect(retest(rows, "M", side === 1 ? zone : { ...zone, side, low: 51, high: 53 }).state).toBe(state);
    });
it("does not silently compress missing months", () => {
  const rows = monthly([...initial, inside, inside, out]);
  rows.splice(3, 1);
  expect(retest(rows, "M", zone).state).toBe("missing");
});
it("counterfactuals preserve mandatory failure", () => {
  const all = { zone: true, channel: true };
  expect(verdict(true, all, ["zone"])).toBe("Sai luật");
  expect(verdict(false, all, ["channel"])).toBe("Thiếu căn cứ");
  expect(verdict(false, all, ["rsi"])).toBe(verdict(false, all, []));
});
it("never credits a revised threshold retroactively", () => {
  const rows = monthly([
    [49, 51, 50],
    [52, 54, 53],
    [53, 57, 57],
  ]);
  const r: Revision = {
    id: "r",
    parent: null,
    created: "now",
    frame: "M",
    lock: date(1),
    level: 52,
    expires: 1,
    invalid: null,
    side: 1,
    reason: "test",
    fingerprint: fingerprint(rows.slice(0, 2)),
    policy: "{}",
    symbol: "X",
    branch: "a",
  };
  expect(assess(r, rows)).toContain("Hết hạn");
  expect(assess({ ...r, level: 56 }, rows)).toContain("Đã cắt");
  expect(() => readJournal(JSON.stringify([r]), "Y")).toThrow();
  rows[0].close = 51;
  expect(assess(r, rows)).toContain("Khác dữ liệu");
});

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
let root: ReturnType<typeof createRoot> | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});
it("opens the real research panel from M, switches frames and restores v5", async () => {
  await import("../../src/components/MainTabs/TaVnIndex/WaveStudy");
  const el = document.createElement("div");
  document.body.appendChild(el);
  root = createRoot(el);
  let x = 100,
    seed = 11;
  const bars = Array.from({ length: 700 }, (_, i) => {
    seed = (seed * 16807) % 2147483647;
    x *= 1 + (seed / 2147483647 - 0.48) * 0.05;
    return bar(new Date(Date.UTC(2023, 0, 2 + i)).toISOString().slice(0, 10), x * 0.99, x * 1.01, x);
  });
  const click = async (s: string) =>
    act(async () => {
      const btn = Array.from(el.querySelectorAll("button")).find((v) => v.textContent?.trim() === s);
      expect(btn).toBeTruthy();
      btn!.click();
    });
  await act(async () => {
    root!.render(<ElliottMapPanel study ticker="SIM" bars={bars} />);
  });
  await click("Nghiên cứu v5.1");
  expect(el.querySelector('[data-testid="ew51-study"]')).toBeTruthy();
  await click("Ngày");
  await click("Tuần");
  await click("Tháng");
  for (const label of ["Kiểm luật", "Kênh & vùng giá", "Phản chứng", "Nhật ký", "Đo lường"]) await click(label);
  expect(el.querySelector(".w51 svg")?.outerHTML).not.toMatch(/NaN|Infinity/);
  await click("Thư viện");
  expect(el.querySelector('[data-testid="ew5-tree"]')).toBeTruthy();
});
