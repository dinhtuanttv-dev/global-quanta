// EW-51 — ma trận nghiệm thu T01–T76 (docs/elliott-pro-v5-wave-school/03, 06, 07). Mỗi ca chạy bằng hàm thật của ứng dụng.
// Ca nằm ở tệp khác: T65, T66, T67, T69, T73 (Gateway: backend/test/elliottStudy.test.js) · T09, T29, T60 (race.test.tsx) · T59 (elliottStudy.test.js).
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  audit, branches, channel, channelPoints, degrees, intersection, measurement, priceAt, readNumber, reachedAt, sensitivity, trianglePartial,
} from "../../src/lib/quant-core/elliott/v51/geometry";
import { aggregate, discontinuous, duration, missingTail, momentum, normalize, retest, vnClock, type Bar } from "../../src/lib/quant-core/elliott/v51/series";
import { confluence, terminalChains } from "../../src/lib/quant-core/elliott/v51/confluence";
import { compareCoverage, decide, endpointError, hitRates, scoreZone } from "../../src/lib/quant-core/elliott/v51/evaluate";
import { basisFactor, eventKey, evaluateLive, gate, removeEvidence } from "../../src/lib/quant-core/elliott/v51/ledger";
import { verdict } from "../../src/lib/quant-core/elliott/v51/journal";
import { compare, guideTests, hypotheses } from "../../src/lib/quant-core/elliott/v51/review";
import { historyTick, tickAt } from "../../src/lib/quant-core/elliott/v51/ticks";
import { buildElliottMap, checkRules, projectStep, type StructNode } from "../../src/lib/quant-core/elliott/v5";
import { hardInvalidation } from "../../src/lib/quant-core/elliott/v5/rules";
import { evaluateLifecycle, type EwScenario } from "../../src/lib/quant-core/elliott/v3/scenarios";
import { DEGREES } from "../../src/lib/quant-core/elliott/eval/gold";

const day = (i: number, from = "2020-01-01") => new Date(Date.parse(from) + i * 864e5).toISOString().slice(0, 10);
const bar = (date: string, low: number, high: number, close: number): Bar => ({ date, open: close, low, high, close, volume: 1 });
const leg = (a: [number, number], b: [number, number], label: string, x: Partial<StructNode> = {}): StructNode => ({
  start: { time: day(a[0]), price: a[1] }, end: { time: day(b[0]), price: b[1] }, level: 0, dir: b[1] > a[1] ? 1 : -1, token: null, label, complete: true, children: [], pattern: null, degree: "minor", kind: "leg", ...x });
/** Cấu trúc từ các điểm [ngày, giá]; con cuối có thể thay bằng một cấu trúc con. */
function tree(points: [number, number][], x: Partial<StructNode> = {}, child: Record<number, Partial<StructNode>> = {}): StructNode {
  const children = points.slice(1).map((p, i) => leg(points[i], p, String(i + 1), child[i]));
  return { ...children[0], children, end: children[children.length - 1].end, kind: "motive", pattern: "IM", complete: false, label: "", ...x };
}
const line = (v: number[], step = 10) => v.map((p, i) => [i * step, p] as [number, number]);
const errs = (n: StructNode, bars: Bar[] = []) => audit(n, bars, null).errors.join(" | ");
const month = (i: number) => new Date(Date.UTC(2000, i + 1, 0)).toISOString().slice(0, 10);
const months = (v: [number, number, number][]) => aggregate(v.map(([l, h, c], i) => bar(month(i), l, h, c)), "M", null);

