// SN5-C: chart (patternSketchSceneItems) vẽ ĐÚNG những gì bảng (PatternSketch) vẽ cho CAN SLIM cũ + Base Breakout —
// đếm phần tử trên SVG thật của bảng và so với chart, rồi so toạ độ (ngày, giá) từng hình.
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import PatternSketch from "../../../components/MainTabs/TaVnIndex/PatternSketch";
import { patternSketchGeometry } from "./patternSketchGeometry";
import { patternSketchSceneItems } from "../chart/patternSketchScene";
import type { SceneItem } from "../chart/scene";
import { SKETCH_CASES, day } from "./patternSketchFixtures";

const count = (html: string, s: string) => html.split(s).length - 1;
const of = <K extends SceneItem["kind"]>(items: SceneItem[], k: K) => items.filter((i) => i.kind === k) as Extract<SceneItem, { kind: K }>[];
const build = (name: keyof typeof SKETCH_CASES) => {
  const c = SKETCH_CASES[name], g = patternSketchGeometry(c.bars, c.result, c.strategy)!;
  return { c, g, items: patternSketchSceneItems(g, c.bars), html: renderToStaticMarkup(<PatternSketch bars={c.bars} result={c.result} strategy={c.strategy} />) };
};

describe("CAN SLIM cũ + Base Breakout: chart = bảng bộ lọc", () => {
  for (const name of Object.keys(SKETCH_CASES) as (keyof typeof SKETCH_CASES)[]) {
    it(`${name}: số điểm sóng / A-B, nửa đường cốc, tay cầm, hộp nền, mua sớm, mức giá bằng SVG của bảng`, () => {
      const { g, items, html } = build(name);
      expect(of(items, "ring")).toHaveLength(count(html, "<circle"));
      expect(of(items, "future")).toHaveLength(count(html, 'stroke-dasharray="6 4"') * 2);
      expect(of(items, "zone").filter((z) => z.dash?.join(" ") === "3 2")).toHaveLength(count(html, 'stroke-dasharray="3 2"'));
      expect(of(items, "zone").filter((z) => z.label?.text === "Nền giá 10 phiên")).toHaveLength(count(html, 'opacity="0.12" stroke="#0284c7"'));
      expect(of(items, "text").filter((t) => t.label.text === "◆ mua sớm")).toHaveLength(count(html, 'l5,5 l-5,5 l-5,-5 z'));
      // mỗi mức có nhãn ở nến cuối (bảng: cột nhãn bên phải); dải vàng hợp lưu có thêm đường giữa như bảng
      for (const l of g.levels) expect(of(items, "text").find((t) => t.label.text === l.label)?.t, l.label).toBe(SKETCH_CASES[name].bars[g.to].date);
      expect(of(items, "hline").map((h) => h.price)).toEqual(g.levels.filter((l) => !l.band || l.color === "#d97706").map((l) => l.price));
      expect(of(items, "hline").every((h) => h.label === undefined)).toBe(true);
    });
  }
  it("CAN SLIM cũ: đường cốc qua môi trái → đáy → môi phải; tay cầm môi phải → nến cuối; hợp lưu từ môi phải", () => {
    const { c, items } = build("camslimFull"), p = c.result.pattern!;
    const [a, b] = of(items, "future");
    expect([a.from, a.points[0].k, a.points[0].price]).toEqual([p.leftLipDate, 0, p.leftLip]);
    expect([a.points[a.points.length - 1].k, a.points[a.points.length - 1].price]).toEqual([40, p.cupLow]);
    expect([b.points[b.points.length - 1].k, b.points[b.points.length - 1].price]).toEqual([80, p.rightLip]);
    const h = of(items, "zone").find((z) => z.label?.text === "Tay cầm")!;
    expect([h.t1, h.t2, h.top, h.bottom]).toEqual([p.rightLipDate, day(259), p.rightLip, p.handleLow]);
    const cf = of(items, "zone").find((z) => z.top === c.result.handle!.best!.high)!;
    expect([cf.t1, cf.bottom]).toEqual([p.rightLipDate, c.result.handle!.best!.low]);
  });
  it("CAN SLIM cũ: 0-1-2-3 + A-B đúng ngày / giá, nhãn số dưới (chẵn) / trên (lẻ)", () => {
    const { c, items } = build("camslimFull"), h = c.result.handle!;
    const rings = of(items, "ring");
    expect(rings.map((r) => [r.t, r.price])).toEqual([...h.wave!.points, h.abc!.A, h.abc!.B].map((q) => [q.date, q.price]));
    expect(of(items, "text").filter((t) => /^[0-3]$/.test(t.label.text)).map((t) => [t.label.text, t.dy])).toEqual([["0", 14], ["1", -8], ["2", 14], ["3", -8]]);
    expect(of(items, "text").find((t) => t.label.text === "◆ mua sớm")!.price).toBe(h.earlyEntry!.price);
  });
  it("Base Breakout: hộp nền đúng ngày / giá, POC + VAH", () => {
    const { c, items } = build("base"), b = c.result.base!;
    const z = of(items, "zone").find((x) => x.label?.text === "Nền giá 10 phiên")!;
    expect([z.t1, z.t2, z.top, z.bottom]).toEqual([b.fromDate, b.toDate, b.high, b.low]);
    expect(of(items, "text").map((t) => t.label.text)).toEqual(expect.arrayContaining(["POC 106", "VAH 108", "Pivot 108"]));
  });
});
