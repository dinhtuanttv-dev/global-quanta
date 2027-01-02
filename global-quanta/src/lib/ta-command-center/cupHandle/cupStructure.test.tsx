// SN5-C (16/12/2026): CAN SLIM cốc v2 — bậc Chuẩn O'Neil VÀ bậc Mở rộng, ở MỌI trạng thái (mô hình thay đổi theo phiên),
// chart vẫn giữ đủ cấu trúc như bảng (CupHandleSketch): đường cốc, các điểm mốc, giai đoạn, tay cầm, pivot, phá vỡ; nhãn bậc.
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import fixtures from "./cupFixtures.json";
import type { NoteModel } from "../../../hooks/usePatternNotes";
import type { CompactBar } from "../../../hooks/usePatterns";
import type { CupGeometry, CupStatus, CupTier } from "./cupGeometry";
import type { SceneItem } from "../chart/scene";
import { cupHandleSceneItems } from "../chart/cupHandleScene";
import CupHandleSketch from "../../../components/MainTabs/TaVnIndex/cup/CupHandleSketch";

const of = <K extends SceneItem["kind"]>(items: SceneItem[], k: K) => items.filter((i) => i.kind === k) as Extract<SceneItem, { kind: K }>[];
const STATUSES: CupStatus[] = ["SETUP", "WEAK_BREAKOUT", "BREAKOUT", "POST_BREAKOUT", "EXTENDED", "TARGET", "FAILED"];
const TIERS: [CupTier, string][] = [["oneil", "Chuẩn O'Neil"], ["extended", "Mở rộng"]];
const bo = fixtures.breakout as unknown as { note: NoteModel; bars: CompactBar[] };
const fm = fixtures.forming as unknown as { note: NoteModel; bars: CompactBar[] };
const cases: { name: string; cup: CupGeometry; bars: CompactBar[]; plan: NoteModel["plan"] }[] = [];
for (const [tier, tierLabel] of TIERS) {
  for (const status of STATUSES) cases.push({ name: `${tier} ${status}`, cup: { ...bo.note.cup!, status, tier, tierLabel }, bars: bo.bars, plan: bo.note.plan });
  cases.push({ name: `${tier} FORMING`, cup: { ...fm.note.cup!, tier, tierLabel }, bars: fm.bars, plan: null });
}
const ohlcv = (b: CompactBar[]) => b.map(([date, open, high, low, close, volume]) => ({ date, open, high, low, close, volume }));
const count = (html: string, s: string) => html.split(s).length - 1;

describe("Cốc v2: hai bậc × mọi trạng thái giữ đủ cấu trúc", () => {
  for (const c of cases) {
    it(c.name, () => {
      const dates = c.bars.map((b) => b[0]), cup = c.cup;
      const items = cupHandleSceneItems(cup, dates, c.plan ? { stop: c.plan.stop, target: c.plan.target, buyZoneTop: null } : null);
      const html = renderToStaticMarkup(<CupHandleSketch bars={ohlcv(c.bars)} cup={cup} ticker="ABC" plan={c.plan ? { entry: c.plan.entry!, stop: c.plan.stop!, target: c.plan.target! } : null} />);
      // đường cốc qua 3 mốc
      const curve = of(items, "poly").find((p) => p.width === 2)!;
      expect(count(html, 'data-testid="cup-curve"')).toBe(1);
      expect(curve.points[0].t).toBe(cup.leftLip.date);
      expect(curve.points[curve.points.length - 1].t).toBe(cup.rightLip.date);
      expect(curve.points.some((p) => p.t === cup.cupLow.date)).toBe(true);
      // giai đoạn = bảng; tay cầm = bảng; phá vỡ = bảng
      expect(of(items, "band")).toHaveLength(count(html, 'data-stage="') - count(html, 'data-stage="5"'));
      expect(of(items, "segment").filter((s) => s.color === "#fbbf24")).toHaveLength(count(html, 'data-testid="cup-handle"') ? 2 : 0);
      expect(of(items, "ring").filter((r) => r.glow)).toHaveLength(count(html, 'data-testid="cup-breakout"'));
      // điểm mốc + pivot + bậc
      const nodes = of(items, "poly").find((p) => p.nodeLabels)!;
      expect(nodes.nodeLabels).toEqual(["Môi trái", "Đáy cốc", cup.status === "FORMING" ? "Hiện tại" : "Môi phải", ...(cup.handleLow ? ["Đáy tay cầm"] : [])]);
      expect(of(items, "hline").some((h) => h.price === cup.pivot)).toBe(true);
      expect(of(items, "note")[0].text).toContain(`(${cup.tierLabel})`);
    });
  }
});

describe("T-342 — Bộ lọc vẽ giống chart", () => {
  const draw = (drawV2?: boolean) => renderToStaticMarkup(<CupHandleSketch bars={ohlcv(fm.bars)} cup={fm.note.cup as CupGeometry} ticker="ABC" plan={null} {...(drawV2 === undefined ? {} : { drawV2 })} />);
  const curve = (html: string) => /<polyline points="([^"]*)"[^>]*data-testid="cup-curve"/.exec(html)![1].split(" ");

  it("cờ tắt: y như không truyền; cờ bật: đường cốc là chữ U đơn điệu hai bên đáy", () => {
    expect(draw(false)).toBe(draw());
    const ys = curve(draw(true)).map((q) => Number(q.split(",")[1]));
    const bottom = ys.indexOf(Math.max(...ys));
    expect(bottom).toBeGreaterThan(0);
    expect(ys.slice(1, bottom + 1).every((v, i) => v >= ys[i])).toBe(true);
    expect(ys.slice(bottom + 1).every((v, i) => v <= ys[bottom + i])).toBe(true);
  });
});
