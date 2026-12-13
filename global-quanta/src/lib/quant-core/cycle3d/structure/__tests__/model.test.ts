import { describe, expect, it } from "vitest";
import { brier, CLASSES, clusterBootstrap, ece, fitSoftmax, GEOMETRY, kaplanMeier, predict, predictOne, rng } from "../model";
import { evaluateCyR1, transitionMatrix } from "../validation";
import type { LedgerRow, StageRow, ZoneOutcome } from "../types";

/** Sổ giả: kết cục phụ thuộc rs13 (không thuộc nhóm hình học) nếu `signal`, ngược lại ngẫu nhiên. */
export function fakeLedger(n: number, signal: boolean, seed = 3, start = 2013): LedgerRow[] {
  const r = rng(seed), out: LedgerRow[] = [];
  for (let i = 0; i < n; i++) {
    const year = start + Math.floor((i / n) * 12), date = `${year}-${String(1 + (i % 12)).padStart(2, "0")}-${String(1 + (i % 27)).padStart(2, "0")}`;
    const rs13 = (r() - 0.5) * 20, age = 8 + Math.floor(r() * 30), depth = 0.08 + r() * 0.25, pos = r();
    const pUp = signal ? 1 / (1 + Math.exp(-rs13 / 3)) * 0.8 : 0.35;
    const u = r();
    const outcome: ZoneOutcome = u < pUp ? "UP" : u < pUp + (1 - pUp) * 0.6 ? "DN" : "HOLD";
    out.push({ symbol: `S${i % 40}`, zoneId: `z${i}`, type: i % 3 ? "R" : "A", t: i, date, top: 10, bottom: 8, pivot: 10, age, depth, pos, contr: r(), volDry: r(), rs13,
      y: r() * 2 - 1, z: r() * 2 - 1, s30: r() - 0.5, d52h: -r() * 0.3, regime: 1, stage: 2, quadrant: 2, outcome, weeksToOutcome: 1 + Math.floor(r() * 13), fwdRet: 0 });
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : 1));
}

describe("cycle3d · mô hình xác suất", () => {
  it("Brier = 0 khi dự báo hoàn hảo, ECE = 0 khi hiệu chuẩn hoàn hảo", () => {
    expect(brier([[1, 0, 0, 0], [0, 1, 0, 0]], [0, 1])).toBe(0);
    expect(ece([0.25, 0.25, 0.25, 0.25], [true, false, false, false])).toBeCloseTo(0);
  });
  it("softmax học được tín hiệu; xác suất cộng lại bằng 1; bỏ dòng CENS", () => {
    const rows = fakeLedger(1500, true);
    rows.push({ ...rows[0], outcome: "CENS" });
    const m = fitSoftmax(rows, undefined, { iterations: 300 });
    expect(m.n).toBe(1500);
    const P = predict(m, rows.slice(0, 50));
    for (const p of P) expect(p.reduce((s, v) => s + v, 0)).toBeCloseTo(1);
    const hi = predictOne(m, { ...rows[0], rs13: 10 }), lo = predictOne(m, { ...rows[0], rs13: -10 });
    expect(hi.UP).toBeGreaterThan(lo.UP);
    expect(m.classes).toEqual(CLASSES);
  });
  it("Kaplan–Meier: S giảm dần, trung vị khi S ≤ 0,5", () => {
    const base = fakeLedger(10, false)[0];
    const rows = [1, 2, 3, 4].map((k) => ({ ...base, weeksToOutcome: k, outcome: "UP" as const }));
    const km = kaplanMeier(rows, 13);
    expect(km.survival.slice(0, 4)).toEqual([0.75, 0.5, 0.25, 0]);
    expect(km.median).toBe(2);
  });
  it("bootstrap theo cụm lặp lại được với cùng hạt giống", () => {
    const x = Array.from({ length: 200 }, (_, i) => Math.sin(i) + 0.1), c = x.map((_, i) => String(i % 20));
    expect(clusterBootstrap(x, c, 300, 5)).toEqual(clusterBootstrap(x, c, 300, 5));
    expect(clusterBootstrap([1, 2], ["a", "b"]).n).toBe(2);
  });
});

describe("cycle3d · CY-r1 và ma trận chuyển", () => {
  it("nhãn ngẫu nhiên => KHÔNG ĐẠT", () => {
    const res = evaluateCyR1(fakeLedger(2400, false), { isEnd: "2020-12-31", oosStart: "2021-01-01", fit: { iterations: 200 }, bootstrap: 300 });
    expect(res.verdict).toBe("KHÔNG ĐẠT");
    expect(res.reasons.length).toBeGreaterThan(0);
  });
  it("tín hiệu ngoài nhóm hình học => lợi thế dương so với mô hình chỉ hình học", () => {
    const res = evaluateCyR1(fakeLedger(2400, true), { isEnd: "2020-12-31", oosStart: "2021-01-01", fit: { iterations: 300 }, bootstrap: 300 });
    expect(res.outOfSample.n).toBeGreaterThanOrEqual(300);
    expect(res.outOfSample.edge).toBeGreaterThan(0);
    expect(res.outOfSample.edgeCi.lo).toBeGreaterThan(0);
    expect(res.inSample.edge).toBeGreaterThan(0);
    expect(GEOMETRY).toEqual(["age", "depth", "pos"]);
  });
  it("ma trận chuyển 13 tuần: mỗi hàng cộng lại bằng 1; chuỗi kết thúc D được tính", () => {
    const mk = (s: StageRow["stage"][]) => s.map((stage, i) => ({ i, date: "", stage, candidate: stage, sub: null, confidence: 1, flags: [], quadrant: 0, quadrantRaw: 0 } as StageRow));
    const m = transitionMatrix([mk([1, 1, 2, 2, 2]), mk([2, 3, "D"])], 2);
    for (const row of Object.values(m)) expect(Object.values(row).reduce((s, v) => s + v, 0)).toBeCloseTo(1);
    expect(m["2"]["D"]).toBeGreaterThan(0);
  });
});
