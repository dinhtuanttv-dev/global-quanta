import { describe, expect, it } from "vitest";
import { cohenKappa, DEV_RANGE, labelTemplate, parseLabelsCsv, quadrantHitRate, runStructureDevCheck, stability, type UserLabel } from "../devcheck";
import { analyzeStructure } from "../engine";
import type { StageRow } from "../types";
import { cycleBars, flatIndex } from "../__fixtures__/synth";

const row = (i: number, stage: StageRow["stage"], quadrant: StageRow["quadrant"], flags: string[] = []): StageRow =>
  ({ i, date: `2015-01-${String((i % 28) + 1).padStart(2, "0")}`, stage, candidate: stage, sub: null, confidence: 1, flags, quadrant, quadrantRaw: quadrant });

describe("cycle3d · lớp cấu trúc · bộ kiểm định dev", () => {
  it("kappa: khớp hoàn toàn = 1, ví dụ tính tay, lệch độ dài thì lỗi", () => {
    expect(cohenKappa([1, 2, 3, 4], [1, 2, 3, 4], [1, 2, 3, 4])).toBe(1);
    // bảng 2×2: [[20,5],[10,15]] → po = 0,7; pe = 0,5·0,6 + 0,5·0,4 = 0,5; kappa = 0,4
    const a = [...Array(25).fill("A"), ...Array(25).fill("B")];
    const b = [...Array(20).fill("A"), ...Array(5).fill("B"), ...Array(10).fill("A"), ...Array(15).fill("B")];
    expect(cohenKappa(a, b, ["A", "B"])).toBeCloseTo(0.4, 10);
    expect(() => cohenKappa([1], [1, 2], [1, 2])).toThrow();
    expect(Number.isNaN(cohenKappa([], [], [1]))).toBe(true);
  });

  it("trúng góc: chỉ chấm tuần giai đoạn 1–4 đã có góc, tách theo giai đoạn", () => {
    const rows = [row(0, 1, 1), row(1, 1, 4), row(2, 2, 2), row(3, 3, 2), row(4, 4, 4), row(5, 0, 1), row(6, "D", 4), row(7, 2, 0)];
    const h = quadrantHitRate(rows);
    expect(h.n).toBe(5);
    expect(h.hits).toBe(3);
    expect(h.rate).toBeCloseTo(0.6, 10);
    expect(h.byStage[1]).toEqual({ n: 2, rate: 0.5 });
    expect(h.byStage[3]).toEqual({ n: 1, rate: 0 });
  });

  it("độ ổn định: đổi giai đoạn mỗi năm, trung vị độ dài đoạn, tỉ lệ bước nhảy", () => {
    const rows = [...Array.from({ length: 26 }, (_, i) => row(i, 1, 1)), ...Array.from({ length: 26 }, (_, i) => row(26 + i, 2, 2, i === 0 ? ["jump:1→2"] : []))];
    const s = stability([rows]);
    expect(s.years).toBe(1);
    expect(s.changesPerYear).toBe(1);
    expect(s.medianRunWeeks).toBe(26);
    expect(s.jumpShare).toBeCloseTo(1 / 52, 10);
  });

  it("hàng rào tập khóa: nến, chỉ số, nhãn hoặc khoảng chấm từ 2025-01-01 đều bị từ chối", () => {
    const bars = cycleBars(1), index = flatIndex(bars);
    const late = [...bars, { ...bars[bars.length - 1], date: "2025-01-02" }];
    expect(() => runStructureDevCheck([{ symbol: "X", bars: late }], index)).toThrow(/tập khóa/);
    expect(() => runStructureDevCheck([{ symbol: "X", bars }], [...index, { ...index[0], date: "2025-03-03" }])).toThrow(/tập khóa/);
    expect(() => runStructureDevCheck([{ symbol: "X", bars }], index, { labels: [{ symbol: "X", date: "2025-06-06", stage: 2 }] })).toThrow(/tập khóa/);
    expect(() => runStructureDevCheck([{ symbol: "X", bars }], index, { range: { from: "2013-01-01", to: "2025-12-31" } })).toThrow(/tập khóa/);
  });

  it("chạy trên chuỗi giả lập: báo cáo MÔ TẢ, chưa đủ dữ liệu khi thiếu nhãn; nhãn trùng mô hình cho kappa = 1", () => {
    const universe = [1, 2, 3].map((seed) => ({ symbol: `S${seed}`, bars: cycleBars(seed) }));
    const index = flatIndex(universe[0].bars);
    const r = runStructureDevCheck(universe, index);
    expect(r.evidence).toBe("MÔ TẢ");
    expect(r.verdict).toBe("CHƯA ĐỦ DỮ LIỆU");
    expect(r.reasons.join(" ")).toContain("chưa có nhãn");
    expect(r.hitRate.n).toBeGreaterThan(100);
    expect(r.hitRate.rate).toBeGreaterThanOrEqual(0);
    expect(r.hitRate.rate).toBeLessThanOrEqual(1);
    expect(r.stability.changesPerYear).toBeGreaterThan(0);
    expect(Object.keys(r.transitions).length).toBeGreaterThan(0);
    for (const row of Object.values(r.transitions)) expect(Object.values(row).reduce((s, v) => s + v, 0)).toBeCloseTo(1, 10);
    expect(r.forward[2].raw.n).toBeGreaterThan(0);

    // nhãn chép đúng giai đoạn mô hình → kappa = 1
    const one = analyzeStructure({ symbol: "S1", bars: universe[0].bars, index });
    const labels: UserLabel[] = one.stages
      .filter((s) => (s.stage === 1 || s.stage === 2 || s.stage === 3 || s.stage === 4) && s.date >= DEV_RANGE.from)
      .slice(0, 60).map((s) => ({ symbol: "S1", date: s.date, stage: s.stage as 1 | 2 | 3 | 4 }));
    const withL = runStructureDevCheck(universe, index, { labels });
    expect(withL.kappa?.n).toBe(labels.length);
    expect(withL.kappa?.value).toBeCloseTo(1, 10);
  });

  it("CSV nhãn: đọc bỏ dòng trống hoặc sai; mẫu gán nhãn lặp lại được và nằm trong tập dev", () => {
    const l = parseLabelsCsv("symbol,date,stage\nfpt,2016-03-04,2\nVNM,2016-03-04,\nHPG,2017-01-06,5\nSSI,2018-02-02,4\n");
    expect(l).toEqual([{ symbol: "FPT", date: "2016-03-04", stage: 2 }, { symbol: "SSI", date: "2018-02-02", stage: 4 }]);
    const weeks = { B: ["2012-06-01", "2014-01-03", "2015-01-02", "2016-01-01", "2021-01-08"], A: ["2013-05-03", "2019-12-27"] };
    const t1 = labelTemplate(weeks, 2), t2 = labelTemplate(weeks, 2);
    expect(t1).toBe(t2);
    const lines = t1.trim().split("\n");
    expect(lines[0]).toBe("symbol,date,stage");
    expect(lines.slice(1).map((x) => x.split(",")[0])).toEqual(["A", "A", "B", "B"]);
    for (const x of lines.slice(1)) { const d = x.split(",")[1]; expect(d >= DEV_RANGE.from && d <= DEV_RANGE.to).toBe(true); }
  });
});
