// T-333: điểm không chạm biên không được đánh số; biên liền giữa điểm chạm, đứt phần kéo thêm; không có `touch` thì y như cũ.
import { describe, expect, it } from "vitest";
import { boundaryParts, clearLineLabel, touchCounts, touchLabels } from "./boundaryTouch";
import { patternFullSceneItems } from "../chart/patternFullScene";
import { day, pattern } from "./fixtures";
import { actualSketch, notePrimitives, noteSceneItems } from "../patternNotes/noteScene";
import type { NoteBar, NoteModel } from "../../../hooks/usePatternNotes";

const dates = Array.from({ length: 60 }, (_, i) => day(i));
const raw = [["Đáy 1", 5, 1582, true], ["Đỉnh 1", 13, 1933, true], ["Đáy 2", 17, 1776, false], ["Đỉnh 2", 18, 1895, true],
  ["Đáy 3", 23, 1651, true], ["Đỉnh 3", 29, 1874, true], ["Đáy 4", 35, 1677, true]] as const;
const points = raw.map(([name, i, price, touch]) => ({ name, i, date: day(i), price, touch }));
const plain = points.map(({ touch: _touch, ...p }) => p);
const lines = [{ name: "Biên trên", i0: 5, p0: 1962, i1: 35, p1: 1852, d0: day(5), d1: day(35) }, { name: "Biên dưới", i0: 5, p0: 1582, i1: 35, p1: 1677, d0: day(5), d1: day(35) }];
const build = (pts: typeof plain) => patternFullSceneItems(pattern({ startDate: day(5), endDate: day(35), points: pts, lines, breakout: null }), dates);
const nodes = (items: ReturnType<typeof build>) => items.find((x) => x.kind === "poly" && x.nodeLabels) as Extract<ReturnType<typeof build>[number], { kind: "poly" }>;
const segments = (items: ReturnType<typeof build>) => items.filter((x) => x.kind === "segment") as Extract<ReturnType<typeof build>[number], { kind: "segment" }>[];

describe("T-333 — điểm chạm biên", () => {
  it("đánh số lại điểm chạm, điểm trong hình để trống; đếm số lần chạm", () => {
    expect(touchLabels(points)).toEqual(["Đáy 1", "Đỉnh 1", "", "Đỉnh 2", "Đáy 2", "Đỉnh 3", "Đáy 3"]);
    expect(touchCounts(points)).toEqual({ upper: 3, lower: 3 });
  });

  it("không có `touch`: nhãn, đoạn biên và hình vẽ giữ nguyên", () => {
    expect(touchLabels(plain)).toEqual(plain.map((p) => p.name));
    expect(touchCounts(plain)).toBeNull();
    const items = build(plain);
    expect(nodes(items).nodeLabels).toEqual(plain.map((p) => p.name));
    expect(nodes(items).nodeDots).toBeUndefined();
    expect(segments(items)).toHaveLength(2);
    expect(segments(items).every((s) => !s.dash)).toBe(true);
  });

  it("chart: chấm cho điểm trong hình; biên trên đứt từ đầu đường tới đỉnh chạm đầu tiên", () => {
    const items = build(points);
    expect(nodes(items).nodeLabels).toEqual(["Đáy 1", "Đỉnh 1", "", "Đỉnh 2", "Đáy 2", "Đỉnh 3", "Đáy 3"]);
    expect(nodes(items).nodeDots).toEqual([false, false, true, false, false, false, false]);
    const up = segments(items).filter((s) => s.a.price > 1800);
    expect(up.map((s) => [s.a.t, s.b.t, !!s.dash])).toEqual([[day(5), day(13), true], [day(13), day(29), false], [day(29), day(35), true]]);
    // Biên dưới chạm ở cả hai đầu -> một đoạn liền.
    expect(segments(items).filter((s) => s.a.price < 1700)).toHaveLength(1);
  });

  it("đường không phải biên (viền cổ) không bị cắt", () => {
    const a = { t: day(0), price: 10 }, b = { t: day(40), price: 12 };
    expect(boundaryParts("Viền cổ", a, b, points, (t) => dates.indexOf(t), (d) => d)).toEqual([{ a, b, extended: false }]);
  });

  it("nhãn tên biên tránh nhãn đáy / đỉnh nằm đúng đầu đường", () => {
    expect(clearLineLabel(14, day(5), 1582, points)).toBe(27);
    expect(clearLineLabel(-8, day(13), 1933, points)).toBe(-21);
    expect(clearLineLabel(-8, day(5), 1962, points)).toBe(-8);
    expect(clearLineLabel(-8, day(5), 1582, points)).toBe(-8);
  });
});

describe("T-333 — Smart Note", () => {
  const bars: NoteBar[] = dates.map((d) => [d, 1700, 1960, 1550, 1700, 1]);
  const model = (pts: typeof plain) => ({
    id: "x", source: "patterns", sourceLabel: "Pattern Scanner", template: "SYM_TRIANGLE", title: "Tam giác đối xứng", timeframe: "D", dir: "bear", connect: true,
    window: { from: day(5), to: day(35) }, points: pts.map((p) => ({ label: p.name, date: p.date, price: p.price, ...("touch" in p ? { touch: p.touch as boolean } : {}) })),
    lines: lines.map((l) => ({ label: l.name, a: { date: l.d0, price: l.p0 }, b: { date: l.d1, price: l.p1 } })), zones: [], levels: [], ratios: [], checks: [],
  }) as unknown as NoteModel;
  const texts = (m: NoteModel) => notePrimitives(m, day(59)).flatMap((x) => (x.toolType === "shape" && x.kind === "text" ? [x.text] : []));

  it("vẽ lên chart / lưu hình: không đánh số điểm trong hình, biên cắt tại điểm chạm", () => {
    const m = model(points), items = noteSceneItems(m, dates);
    const halo = items.find((x) => x.kind === "poly" && x.nodeLabels) as Extract<(typeof items)[number], { kind: "poly" }>;
    expect(halo.nodeLabels).toEqual(["Đáy 1", "Đỉnh 1", "", "Đỉnh 2", "Đáy 2", "Đỉnh 3", "Đáy 3"]);
    expect(items.filter((x) => x.kind === "segment")).toHaveLength(4);
    expect(texts(m)).toEqual(["Đáy 1", "Đỉnh 1", "Đỉnh 2", "Đáy 2", "Đỉnh 3", "Đáy 3"]);
    const s = actualSketch(m, bars)!;
    expect(s.points.filter((p) => p.inner).map((p) => p.label)).toEqual([""]);
    expect(s.lines.map((l) => !!l[4])).toEqual([true, false, true, false]);
  });

  it("không có `touch`: hai đường nguyên, đủ bảy nhãn", () => {
    const m = model(plain);
    expect(noteSceneItems(m, dates).filter((x) => x.kind === "segment")).toHaveLength(2);
    expect(texts(m)).toHaveLength(7);
    expect(actualSketch(m, bars)!.lines.every((l) => l.length === 4)).toBe(true);
  });
});
