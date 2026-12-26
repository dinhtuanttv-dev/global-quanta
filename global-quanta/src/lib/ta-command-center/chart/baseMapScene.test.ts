// Lớp vẽ "Nền giá": neo đúng nến có thật ở mọi khung, đủ 8 mục, nhãn chính không bị bỏ ở màn hình hẹp, đường giai đoạn không hở.
import { describe, expect, it } from "vitest";
import type { OhlcvBar } from "../types";
import { aggregateToMonthly, aggregateToWeekly, type Timeframe } from "../TimeframeController";
import { buildBaseMaps } from "../../quant-core/base-map/frames";
import type { BaseMapDoc } from "../../quant-core/base-map/types";
import { PICTURE_DAY } from "../../quant-core/base-map/testkit";
import mrna from "../../quant-core/base-map/__fixtures__/MRNA.json";
import fpt from "../../quant-core/base-map/__fixtures__/FPT.json";
import { placeLabels, type LabelBox, type SceneItem } from "./scene";
import { BASE_MAP_LABEL_BUDGET, BASE_MAP_RIGHT_PX_COMPACT, isRoomy, BM_COLORS, BM_LAYERS, DEFAULT_BM_LAYERS, baseLabel, baseMapOverlayLines, baseMapPriceLevels, baseMapSceneItems, bmLayerDrawn, type BmLayerKey, type BmLayers } from "./baseMapScene";

type Raw = [string, number, number, number, number, number];
const barsOf = (f: { bars: unknown }, to = "9999"): OhlcvBar[] => (f.bars as Raw[]).filter((b) => b[0] <= to).map(([date, open, high, low, close, volume]) => ({ date, open, high, low, close, volume }));
const M = barsOf(mrna, "2026-12-18"), F = barsOf(fpt), OPT = { lastClosed: true, weekClosed: true, priceBasis: "ADJUSTED_CUMULATIVE" };
const docs = buildBaseMaps(M, OPT), fdocs = buildBaseMaps(F, OPT);
const ALL = Object.fromEntries(BM_LAYERS.map((l) => [l.key, true])) as BmLayers, NONE = Object.fromEntries(BM_LAYERS.map((l) => [l.key, false])) as BmLayers;
const only = (...k: BmLayerKey[]): BmLayers => ({ ...NONE, ...Object.fromEntries(k.map((x) => [x, true])) });
const hourly = (d: OhlcvBar[]): OhlcvBar[] => d.slice(-12).flatMap((b) => ["09", "10", "13"].map((h) => ({ ...b, date: `${b.date}T${h}:00:00+07:00` })));
const chart = (d: OhlcvBar[], tf: Timeframe) => (tf === "W" ? aggregateToWeekly(d) : tf === "M" ? aggregateToMonthly(d) : tf === "D" ? d : hourly(d));

function times(items: SceneItem[]): string[] {
  return items.flatMap((it) => "points" in it && it.kind !== "future" && it.kind !== "cloud" ? it.points.map((p) => p.t) : it.kind === "future" ? [it.from] : "t1" in it ? [it.t1, ...("t2" in it && it.t2 ? [it.t2] : [])] : "t" in it ? [it.t] : []);
}
const texts = (items: SceneItem[]) => items.flatMap((it) => it.kind === "note" ? [it.text] : [...("label" in it && it.label ? [it.label.text] : []), ...("nodeLabels" in it && it.nodeLabels ? it.nodeLabels.filter(Boolean) : [])]);

