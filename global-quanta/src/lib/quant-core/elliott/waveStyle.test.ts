// EW-56 — quy chuẩn ký hiệu / màu, kênh, cột nhãn và ghim có ảnh chụp.
import { describe, expect, it } from "vitest";
import { DEGREE_INK, DEGREE_ORDER, DIR_INK, waveMark, waveText } from "./waveStyle";
import { modelFromCount, officialCount } from "./v52/panel";
import { auditTree, buildElliottMap52 } from "./v52/map";
import { resolvePin, snapOf } from "./v52/pin";
import { invalidation55 } from "./v52/official";
import type { StructNode, WaveCount } from "./v5";
import { channelItems, elliottStdItems, latestChannel, shownDegrees, waveLabelItems } from "../../ta-command-center/chart/elliottStdScene";
import { mergeColumns, placePivotColumns, PIVOT_GAP, type PivotCol } from "../../ta-command-center/chart/pivotColumns";
import { validateUserCount } from "./userCount";
import type { V4Model } from "./v4/panelModel";
import type { OhlcvBar } from "../../ta-command-center/types";

const dayAt = (i: number) => new Date(Date.UTC(2015, 0, 1) + i * 864e5).toISOString().slice(0, 10);
/** Nến gấp khúc đi qua các điểm (chỉ số, giá). */
function bars(points: [number, number][]) {
  const out: { time: string; open: number; high: number; low: number; close: number; volume: number }[] = [];
  for (let k = 1; k < points.length; k++) {
    const [a, p] = points[k - 1], [b, q] = points[k];
    for (let i = k === 1 ? a : a + 1; i <= b; i++) { const c = p + ((q - p) * (i - a)) / (b - a), o = i === points[0][0] ? c : out[out.length - 1].close; out.push({ time: dayAt(i), open: o, high: Math.max(o, c), low: Math.min(o, c), close: c, volume: 1 }); }
  }
  return out;
}
const chart = (b: ReturnType<typeof bars>): OhlcvBar[] => b.map((x) => ({ ...x, date: x.time })) as unknown as OhlcvBar[];
const C = bars([[0, 100], [30, 130], [45, 112], [95, 175], [120, 150], [160, 205], [185, 178], [200, 192], [225, 160], [260, 215], [280, 198], [300, 232]]);

describe("ký hiệu theo bậc", () => {
  it("đúng bảng Frost & Prechter cho cả bảy bậc", () => {
    expect(DEGREE_ORDER.map((d) => waveText(d, "3"))).toEqual(["(III)", "III", "((3))", "(3)", "3", "((iii))", "(iii)"]);
    expect(DEGREE_ORDER.map((d) => waveText(d, "B"))).toEqual(["(b)", "b", "((B))", "(B)", "B", "((b))", "(b)"]);
  });
  it("Minute có vòng tròn nên không trùng với Cycle", () => {
    expect(waveMark("minute", "A")).toEqual({ text: "a", frame: "circle" });
    expect(waveMark("cycle", "A")).toEqual({ text: "a", frame: null });
  });
  it("hai bậc kề nhau không cùng màu và không bậc nào dùng màu chiều", () => {
    DEGREE_ORDER.slice(1).forEach((d, i) => expect(DEGREE_INK[d]).not.toBe(DEGREE_INK[DEGREE_ORDER[i]]));
    for (const d of DEGREE_ORDER) expect(Object.values(DIR_INK).slice(0, 2)).not.toContain(DEGREE_INK[d]);
  });
});

const node = (o: Partial<StructNode> & { pts: [number, number][]; done?: number; unsettled?: number }): StructNode => {
  const pt = ([i, p]: [number, number]) => ({ time: dayAt(i), price: p }), kids = o.pts.slice(1).map((p, k): StructNode => ({ level: 1, degree: "minor", kind: "leg", pattern: null, label: "", token: ((o.kind ?? "motive") === "motive" ? ["1", "2", "3", "4", "5"] : ["A", "B", "C"])[k] as StructNode["token"],
    dir: p[1] > o.pts[k][1] ? 1 : -1, start: pt(o.pts[k]), end: pt(p), complete: k < (o.done ?? 99), ...(o.unsettled === k ? { provisional: true as const } : {}), children: [] }));
  return { level: 2, degree: "intermediate", kind: "motive", pattern: "IM", label: "", token: null, dir: 1, start: pt(o.pts[0]), end: pt(o.pts[o.pts.length - 1]), complete: false, children: kids, ...o } as StructNode;
};
const count = (s: StructNode): WaveCount => ({ id: "X", symbol: "X", frame: "D", source: "engine", title: "", rootDegree: s.degree, structure: s, createdAt: "", keptAt: "", status: "developing", rank: 1, pinned: false, hardInvalidation: invalidation55(s), projections: [] });
const modelOf = (s: StructNode, c = C) => modelFromCount(count(s), [count(s)], c, c[c.length - 1].time, waveText);
const view = { px: 1, log: false, forming: false };

