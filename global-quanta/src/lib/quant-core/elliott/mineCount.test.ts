// EW-57 — "Cách đếm của tôi" bản 2.
import { describe, expect, it } from "vitest";
import { suggestAlerts } from "./alertSuggestions";
import { checkMine, dragPoint, draftOf, machineDrafts, MINE_KINDS, mineKindOf, mineLevels, mineStatus, mineText, patternOf, refitPoints, withKind, type MineDraft, type MineKind } from "./mineCount";
import type { PatternTag } from "./patterns";
import type { StructNode } from "./v5/types";
import { closedLegal } from "./v52/parser";
import { elliottMineItems } from "../../ta-command-center/chart/elliottScene";
import { placePivotColumns, type PivotRow } from "../../ta-command-center/chart/pivotColumns";
import type { OhlcvBar } from "../../ta-command-center/types";
// @ts-expect-error tệp JS của Gateway không có khai báo kiểu
import { sanitizeCountsDoc } from "../../../../backend/src/market/watchlists/userElliottCounts.js";

const day = (i: number) => new Date(Date.UTC(2018, 0, 1 + i)).toISOString().slice(0, 10);
const STEP = 10;
/** Nến đi thẳng giữa các mốc; đúng mốc thì đỉnh / đáy nến bằng giá mốc. */
function make(kind: MineKind, prices: number[], pattern: PatternTag | null = null, tail: number[] = [], at = prices.map((_, k) => k * STEP)) {
  const all = [...prices, ...tail], x = [...at, ...tail.map((_, k) => at[at.length - 1] + (k + 1) * STEP)], bars: OhlcvBar[] = [];
  for (let k = 0; k < all.length - 1; k++) for (let i = x[k]; i < x[k + 1] || (k === all.length - 2 && i === x[k + 1]); i++) {
    const c = all[k] + ((all[k + 1] - all[k]) * (i - x[k])) / (x[k + 1] - x[k]);
    bars.push({ date: day(i), open: c, high: c, low: c, close: c, volume: 1 } as OhlcvBar);
  }
  const d: MineDraft = { kind, pattern, degree: "minor", points: prices.map((price, k) => ({ date: day(at[k]), price, label: MINE_KINDS[kind].labels[k] })) };
  return { d, bars, err: checkMine(d, bars).errors, levels: mineLevels(d) };
}
const saved = (d: MineDraft) => ({ points: d.points, pattern: patternOf(d), degree: d.degree, status: "user_confirmed" as const });

describe("EW-57 — loại cấu trúc và nhãn", () => {
  it("lưu rồi mở lại vẫn đúng loại, kể cả tam giác mới có 0-A-B", () => {
    for (const [kind, n] of [["motive", 6], ["abc", 4], ["wxy", 4], ["wxy", 6], ["tri", 3], ["tri", 6]] as const) {
      const d = make(kind, [100, 120, 110, 125, 115, 128].slice(0, n)).d;
      const doc = sanitizeCountsDoc({ activeId: "c1", versions: [{ id: "c1", createdAt: "2027-01-01T00:00:00Z", ...saved(d), note: "", violations: [] }] });
      expect(doc.versions).toHaveLength(1);
      const back = draftOf(doc.versions[0] as never);
      expect([back.kind, back.degree, back.points.map((p) => p.label).join("")]).toEqual([kind, "minor", MINE_KINDS[kind].labels.slice(0, n).join("")]);
    }
    expect(mineKindOf([{ label: "0" }, { label: "A" }, { label: "B" }], null)).toBe("abc");
  });
  it("đổi loại giữ điểm, đánh lại nhãn; điểm thừa bị bỏ", () => {
    const d = make("motive", [100, 120, 110, 140, 130, 150]).d;
    expect(withKind(d, "tri").points.map((p) => p.label)).toEqual(["0", "A", "B", "C", "D", "E"]);
    expect(withKind(d, "abc").points.map((p) => p.price)).toEqual([100, 120, 110, 140]);
  });
  it("ký hiệu theo bậc", () => {
    const d = make("wxy", [100, 120, 110, 130]).d;
    expect([mineText(d), mineText({ ...d, degree: "intermediate" }), mineText({ ...d, degree: "minute" }), mineText({ ...d, degree: null })]).toEqual(["0-W-X-Y", "0-(W)-(X)-(Y)", "0-((w))-((x))-((y))", "0-W-X-Y"]);
  });
});