describe("baseMapScene — neo nến", () => {
  const cases = (["D", "W", "M", "1H", "15m"] as Timeframe[]).flatMap((tf) => [[tf, "MRNA", M, docs], [tf, "FPT", F, fdocs]] as const);
  it.each(cases)("khung %s · %s: mọi mốc là nến có thật", (tf, _name, daily, d) => {
    const bars = chart(daily as OhlcvBar[], tf), dates = new Set(bars.map((b) => b.date));
    for (const compact of [false, true]) for (const tagSide of ["left", "right"] as const) {
      const items = baseMapSceneItems(bars, tf, d, ALL, { compact, tagSide });
      expect(items.length).toBeGreaterThan(0);
      expect(times(items).filter((t) => !dates.has(t))).toEqual([]);
    }
  });
  it("nến không khớp tài liệu / không có nến / không có tài liệu: không vẽ gì", () => {
    const other = M.map((b) => ({ ...b, date: `19${b.date.slice(2)}` }));
    expect(baseMapSceneItems(other, "D", docs, ALL)).toEqual([]);
    expect(baseMapSceneItems([], "D", docs, ALL)).toEqual([]);
    expect(baseMapSceneItems(M, "D", null, ALL)).toEqual([]);
    expect(baseMapSceneItems(M, "D", { D: null, W: docs.W }, ALL)).toEqual([]);
  });
  it("phát lại: tài liệu biết nhiều hơn asOf thì không vẽ; tài liệu cắt đúng thì không có mốc nào sau asOf", () => {
    const at = "2026-07-15";
    expect(baseMapSceneItems(M, "D", docs, ALL, { asOf: at })).toEqual([]);
    const cut = buildBaseMaps(M.filter((b) => b.date <= at), OPT), items = baseMapSceneItems(M, "D", cut, ALL, { asOf: at });
    expect(items.length).toBeGreaterThan(5);
    expect(times(items).filter((t) => t > at)).toEqual([]);
    expect(items.filter((it) => it.kind === "hline" && it.t2 === null)).toEqual([]);
  });
  it("tắt mọi lớp: không còn phần tử, đường hay mức", () => {
    for (const tf of ["D", "W", "M", "1H"] as Timeframe[]) expect(baseMapSceneItems(chart(M, tf), tf, docs, NONE)).toEqual([]);
    expect(baseMapOverlayLines(M, "D", docs, NONE)).toEqual([]);
    expect(baseMapPriceLevels(docs, "D", NONE)).toEqual([]);
  });
});

