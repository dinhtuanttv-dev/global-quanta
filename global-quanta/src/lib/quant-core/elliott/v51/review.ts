import { pointsOf, type StructNode } from "../v5";
import { duration, type Frame, type Period } from "./series";
import { priceAt, positive } from "./geometry";

// Bài 15: luân phiên là khác HỌ (nhọn với đi ngang), không phải khác tên. Phẳng và phẳng mở rộng cùng là đi ngang.
const family = (p: string) => (p === "ZZ" || p === "DZ" ? "sharp" : "sideways");

// Same starting observations, three conditional pullbacks. Never vote these as separate evidence.
export function hypotheses(node: StructNode, log: boolean) {
  const [origin, first] = pointsOf(node);
  if (node.kind !== "motive" || !node.children[0]?.complete || !origin || !first) return [];
  const dir = first.price > origin.price ? 1 : -1;
  return [0.382, 0.5, 0.618].map((r) => {
    const p2 = priceAt(origin.price, first.price, first.price, dir === 1 ? -1 : 1, r, log);
    const targets = [1, 1.618, 2.618].map((k) => {
      if (!p2) return null;
      const v = priceAt(origin.price, first.price, p2, dir, k, log);
      return v != null && dir * (v - first.price) > 0 ? v : null;
    });
    return { r, p2, targets };
  });
}

export function clockComparison(rows: Period[], frame: Frame, a: number, b: number, d: number, h: number) {
  const measured = duration(rows, frame, a, b);
  if (
    !measured ||
    !Number.isInteger(d) ||
    !Number.isInteger(h) ||
    !positive(d) ||
    h < 0 ||
    h >= d ||
    measured.missing ||
    measured.sessions ||
    rows[a].provisional ||
    rows[b].provisional
  )
    return null;
  const prior = duration(rows, frame, a - d, a);
  return {
    relative: measured.bars / d,
    calendarRatio: prior && !prior.missing && !prior.sessions && prior.days > 0 ? measured.days / prior.days : null,
    earliest: d - h,
    latest: d + h,
  };
}

type Tests = Record<string, boolean | null>;
// Compare only evidence known for every count in this group. Missing values cannot win a tie.
export function compare(items: { id: string; tests: Tests }[]) {
  const shared = Object.keys(items[0]?.tests ?? {}).filter((k) =>
    items.every((item) => typeof item.tests[k] === "boolean"),
  );
  return {
    shared,
    ranked: items
      .map((item) => ({ ...item, score: shared.filter((k) => item.tests[k]).length }))
      .sort((a, b) => b.score - a.score),
  };
}

export function guideTests(node: StructNode): Tests {
  const [p0, p1, p2, p3, p4, p5] = pointsOf(node);
  const done = (i: number) => node.children[i - 1]?.complete;
  const ratio = (a: number, b: number) => Math.abs(a - b);
  const l1 = p1 ? ratio(p0.price, p1.price) : 0;
  const l3 = p3 && p2 ? ratio(p3.price, p2.price) : 0;
  // Các hướng dẫn này viết cho xung lực; nêm có quy luật riêng nên không chấm.
  if (node.kind !== "motive" || node.pattern === "LD" || node.pattern === "ED" || !l1 || !l3) return {};
  const second = node.children[1],
    fourth = node.children[3];
  return {
    "Luân phiên dạng":
      done(2) && done(4) && second.pattern && fourth.pattern ? family(second.pattern) !== family(fourth.pattern) : null,
    "4 hồi nông hơn 2": done(2) && done(4) ? ratio(p4.price, p3.price) / l3 < ratio(p2.price, p1.price) / l1 : null,
    "5 gần 1 (±10%)": done(5) ? Math.abs(ratio(p5.price, p4.price) / l1 - 1) <= 0.1 : null,
  };
}