describe("EW-57 — luật", () => {
  it("bắt các ca bản cũ báo Đạt, và cho nêm mở đầu chồng sóng 1", () => {
    expect(make("motive", [100, 120, 110, 150, 115]).err[0]).toMatch(/Sóng 4 lấn/);
    expect(make("motive", [100, 120, 110, 118]).err[0]).toMatch(/Sóng 3 chưa vượt/);
    const ld = make("motive", [100, 130, 110, 135, 118], "LD", [125]);
    expect(ld.err).toEqual([]);
    expect(mineStatus(saved(ld.d), ld.bars).status).toBe("user_confirmed");
  });
  it("A-B-C, W-X-Y, tam giác: đúng và sai", () => {
    expect(make("abc", [100, 80, 90, 70]).err).toEqual([]);
    expect(make("abc", [100, 80, 90, 85]).err).toEqual(["Sóng C chưa vượt điểm cuối sóng A."]);
    expect(make("abc", [100, 80, 104, 70], "ZZ").err[0]).toMatch(/Zigzag/);
    expect(make("abc", [100, 80, 104, 70], "EX-FL").err).toEqual([]);
    expect(make("abc", [100, 80, 104, 90], "RFL").err).toEqual([]);
    expect(make("abc", [100, 80, 120, 70]).err[0]).toMatch(/138,2%/);
    expect(make("wxy", [100, 80, 90, 75]).err).toEqual([]);
    expect(make("wxy", [100, 80, 101, 75]).err[0]).toMatch(/Sóng X vượt/);
    expect(make("wxy", [100, 80, 90, 75, 92, 60]).err[0]).toMatch(/Sóng X thứ hai/);
    expect(make("tri", [100, 80, 96, 84, 92, 87]).err).toEqual([]);
    expect(make("tri", [100, 80, 104, 84, 98, 88]).err).toEqual([]); // tự nhận tam giác chạy
    expect(make("tri", [100, 80, 104, 84, 98, 88], "TR").err[0]).toMatch(/hãy chọn tam giác chạy/);
    expect(make("tri", [100, 80, 96, 84, 97, 87], "TR").err[0]).toMatch(/sóng D không được vượt/);
    expect(make("tri", [100, 90, 101, 88, 103, 85]).err).toEqual([]); // tự nhận tam giác mở rộng
  });
  it("đủ sóng: đạt khi và chỉ khi bộ đếm chính thức coi là hợp luật (20.000 hình ngẫu nhiên)", () => {
    let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    const tags: [MineKind, PatternTag, number][] = [["motive", "IM", 6], ["motive", "LD", 6], ["motive", "ED", 6], ["abc", "ZZ", 4], ["abc", "FL", 4], ["abc", "EX-FL", 4], ["abc", "RFL", 4], ["wxy", "D3", 4], ["tri", "TR", 6], ["tri", "RTR", 6], ["tri", "ETR", 6]];
    const seen: Record<string, [number, number]> = {}, diff: string[] = [];
    for (let t = 0; t < 20_000; t++) {
      const [kind, tag, n] = tags[t % tags.length], s = rnd() < 0.5 ? 1 : -1, tri = kind === "tri" ? (tag === "ETR" ? 1.25 : 0.8) : tag === "LD" || tag === "ED" ? 0.85 : 1;
      const p = [1000], x = [0]; let L = 100;
      for (let k = 1; k < n; k++) { p.push(p[k - 1] + (k % 2 ? s : -s) * L * (tag === "IM" && k % 2 ? 1.8 : 1)); x.push(x[k - 1] + 3 + Math.floor(rnd() * 12)); L *= tri * (0.72 + rnd() * 0.56); }
      const d: MineDraft = { kind, pattern: tag, degree: null, points: p.map((price, k) => ({ date: day(x[k]), price, label: MINE_KINDS[kind].labels[k] })) };
      const bars = Array.from({ length: x[n - 1] + 1 }, (_, i) => ({ date: day(i), open: 1, high: 1, low: 1, close: 1, volume: 1 }) as OhlcvBar);
      const mine = !checkMine(d, bars).errors.length, engine = closedLegal(tag, p.map((price, k) => ({ x: x[k], price })), true);
      (seen[tag] ??= [0, 0])[engine ? 1 : 0]++;
      if (mine !== engine) diff.push(`${tag} ${mine} ${p.map((v) => v.toFixed(1))} @${x}`);
    }
    expect(diff.slice(0, 5)).toEqual([]);
    for (const [no, yes] of Object.values(seen)) { expect(no).toBeGreaterThan(20); expect(yes).toBeGreaterThan(20); } // cả hai phía đều có mẫu
  });
  it("điểm không phải cực trị là lưu ý, không phải lỗi; W-X-Y nói rõ phần chưa kiểm được", () => {
    const { d, bars } = make("abc", [100, 80, 90, 70]);
    bars[5] = { ...bars[5], low: 60 };
    expect(checkMine(d, bars)).toMatchObject({ errors: [], notes: [expect.stringMatching(/Điểm A không phải đáy/)] });
    expect(checkMine(make("wxy", [100, 80, 90, 75]).d, []).notes.join()).toMatch(/chưa kiểm được/);
  });
});

