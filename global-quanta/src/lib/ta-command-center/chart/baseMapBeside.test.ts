// Nền giá + Cấu trúc MTF bật cùng lúc: đọc nhãn là biết lớp nào, nền màu không chồng nhau, một mức chỉ vẽ một lần. Dữ liệu thật MRNA / FPT.
import { describe, expect, it } from "vitest";
import { buildBaseMaps } from "../../quant-core/base-map/frames";
import { FPT, MRNA, PICTURE_DAY, upTo } from "../../quant-core/base-map/testkit";
import { buildStructure3 } from "../../quant-core/mtf3/doc";
import type { Structure3Doc } from "../../../hooks/useStructure3";
import type { OhlcvBar } from "../types";
import { STRIP_PX, structureBesideBaseMap, structureLevelsBesideBaseMap, structureMarksOf } from "./baseMapBeside";
import { DEFAULT_BM_LAYERS, baseMapLevelPrices, baseMapSceneItems, sameLevel } from "./baseMapScene";
import { OverlayPrimitive } from "./OverlayPrimitive";
import type { SceneItem } from "./scene";
import { structure3SceneItems, type StructureMode } from "./structure3Scene";

const OPT = { lastClosed: true, weekClosed: true, priceBasis: "ADJUSTED_CUMULATIVE" };
function both(raw: readonly OhlcvBar[], mode: StructureMode) {
  const bars = [...raw], docs = buildBaseMaps(bars, OPT), mtf = structure3SceneItems(bars, "D", buildStructure3(bars, { elliott: false }) as unknown as Structure3Doc, mode, { v2: true });
  const marks = structureMarksOf(mtf), base = baseMapSceneItems(bars, "D", docs, DEFAULT_BM_LAYERS, { beside: { marks } }), prices = baseMapLevelPrices(bars, "D", docs, DEFAULT_BM_LAYERS);
  return { bars, docs, mtf, marks, base, prices, shown: structureBesideBaseMap(mtf, { prices, stage: true }, bars) };
}
const texts = (items: readonly SceneItem[]) => items.flatMap((it) => ("label" in it && it.label ? [it.label.text] : []));
const CASES = [["MRNA", upTo(MRNA, PICTURE_DAY), "trade"], ["MRNA", upTo(MRNA, PICTURE_DAY), "deep"], ["FPT", FPT, "trade"], ["FPT", FPT, "deep"]] as const;

