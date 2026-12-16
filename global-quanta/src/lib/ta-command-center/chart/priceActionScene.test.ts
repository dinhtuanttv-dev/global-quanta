// @vitest-environment node
// PA3: lớp vẽ Price Action — biên vùng theo từng phiên (không nhìn trước), chỉ vẽ mẫu nến tại vùng / cùng chiều xu hướng,
// setup = đúng các setup mà tab Price Action hiển thị, mức nhất quán (F4).
import { describe, expect, it } from "vitest";
import { analyzeMarketPriceAction } from "../../price-action/market.ts";
import { paParityBars } from "../../price-action/paParityFixture.ts";
import { buildPaView, setupLevelsConsistent } from "../../price-action/view.ts";
import { zoneBoundsAt, zoneStateAt, zoneRoleAt } from "../../price-action/zones.ts";
import { PA_LAYER_LABEL_LEAD, PA_LAYER_MARK_BARS, PA_LAYER_ZONE_LABELS, PATTERN_SHORT, patternWorthDrawing, priceActionSceneItems, zoneSegments } from "./priceActionScene";
import type { SceneItem } from "./scene";

const SEEDS = Array.from({ length: 30 }, (_, k) => k + 1);
const runSeed = (seed: number, closed = true) => {
  const bars = paParityBars(seed, 20_000);
  const result = analyzeMarketPriceAction({ bars, ticker: "XYZ", priceBasis: "ADJUSTED_CUMULATIVE", venue: "HOSE", closed })!;
  const view = buildPaView(result, bars, closed, 0.07);
  return { bars, result, view, dates: bars.map((b) => b.date) };
};
const ofKind = <K extends SceneItem["kind"]>(items: SceneItem[], k: K) => items.filter((x): x is Extract<SceneItem, { kind: K }> => x.kind === k);