describe("EW-57 — mốc sai và tình trạng", () => {
  const lv = (k: MineKind, p: number[], t: PatternTag | null = null) => make(k, p, t).levels.map((l) => [Math.round(l.price * 10) / 10, l.side]);
  it("mốc theo từng dạng và từng sóng cuối", () => {
    expect(lv("motive", [100, 120])).toEqual([[100, "below"]]);
    expect(lv("motive", [100, 120, 110, 150])).toEqual([[120, "below"]]);
    expect(lv("motive", [100, 130, 110, 135], "LD")).toEqual([[110, "below"]]);
    expect(lv("motive", [100, 120, 110, 150, 130, 160])).toEqual([]);
    expect(lv("motive", [100, 120, 110, 150, 130, 160, 140])).toEqual([[167.6, "above"]]);
    expect(lv("abc", [100, 80], "ZZ")).toEqual([[100, "above"]]);
    expect(lv("abc", [100, 80, 90])).toEqual([[107.6, "above"]]);
    expect(lv("abc", [100, 80, 90, 70])).toEqual([]);
    expect(lv("wxy", [100, 80, 90])).toEqual([[100, "above"]]);
    expect(lv("wxy", [100, 80, 90, 75, 85])).toEqual([[90, "above"]]);
    expect(lv("tri", [100, 80, 96])).toEqual([[100, "above"], [80, "below"]]);
    expect(lv("tri", [100, 80, 96, 84, 92, 87])).toEqual([[84, "below"]]);
    expect(lv("tri", [100, 80], "RTR")).toEqual([[107.6, "above"]]);
  });
  it("đỉnh đáy chưa xen kẽ: báo lỗi và không đưa mốc", () => {
    const t = make("tri", [100, 102, 80, 70]);
    expect(t.err).toEqual(["Điểm B và C: đỉnh và đáy phải xen kẽ."]);
    expect(t.levels).toEqual([]);
  });
  it("A-B-C đã xong thì giá quay lại không làm cách đếm sai; zigzag đang chạy bị phá thì báo ngày", () => {
    const done = make("abc", [100, 80, 90, 70], "ZZ", [110]);
    expect(mineStatus(saved(done.d), done.bars).status).toBe("user_confirmed");
    const broke = make("abc", [100, 80, 90], "ZZ", [105]), st = mineStatus(saved(broke.d), broke.bars);
    expect(st.status).toBe("invalidated");
    expect(st.text).toContain("sóng B không vượt gốc");
  });
  it("sóng đẩy: chạm đúng mốc đã sai; W-X-Y: chỉ xét giá đóng cửa cuối", () => {
    const m = make("motive", [100, 120, 110, 150], null, [120, 140]);
    expect(mineStatus(saved(m.d), m.bars).status).toBe("invalidated");
    const w = make("wxy", [100, 80, 90], null, [101, 85]);
    expect(mineStatus(saved(w.d), w.bars).status).toBe("stale");
  });
  it("giá vượt điểm cuối -> báo cần dời điểm", () => {
    const m = make("motive", [100, 120, 110, 150], null, [160]);
    expect(mineStatus(saved(m.d), m.bars)).toMatchObject({ status: "stale", text: expect.stringContaining("điểm 3") });
  });
  it("gợi ý cảnh báo lấy đúng các mốc này", () => {
    const t = make("tri", [100, 80, 96]);
    expect(suggestAlerts(null, { mine: t.d.points, mineLevels: t.levels }).map((s) => s.condition)).toEqual([{ type: "level", price: 100, side: "above" }, { type: "level", price: 80, side: "below" }]);
    const w = make("wxy", [100, 80, 90]);
    expect(suggestAlerts(null, { mine: w.d.points, mineLevels: w.levels })[0].condition).toEqual({ type: "level", price: 100, side: "above", close: true });
  });
});