describe("T01–T40 · Wave School", () => {
  it("T01, T07 · nhãn và phép chiếu chỉ là hàm của giá; không có đầu vào tin tức hay nội dung trợ giúp", () => {
    const bars = Array.from({ length: 300 }, (_, i) => ({ time: day(i), open: 100, high: 101 + 9 * Math.sin(i / 9), low: 88 + 9 * Math.sin(i / 9), close: 95 + 9 * Math.sin(i / 9), volume: 1 }));
    const a = buildElliottMap(bars, { symbol: "X" }), b = buildElliottMap(bars.map((x) => ({ ...x, news: "tin đổi", help: "khác" })), { symbol: "X" });
    expect(b.counts).toEqual(a.counts);
    expect(measurement(tree(line([100, 120, 110])), 1.618, false)!.price).toBeCloseTo(142.36);
  });
  it("T02 · đổi 118 thành 108 thì sóng 4 lấn sóng 1", () => {
    const ok = [100, 110, 105, 125, 118, 130], bad = [100, 110, 105, 125, 108, 130];
    expect(errs(tree(line(ok)))).toBe("");
    expect(errs(tree(line(bad)))).toContain("lấn");
  });
  it("T03 · ngày đã đóng, tuần chưa đóng", () => {
    const bars = ["2026-03-02", "2026-03-03"].map((d) => bar(d, 1, 2, 1)), clock = { today: "2026-03-03", closed: true };
    expect(aggregate(bars, "D", null, [], clock).map((r) => r.provisional)).toEqual([false, false]);
    expect(aggregate(bars, "W", null, [], clock)[0].provisional).toBe(true);
  });
  it("T04 · phản chiếu p' = 300 − p giữ vai trò và tỷ lệ, đổi hướng", () => {
    const v = [100, 120, 110], a = measurement(tree(line(v)), 1.618, false)!, b = measurement(tree(line(v.map((p) => 300 - p))), 1.618, false)!;
    expect(b.price).toBeCloseTo(300 - a.price); expect(b.spec.dir).toBe(-a.spec.dir); expect(b.spec.token).toBe(a.spec.token);
  });
  it("T05 · hồi 50% không có khung cha: luật giữ cả nhánh 1–2 lẫn nhánh A–B", () => {
    const v = line([100, 120, 110]);
    expect(errs(tree(v))).toBe("");
    expect(errs(tree(v, { kind: "corrective", pattern: "ZZ" }))).toBe("");
  });
  it("T06 · đếm sóng con 8, 34, 144; mã không sinh lịch đảo chiều từ dãy này", () => {
    let m = 1, c = 1; const total: number[] = [];
    for (let i = 0; i < 3; i++) { [m, c] = [3 * m + 2 * c, 2 * m + c]; total.push(m + c); }
    expect(total).toEqual([8, 34, 144]);
    for (const f of ["series", "geometry", "confluence", "review", "ledger"]) expect(readFileSync(`src/lib/quant-core/elliott/v51/${f}.ts`, "utf8")).not.toMatch(/\b(34|144)\b/);
  });
  const sc = (dir: 1 | -1, trig = 120, inv = 110, t = 142.36) => ({ dir, trigger: { price: trig, line: null }, invalidation: { price: inv }, targets: [{ price: t }], expiry: { waitBars: 60, runBars: 120 }, createdAt: day(0) }) as unknown as EwScenario;
  const run = (s: EwScenario, rows: [number, number, number][]) => evaluateLifecycle(s, rows.map(([l, h, c], i) => ({ time: day(i + 1), open: c, high: h, low: l, close: c, volume: 1 })));
  it("T08 · 109 làm mất giả định sóng 3; hồi chạm gốc 100 loại cả nhánh sóng 2", () => {
    expect(run(sc(1), [[109, 112, 111]]).state).toBe("invalidated");
    expect(errs(tree(line([100, 120, 100])))).toContain("Sóng 2 không vượt gốc");
    expect(errs(tree(line([100, 120, 109])))).toBe("");
  });
  it("T10 · nhánh sai luật không được ưu tiên dù đạt hết tiêu chí phụ", () => {
    expect(verdict(true, { zone: true, channel: true }, [])).toBe("Sai luật");
    expect(verdict(false, { zone: null, channel: null }, [])).toBe("Thiếu căn cứ");
  });
  it("T11 · A đã xác minh ba nhịp: trái zigzag, hợp với flat", () => {
    const a = { 0: { kind: "corrective" as const, pattern: "ZZ" as const } }, v = line([100, 80, 99]);
    expect(errs(tree(v, { kind: "corrective", pattern: "ZZ" }, a))).toContain("Sóng 1 phải là sóng vận động");
    expect(errs(tree(v, { kind: "corrective", pattern: "FL" }, a))).toBe("");
  });
  it("T12 · W–X–Y–X–Z không chấm bằng luật tam giác và không mặc định đạt", () => {
    const n = tree(line([100, 80, 95, 78, 96, 77]), { kind: "corrective", pattern: "T3" });
    expect(checkRules(n.kind, n.pattern, n.children.map((c) => c.end))).toEqual([]);
    expect(audit(n, [], null).pending.join()).toContain("W–X–Y–X–Z");
  });
  it("T13 · sóng 5 cụt: đo hồi từ điểm cuối 137, cực trị 140 vẫn là đỉnh sóng 3", () => {
    const n = tree(line([100, 115, 108, 140, 125, 137]), { complete: true });
    expect(errs(n)).toBe("");
    expect(priceAt(100, 137, 137, -1, 0.5, false)).toBeCloseTo(118.5);
    expect(n.children[2].end.price).toBe(140);
  });
  it("T14 · đủ 12 mức hai chiều và chiếu ngược ra 1,618", () => {
    const up = tree(line([100, 120])), down = tree(line([120, 100]));
    expect(hypotheses(up, false).map((h) => h.p2!.toFixed(2))).toEqual(["112.36", "110.00", "107.64"]);
    expect(hypotheses(down, false).map((h) => h.p2!.toFixed(2))).toEqual(["107.64", "110.00", "112.36"]);
    for (const [v, want, back] of [[[100, 120, 110], [130, 142.36, 162.36], 142.36], [[120, 100, 110], [90, 77.64, 57.64], 77.64]] as const) {
      const n = tree(line([...v]));
      [1, 1.618, 2.618].forEach((k, i) => expect(measurement(n, k, false)!.price).toBeCloseTo(want[i]));
      expect(projectStep(n, { kind: "price", price: back }).step!.ratio).toBeCloseTo(1.618);
    }
  });
  it("T15 · hồi 45% giữ nguyên 45%", () => {
    const n = tree(line([100, 120, 111]));
    expect((120 - 111) / 20).toBeCloseTo(0.45);
    expect(measurement(n, 1.618, false)!.price).toBeCloseTo(143.36);
  });
  // Cha: 1 = 100→120, 2 → 110, 3 đang chạy; con của 3: 1 = 110→120, 2 → 115, 3 → 138, 4 → 132,40, sóng 5 đang chờ.
  const nested = (o: { childW1?: [number, number]; last?: boolean } = {}) => {
    const [a, b] = o.childW1 ?? [110, 120];
    const third = tree([[60, a], [65, b], [70, 115], [100, 138], [110, 132.4]], { complete: false, label: "3", end: { time: day(110), price: 132.4 } });
    const root = tree([[0, 100], [50, 120], [60, 110], [110, 132.4]], {}, { 2: { ...third, start: { time: day(60), price: 110 } } });
    return root;
  };
  const daily = (n: number, lo = 101, hi = 139) => Array.from({ length: n }, (_, i) => bar(day(i), i > 60 ? 111 : lo, i > 60 ? hi : 119, 115));
  it("T17 · 142,36 và 142,40 giao [142,35; 142,41]; thiếu một nguồn thì không còn hội tụ", () => {
    const root = nested(), r = confluence(root, daily(111), { log: false, tick: 0.05, tolerance: 0.05 });
    const z = r.zones.find((v) => Math.abs(v.lo - 142.35) < 1e-6)!;
    expect(z.hi).toBeCloseTo(142.41); expect(z.first).toBeCloseTo(142.35);
    expect(z.measures.map((m) => m.ratio)).toEqual([1.618, 1]);
    const alone = tree([[0, 100], [50, 120], [60, 110], [110, 132.4]], {}, { 2: { complete: false } });
    expect(confluence(alone, daily(111), { log: false, tick: 0.05, tolerance: 0.05 }).zones).toEqual([]);
  });
  it("T16 · hai phép đo cùng đoạn gốc, hoặc hai tỷ lệ của một bậc, không thành hai căn cứ", () => {
    const one = confluence(tree([[0, 100], [50, 120], [60, 110]]), daily(61), { log: false, tick: 50, tolerance: 50 });
    expect(one.measures.length).toBeGreaterThan(1); expect(one.zones).toEqual([]); expect(one.trials).toBe(0);
    for (const z of confluence(nested(), daily(111), { log: false, tick: 50, tolerance: 50 }).zones) {
      const refs = z.measures.map((m) => m.ref);
      expect(refs[0][1].time <= refs[1][0].time || refs[1][1].time <= refs[0][0].time).toBe(true);
    }
  });
  it("T18, T19 · giao của cả nhóm và lưới giá", () => {
    expect(intersection([2, 3, 4], 1, 1)).toMatchObject({ lo: 3, hi: 3, first: 3 });
    expect(intersection([2, 3, 4.5], 0.5, 1)).toBeNull();
    expect(intersection([142.375, 142.375], 0.015, 0.05)).toBeNull();
    expect(intersection([2, 2.02], 0.01, 0.01)).not.toBeNull(); // chạm đúng biên, từng trượt vì sai số dấu phẩy động
  });
  it("T20 · chỉ ô rỗng lấy mặc định", () => {
    expect([readNumber("", 0.5), readNumber("0", 0.5), readNumber("abc", 0.5), readNumber("Infinity", 0.5), readNumber("1,618", 0.5)]).toEqual([0.5, null, null, null, 1.618]);
  });
  it("T21 · mức trái luật có lý do nhưng không vào hội tụ", () => {
    const n = tree(line([100, 120, 110])), r = projectStep(n, { kind: "price", price: 115 });
    expect(r.violations.length).toBeGreaterThan(0);
    const z = confluence(nested(), daily(111), { log: false, tick: 1, tolerance: 1 });
    expect(z.measures.every((m) => m.price > 120)).toBe(true);
  });
  it("T22, T32 · râu vượt ngưỡng hoặc đóng ĐÚNG ngưỡng chưa kích hoạt; nến kích hoạt không chấm đích", () => {
    expect(run(sc(1), [[111, 121, 119]]).state).toBe("waiting");
    expect(run(sc(1), [[111, 121, 120]]).state).toBe("waiting");
    expect(run(sc(-1, 100, 110, 77.64), [[99, 109, 100]]).state).toBe("waiting");
    expect(run(sc(1), [[111, 143, 121]]).state).toBe("triggered");
    expect(scoreZone({ dir: 1, trigger: 120, invalid: 110, zone: [142.35, 142.41], waitBars: 60, runBars: 120 }, [bar(day(1), 111, 143, 121)]).outcome).toBe("OPEN");
  });
  const zc = { dir: 1 as const, trigger: 120, invalid: 110, zone: [142.35, 142.41] as [number, number], waitBars: 60, runBars: 120 };
  it("T23 · cùng nến chạm đích và vô hiệu: v5 vô hiệu, nghiên cứu ghi mơ hồ", () => {
    expect(run(sc(1), [[111, 122, 121], [109, 143, 130]]).state).toBe("invalidated");
    const r = scoreZone(zc, [bar(day(1), 111, 122, 121), bar(day(2), 109, 143, 130)]);
    expect(r.outcome).toBe("AMBIGUOUS"); expect(hitRates([r.outcome]).hits).toBe(0);
  });
  it("T24, T37 · chờ 60 rồi 61, theo dõi 120 rồi 121; sự kiện ưu tiên trước hết hạn", () => {
    const wait = (n: number) => Array.from({ length: n }, () => [111, 119, 115] as [number, number, number]), on: [number, number, number] = [111, 122, 121], hold = (n: number) => Array.from({ length: n }, () => [111, 130, 125] as [number, number, number]);
    const zone = (v: [number, number, number][]) => scoreZone(zc, v.map(([l, h, c], i) => bar(day(i + 1), l, h, c))).outcome;
    expect([run(sc(1), wait(60)).state, run(sc(1), wait(61)).state]).toEqual(["waiting", "expired"]);
    expect([zone(wait(60)), zone(wait(61))]).toEqual(["WAITING", "WAIT_EXPIRED"]);
    expect(run(sc(1), [...wait(60), on]).state).toBe("triggered");
    expect([run(sc(1), [on, ...hold(120)]).state, run(sc(1), [on, ...hold(121)]).state]).toEqual(["triggered", "expired"]);
    expect([zone([on, ...hold(120)]), zone([on, ...hold(121)])]).toEqual(["OPEN", "EXPIRED"]);
    expect(run(sc(1), [on, ...hold(120), [111, 143, 130]]).state).toBe("target1");
  });
  it("T25 · sóng 3 ngắn nhất", () => {
    const v = (l5: number) => line([100, 120, 110, 125, 121, 121 + l5]);
    expect(errs(tree(v(16)))).toContain("ngắn nhất"); expect(errs(tree(v(15)))).not.toContain("ngắn nhất");
  });
  it("T26 · đường chéo ở sóng 3 bị loại; chưa biết bên trong thì chờ", () => {
    const v = line([100, 120, 110, 140]);
    expect(errs(tree(v, {}, { 2: { kind: "motive", pattern: "LD" } }))).toContain("xung lực");
    const r = audit(tree(v), [], null); expect(r.errors).toEqual([]); expect(r.pending).toContain("Chưa xác minh cấu trúc con 3");
  });
  it("T27 · pivot cần hai nến sau: chỉ công bố từ lúc biết; neo tạm không dùng để chiếu", () => {
    const n = tree(line([100, 120, 110])); n.children[1].provisional = true;
    expect(measurement(n, 1.618, false)).toBeNull(); expect(channelPoints(n, "base")).toEqual([]);
    delete n.children[1].provisional; expect(measurement(n, 1.618, false)).not.toBeNull();
  });
  it("T28 · trùng phiên khác giá bị từ chối; thiếu phiên được đánh dấu", () => {
    expect(() => normalize([bar(day(1), 1, 2, 1), bar(day(1), 1, 2, 2)])).toThrow("mâu thuẫn");
    const r = aggregate([bar("2026-03-02", 1, 2, 1), bar("2026-03-04", 1, 2, 1)], "D", null, ["2026-03-02", "2026-03-03", "2026-03-04"]);
    expect(discontinuous(r, 1, "D")).toBe(true);
    expect(missingTail([bar("2026-03-02", 1, 2, 1)], ["2026-03-02", "2026-03-03"])).toBe(1);
  });
  it("T30 · râu bên trong sóng 4 chạm vùng sóng 1", () => {
    const n = tree(line([100, 120, 110, 150, 130]));
    const bars = Array.from({ length: 41 }, (_, i) => bar(day(i), i === 35 ? 119 : i > 20 ? 125 : 105, 150, 126));
    expect(errs(n, bars)).toContain("biên sóng 4"); expect(errs(n)).toBe("");
  });
  it("T31 · chạm đúng 110 vô hiệu kịch bản cả hai chiều nhưng chưa xuyên mốc của cây", () => {
    expect(run(sc(1), [[110, 112, 111]]).state).toBe("invalidated"); expect(run(sc(-1, 100, 110, 77.64), [[105, 110, 108]]).state).toBe("invalidated");
    const h = hardInvalidation({ structure: tree(line([100, 120, 110, 125]), {}, { 2: { complete: false } }) })!;
    expect(h.price).toBe(110); expect(110 < h.price).toBe(false);
  });
  it("T33 · râu giữa sóng 2 phá gốc: loại cả hai chiều; chung nến đỉnh sóng 1 thì chờ", () => {
    const mk = (f: (p: number) => number, at: number) => {
      const n = tree(line([100, 120, 110].map(f)));
      const b = Array.from({ length: 21 }, (_, i) => { const [x, y] = [f(i === at ? 99 : 105), f(119)]; return bar(day(i), Math.min(x, y), Math.max(x, y), f(112)); });
      return audit(n, b, null);
    };
    for (const f of [(p: number) => p, (p: number) => 220 - p]) {
      expect(mk(f, 15).errors.join()).toContain("biên sóng 2");
      const shared = mk(f, 10); expect(shared.errors).toEqual([]); expect(shared.pending.join()).toContain("thứ tự trong nến");
      expect(mk(f, 20).errors.join()).toContain("biên sóng 2"); // nến cuối nằm trọn sau đỉnh sóng 1
    }
  });
  it("T34 · không có vòng xếp hạng khi chỉ chung tiêu chí từng cặp", () => {
    const r = compare([{ id: "A", tests: { a: true, b: null, c: false } }, { id: "B", tests: { a: false, b: true, c: null } }, { id: "C", tests: { a: null, b: false, c: true } }]);
    expect(r.shared).toEqual([]); expect(new Set(r.ranked.map((x) => x.score)).size).toBe(1);
  });
  it("T35 · khác nhánh, hoặc thời gian không giao, thì không hội tụ", () => {
    // Con chờ sóng 3 (không phải sóng cuối) nên không cùng điểm kết thúc với cha.
    const early = tree([[0, 100], [50, 120], [60, 110], [70, 115]], {}, { 2: { ...tree([[60, 110], [65, 120], [70, 115]], { label: "3" }) } });
    expect(terminalChains(early).every((c) => c.length === 1)).toBe(true);
    // Nhịp con quá ngắn so với cha: cửa sổ thời gian của hai phép đo rời nhau.
    const r = confluence(nested(), daily(119), { log: false, tick: 0.05, tolerance: 0.05 });
    expect(r.zones).toEqual([]); expect(r.dropped.some((d) => d.reason.includes("cửa sổ thời gian"))).toBe(true);
  });
  const live = (x = {}) => ({ basis: [], level: 56, invalid: null, side: 1 as const, lock: day(1), frozenAt: `${day(1)}T10:00:00Z`, frame: "D" as const, expires: 5, ...x });
  const scoreLive = (c: number[], x = {}) => { const b = c.map((p, i) => bar(day(i), p - 1, p + 1, p)); return evaluateLive(live({ basis: [{ date: b[1].date, close: b[1].close }], ...x }), aggregate(b, "D", null), b); };
  it("T36 · vượt ngưỡng sau pivot nhưng trước khi lưu: không kích hoạt hồi tố", () => {
    expect(scoreLive([50, 50, 57, 57], { frozenAt: `${day(2)}T10:00:00Z` }).state).toBe("ABOVE_AT_LOCK");
    expect(scoreLive([50, 50, 57]).state).toBe("CROSSED");
  });
  it("T38 · chín bậc tham khảo không đổi bảy khoá lưu", () => {
    expect(DEGREES).toHaveLength(7); expect(degrees).toHaveLength(9);
    expect(degrees.map((d) => d.toLowerCase()).filter((d) => (DEGREES as readonly string[]).includes(d))).toEqual([...DEGREES]);
  });
  it("T39 · nhảy qua cả vùng: v5 đạt target1, nghiên cứu ghi GAP", () => {
    const rows: [number, number, number][] = [[111, 122, 121], [143, 145, 144]];
    expect(run(sc(1), rows).state).toBe("target1");
    expect(scoreZone(zc, rows.map(([l, h, c], i) => bar(day(i + 1), l, h, c))).outcome).toBe("GAP");
  });
  it("T40 · trung vị sai số chuẩn hoá", () => expect(endpointError([{ end: 102, mid: 100, l1: 10 }, { end: 103, mid: 100, l1: 30 }, { end: 1, mid: 1, l1: 0 }])).toEqual({ median: expect.closeTo(0.15, 9), n: 2, dropped: 1 }));
});