describe("baseMapScene — nội dung theo ảnh mẫu (MRNA 18/12/2026)", () => {
  const items = baseMapSceneItems(M, "D", docs, DEFAULT_BM_LAYERS);
  it("1 · nền màu theo giai đoạn, nối liền tới nến cuối", () => {
    const bands = baseMapSceneItems(M, "D", docs, only("stage")).filter((x) => x.kind === "band");
    expect(bands.length).toBe(docs.D.stage.segments.filter((s) => s.stage !== "NA").length);
    for (let i = 1; i < bands.length; i++) expect(bands[i].t1).toBe(bands[i - 1].t2);
    expect(bands[bands.length - 1].t2).toBe("2026-12-18");
    expect(bands[bands.length - 1].fill).toContain("52,211,153");
    expect(bands.every((b) => b.label === undefined)).toBe(true); // ảnh không có chữ trên dải
  });
  it("2–8 · đủ nhãn chính", () => {
    const t = texts(items);
    for (const want of ["Nền 3 · 5 tuần · 32%", "Nền 1 (nông)", "Pivot (nông)", "HV", "LV", "LCP", "Cắt lỗ 229,32 (−4,8%)", "Đỉnh 52T 282,50 (+17,3%)", "Đáy 52T 29,06 (−87,9%)", "Đáy 179,53", "Đáy 52,66", "Đáy 43,90"]) expect(t).toContain(want);
  });
  it("3 · khối lượng lớn: chấm + chữ HV; khối lượng thấp: thẻ LV, không chấm; khoảng cách tới đáy nến là px cố định", () => {
    const its = baseMapSceneItems(M, "D", docs, only("breakout")), dots = its.filter((x) => x.kind === "ring"), lv = its.find((x) => x.kind === "text" && x.label.text === "LV");
    expect(dots.map((r) => [r.t, r.dy, r.price === M.find((b) => b.date === r.t)!.low])).toEqual(docs.D.bases.filter((b) => b.hv).map((b) => [b.endDate, 12, true]));
    expect(lv && lv.kind === "text" ? [lv.t, lv.label.tag?.tip] : null).toEqual(["2026-09-22", "up"]);
  });
  it("4 · đường pivot nét chấm, nền hiện tại kéo tới nến cuối", () => {
    const lines = baseMapSceneItems(M, "D", docs, only("pivot")).filter((x) => x.kind === "hline");
    expect(lines.every((l) => JSON.stringify(l.dash) === "[2,5]" && l.color.startsWith("rgba(138,180,255"))).toBe(true); // nền nông cũng nét xanh
    expect(lines.find((l) => l.price === docs.D.current!.pivot)!.t2).toBe("2026-12-18");
  });
  it("lớp tuỳ chọn tắt mặc định; bật thì có phần tử", () => {
    expect(BM_LAYERS.filter((l) => !DEFAULT_BM_LAYERS[l.key]).map((l) => l.key)).toEqual(["vcp", "rt"]);
    expect(texts(items).some((x) => /VCP|^RT/.test(x))).toBe(false);
    expect(texts(baseMapSceneItems(M, "D", docs, only("rt"))).some((x) => x.startsWith("RT"))).toBe(true);
    expect(texts(baseMapSceneItems(M, "D", docs, only("vcp"))).some((x) => x.startsWith("−"))).toBe(true);
  });
  it("mốc +% của lần phá vỡ từ xu hướng cũ (FPT đang giai đoạn 4) không còn vẽ", () => {
    expect(fdocs.D.stage.now).toBe("S4");
    expect(fdocs.D.bases.length).toBeGreaterThan(0);
    expect(baseMapSceneItems(F, "D", fdocs, only("targets"))).toEqual([]);
    expect(baseMapSceneItems(M, "D", docs, only("targets"))).toEqual([]); // đã chạm cả hai: ảnh không vẽ
  });
  it("BM_LAYERS đánh số đúng 1–8, mỗi số một lần", () => {
    expect(BM_LAYERS.flatMap((l) => (l.number == null ? [] : [l.number])).sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
});

it("nhãn nền đã xong ở sát mép phải bám vào nến phá vỡ của chính nó, không trôi tới nến cuối", () => {
  const w = aggregateToWeekly(M), items = baseMapSceneItems(w, "W", docs, only("base")), n2 = items.find((x) => x.kind === "text" && x.label.text === "Nền 2");
  expect(docs.W.bases[1].endDate).toBe("2026-08-17");
  expect(n2 && "t" in n2 ? n2.t : null).toBe("2026-08-17");
});

describe("baseMapScene — tạm tính, nghi giá, rút gọn", () => {
  it("nền nghi giá: nhãn ghi rõ và màu mờ", () => {
    const raw = buildBaseMaps(M, { ...OPT, priceBasis: "NOMINAL_UNADJUSTED" }), b = raw.D.bases.find((x) => x.suspect)!;
    expect(docs.D.bases.some((x) => x.suspect)).toBe(false);
    expect(baseLabel(b, false)).toContain("nghi giá chưa điều chỉnh");
    expect(baseLabel(b, true)).toContain("nghi giá");
    const line = baseMapSceneItems(M, "D", raw, only("pivot")).find((x) => x.kind === "hline" && x.price === b.pivot);
    expect(line && "color" in line ? line.color : "").toMatch(/,0\.38\)$/);
  });
  it("phiên cuối chưa đóng: cắt lỗ ghi tạm; phá vỡ tại nến cuối là vòng rỗng nét đứt", () => {
    const i = docs.D.dates.indexOf(docs.D.bases[docs.D.bases.length - 1].endDate!), cut = M.slice(0, i + 1), d = buildBaseMaps(cut, { ...OPT, lastClosed: false }), items = baseMapSceneItems(cut, "D", d, DEFAULT_BM_LAYERS);
    expect(texts(items).some((t) => t.startsWith("Cắt lỗ") && t.endsWith("tạm"))).toBe(true);
    expect(items.some((x) => x.kind === "ring" && x.dashed === true && x.t === cut[i].date)).toBe(true);
    expect(texts(items).some((t) => t === "LV tạm")).toBe(false); // khối lượng trong phiên chưa đủ
  });
  it("nhãn rút gọn", () => {
    expect(baseLabel(docs.D.current!, true)).toBe("N3 · 5t · 32%");
    expect(baseLabel({ ...docs.D.current!, label: "Nền IPO · 5 tuần · 20%" }, true)).toBe("IPO · 5t · 20%");
  });
  it("giá cổ phiếu tính bằng đồng: không có số lẻ", () => {
    const k = F.map((b) => ({ ...b, open: Math.round(b.open * 1000), high: Math.round(b.high * 1000), low: Math.round(b.low * 1000), close: Math.round(b.close * 1000) })), t = texts(baseMapSceneItems(k, "D", buildBaseMaps(k, OPT), DEFAULT_BM_LAYERS));
    expect(t.find((x) => x.startsWith("Đáy 52T"))).toBe("Đáy 52T 43.060 (−8,6%)");
  });
  it("chưa đủ 52 tuần: nhãn không nhận là 52 tuần", () => {
    const s = M.slice(-120), t = texts(baseMapSceneItems(s, "D", buildBaseMaps(s, OPT), only("hl52")));
    expect(t.length).toBe(2);
    for (const x of t) expect(x).toContain("chưa đủ 52T");
  });
});

describe("baseMapScene — nhãn ở khung 390px", () => {
  // Khung giá 332 × 470 px, thang log; đo chữ theo phông mono 9px (0,6 em) như bộ vẽ.
  const W = 332, H = 470;
  function placed(bars: OhlcvBar[], items: SceneItem[], show: number, right: number): string[] {
    const from = Math.max(0, bars.length - show), vis = bars.slice(from), lo = Math.log(Math.min(...vis.map((b) => b.low))), hi = Math.log(Math.max(...vis.map((b) => b.high))), pad = (hi - lo) * 0.13;
    const at = new Map(bars.map((b, i) => [b.date, i])), x = (t: string) => ((at.get(t)! - from + 0.5) * W) / (vis.length + right), y = (p: number) => H - ((Math.log(p) - lo + pad) / (hi - lo + 2 * pad)) * H, boxes: LabelBox[] = [];
    for (const it of items) if (it.kind === "text" || it.kind === "band") {
      const l = it.label; if (!l) continue;
      const w = l.text.length * 5.4 + 4, x0 = it.kind === "band" ? x(it.t1) + 2 : it.align === "end" ? x(it.t) - 4 - w : x(it.t) - 4;
      boxes.push({ x: x0, y: it.kind === "band" ? 12 : y(it.price) + (it.dy ?? 0), w, h: 10, text: l.text, color: l.color, priority: l.priority });
    }
    return placeLabels(boxes, W, H, BASE_MAP_LABEL_BUDGET).map((l) => l.text);
  }
  it.each([[60, 8], [120, 15], [250, 15]])("Ngày, %i phiên: không đủ chỗ bên phải thì cắt lỗ và đỉnh 52 tuần về bên trái, vẫn còn", (show, right) => {
    const got = placed(M, baseMapSceneItems(M, "D", docs, DEFAULT_BM_LAYERS, { compact: true }), show, right);
    for (const t of ["Cắt lỗ 229,32 (−4,8%)", "Đỉnh 52T 282,50 (+17,3%)"]) expect(got).toContain(t);
  });
  it("Tuần: cắt lỗ, đỉnh và đáy 52 tuần đều còn", () => {
    const w = aggregateToWeekly(M), got = placed(w, baseMapSceneItems(w, "W", docs, DEFAULT_BM_LAYERS, { compact: true }), 104, 15);
    expect(got.filter((t) => /^(Cắt lỗ|Đỉnh 52T|Đáy 52T)/.test(t)).length).toBe(3);
  });
});

describe("baseMapScene — khung khác", () => {
  it("Tháng chỉ có giai đoạn, pivot hiện tại, 52 tuần, đỉnh/đáy", () => {
    const m = aggregateToMonthly(M), kinds = new Set(baseMapSceneItems(m, "M", docs, ALL).map((x) => x.kind)), t = texts(baseMapSceneItems(m, "M", docs, ALL));
    expect([...kinds].sort()).toEqual(["band", "hline", "text"]);
    expect(t.some((x) => /Cắt lỗ|LCP|HV|LV|\+20%/.test(x))).toBe(false);
    expect(t.some((x) => x.startsWith("Pivot 280,80"))).toBe(true);
  });
  it("trong ngày: chỉ mức giá của khung Ngày, từ nến đầu tới mép phải", () => {
    const h = hourly(M), items = baseMapSceneItems(h, "1H", docs, ALL, { tagSide: "right" }), lines = items.filter((x) => x.kind === "hline");
    expect(new Set(items.map((x) => x.kind))).toEqual(new Set(["hline", "text"]));
    expect(lines.every((l) => l.t1 === h[0].date && l.t2 === null)).toBe(true);
    expect(lines.map((l) => l.price)).toContain(docs.D.stop.now);
    expect(baseMapOverlayLines(h, "1H", docs, ALL)).toEqual([]);
  });
  it("LCP: chỉ vẽ lần gần nhất; khung Tuần chiếu từ khung Ngày về thứ Hai", () => {
    expect(docs.D.lcp.length).toBe(5);
    expect(times(baseMapSceneItems(M, "D", docs, only("lcp")))).toEqual(["2026-12-17"]);
    expect(times(baseMapSceneItems(aggregateToWeekly(M), "W", docs, only("lcp")))).toEqual(["2026-12-14"]);
  });
  it("đáy thấp hơn đáy 52 tuần (22,28) không vẽ, ba đáy của ảnh vẫn đủ", () => {
    const t = texts(baseMapSceneItems(M, "D", docs, only("key"))).filter((x) => x.startsWith("Đáy"));
    expect(docs.D.keyLevels.some((k) => k.price === 22.28 && !k.brokenDate)).toBe(true);
    expect(t.slice(0, 3)).toEqual(["Đáy 179,53", "Đáy 52,66", "Đáy 43,90"]);
    expect(t).not.toContain("Đáy 22,28");
  });
  it("bmLayerDrawn khớp với cái thật sự được vẽ", () => {
    for (const tf of ["M", "1H"] as Timeframe[]) for (const l of BM_LAYERS) if (!["earnings", "targets"].includes(l.key)) expect([tf, l.key, baseMapSceneItems(chart(M, tf), tf, docs, only(l.key)).length > 0]).toEqual([tf, l.key, bmLayerDrawn(l.key, tf)]);
  });
});

describe("baseMapPriceLevels", () => {
  it("cắt lỗ, pivot, đỉnh / đáy 52 tuần; titles false bỏ tiêu đề", () => {
    expect(baseMapPriceLevels(docs, "D", DEFAULT_BM_LAYERS).map((l) => l.title)).toEqual(["Cắt lỗ", "Pivot", "Đỉnh 52T", "Đáy 52T"]);
    expect(baseMapPriceLevels(docs, "D", DEFAULT_BM_LAYERS, { titles: false }).every((l) => l.title === "")).toBe(true);
    expect(baseMapPriceLevels(docs, "M", DEFAULT_BM_LAYERS).map((l) => l.title)).toEqual(["Pivot", "Đỉnh 52T", "Đáy 52T"]);
  });
  it("pivot trùng đỉnh 52 tuần: gộp một mức", () => {
    const D: BaseMapDoc = { ...docs.D, current: { ...docs.D.current!, pivot: docs.D.hl52!.hi } };
    expect(baseMapPriceLevels({ D, W: null }, "D", DEFAULT_BM_LAYERS).map((l) => l.title)).toEqual(["Cắt lỗ", "Pivot · Đỉnh 52T", "Đáy 52T"]);
    expect(texts(baseMapSceneItems(M, "D", { D, W: null }, DEFAULT_BM_LAYERS)).filter((t) => t.startsWith("Pivot =")).length).toBe(1);
  });
});

describe("baseMapOverlayLines", () => {
  it.each([["D", F, fdocs], ["W", F, fdocs], ["D", M, docs], ["W", M, docs]] as const)("khung %s: giai đoạn tách đoạn liền, nối nhau không hở, không bắc cầu qua khoảng trống", (tf, daily, d) => {
    const bars = chart(daily as OhlcvBar[], tf), lines = baseMapOverlayLines(bars, tf, d, DEFAULT_BM_LAYERS), runs = lines.filter((l) => l.id.startsWith("stage-")), src = d[tf].lines.stage;
    expect(lines.every((l) => l.values.length === bars.length)).toBe(true);
    const spans = runs.map((l) => { const at = l.values.flatMap((v, i) => (v == null ? [] : [i])); expect(at[at.length - 1] - at[0] + 1).toBe(at.length); return [at[0], at[at.length - 1]] as const; });
    for (let i = 1; i < spans.length; i++) expect(spans[i][0]).toBe(spans[i - 1][1]);
    for (let i = 0; i < bars.length; i++) expect(runs.some((l) => l.values[i] === src[i]) || src[i] == null).toBe(true);
    expect(new Set(lines.map((l) => l.id)).size).toBe(lines.length);
  });
  it("đường giai đoạn mang màu giai đoạn (đỏ 4, lam 1, lục 2), đổi màu đúng ranh giới dải nền; khung Tuần không vẽ hai đường trùng chu kỳ", () => {
    const l = baseMapOverlayLines(M, "D", docs, DEFAULT_BM_LAYERS);
    const runs = l.filter((x) => x.id.startsWith("stage-")).slice(-3);
    expect(runs.map((x) => [x.id, x.color])).toEqual([[runs[0].id, BM_COLORS.falling], ["stage-S1-2025-11-14", BM_COLORS.s1], ["stage-S2-2025-12-19", BM_COLORS.rising]]);
    expect(baseMapOverlayLines(aggregateToWeekly(M), "W", docs, DEFAULT_BM_LAYERS).some((x) => x.id === "fast")).toBe(false);
  });
});

describe("baseMapScene — thẻ và đường theo ảnh mẫu (T-238, đợt rà ngược)", () => {
  const right = baseMapSceneItems(M, "D", docs, DEFAULT_BM_LAYERS, { tagSide: "right" });
  const tagOf = (items: SceneItem[], text: string) => items.flatMap((x) => ("label" in x && x.label?.text === text ? [x.label.tag] : []))[0];
  it("đủ chỗ bên phải: 52 tuần và cắt lỗ là thẻ mũi trái; LCP là thẻ mũi lên", () => {
    for (const t of ["Cắt lỗ 229,32 (−4,8%)", "Đỉnh 52T 282,50 (+17,3%)", "Đáy 52T 29,06 (−87,9%)", "Đáy 179,53"]) expect([t, tagOf(right, t)?.tip]).toEqual([t, "left"]);
    expect(tagOf(right, "LCP")?.tip).toBe("up");
  });
  it("màn hình hẹp: thẻ ngắn ghi %, phát lại (trục không có thẻ giá) thì ghi giá; đều lọt vào chỗ trống", () => {
    const at = (asOf?: string) => baseMapSceneItems(M, "D", docs, DEFAULT_BM_LAYERS, { tagSide: "right", compact: true, asOf }).flatMap((x) => (x.kind === "future" && x.label ? [x.label.text] : []));
    expect(at()).toEqual(expect.arrayContaining(["Cắt lỗ −4,8%", "Đỉnh 52T +17%", "Đáy 52T −88%"]));
    expect(at(PICTURE_DAY)).toEqual(expect.arrayContaining(["Cắt lỗ 229,32", "Đỉnh 282,50"]));
    for (const t of [...at(), ...at(PICTURE_DAY)]) expect(t.length * 5.4 + 22).toBeLessThanOrEqual(BASE_MAP_RIGHT_PX_COMPACT);
  });
  it("đường cổ đáy W: gạch xanh ngọc 29,45 từ 8/10 tới 11/12/2025, không nhãn, chỉ khung Ngày", () => {
    const n = baseMapSceneItems(M, "D", docs, only("wbottom"));
    expect(n).toHaveLength(1);
    expect(n[0]).toMatchObject({ kind: "hline", t1: "2025-10-08", t2: "2025-12-11", price: 29.45 });
    expect("label" in n[0] && n[0].label).toBeFalsy();
    expect(baseMapSceneItems(aggregateToWeekly(M), "W", docs, only("wbottom"))).toEqual([]);
  });
  it("không vẽ thứ ảnh không có: chữ giai đoạn, dòng Pivot có giá, nét cắt lỗ, mốc đã chạm", () => {
    expect(texts(right).filter((t) => /^GĐ|^Pivot \d|✓/.test(t))).toEqual([]);
    expect(right.some((x) => x.kind === "hline" && x.price === docs.D.stop.now)).toBe(false);
  });
  it("trong ngày: nến ngày đang chạy vượt pivot thì pivot vẫn còn và chưa có mốc +%", () => {
    const run = [...M, { date: "2026-12-21", open: 270, high: 295, low: 268, close: 290, volume: 1 }], d = buildBaseMaps(run, { ...OPT, lastClosed: false }), t = texts(baseMapSceneItems(hourly(run), "1H", d, DEFAULT_BM_LAYERS));
    expect(d.D.current).toBeNull();
    expect(t.some((x) => x.startsWith("Pivot 280,80"))).toBe(true);
    expect(t.some((x) => x.startsWith("Mốc +"))).toBe(false);
  });
  it("hai mức MTF trùng một mức: nhãn ghi đủ cả hai tên", () => {
    const p = 179.53, t = texts(baseMapSceneItems(M, "D", docs, only("key"), { beside: { marks: [{ price: p, name: "đáy bảo vệ" }, { price: p, name: "hỗ trợ" }] } }));
    expect(t).toContain("Đáy 179,53 = đáy bảo vệ, hỗ trợ MTF");
  });
});

describe("baseMapScene — thẻ bên phải và chữ giai đoạn (kiểm production 26/12/2026)", () => {
  it("thẻ bên phải neo vào số nến NGUYÊN (chỉ số lẻ thì thư viện trả toạ độ 0, thẻ dồn về mép trái)", () => {
    const tags = baseMapSceneItems(M, "D", docs, DEFAULT_BM_LAYERS, { tagSide: "right" }).flatMap((x) => (x.kind === "future" ? [x] : []));
    expect(tags.length).toBeGreaterThan(0);
    expect(tags.flatMap((x) => x.points.map((p) => p.k)).filter((k) => !Number.isInteger(k))).toEqual([]);
  });
  it.each([[false, false, "Pivot 282,50"], [true, false, "Pivot nền giá 282,50"], [false, true, "Pivot "]])("pivot trùng đỉnh 52 tuần, thẻ rút gọn vẫn ghi Pivot (bật kèm MTF %s, màn hẹp %s)", (withMtf, compact, want) => {
    const d = { ...docs.D, current: { ...docs.D.bases[docs.D.bases.length - 1], pivot: docs.D.hl52!.hi } };
    const got = texts(baseMapSceneItems(M, "D", { D: d, W: null }, only("pivot", "hl52"), { tagSide: "right", compact, beside: withMtf ? { marks: [] } : null }));
    expect(got.some((t) => t.startsWith(want))).toBe(true);
  });
  it("chữ giai đoạn đặt theo đáy khung, không ở mép trên (nơi có dòng OHLC và bảng kết quả)", () => {
    const bands = baseMapSceneItems(M, "D", docs, only("stage"), { beside: { marks: [] } }).flatMap((x) => (x.kind === "band" ? [x] : []));
    expect(bands.some((b) => b.label)).toBe(true);
    expect(bands.filter((b) => b.label && !(b.labelBottom! >= 20))).toEqual([]);
  });
});

describe("baseMapScene — nhãn pivot không bị mất (T-239)", () => {
  it("khung 264 px (điện thoại, giá 6 chữ số): chart chừa 92 px vẫn tính là đủ chỗ", () => {
    expect(isRoomy(264 * 0.35, BASE_MAP_RIGHT_PX_COMPACT, 264)).toBe(true);
    expect(isRoomy(40, BASE_MAP_RIGHT_PX_COMPACT, 264)).toBe(false);
  });
  it("hàng pivot cách đường 16 px để không đè nhãn nền nằm giữa đường", () => {
    const tag = baseMapSceneItems(M, "D", docs, only("pivot", "stage"), { beside: { marks: [] } }).find((x) => x.kind === "text" && x.label?.text.startsWith("Pivot"));
    expect(tag && "dy" in tag ? tag.dy : null).toBe(-16);
  });
  it("màn hẹp đủ chỗ bên phải: thẻ pivot sang phải (bên trái bị bảng kết quả che)", () => {
    const tag = baseMapSceneItems(M, "D", docs, only("pivot"), { compact: true, tagSide: "right" }).find((x) => "label" in x && x.label?.text.startsWith("Pivot"));
    expect(tag?.kind).toBe("future");
  });
  it("thẻ bên trái mang theo chữ ngắn để dùng khi chữ đầy đủ tràn mép", () => {
    const hi = baseMapSceneItems(M, "D", docs, only("hl52"), { compact: true }).find((x) => x.kind === "text" && x.label?.text.startsWith("Đỉnh"));
    expect(hi && "label" in hi ? hi.label?.short : null).toBe("Đỉnh 52T +17%");
  });
});
