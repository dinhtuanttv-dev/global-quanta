// EW-59 — lớp Elliott một đường duy nhất: không hai dây trên cùng một nến, đỉnh nào của đường cũng có nhãn, đầu tạm neo đúng phía.
import { describe, expect, it } from "vitest";
import { clearLineItems, clearPath, dropClamped, elliottClearItems } from "../../ta-command-center/chart/elliottClearScene";
import { elliottStdItems } from "../../ta-command-center/chart/elliottStdScene";
import type { SceneItem } from "../../ta-command-center/chart/scene";
import type { OhlcvBar } from "../../ta-command-center/types";
import type { V4Model, V4Wave } from "./v4/panelModel";
import { breaksInner, tieNote } from "./v52/panel";
import type { StructNode, WaveCount } from "./v5";

const dayAt = (i: number) => new Date(Date.UTC(2015, 0, 1) + i * 864e5).toISOString().slice(0, 10);
const P: [number, number][] = [[0, 100], [20, 130], [30, 115], [40, 150], [60, 125], [80, 140], [90, 110], [120, 170], [130, 160]];
const C: OhlcvBar[] = [];
for (let k = 1; k < P.length; k++) { const [a, p] = P[k - 1], [b, q] = P[k]; for (let i = k === 1 ? 0 : a + 1; i <= b; i++) { const c = p + ((q - p) * (i - a)) / (b - a); C.push({ date: dayAt(i), open: c, high: c + 1, low: c - 1, close: c, volume: 1 } as OhlcvBar); } }
const at = (i: number) => ({ time: dayAt(i), price: P.find((x) => x[0] === i)![1] });
const w = (path: string, degree: V4Wave["degree"], token: V4Wave["token"], a: number, b: number, complete = true): V4Wave => ({ path, degree, token, start: at(a), end: at(b), dir: at(b).price > at(a).price ? 1 : -1, complete, open: !complete, bars: b - a, ratio: null });
const waves = [
  w("0", "minor", "1", 0, 40), w("0.0", "minute", "A", 0, 20), w("0.1", "minute", "B", 20, 30), w("0.2", "minute", "C", 30, 40),
  w("1", "minor", "2", 40, 90), w("1.0", "minute", "A", 40, 60), w("1.1", "minute", "B", 60, 80), w("1.2", "minute", "C", 80, 90),
  w("2", "minor", "3", 90, 130, false), w("2.0", "minute", "1", 90, 120), w("2.1", "minute", "2", 120, 130, false),
];
const model = { waves, rows: [], labels: [] } as unknown as V4Model;
const view = { px: 1, log: false, forming: false };
const segs = (xs: SceneItem[]) => xs.flatMap((x) => (x.kind === "segment" ? [{ a: x.a.t, b: x.b.t, pa: x.a.price, pb: x.b.price, dash: !!x.dash }] : []));
/** Số nến nằm giữa hai đầu của từ hai dây trở lên. */
const doubled = (xs: SceneItem[]) => C.filter((c) => segs(xs).filter((s) => s.a < c.date && c.date < s.b).length > 1).length;