describe("T41–T60 · công cụ dài hạn CI1–CI6", () => {
  it("T41 · tháng đang mở là tạm", () => expect(aggregate([bar("2026-03-02", 1, 9, 9)], "M", null, [], { today: "2026-03-02", closed: true })[0].provisional).toBe(true));
  it("T42 · thiếu phiên được báo; tuần bắc cầu chia đúng về hai tháng", () => {
    const b = ["2026-03-30", "2026-03-31", "2026-04-01", "2026-04-03"].map((d) => bar(d, 1, 2, 1));
    const r = aggregate(b, "M", null, ["2026-03-30", "2026-03-31", "2026-04-01", "2026-04-02", "2026-04-03"]);
    expect(r.map((x) => [x.date, x.missing])).toEqual([["2026-03-31", 0], ["2026-04-03", 1]]);
  });
  it("T43, T68 · 120 nến tháng vẫn mô tả được; cây v5 không nhận khi thiếu nến ngày", () => {
    const r = months(Array.from({ length: 119 }, (_, i) => [90, 110, 100 + (i % 7)]));
    expect(momentum(r, "M").rsi.filter((v) => v != null).length).toBeGreaterThan(100);
    expect(buildElliottMap(r.map((x) => ({ ...x, time: x.date, volume: 1 })), { symbol: "X" }).counts).toEqual([]);
  });
  it("T44, T45 · 242 khoảng, 243 nến; mất một tháng thì 241 khoảng và 1 kỳ thiếu", () => {
    const r = months(Array.from({ length: 243 }, () => [1, 2, 1]));
    expect(r[242].date.slice(0, 7)).toBe("2020-03"); expect(duration(r, "M", 0, 242)).toMatchObject({ bars: 242, missing: 0 });
    r.splice(100, 1); expect(duration(r, "M", 0, 241)).toMatchObject({ bars: 241, missing: 1 });
  });
  it("T46 · ngày lịch 59, 60, 61, đều 2 khoảng tháng", () => {
    const f = (d: string[]) => { const x = duration(aggregate(d.map((v) => bar(v, 1, 2, 1)), "M", null), "M", 0, 2)!; return [x.days, x.bars]; };
    expect([f(["2023-01-31", "2023-02-28", "2023-03-31"]), f(["2024-01-31", "2024-02-29", "2024-03-31"]), f(["2024-03-31", "2024-04-30", "2024-05-31"])]).toEqual([[59, 2], [60, 2], [61, 2]]);
  });
  it("T47 · hồi 25 và 20, chiếu 50 và 80", () => {
    expect([priceAt(10, 40, 40, -1, 0.5, false), priceAt(10, 40, 40, -1, 0.5, true)!.toFixed(6), priceAt(10, 40, 20, 1, 1, false), priceAt(10, 40, 20, 1, 1, true)!.toFixed(6)]).toEqual([25, "20.000000", 50, "80.000000"]);
  });
  it("T48 · neo không dương bị từ chối", () => { expect(priceAt(0, 40, 20, 1, 1, false)).toBeNull(); expect(channel([{ x: 0, price: 0 }, { x: 1, price: 2 }, { x: 0, price: 3 }], false)).toBeNull(); });
  it("T49 · hai nhãn hồi 0,5 và 0,618 theo log cho lại hai neo", () => {
    const [H, L] = [49.83166, 3.46001];
    expect(priceAt(L, H, H, -1, 0.5, true)).toBeCloseTo(13.1308, 3); expect(priceAt(L, H, H, -1, 0.618, true)).toBeCloseTo(9.5851, 3);
  });
  const Z = (x = {}) => ({ low: 47, high: 49, side: 1 as const, lock: month(0), limit: 3, ...x });
  const zone = (v: [number, number, number][], x = {}) => retest(months(v), "M", Z(x));
  it("T50 · đáy 48,869 còn cách đường 48: chưa chạm", () => expect(zone([[47, 48, 48], [47, 52, 51], [48.869, 52, 51]], { low: 47.5, high: 48 }).touch).toBe(-1));
  it("T51 · đóng đúng 49 chưa phá; nến phá không xét kiểm tra lại", () => {
    expect(zone([[47, 49, 48], [47, 50, 49]]).state).toBe("waiting"); expect(zone([[47, 49, 48], [47, 50, 49], [47, 52, 51]])).toMatchObject({ state: "broken", touch: -1 });
  });
  it("T52, T53 · xuyên rồi hồi là giữ; nhảy hẳn qua là GAP", () => {
    expect(zone([[47, 49, 48], [47, 52, 51], [46, 52, 50]])).toMatchObject({ state: "held", wick: true });
    expect(zone([[47, 49, 48], [47, 52, 51], [44, 46, 45]])).toMatchObject({ state: "gap", touch: -1 });
  });
  it("T54 · giữ ngay ở kỳ cuối, đóng 49 thì hết hạn", () => {
    const v: [number, number, number][] = [[47, 49, 48], [47, 52, 51], [49.5, 52, 51], [48, 50, 48.5]];
    expect(zone([...v, [48, 51, 50]]).state).toBe("held"); expect(zone([...v, [48, 51, 49]]).state).toBe("expired");
  });
  const flat = channel([{ x: 0, price: 10 }, { x: 5, price: 10 }, { x: 0, price: 20 }], false)!;
  it("T55, T56, T63 · tái nhập dùng biên của chính kỳ đó; vượt thẳng qua không phải tái nhập; kênh trùng thì không có q", () => {
    expect([flat(1, 8)!.q, flat(2, 15)!.q, flat(3, 22)!.q].map((q) => +q.toFixed(2))).toEqual([-0.2, 0.5, 1.2]);
    expect(channel([{ x: 0, price: 10 }, { x: 5, price: 10 }, { x: 0, price: 10 }], false)).toBeNull();
    expect(channel([{ x: 0, price: 10 }, { x: 5, price: 10 }, { x: 0, price: 10.04 }], false, 0.05)).toBeNull();
    const steep = channel([{ x: 0, price: 10 }, { x: 1, price: 12 }, { x: 0, price: 20 }], false)!;
    expect(steep(0, 9)!.q).toBeLessThan(0); expect(steep(1, 11)!.q).toBeLessThan(0);
  });
  it("T57 · phân kỳ chỉ công bố sau hai nến xác nhận; giá phẳng không có phân kỳ", () => {
    const c = [...Array.from({ length: 20 }, (_, i) => 60 + i * 2 - (i % 3)), 100, 92, 88, 90, 86, 92, 95, 99, 103, 110, 104, 101, 100];
    const r = months(c.map((p) => [p - 1, p + 1, p])), d = momentum(r, "M").divergence;
    expect(d).toMatchObject({ side: "high" }); expect(d.known).toBe(r[d.b + 2].date);
    expect(momentum(r.slice(0, d.b + 2), "M").divergence?.b).not.toBe(d.b);
    expect(momentum(months(Array.from({ length: 40 }, () => [1, 1, 1])), "M").divergence).toBeUndefined();
  });
  it("T58 · bỏ RSI không đổi kết luận; bỏ kênh thì chưa đủ căn cứ", () => {
    const all = { zone: true, channel: true };
    expect(verdict(false, all, ["rsi"])).toBe(verdict(false, all, [])); expect(verdict(false, all, ["channel"])).toBe("Thiếu căn cứ");
  });
});