describe("lớp vẽ chuẩn", () => {
  const up = node({ pts: [[0, 100], [30, 130], [45, 112], [95, 175]], done: 2 });
  it("chỉ gắn nhãn sóng đã xong, neo đúng đỉnh đáy nến", () => {
    const it1 = waveLabelItems(modelOf(up), chart(C), DEGREE_ORDER, 1);
    expect(it1.map((x) => x.kind === "pivots" && [x.t, x.side, x.price, x.rows[0].text])).toEqual([[dayAt(30), "H", C[30].high, "1"], [dayAt(45), "L", C[45].low, "2"]]);
  });
  it("điểm cuối chưa chốt thì nhãn có dấu hỏi", () => {
    const s = node({ pts: [[0, 100], [30, 130], [45, 112]], unsettled: 1 });
    expect(waveLabelItems(modelOf(s), chart(C), DEGREE_ORDER, 1).flatMap((x) => (x.kind === "pivots" ? x.rows.map((r) => r.text) : []))).toEqual(["1", "2?"]);
  });
  it("nhãn không dời sang nến đầu khi sóng nằm trước dữ liệu", () => expect(waveLabelItems(modelOf(up), chart(C).slice(40), DEGREE_ORDER, 1)).toHaveLength(1));
  it("lệch nhỏ giữa hai nguồn giá thì neo vào đỉnh nến; lệch lớn thì giữ giá gốc", () => {
    const at = (px: number) => { const x = waveLabelItems(modelOf(up), chart(C), DEGREE_ORDER, px)[0]; return x.kind === "pivots" ? x.price : 0; };
    expect(at(1.014)).toBe(C[30].high);
    expect(at(1.2)).toBeCloseTo(156, 6);
  });
  it("kênh tô theo ĐỘ DỐC, có chữ tăng / giảm", () => {
    const text = (s: StructNode, c = C) => channelItems(modelOf(s, c), chart(c), view).flatMap((x) => (x.kind === "text" ? [[x.label.text, x.label.color]] : []));
    expect(text(up)[0]).toEqual([expect.stringContaining("Kênh tăng ↗ · gốc–2 qua 1"), DIR_INK.up]);
    const D = bars([[0, 200], [40, 150], [60, 180], [100, 130]]);
    expect(text(node({ kind: "corrective", pattern: "ZZ", dir: -1, pts: [[0, 200], [40, 150], [60, 180], [100, 130]], done: 2 }), D)[0]).toEqual([expect.stringContaining("Kênh giảm ↘ · gốc–B qua A"), DIR_INK.down]);
  });
  it("kênh mới nhất thay kênh cũ; điểm neo chưa chốt thì không vẽ; nêm không có kênh song song", () => {
    const P: [number, number][] = [[0, 100], [30, 130], [45, 112], [95, 175], [120, 150], [160, 205]];
    const name = (s: StructNode) => latestChannel(modelOf(s).rows[0])?.name ?? null;
    expect(name(node({ pts: P.slice(0, 5), done: 3 }))).toBe("1–3 qua 2");
    expect(name(node({ pts: P, done: 4 }))).toBe("2–4 qua 3");
    expect(name(node({ pts: P.slice(0, 3), done: 1 }))).toBeNull();
    expect(name(node({ pattern: "LD", pts: P, done: 4 }))).toBeNull();
  });
  it("nến cuối chưa đóng không được tính là phá kênh", () => {
    const c = bars([[0, 100], [30, 130], [45, 112], [95, 135]]); c[95] = { ...c[95], close: 20, low: 20 };
    const ring = (forming: boolean) => channelItems(modelOf(up, c), chart(c), { ...view, forming }).filter((x) => x.kind === "ring" && x.t === dayAt(95)).length;
    expect(ring(false)).toBe(1);
    expect(ring(true)).toBe(0);
  });
  it("thang log: kênh tính trên log", () => {
    const y = (log: boolean) => { const x = channelItems(modelOf(up), chart(C), { ...view, log }).find((k) => k.kind === "segment"); return x?.kind === "segment" ? x.b.price : 0; };
    expect(y(true)).toBeCloseTo(100 * Math.exp((Math.log(112 / 100) / 45) * 300), 4);
    expect(y(false)).toBeCloseTo(100 + (12 / 45) * 300, 4);
  });
  it("mốc sai và mức tỉ lệ luôn có chữ trong phần đang thấy; không có màu vàng", () => {
    const all = elliottStdItems(modelOf(up), chart(C.slice(0, 96)), { fib: true, channel: true, sub: true, proj: true }, view), h = all.filter((x) => x.kind === "hline");
    expect(h.length).toBeGreaterThan(0);
    expect(h.every((x) => x.kind === "hline" && x.labelAlign === "view")).toBe(true);
    expect(JSON.stringify(all)).not.toMatch(/#f5a623|#fbbf24|#f59e0b/i);
  });
  it("bậc hiện tính từ bậc lớn nhất có sóng vừa kết thúc trong một năm, không phải ba bậc lớn nhất của cả lịch sử", () => {
    const w = (degree: "cycle" | "primary" | "intermediate" | "minor" | "minute", end: number) => ({ degree, token: "1" as const, dir: 1 as const, start: { time: dayAt(0), price: 1 }, end: { time: dayAt(end), price: 2 }, complete: true, open: false, bars: 1, ratio: null });
    const m = { waves: [w("cycle", 10), w("primary", 20), w("intermediate", 30), w("minor", 290), w("minute", 295)] } as unknown as V4Model;
    expect(shownDegrees(m, chart(C), false)).toEqual({ labels: ["cycle", "primary", "intermediate", "minor", "minute"], lines: ["minor", "minute"] });
  });
  it("mô hình không có `waves` (bản cũ) thì không vẽ gì", () => expect(elliottStdItems({ rows: [], labels: [] } as unknown as V4Model, chart(C), null, view)).toEqual([]));
});

describe("cột nhãn sát nến", () => {
  const row = (text: string, rank: number, size = 12) => ({ text, rank, size, color: "#fff" }), w = () => 10;
  const col = (x: number, y: number, side: "H" | "L", ...rows: ReturnType<typeof row>[]): PivotCol => ({ x, y, side: side === "H" ? -1 : 1, rows });
  it("nhãn đơn cách râu nến đúng 4 px và căn giữa nến", () => {
    const [b] = placePivotColumns([col(100, 200, "H", row("1", 3))], 400, 400, [], w).boxes, [d] = placePivotColumns([col(100, 200, "L", row("2", 3))], 400, 400, [], w).boxes;
    expect(200 - b.y).toBe(PIVOT_GAP); expect(b.x + b.w / 2).toBe(100);
    expect(d.y - d.h - 200).toBe(PIVOT_GAP);
  });
  it("bậc nhỏ nằm sát nến, bậc lớn nằm ngoài, không chồng nhau", () => {
    const b = placePivotColumns([col(100, 200, "H", row("5", 2), row("v", 5))], 400, 400, [], w).boxes, big = b.find((x) => x.row.text === "5")!, small = b.find((x) => x.row.text === "v")!;
    expect(small.y).toBeGreaterThan(big.y); expect(big.y).toBeLessThanOrEqual(small.y - small.h);
  });
  it("điểm neo ngoài khung thì không có chữ lơ lửng", () => expect(placePivotColumns([col(-5, 200, "H", row("1", 3))], 400, 400, [], w).boxes).toHaveLength(0));
  it("hai lớp cùng nhãn cùng nến gộp làm một", () => expect(mergeColumns([{ t: "a", side: "H" as const, price: 1, rows: [row("3", 2)] }, { t: "a", side: "H" as const, price: 1, rows: [row("3", 2), row("v", 5)] }])[0].rows).toHaveLength(2));
});

describe("ghim có ảnh chụp", () => {
  const O = { symbol: "TST", capY: true, official: true } as const, half = C.slice(0, 230), a = buildElliottMap52(half, O), top = a.counts.find((x) => x.rank === 1)!;
  const done = (s: StructNode) => { const i = s.children.findIndex((k) => !k.complete || k.provisional); return s.children.slice(0, i < 0 ? undefined : i).map((k) => `${k.token}${k.end.time}`); };
  it("ghim ngay thì dựng lại đúng từng nút", () => {
    const m = buildElliottMap52(half, { ...O, snap: snapOf(top, a.asOf) });
    expect(m.counts.find((x) => x.pinned)?.structure).toEqual(top.structure);
    expect(m.activeId).toBe(top.id);
  });
  it("sau 70 phiên các sóng đã chốt không dời và cây vẫn đúng luật", () => {
    const m = buildElliottMap52(C, { ...O, snap: snapOf(top, a.asOf) }), p = m.counts.find((x) => x.pinned);
    expect(m.pin?.ok).toBe(true);
    expect(done(p!.structure).slice(0, done(top.structure).length)).toEqual(done(top.structure));
    expect(auditTree(p!.structure, C.map((b) => ({ ...b, date: b.time })) as never)).toEqual([]);
  });
  it("giá phá mốc vô hiệu thì bỏ ghim và nói lý do", () => {
    const lv = top.hardInvalidation!, to = lv.side === "below" ? lv.price * 0.7 : lv.price * 1.4, last = half[half.length - 1];
    const c = [...half, ...Array.from({ length: 5 }, (_, i) => { const p = last.close + ((to - last.close) * (i + 1)) / 5; return { time: dayAt(230 + i), open: p, high: p, low: p, close: p, volume: 1 }; })];
    const m = buildElliottMap52(c, { ...O, snap: snapOf(top, a.asOf) });
    expect(m.pin).toMatchObject({ ok: false, reason: expect.stringMatching(/thủng|vượt/) });
    expect(m.counts.some((x) => x.pinned)).toBe(false);
  });
  it("điều chỉnh giá cổ tức (nhân hệ số) không làm hỏng ghim", () => {
    const c = C.map((b) => ({ ...b, open: b.open * 0.9, high: b.high * 0.9, low: b.low * 0.9, close: b.close * 0.9 }));
    expect(buildElliottMap52(c, { ...O, snap: snapOf(top, a.asOf) }).pin?.ok).toBe(true);
  });
  it("mất phiên của bản ghim thì báo dữ liệu đổi, không dựng bừa", () =>
    expect(resolvePin(snapOf(top, a.asOf), C.slice(100), [], () => true, () => null)).toMatchObject({ ok: false, reason: expect.stringContaining("dữ liệu giá") }));
  it("xem cách đếm khác không làm đổi bản ghim; thẻ mang hạng thật", () => {
    const o = officialCount(half, { symbol: "TST", std: true, snap: snapOf(top, a.asOf) }), other = o.map.counts.find((x) => x.rank != null && x.id !== top.id);
    expect(o.model!.cards[0]).toMatchObject({ countId: top.id, rank: 1, pinned: true });
    expect(other).toBeDefined();
    const v = officialCount(half, { symbol: "TST", std: true, snap: snapOf(top, a.asOf), pick: other!.id });
    expect(v.view).toBe(true);
    expect(v.model!.cards[0]).toMatchObject({ countId: other!.id, rank: other!.rank, pinned: false });
  });
});

it("W-X-Y: câu mốc vô hiệu gọi đúng sóng Y và X", () => {
  const s = node({ kind: "corrective", pattern: "D3", dir: -1, pts: [[0, 200], [40, 150], [60, 180], [100, 130]], done: 2 });
  expect(invalidation55(s)!.text).toMatch(/sóng Y.*sóng X/);
});
it("tự đếm chưa đủ năm sóng: bắt lỗi chồng sóng 1 và sóng 3 chưa vượt sóng 1", () => {
  const P = (v: number[]) => v.map((price, i) => ({ date: dayAt(i * 10), price, label: String(i) }));
  expect(validateUserCount(P([100, 120, 110, 150, 115]), [], true)).toEqual([expect.stringContaining("Sóng 4 lấn vào vùng giá sóng 1")]);
  expect(validateUserCount(P([100, 120, 110, 118]), [], true)).toEqual([expect.stringContaining("Sóng 3 chưa vượt")]);
  expect(validateUserCount(P([100, 120, 110, 150, 125]), [], true)).toEqual([]);
  expect(validateUserCount(P([100, 120, 110, 150, 115]), [])).toEqual([]);
});
