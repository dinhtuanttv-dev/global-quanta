// SN5-B: chart (sepaSceneItems) vẽ ĐÚNG những gì bảng SEPA (SepaSketch) vẽ — đếm phần tử trên SVG thật của bảng và so với chart,
// rồi so toạ độ (ngày, giá) từng hình.
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import SepaSketch from "../../../components/MainTabs/TaVnIndex/SepaSketch";
import { sepaGeometry } from "./sepaGeometry";
import { sepaSceneItems } from "../chart/sepaScene";
import type { SceneItem } from "../chart/scene";
import { SEPA_CASES } from "./sepaFixtures";

const svgCount = (html: string, testId: string) => (html.match(new RegExp(`data-testid="${testId}"`, "g")) ?? []).length;
const of = <K extends SceneItem["kind"]>(items: SceneItem[], k: K) => items.filter((i) => i.kind === k) as Extract<SceneItem, { kind: K }>[];

describe("SEPA: chart = bảng bộ lọc", () => {
  for (const [name, c] of Object.entries(SEPA_CASES)) {
    it(`${name}: số nhịp VCP, dấu phá vỡ, phiên KL cạn kiệt bằng SVG của bảng`, () => {
      const html = renderToStaticMarkup(<SepaSketch bars={c.bars} row={c.row} />);
      const g = sepaGeometry(c.bars, c.row)!, items = sepaSceneItems(g, c.bars);
      expect(of(items, "segment")).toHaveLength(svgCount(html, "sepa-contraction"));
      expect(of(items, "text").filter((t) => t.label.text === "▲")).toHaveLength(svgCount(html, "sepa-breakout-mark"));
      expect(of(items, "ring").filter((r) => r.width === 1.4)).toHaveLength(svgCount(html, "sepa-dryup"));
      // mức + vùng mua như bảng
      expect(of(items, "hline").map((h) => h.price)).toEqual(g.levels.filter((l) => !l.band).map((l) => l.price));
      expect(of(items, "zone").some((z) => z.bottom === c.row.pattern!.pivot && z.top === c.row.pattern!.pivot! * 1.05)).toBe(true);
    });
  }
  it("nhãn mức (pivot, dừng lỗ, mục tiêu, vùng mua) neo ở nến cuối — không ẩn khi nến đầu khung trôi khỏi khung nhìn", () => {
    const { bars, row } = SEPA_CASES.vcp, g = sepaGeometry(bars, row)!, items = sepaSceneItems(g, bars);
    const last = bars[g.to].date;
    for (const l of g.levels) {
      const t = of(items, "text").find((x) => x.label.text === l.label);
      expect(t, l.label).toBeDefined();
      expect(t!.t).toBe(last);
    }
    expect(of(items, "hline").every((h) => h.label === undefined)).toBe(true);
  });
  it("VCP: đoạn đỉnh → đáy đúng ngày + giá, nhịp cuối nét liền; ▲ ở phiên phá vỡ", () => {
    const { bars, row } = SEPA_CASES.vcp, items = sepaSceneItems(sepaGeometry(bars, row)!, bars);
    expect(of(items, "segment").map((s) => [s.a.t, s.a.price, s.b.t, s.b.price, s.dash ?? null]))
      .toEqual(row.pattern!.details!.thu_hep_chi_tiet!.map((t, k) => [t.ngay_dinh, t.dinh, t.ngay_day, t.day, k === 1 ? null : [5, 3]]));
    expect(of(items, "text").find((t) => t.label.text === "▲")!.t).toBe(row.pattern!.breakout!.ngay_pha_vo);
    expect(of(items, "text").map((t) => t.label.text)).toEqual(expect.arrayContaining(["T1 −14,2%", "T2 −6,1%"]));
  });
  it("cốc–tay cầm: Bézier qua đỉnh trái → đáy cốc → vành phải, đúng số phiên giảm / hồi; hộp tay cầm vành phải → stopRef", () => {
    const { bars, row } = SEPA_CASES.cup, items = sepaSceneItems(sepaGeometry(bars, row)!, bars);
    const [left, right] = of(items, "future");
    const base = bars.findIndex((b) => b.date === row.pattern!.baseStart);
    expect(left.from).toBe(bars[base].date);
    expect([left.points[0], left.points[left.points.length - 1]]).toEqual([{ k: 0, price: 112 }, { k: 30, price: 96 }]);
    expect(right.points[right.points.length - 1]).toEqual({ k: 85, price: 108 });
    const h = of(items, "zone").find((z) => z.label?.text === "Tay cầm")!;
    expect([h.t1, h.top, h.bottom]).toEqual([bars[base + 85].date, 108, 97]);
  });
  it("3-C: vùng cheat = so_phien_tam_ngung phiên cuối, pivot → stopRef", () => {
    const { bars, row } = SEPA_CASES.cheat, items = sepaSceneItems(sepaGeometry(bars, row)!, bars);
    const z = of(items, "zone").find((x) => x.stroke === "#d97706")!;
    expect([z.t1, z.t2, z.top, z.bottom]).toEqual([bars[bars.length - 9].date, bars[bars.length - 1].date, 106, 97]);
    expect(of(items, "text").some((t) => t.label.text === "Vùng cheat 3-C")).toBe(true);
  });
  it("nền phẳng: hộp đầu nền → nến cuối; khoanh đúng các phiên KL cạn kiệt", () => {
    const { bars, row } = SEPA_CASES.flat, g = sepaGeometry(bars, row)!, items = sepaSceneItems(g, bars);
    const z = of(items, "zone").find((x) => x.stroke === "#0284c7")!;
    expect([z.t1, z.t2]).toEqual([row.pattern!.baseStart, bars[bars.length - 1].date]);
    expect(of(items, "ring").filter((r) => r.width === 1.4).map((r) => r.t)).toEqual(bars.slice(250).map((b) => b.date));
  });
});