describe("T61–T76 · độ bền và sổ giả thuyết", () => {
  it("T61 · sáu biến thể ±1 đúng số trong đặc tả, đều rời [142; 143]", () => {
    const s = sensitivity(tree(line([100, 120, 110])), 1.618, false, 1)!;
    expect(s.tests.map((t) => +t.value!.toFixed(3))).toEqual([143.978, 140.742, 140.742, 143.978, 141.36, 143.36]);
    expect(s.tests.every((t) => t.value! < 142 || t.value! > 143)).toBe(true); expect(s.edge).toBe(false);
  });
  it("T62 · neo sát biên luật: báo biến thể sai", () => {
    const s = sensitivity(tree(line([100, 120, 100.5])), 1.618, false, 1)!;
    expect(s.edge).toBe(true); expect(s.valid).toBeLessThan(s.tests.length);
    expect(s.tests.filter((t) => t.time === day(20)).map((t) => +t.delta.toFixed(1))).toEqual([-0.5, 0.5]); // neo lệch lưới tới mức kề
  });
  it("T64 · kênh trôi qua giá đứng yên là tái nhập hình học, giá không đổi", () => {
    const c = channel([{ x: 0, price: 20 }, { x: 10, price: 10 }, { x: 0, price: 24 }], false)!;
    expect(c(1, 18)!.q).toBeLessThan(0); expect(c(3, 18)!.q).toBeGreaterThan(0);
    expect(readFileSync("src/components/MainTabs/TaVnIndex/WaveStudy.tsx", "utf8")).toContain("Giá đứng yên");
  });
  it("T70, T74 · loại neo kéo theo mọi dẫn xuất; có vòng thì từ chối và nêu đường vòng", () => {
    expect(removeEvidence(["channelAnchors"])).toEqual({ removed: ["channel", "channelAnchors", "reentry"], cycle: null });
    expect(removeEvidence(["a"], { a: ["b"], b: ["c"], c: ["a"] })).toEqual({ removed: [], cycle: ["a", "b", "c", "a"] });
  });
  it("T71 · sai luật cứng giữ INVALID; nhóm rỗng là lỗi cấu hình", () => {
    expect([gate(true, []), gate(false, []), gate(false, [true, null]), gate(false, [null, false]), gate(false, [true])]).toEqual(["INVALID", "CONFIG_ERROR", "UNKNOWN", "FAIL", "PASS"]);
    expect(verdict(false, { zone: true, channel: true }, ["zone", "channel"])).not.toBe("Đạt điều kiện mô phỏng");
  });
  it("T72 · đổi thứ tự loại trừ vẫn là một sự kiện; đổi snapshot thì khác", () => {
    const k = (exclude: string[], snapshot = "X@1") => eventKey({ study: "s", hypothesis: "h", revision: 1, symbol: "X", frame: "D", mode: "LIVE", snapshot, exclude, condition: "c", type: "CROSSED", period: "p" });
    expect(k(["b", "a", "a"])).toBe(k(["a", "b"])); expect(k(["a"], "X@2")).not.toBe(k(["a"]));
  });
  it("T75 · 60/100 so với 36/50 không phải cải thiện", () => expect(compareCoverage({ hits: 60, calls: 100 }, { hits: 36, calls: 50 }, 100)).toMatchObject({ improved: false, conditional: expect.closeTo(0.12, 9), overall: expect.closeTo(-0.24, 9) }));
  it("T76 · chưa khoá ngưỡng, thiếu khối, hoặc cận dưới chưa vượt thì không đề xuất đổi", () => {
    const reg = { registeredAt: "2026-01-01", minGain: 0.02, minBlocks: 20, maxCoverageDrop: 0.1 }, ok = { blocks: 20, ciLow: 0.03, coverageChange: 0, leaks: 0 };
    expect(decide({ ...reg, minGain: null }, ok).adopt).toBe(false);
    expect([{ blocks: 19 }, { ciLow: 0.02 }, { leaks: 1 }, { coverageChange: -0.2 }].map((x) => decide(reg, { ...ok, ...x }).adopt)).toEqual([false, false, false, false]);
    expect(decide(reg, ok).adopt).toBe(true);
  });
});