describe("EW-57 — kéo điểm, giá điều chỉnh, lấy từ máy", () => {
  const wide = (b: OhlcvBar[]) => b.map((x) => ({ ...x, high: x.close + 1, low: x.close - 1 }));
  it("kéo: bám nến, không vượt điểm kề, giữ phía đỉnh/đáy, đổi phía khi qua hẳn bên kia", () => {
    const { d, bars: raw } = make("abc", [100, 80, 90, 70]), bars = wide(raw), pts = refitPoints(d.points.map((p, k) => ({ ...p, price: p.price + (k % 2 ? -1 : 1) })), bars);
    expect(dragPoint(pts, 2, bars, day(17), 200)[2]).toEqual({ date: day(17), price: bars[17].high, label: "B" });
    expect(dragPoint(pts, 2, bars, day(300), 200)[2].date).toBe(day(29));
    expect(dragPoint(pts, 2, bars, day(0), 200)[2].date).toBe(day(11));
    expect(dragPoint(pts, 2, bars, day(17), bars[17].low)[2].price).toBe(bars[17].high);
    expect(dragPoint(pts, 2, bars, day(17), 1)[2].price).toBe(bars[17].low);
    expect(pts[2].date).toBe(day(20)); // không sửa mảng gốc
  });
  it("giá quá khứ điều chỉnh lại sau cổ tức: điểm về đúng nến; giá đang khớp thì giữ nguyên", () => {
    const { d, bars } = make("abc", [100, 80, 90, 70]), adj = wide(bars).map((b) => ({ ...b, high: b.high * 0.9, low: b.low * 0.9 }));
    expect(refitPoints(d.points, adj).map((p) => +p.price.toFixed(2))).toEqual([90.9, 71.1, 81.9, 62.1]);
    expect(refitPoints(d.points, bars)).toEqual(d.points);
  });
  it("lấy từ máy: mỗi bậc một bản nháp, chỉ sóng đã xong, giá theo nến", () => {
    const { bars } = make("motive", [100, 120, 110, 150, 130]), pt = (k: number, price: number) => ({ time: day(k), price });
    const leaf = (token: "1" | "2" | "3", a: number, b: number, p: number, q: number, complete: boolean): StructNode => ({ level: 1, degree: "minor", kind: "leg", pattern: null, label: token, token, dir: q > p ? 1 : -1, start: pt(a, p), end: pt(b, q), complete, children: [] });
    const root: StructNode = { level: 0, degree: "intermediate", kind: "motive", pattern: "IM", label: "", token: null, dir: 1, start: pt(0, 100), end: pt(30, 150), complete: false, children: [leaf("1", 0, 10, 100, 120, true), leaf("2", 10, 20, 120, 110, true), leaf("3", 20, 30, 110, 150, false)] };
    const at = (t: string) => { const i = bars.findIndex((b) => b.date === t); return i < 0 ? null : i; };
    expect(machineDrafts(root, bars, at)).toEqual([{ kind: "motive", pattern: "IM", degree: "intermediate", points: [{ date: day(0), price: 100, label: "0" }, { date: day(10), price: 120, label: "1" }, { date: day(20), price: 110, label: "2" }] }]);
    expect(machineDrafts(root, bars, () => null)).toEqual([]);
  });
});

describe("EW-57 — lớp biểu đồ", () => {
  it("nhãn tự đặt luôn hiện dù bị nến che; nhãn máy vẫn ẩn như cũ; ngoài khung thì không vẽ", () => {
    const row = { text: "W", color: "#fff", rank: 9, size: 12 }, put = (r: PivotRow, x = 50) => placePivotColumns([{ x, y: 50, side: -1, rows: [r] }], 200, 200, [], () => 10, () => true);
    expect(put(row)).toEqual({ boxes: [], hidden: 1 });
    expect(put({ ...row, must: true }).boxes).toHaveLength(1);
    expect(put({ ...row, must: true }, -5).boxes).toEqual([]);
  });
  it("nhãn theo bậc, mốc sai, điểm kéo chỉ hiện khi đang chỉnh", () => {
    const { d, bars, levels } = make("tri", [100, 80, 96]), base = { points: d.points, violations: 0, v2: { degree: "intermediate" as const, levels, active: 1 } };
    const on = elliottMineItems({ ...base, editing: true }, bars), off = elliottMineItems({ ...base, editing: false }, bars);
    expect(on.filter((x) => x.kind === "ring").map((x) => (x as { r?: number }).r)).toEqual([5, 8, 5]);
    expect(off.filter((x) => x.kind === "ring")).toEqual([]);
    expect(off.filter((x) => x.kind === "hline")).toHaveLength(2);
    expect(off.flatMap((x) => (x.kind === "pivots" ? [`${x.side}${x.rows[0].text}${x.rows[0].frame ?? ""}`] : []))).toEqual(["H0", "LAparen", "HBparen"]);
  });
});