describe("EW-59 một đường duy nhất", () => {
  it("bản cũ có nến chịu hai dây; bản mới không có nến nào", () => {
    expect(doubled(elliottStdItems(model, C, null, view))).toBeGreaterThan(50);
    expect(doubled(elliottClearItems(model, C, null, view))).toBe(0);
  });
  it("các chặng nối liền nhau từ đầu tới cuối cách đếm; chỉ chặng đang chạy là nét đứt", () => {
    const s = segs(elliottClearItems(model, C, null, view));
    expect(s.map((x) => [x.a, x.b])).toEqual([[0, 20], [20, 30], [30, 40], [40, 60], [60, 80], [80, 90], [90, 120], [120, 130]].map(([a, b]) => [dayAt(a), dayAt(b)]));
    expect(s.slice(1).every((x, i) => x.pa === s[i].pb)).toBe(true);
    expect(s.map((x) => x.dash)).toEqual([false, false, false, false, false, false, false, true]);
  });
  it("mỗi đỉnh đã chốt của đường đều có nhãn, và không có nhãn nằm ngoài đường", () => {
    const xs = elliottClearItems(model, C, null, view), lab = xs.flatMap((x) => (x.kind === "pivots" ? [x.t] : [])).sort(), v = segs(xs).filter((x) => !x.dash).map((x) => x.b).sort();
    expect(lab).toEqual(v);
  });
  it("tắt nút Đường nối: không còn dây, nhãn giữ nguyên", () => {
    const off = elliottClearItems(model, C, { fib: false, channel: false, sub: false, proj: false, noLine: true }, view), pick = (xs: SceneItem[]) => xs.filter((x) => x.kind === "pivots");
    expect(segs(off)).toEqual([]);
    expect(pick(off)).toEqual(pick(elliottClearItems(model, C, null, view)));
  });
  it("sóng con không nối liền (thiếu một chân) thì giữ dây của sóng mẹ, không tự bịa đoạn", () => {
    const { leaf } = clearPath({ waves: waves.filter((x) => x.path !== "1.1") }, C, "minor");
    expect(leaf.map((x) => x.path)).toEqual(["0.0", "0.1", "0.2", "1", "2.0", "2.1"]);
  });
  it("sóng con bị dồn về cùng bậc với sóng mẹ thì không mở tiếp", () => {
    const same = waves.map((x) => (x.path!.startsWith("1.") ? { ...x, degree: "minor" as const } : x));
    expect(clearPath({ waves: same }, C, "minor").leaf.map((x) => x.path)).toContain("1");
  });
  it("sóng đang chạy có điểm cuối là ĐÁY dù giá còn cao hơn gốc: neo vào đáy nến", () => {
    const up: V4Wave = { ...w("0", "minor", "3", 90, 130, false), end: { time: dayAt(130), price: C[130].low } };
    expect(segs(clearLineItems([up], C, 1))[0].pb).toBe(C[130].low);
  });
});

describe("EW-59 nhãn trùng bậc và cách đếm ngang điểm", () => {
  it("bỏ sóng con mang cùng bậc với sóng mẹ, giữ sóng mẹ", () => {
    const same = waves.map((x) => (x.path!.startsWith("1.") ? { ...x, degree: "minor" as const } : x));
    expect(dropClamped(same).map((x) => x.path)).toEqual(["0", "0.0", "0.1", "0.2", "1", "2", "2.0", "2.1"]);
  });
  it("chỉ báo khi chênh dưới 0,02", () => {
    const c = (rank: number, score: number) => ({ rank, score }) as WaveCount;
    expect(tieNote([c(2, 0.71), c(1, 0.72), c(3, 0.6)])).toMatch(/^Cách đếm 1 và 2 /);
    expect(tieNote([c(1, 0.72), c(2, 0.69)])).toBeNull();
    expect(tieNote([c(1, 0.72)])).toBeNull();
  });
});

describe("EW-59 mức tỉ lệ không được trái với cấu trúc bên trong", () => {
  const leg = (token: string, a: number, b: number, complete = true) => ({ level: 1, degree: "minor", kind: "leg", pattern: null, label: "", token, dir: b > a ? 1 : -1, start: { time: dayAt(0), price: a }, end: { time: dayAt(1), price: b }, complete, children: [] });
  const tri = (n: number) => ({ level: 2, degree: "intermediate", kind: "corrective", pattern: "TR", label: "", token: "C", dir: -1, start: { time: dayAt(0), price: 22 }, end: { time: dayAt(1), price: 18 }, complete: false,
    children: [leg("A", 22, 15), leg("B", 15, 21), leg("C", 21, 17.1), leg("D", 17.1, 20), leg("E", 20, 18, false)].slice(0, n).map((x, i) => (i === n - 1 ? { ...x, complete: false } : x)) }) as unknown as StructNode;
  it("CTF: tam giác đang ở sóng E thì mức thủng đáy C bị bỏ, mức còn trong tam giác được giữ", () => {
    expect(breaksInner(11.988, [tri(5)])).toBe(true);
    expect(breaksInner(17.5, [tri(5)])).toBe(false);
  });
  it("cấu trúc trong chưa tới sóng cuối thì chưa kết luận", () => expect(breaksInner(11.988, [tri(4)])).toBe(false));
});