describe("lỗi tìm được khi tiếp quản EW-51", () => {
  it("sóng E của tam giác chiếu được; C, D vượt đầu sóng trước bị từ chối", () => {
    const tri = (v: number[]) => tree(line(v), { kind: "corrective", pattern: "TR" });
    expect(measurement(tri([100, 80, 96, 84, 93]), 0.618, false)?.price).toBeCloseTo(93 - 0.618 * 9);
    expect(measurement(tri([100, 80, 96]), 1.618, false)).toBeNull(); expect(measurement(tri([100, 80, 96]), 0.786, false)).not.toBeNull();
    expect(trianglePartial("TR", [100, 80, 96, 78].map((price, i) => ({ time: day(i), price }))).join()).toContain("sóng C vượt");
    expect(trianglePartial("TR", [100, 80, 96, 84].map((price, i) => ({ time: day(i), price })))).toEqual([]);
    expect(errs(tri([100, 80, 96, 78]))).toContain("sóng C vượt");
  });
  it("nêm kết thúc 3-3-3-3-3 hợp lệ; xung lực có chân sai họ thì không", () => {
    const c = { kind: "corrective" as const, pattern: "ZZ" as const }, m = { kind: "motive" as const, pattern: "IM" as const };
    const ed = tree(line([100, 130, 110, 135, 120, 139]), { pattern: "ED" }, { 0: c, 1: c, 2: c, 3: c, 4: c });
    expect(errs(ed)).toBe("");
    const v = line([100, 110, 105, 125, 118, 130]);
    expect(errs(tree(v, {}, { 0: m, 1: c, 2: m, 3: c, 4: m }))).toBe("");
    expect(errs(tree(v, {}, { 0: c, 1: m, 2: m }))).toMatch(/Sóng 1 phải.*Sóng 2 phải/);
    expect(errs(tree(v, {}, { 0: { ...m, pattern: "ED" }, 1: c, 2: m, 3: c, 4: { ...m, pattern: "LD" } }))).toMatch(/Nêm kết thúc.*Nêm mở đầu/);
  });
  it("sóng 2 đang chạy đã phá gốc thì báo lỗi, xét tới nến mới nhất", () => {
    const n = tree(line([100, 120, 112]), {}, { 1: { complete: false } });
    expect(errs(n, Array.from({ length: 30 }, (_, i) => bar(day(i), i === 28 ? 90 : 105, 121, 112)))).toContain("biên sóng 2");
  });
  it("mục tiêu đã chạm không còn là hội tụ phía trước", () => {
    const m = measurement(tree(line([100, 120, 110])), 1, false)!;
    expect(reachedAt(m, [bar(day(20), 100, 140, 111), bar(day(21), 111, 131, 130)])).toBe(day(21));
  });
  it("tuần nghỉ Tết trọn vẹn không phải tuần thiếu; tuần sàn mở mà mã không có nến thì có", () => {
    const cal = ["2026-02-09", "2026-02-23", "2026-03-02", "2026-03-09"], b = [cal[0], cal[1], cal[3]].map((d) => bar(d, 1, 2, 1)), r = aggregate(b, "W", null, cal);
    expect([discontinuous(r, 1, "W"), discontinuous(r, 2, "W")]).toEqual([false, true]); expect(duration(r, "W", 0, 1)!.missing).toBe(0);
  });
  it("luân phiên so theo họ; nêm không chấm theo hướng dẫn của xung lực", () => {
    const v = line([100, 110, 105, 125, 118, 130]), k = (p2: string, p4: string, x = {}) => guideTests(tree(v, x, { 1: { pattern: p2 as never }, 3: { pattern: p4 as never } }))["Luân phiên dạng"];
    expect([k("FL", "EX-FL"), k("ZZ", "FL"), k("FL", "EX-FL", { pattern: "ED" })]).toEqual([false, true, undefined]);
  });
  it("bước giá theo sàn, theo ngày; lịch sử tính bằng nghìn đồng", () => {
    expect([tickAt(9_990, "2020-01-01", "HOSE"), tickAt(10_000, "2020-01-01", "HOSE"), tickAt(50_000, "2020-01-01", "HOSE"), tickAt(9_990, "2015-01-01", "HOSE"), tickAt(9_990, "2020-01-01", "HNX"), tickAt(9_990, "2020-01-01", null)]).toEqual([10, 50, 100, 100, 100, null]);
    expect(historyTick(72.5, "2026-01-01", "HOSE", false)).toBeCloseTo(0.1); expect(historyTick(1800, "2026-01-01", null, true)).toBe(0.01);
  });
  it("đổi gốc giá đều thì quy đổi, không đều thì dừng", () => {
    const b = [1, 2, 3].map((i) => bar(day(i), 9, 11, 10)), base = b.map((x) => ({ date: x.date, close: 20 }));
    expect(basisFactor(base, b)).toBe(0.5); expect(basisFactor([{ date: day(1), close: 20 }, { date: day(2), close: 10 }], b)).toBeNull();
  });
  it("địa chỉ sóng luôn ra được bậc lớn → nhỏ", () => expect(branches(tree(line([1, 2, 1.5]))).map((x) => x.key)).toEqual(["0"]));
  it("giờ Việt Nam: 15:59 chưa đóng, 16:00 đóng", () => expect([vnClock(Date.parse("2026-03-02T08:59:00Z")).closed, vnClock(Date.parse("2026-03-02T09:00:00Z")).closed]).toEqual([false, true]));
});