describe("zoneSegments — biên vùng theo từng phiên", () => {
  it("mỗi phiên trong một đoạn có đúng biên đã biết tại phiên đó, vùng đang hiệu lực, cùng vai trò", () => {
    let checked = 0, multi = 0;
    for (const seed of SEEDS) {
      const { result } = runSeed(seed);
      const i = result.trend.asOfIndex;
      for (const zone of result.zones) {
        const segs = zoneSegments(zone, i);
        if (segs.length > 1) multi++;
        for (const g of segs) {
          const to = g.to ?? i;
          expect(g.from).toBeGreaterThanOrEqual(zone.confirmedIndex);
          for (let k = g.from; k <= to; k++) {
            const b = zoneBoundsAt(zone, k)!;
            expect([b.low, b.high]).toEqual([g.low, g.high]);
            expect(["active", "flipped"]).toContain(zoneStateAt(zone, k));
            expect(zoneRoleAt(zone, k)).toBe(g.role);
            checked++;
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(1000);
    // Có vùng đổi biên / vai trò giữa chừng -> kiểm được việc cắt đoạn (không chỉ một hộp từ đầu tới cuối).
    expect(multi).toBeGreaterThan(0);
  });
  it("cắt từ fromIndex; vùng chưa xác nhận tại asOf thì không có đoạn", () => {
    const { result } = runSeed(3);
    const i = result.trend.asOfIndex;
    const z = result.zones.find((x) => zoneSegments(x, i).length > 0)!;
    expect(zoneSegments(z, i, i).every((g) => g.from === i)).toBe(true);
    expect(zoneSegments(z, z.confirmedIndex - 1)).toEqual([]);
  });
});

describe("priceActionSceneItems", () => {
  it("rỗng khi không có kết quả / không có nến chart", () => {
    const { result, bars, view, dates } = runSeed(5);
    expect(priceActionSceneItems(null, bars, view, dates)).toEqual([]);
    expect(priceActionSceneItems(result, bars, null, dates)).toEqual([]);
    expect(priceActionSceneItems(result, bars, view, [])).toEqual([]);
  });

  it("hộp vùng: chỉ các vùng tab đang liệt kê, đoạn cuối kéo tới mép phải, biên đoạn cuối = biên trong tab", () => {
    for (const seed of SEEDS) {
      const { result, bars, view, dates } = runSeed(seed);
      const zones = ofKind(priceActionSceneItems(result, bars, view!, dates), "zone");
      const open = zones.filter((z) => z.t2 == null);
      expect(open.length).toBe(view!.zones.length);
      const want = view!.zones.map((z) => [z.low, z.high].join("|")).sort();
      expect(open.map((z) => [z.bottom, z.top].join("|")).sort()).toEqual(want);
      for (const z of zones) expect(z.bottom).toBeLessThanOrEqual(z.top);
      // Nhãn vùng: chỉ PA_LAYER_ZONE_LABELS vùng gần giá nhất, đặt ở biên trên.
      const zl = ofKind(priceActionSceneItems(result, bars, view!, dates), "text").filter((t) => /^(HT|KC)/.test(t.label.text));
      expect(zl.length).toBe(Math.min(PA_LAYER_ZONE_LABELS, view!.zones.length));
      for (const t of zl) expect(view!.zones.slice(0, PA_LAYER_ZONE_LABELS).some((z) => z.high === t.price)).toBe(true);
    }
  });

  it("nhãn đỉnh / đáy: HH/HL/LH/LL (EH/EL khi ngang) đặt đúng giá đỉnh / đáy", () => {
    const { result, bars, view, dates } = runSeed(7);
    const texts = ofKind(priceActionSceneItems(result, bars, view!, dates), "text").filter((t) => ["HH", "HL", "LH", "LL", "EH", "EL"].includes(t.label.text));
    expect(texts.length).toBeGreaterThan(0);
    for (const t of texts) {
      const s = result.swings.find((x) => x.originDate === t.t && x.price === t.price);
      expect(s).toBeDefined();
      expect(t.dy! < 0).toBe(s!.kind === "high");
    }
  });

  it("dấu mẫu nến: chỉ mẫu tại vùng / cùng chiều xu hướng trong cửa sổ, và bộ lọc có loại bớt", () => {
    let drawn = 0, inWindow = 0;
    const codes = new Set(Object.values(PATTERN_SHORT));
    for (const seed of SEEDS) {
      const { result, bars, view, dates } = runSeed(seed);
      const i = result.trend.asOfIndex;
      const marks = ofKind(priceActionSceneItems(result, bars, view!, dates), "text").filter((t) => codes.has(t.label.text) && !["HH", "HL", "LH", "LL"].includes(t.label.text));
      const cands = result.patterns.filter((p) => p.confirmedIndex > i - PA_LAYER_MARK_BARS && p.confirmedIndex <= i && p.state !== "invalidated");
      inWindow += cands.length;
      const worth = cands.filter((p) => patternWorthDrawing(p, result, bars));
      drawn += marks.length;
      expect(marks.length).toBe(worth.length);
      for (const m of marks) expect(worth.some((p) => p.confirmedDate === m.t && PATTERN_SHORT[p.id] === m.label.text)).toBe(true);
    }
    expect(drawn).toBeGreaterThan(0);
    expect(drawn).toBeLessThan(inWindow);
  });

  it("setup: đúng các setup tab hiển thị; đường kích hoạt / cắt lỗ / mục tiêu đúng giá; bán có cắt lỗ trên kích hoạt", () => {
    let pending = 0, bearish = 0, led = 0;
    for (const seed of SEEDS) for (const closed of [true, false]) {
      const { result, bars, view, dates } = runSeed(seed, closed);
      const items = priceActionSceneItems(result, bars, view!, dates);
      const lines = ofKind(items, "hline").filter((l) => l.t2 == null);
      const labels = ofKind(items, "text").filter((t) => /^(Mua|Bán)/.test(t.label.text));
      const shown = [view!.buy.recent, view!.buy.pending, view!.sell.recent, view!.sell.pending].filter((v) => v != null).map((v) => v!.setup);
      const nLevels = shown.reduce((n, s) => n + (s.entryReference != null ? 1 : 0) + (s.invalidationLevel != null ? 1 : 0) + (s.targetReferences.length ? 1 : 0), 0);
      expect(lines.length).toBe(nLevels);
      expect(labels.length).toBe(nLevels);
      const i = result.trend.asOfIndex;
      for (const s of shown) {
        expect(setupLevelsConsistent(s)).toBe(true);
        const side = s.direction === "bullish" ? "Mua" : "Bán";
        const mine = labels.filter((l) => l.label.text.startsWith(side));
        const entry = mine.find((l) => l.label.text.includes("kích hoạt") && l.price === s.entryReference && l.label.text.includes(PATTERN_SHORT[s.patternId]));
        const stop = mine.find((l) => l.label.text.includes("cắt lỗ") && l.price === s.invalidationLevel);
        expect(entry).toBeDefined();
        expect(stop).toBeDefined();
        if (!entry || !stop) continue;
        expect(lines.some((l) => l.t1 === s.confirmedDate && l.price === s.entryReference)).toBe(true);
        // Nhãn không đứng sau nến mẫu hình, và lùi về trước nến cuối ít nhất PA_LAYER_LABEL_LEAD nến khi mẫu hình quá gần nến cuối.
        const k = bars.findIndex((b) => b.date === entry.t);
        expect(k).toBeLessThanOrEqual(s.confirmedIndex);
        if (s.confirmedIndex > i - PA_LAYER_LABEL_LEAD) { led++; expect(k).toBe(Math.max(0, i - PA_LAYER_LABEL_LEAD)); }
        if (s.direction === "bearish") { bearish++; expect(stop.price).toBeGreaterThan(entry.price); }
        if (s.state === "forming") { pending++; expect(entry.label.text).toContain("(chờ)"); }
      }
    }
    expect(pending).toBeGreaterThan(0);
    expect(bearish).toBeGreaterThan(0);
    expect(led).toBeGreaterThan(0);
  });

  it("▲ / ▼ chỉ cho setup tab đang hiển thị đã kích hoạt; kích hoạt cũ hơn là chấm nhỏ; mũi / chấm chạm đáy (mua) / đỉnh (bán)", () => {
    let glyphs = 0, dots = 0;
    for (const seed of SEEDS) {
      const { result, bars, view, dates } = runSeed(seed);
      const items = priceActionSceneItems(result, bars, view!, dates);
      const shown = [view!.buy.recent, view!.buy.pending, view!.sell.recent, view!.sell.pending].filter((v) => v != null).map((v) => v!.setup);
      const gs = ofKind(items, "glyph");
      expect(gs.length).toBe(shown.filter((s) => s.state === "triggered").length);
      for (const g of gs) {
        const bar = bars.find((b) => b.date === g.t)!;
        expect(g.price).toBe(g.dir === "up" ? bar.low : bar.high);
        expect(shown.some((s) => s.stateDate === g.t && (s.direction === "bullish") === (g.dir === "up"))).toBe(true);
        glyphs++;
      }
      for (const r of ofKind(items, "ring")) {
        const bar = bars.find((b) => b.date === r.t)!;
        const hidden = result.setups.filter((x) => x.stateDate === r.t && x.state === "triggered" && (x.direction === "bullish" ? bar.low : bar.high) === r.price
          && setupLevelsConsistent(x) && !shown.some((y) => y.id === x.id));
        expect(hidden.length).toBeGreaterThan(0);
        dots++;
      }
    }
    expect(glyphs).toBeGreaterThan(0);
    expect(dots).toBeGreaterThan(0);
  });

  it("bỏ phần tử có ngày không có trên chart", () => {
    const { result, bars, view, dates } = runSeed(9);
    const keep = new Set(dates.slice(-30));
    const items = priceActionSceneItems(result, bars, view!, dates.slice(-30));
    expect(items.length).toBeGreaterThan(0);
    for (const it of items) {
      const ds = "t" in it ? [it.t] : "t1" in it ? [it.t1, ...(it.t2 ? [it.t2] : [])] : [];
      for (const d of ds) expect(keep.has(d)).toBe(true);
    }
  });
});
