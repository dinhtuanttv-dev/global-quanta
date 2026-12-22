// SN5-D: chart (wyckoffConvergenceSceneItems) vẽ ĐÚNG những gì bảng phụ Hợp lưu (WyckoffSketch) vẽ, trên chuỗi nến THẬT —
// đếm phần tử trên SVG thật của bảng và so với chart, rồi so ngày / giá của range, sự kiện, lần mua, mức giá.
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import WyckoffSketch from "../../../components/MainTabs/TaVnIndex/WyckoffSketch";
import { convergenceModel } from "./convergenceModel";
import { wyckoffGeometry } from "./wyckoffGeometry";
import { wyckoffConvergenceSceneItems } from "../chart/wyckoffConvergenceScene";
import type { SceneItem } from "../chart/scene";
import { BENCH, CONV_CASES } from "./convergenceTestData";

const count = (html: string, s: string) => html.split(s).length - 1;
const of = <K extends SceneItem["kind"]>(items: SceneItem[], k: K) => items.filter((i) => i.kind === k) as Extract<SceneItem, { kind: K }>[];
const build = (t: keyof typeof CONV_CASES) => {
  const m = convergenceModel(CONV_CASES[t].bars, BENCH, CONV_CASES[t].buy)!, g = wyckoffGeometry(m.window, m.w, m.conv)!;
  return { m, g, items: wyckoffConvergenceSceneItems(g, m), html: renderToStaticMarkup(<WyckoffSketch bars={m.window} w={m.w} conv={m.conv} obs={m.obs} fvgs={m.fvgs} ticker={t} />) };
};

describe("Hợp lưu (Wyckoff): chart = bảng phụ chuyên sâu", () => {
  const totals = { events: 0, phases: 0, ob: 0, fvg: 0, line: 0, zone: 0, done: 0 };
  for (const t of Object.keys(CONV_CASES) as (keyof typeof CONV_CASES)[]) {
    it(`${t}: số sự kiện, dải pha, OB, FVG, Creek/ICE, vùng hợp lưu, lần mua bằng SVG của bảng`, () => {
      const { m, g, items, html } = build(t);
      const n = {
        events: count(html, "<circle") - 1, phases: count(html, 'data-testid="sketch-phase-'), ob: count(html, 'stroke-opacity="0.5" stroke-width="0.8"'),
        fvg: count(html, 'stroke-opacity="0.7" stroke-dasharray="2 2" stroke-width="0.8"'), line: count(html, 'stroke-dasharray="6 3"'), zone: count(html, 'opacity="0.22"'), done: count(html, "l5,6 l-5,6"),
      };
      expect(of(items, "ring")).toHaveLength(n.events);
      expect(of(items, "band")).toHaveLength(n.phases);
      expect(of(items, "zone").filter((z) => !z.dash && z.stroke)).toHaveLength(n.ob);
      expect(of(items, "zone").filter((z) => z.dash?.join(" ") === "2 2")).toHaveLength(n.fvg);
      expect(of(items, "poly")).toHaveLength(n.line);
      expect(of(items, "zone").filter((z) => !z.stroke && z.t2 === null)).toHaveLength(n.zone);
      expect(of(items, "text").filter((x) => x.label.text.startsWith("◆ L"))).toHaveLength(n.done);
      for (const k of Object.keys(totals) as (keyof typeof totals)[]) totals[k] += n[k];
      // sự kiện: đúng ngày / giá / tên; chờ xác nhận = vòng nét đứt + "?"
      expect(of(items, "ring").map((r) => [r.t, r.price, !!r.dashed])).toEqual(g.events.map((v) => [v.e.date, v.e.price, v.pending]));
      // range đúng biên; mức giá có nhãn ở nến cuối, không nhãn trên đường
      const rz = of(items, "zone").find((z) => z.dash?.join(" ") === "4 3")!;
      expect([rz.top, rz.bottom]).toEqual([m.w.rangeHigh, m.w.rangeLow]);
      for (const l of g.levels) expect(of(items, "text").find((x) => x.label.text === l.label)?.t, l.label).toBe(m.window[g.to].date);
      expect(of(items, "hline").map((h) => h.price)).toEqual(g.levels.filter((l) => !l.band).map((l) => l.price));
    });
  }
  it("mẫu phủ đủ loại phần tử (không đạt nhờ đếm 0 = 0)", () => {
    for (const [k, v] of Object.entries(totals)) expect(v, k).toBeGreaterThan(0);
  });
});