describe("Nền giá cạnh Cấu trúc MTF", () => {
  it.each(CASES)("%s: mọi nhãn của lớp MTF mang chữ MTF, giai đoạn / pivot / cắt lỗ của Nền giá ghi 'nền giá'", (_n, raw, mode) => {
    const r = both(raw, mode);
    expect(texts(r.shown).length).toBeGreaterThan(0);
    for (const t of texts(r.shown)) expect(t.startsWith("MTF · ")).toBe(true);
    for (const t of texts(r.base).filter((x) => /^(GĐ\d|Pivot \d|Cắt lỗ)/.test(x))) expect(t).toContain("nền giá");
  });
  it.each(CASES)("%s: chỉ một lớp tô nền toàn khung, MTF là vạch mỏng", (_n, raw, mode) => {
    const r = both(raw, mode), bands = (xs: readonly SceneItem[]) => xs.filter((x): x is Extract<SceneItem, { kind: "band" }> => x.kind === "band");
    expect(bands(r.shown).length).toBe(bands(r.mtf).length);
    expect(bands(r.shown).every((b) => b.strip === STRIP_PX)).toBe(true);
    expect(bands(r.base).length).toBeGreaterThan(0);
    expect(bands(r.base).every((b) => b.strip === undefined)).toBe(true);
    // tắt lớp con Giai đoạn của Nền giá thì MTF giữ dải màu của mình
    expect(bands(structureBesideBaseMap(r.mtf, { prices: [], stage: false }, r.bars)).every((b) => b.strip === undefined)).toBe(true);
  });
  it("mức trùng: vẽ một lần, nhãn nói rõ trùng với mức nào của MTF", () => {
    const r = both(upTo(MRNA, PICTURE_DAY), "trade");
    expect(r.marks.some((m) => m.name === "đáy bảo vệ" && sameLevel(m.price, 179.53))).toBe(true);
    expect(texts(r.base)).toContain("Đáy 179,53 = đáy bảo vệ MTF");
    expect(texts(r.shown).some((t) => t.includes("179,53"))).toBe(false);
    for (const it of r.shown) if (it.kind === "hline" && it.t2 === null) expect(r.prices.some((p) => sameLevel(p, it.price))).toBe(false);
  });
  it("hai pivot trùng giá thành một; lệch thì cả hai còn và phân biệt được", () => {
    const bars = [...upTo(MRNA, PICTURE_DAY)], docs = buildBaseMaps(bars, OPT), pivot = docs.D.current!.pivot, t1 = bars[bars.length - 30].date;
    const line = (price: number): SceneItem => ({ kind: "hline", t1, t2: null, price, color: "#FFB020", label: { text: `Pivot ${price}`, color: "#FFB020", priority: 43 } });
    const prices = baseMapLevelPrices(bars, "D", docs, DEFAULT_BM_LAYERS), draw = (p: number) => ({ base: texts(baseMapSceneItems(bars, "D", docs, DEFAULT_BM_LAYERS, { beside: { marks: structureMarksOf([line(p)]) } })), mtf: structureBesideBaseMap([line(p)], { prices, stage: true }, bars) });
    const same = draw(pivot * 1.001), apart = draw(pivot * 0.95);
    expect(same.mtf).toEqual([]);
    expect(same.base).toContain("Pivot nền giá 280,80 = pivot MTF");
    expect(apart.base).toContain("Pivot nền giá 280,80");
    expect(texts(apart.mtf)).toEqual([`MTF · Pivot ${pivot * 0.95}`]);
  });
  it("đứng riêng thì nhãn Nền giá không đổi; đầu vào không bị sửa", () => {
    const r = both(upTo(MRNA, PICTURE_DAY), "trade"), before = JSON.stringify(r.mtf);
    structureBesideBaseMap(r.mtf, { prices: r.prices, stage: true }, r.bars);
    expect(JSON.stringify(r.mtf)).toBe(before);
    const alone = texts(baseMapSceneItems(r.bars, "D", r.docs, DEFAULT_BM_LAYERS));
    expect(alone.some((t) => t.includes("nền giá") || t.includes("MTF"))).toBe(false);
    expect(alone).toContain("Nền 3 · 5 tuần · 32%");
    expect(alone).not.toContain("Pivot 280,80"); // đứng riêng thì nhãn nền đã nói mức này; số nằm ở trục phải và bảng
  });
  it("nhãn trục phải của MTF có tiền tố", () => expect(structureLevelsBesideBaseMap([{ price: 1, color: "#fff", title: "Cắt lỗ" }])[0].title).toBe("MTF · Cắt lỗ"));
});

it("dải có strip: chỉ tô vạch ở đáy; không có strip: tô toàn khung như cũ", () => {
  const rects: number[][] = [], ctx = new Proxy({}, { get: (_t, k) => (k === "fillRect" ? (...a: number[]) => rects.push(a) : k === "measureText" ? () => ({ width: 10 }) : () => {}), set: () => true });
  const o = new OverlayPrimitive() as unknown as { attached: (p: unknown) => void; setDates: (d: string[]) => void; setScene: (s: unknown) => void; paneViews: () => { renderer: () => { draw: (t: unknown) => void } }[] };
  let k = 0;
  o.attached({ chart: { timeScale: () => ({ timeToCoordinate: () => (k++ % 2 ? 90 : 10), coordinateToLogical: (x: number) => x, logicalToCoordinate: (x: number) => x }) }, series: { priceToCoordinate: () => 50 }, requestUpdate: () => {} });
  o.setDates(["2026-01-05", "2026-01-06"]);
  const draw = (strip?: number) => { rects.length = 0; o.setScene({ items: [{ kind: "band", t1: "2026-01-05", t2: "2026-01-06", fill: "#000", strip }] }); o.paneViews()[0].renderer().draw({ useMediaCoordinateSpace: (cb: (s: unknown) => void) => cb({ context: ctx, mediaSize: { width: 100, height: 200 } }) }); return rects[0]; };
  expect(draw(7).slice(1)).toEqual([193, 80, 7]);
  expect(draw().slice(1)).toEqual([0, 80, 200]);
});
