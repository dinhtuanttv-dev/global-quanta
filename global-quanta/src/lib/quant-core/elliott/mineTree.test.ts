// EW-58 — cách đếm của tôi nhiều bậc.
import { describe, expect, it } from "vitest";
import { mineText } from "./mineCount";
import { canDegree, checkTree, dragInTree, EMPTY_TREE, endOf, fitVersions, groupAt, groupName, isClosed, machineTrees, nextLabelAt, placeInTree, removeGroup, removeLast, runningPath, savedOf, setDegree, setKind, splitLeg, treeErrors, treeLevels, treeOf, treeStatus, type MineTree } from "./mineTree";
import type { UserCountVersion } from "./userCount";
import type { StructNode } from "./v5/types";
import { elliottMineItems } from "../../ta-command-center/chart/elliottScene";
import { MINE_VIEW_ALL, type MineView } from "../../ta-command-center/chart/mineTreeScene";
import type { OhlcvBar } from "../../ta-command-center/types";
// @ts-expect-error tệp JS của Gateway không có khai báo kiểu
import { sanitizeCountsDoc } from "../../../../backend/src/market/watchlists/userElliottCounts.js";

const day = (i: number) => new Date(Date.UTC(2018, 0, 1 + i)).toISOString().slice(0, 10);
/** Đường giá gấp khúc đi qua các mốc [nến, giá]; đúng mốc thì đỉnh và đáy nến bằng giá mốc. */
function line(legs: [number, number][]): OhlcvBar[] {
  const out: OhlcvBar[] = [];
  for (let k = 1; k < legs.length; k++) for (let i = legs[k - 1][0]; i < legs[k][0] || (k === legs.length - 1 && i === legs[k][0]); i++) {
    const c = legs[k - 1][1] + ((legs[k][1] - legs[k - 1][1]) * (i - legs[k - 1][0])) / (legs[k][0] - legs[k - 1][0]);
    out.push({ date: day(i), open: c, high: c, low: c, close: c, volume: 1 } as OhlcvBar);
  }
  return out;
}
// Sóng 1 = 0..50 (năm sóng con), sóng 2 = 50..80 (a-b-c), sóng 3 đang chạy từ 80, bên trong đã có i, ii.
const LEGS: [number, number][] = [[0, 100], [10, 110], [20, 105], [30, 125], [40, 118], [50, 130], [60, 118], [70, 124], [80, 112], [95, 130], [105, 121], [115, 127]];
const bars = line(LEGS), P = (i: number) => ({ date: day(i), price: LEGS.find((l) => l[0] === i)?.[1] ?? bars[i].close });
const put = (t: MineTree, g: number, ...at: number[]) => at.reduce((x, i) => placeInTree(x, g, groupAt(x, g).points.length, bars, P(i))!, t);
const base = () => put({ ...EMPTY_TREE, degree: "intermediate" }, 0, 0, 50, 80);
function full() {
  let t = base(); const one = splitLeg(t, 0, 1)!; t = put(one.tree, one.index, 10, 20, 30, 40);
  const two = splitLeg(t, 0, 2)!; t = put(two.tree, two.index, 60, 70);
  const three = splitLeg(t, 0, 3)!; return put(three.tree, three.index, 95, 105);
}
const text = (t: MineTree) => [t, ...t.subs].map((g, i) => `${groupName(t, i)}: ${mineText(g)}`);

describe("EW-58 — dựng cây", () => {
  it("chia nhỏ sóng đã xong: đủ sóng trong thì tự nối vào điểm của mẹ; sóng đang chạy thì để mở", () => {
    const t = full();
    expect(text(t)).toEqual(["Intermediate: 0-(1)-(2)", "Minor trong sóng (1): 0-1-2-3-4-5", "Minor trong sóng (2): 0-A-B-C", "Minor trong sóng (3): 0-1-2"]);
    expect([1, 2, 3].map((i) => isClosed(t, i))).toEqual([true, true, false]);
    expect(t.subs[0].points[5]).toMatchObject({ date: day(50), price: 130 });
    expect([nextLabelAt(t, 1), nextLabelAt(t, 3)]).toEqual([null, "3"]);
    expect(treeErrors(t, bars)).toEqual([]);
  });
  it("chia lại sóng đã chia thì mở nhóm cũ; chưa chọn bậc hoặc ở bậc nhỏ nhất thì không chia", () => {
    const t = full();
    expect(splitLeg(t, 0, 2)).toEqual({ tree: t, index: 2 });
    expect(splitLeg({ ...t, degree: null, subs: [] }, 0, 1)).toBeNull();
    expect(splitLeg({ ...t, degree: "minuette", subs: [] }, 0, 1)).toBeNull();
  });
  it("điểm trong không ra ngoài sóng mẹ; hết nến trống thì từ chối", () => {
    const s = splitLeg(base(), 0, 1)!, far = placeInTree(s.tree, s.index, 1, bars, { date: day(200), price: 999 })!;
    expect(groupAt(far, 1).points[1].date).toBe(day(49));
    expect(placeInTree(far, 1, 2, bars, { date: day(30), price: 100 })).toBeNull();
  });
  it("sóng mẹ có điểm cuối: nhóm đang chạy tự nối hoặc chờ đủ sóng", () => {
    const t = put(full(), 0, 115);
    expect(endOf(t, 3)?.date).toBe(day(115));
    expect(isClosed(t, 3)).toBe(false);
    expect(t.subs[2].points.map((p) => p.label).join("")).toBe("012");
  });
  it("ba bậc, và xoá nhóm thì xoá cả nhóm bên trong", () => {
    let t = full(); const s = splitLeg(t, 1, 3)!; t = put(s.tree, s.index, 23);
    expect(groupName(t, 4)).toBe("Minute trong sóng 3");
    expect(text(removeGroup(t, 1))).toEqual(["Intermediate: 0-(1)-(2)", "Minor trong sóng (2): 0-A-B-C", "Minor trong sóng (3): 0-1-2"]);
  });
  it("bỏ điểm cuối của mẹ: con của sóng đó thành đang chạy, con của sóng sau mất theo", () => {
    const t = removeLast(full(), 0);
    expect(text(t)).toEqual(["Intermediate: 0-(1)", "Minor trong sóng (1): 0-1-2-3-4-5", "Minor trong sóng (2): 0-A-B-C"]);
    expect(isClosed(t, 2)).toBe(false);
    expect(mineText(groupAt(removeLast(full(), 1), 1))).toBe("0-1-2-3");
  });
  it("đổi loại của con: nhãn theo loại mới, vẫn nối đúng điểm cuối", () => {
    const t = setKind(full(), 2, "wxy");
    expect(mineText(groupAt(t, 2))).toBe("0-W-X-Y");
    expect(isClosed(t, 2)).toBe(true);
    expect(mineText(groupAt(setKind(full(), 2, "motive"), 2))).toBe("0-1-2");
  });
  it("đổi bậc gốc thì mọi bậc con dời theo; không cho chọn bậc làm con tụt khỏi thang", () => {
    const t = setDegree(full(), "primary");
    expect(t.subs.map((s) => s.degree)).toEqual(["intermediate", "intermediate", "intermediate"]);
    expect([canDegree(t, "minute"), canDegree(t, "minuette")]).toEqual([true, false]);
  });
});

describe("EW-58 — kéo điểm chung", () => {
  it("kéo đầu hoặc cuối của con là kéo điểm của mẹ: ba nhóm cùng đổi, không mất điểm nào", () => {
    const t = full(), m = dragInTree(t, 1, 5, bars, day(55), 999), want = day(55);
    expect([m.points[1].date, m.subs[0].points[5].date, m.subs[1].points[0].date]).toEqual([want, want, want]);
    expect(text(m)).toEqual(text(t));
    expect(dragInTree(t, 2, 0, bars, day(55), 999)).toEqual(m);
  });
  it("điểm của mẹ không vượt được điểm trong của con ở hai bên", () => {
    const t = full();
    expect(dragInTree(t, 0, 1, bars, day(200), 999).points[1].date).toBe(day(59));
    expect(dragInTree(t, 0, 1, bars, day(0), 999).points[1].date).toBe(day(41));
  });
});

describe("EW-58 — luật giữa hai bậc", () => {
  it("sóng 1 chia thành A-B-C: trái luật; sóng 2 chia thành năm sóng: trái luật", () => {
    const s = splitLeg(base(), 0, 1)!, bad = put(setKind(s.tree, 1, "abc"), 1, 10, 20);
    expect(isClosed(bad, 1)).toBe(true);
    expect(checkTree(bad, bars)[0].errors).toEqual(["Sóng (1) phải là sóng vận động."]);
    expect(checkTree(full(), bars)[0].errors).toEqual([]);
  });
  it("nhóm chưa đủ sóng thì chưa kết tội", () => {
    const s = splitLeg(base(), 0, 1)!;
    expect(treeErrors(put(setKind(s.tree, 1, "abc"), 1, 10), bars)).toEqual([]);
  });
  it("W-X-Y: hết câu 'chưa kiểm được' khi W và Y đều đã chia nhỏ", () => {
    const has = (t: MineTree) => checkTree(t, bars)[0].notes.some((n) => n.startsWith("W, Y và Z"));
    let t = setKind(put({ ...EMPTY_TREE, degree: "intermediate" }, 0, 50, 80, 95, 105), 0, "wxy");
    expect(has(t)).toBe(true);
    const a = splitLeg(t, 0, 1)!; t = put(a.tree, a.index, 60, 70);
    const b = splitLeg(t, 0, 3)!; t = put(b.tree, b.index, 98, 101);
    expect(has(t)).toBe(false);
  });
});

describe("EW-58 — mốc và tình trạng", () => {
  it("mốc của gốc và của bậc đang chạy nhỏ nhất", () => {
    const t = full();
    expect(runningPath(t)).toEqual([0, 3]);
    expect(treeLevels(t).map((l) => [l.price, l.degree])).toEqual([[100, "intermediate"], [112, "minor"]]);
    expect(treeLevels(t).map((l) => l.from)).toEqual([day(80), day(105)]);
  });
  it("bậc con sai thì chỉ báo đếm lại phần đó; gốc sai thì cả cách đếm vô hiệu", () => {
    const t = full(), run = (...tail: [number, number][]) => treeStatus(t, "user_confirmed", line([...LEGS.slice(0, 11), ...tail]));
    expect(run([115, 127])).toEqual({ status: "user_confirmed", text: null });
    const sub = run([115, 105], [120, 108]);
    expect(sub.status).toBe("stale");
    expect(sub.text).toMatch(/^Đếm lại Minor trong sóng \(3\)\./);
    expect(run([115, 95]).status).toBe("invalidated");
  });
});

describe("EW-58 — lưu", () => {
  const ver = (id: string, t: MineTree, n = 1): UserCountVersion => ({ id, createdAt: `2027-01-${String(n).padStart(2, "0")}T00:00:00Z`, status: "user_edited", note: "", violations: [], basedOn: { source: "manual", asOf: null, rank: null }, ...savedOf(t) });
  it("qua Gateway rồi mở lại y như cũ; nhóm mới có điểm đầu không lưu", () => {
    const t = full(), back = sanitizeCountsDoc({ activeId: "a", versions: [ver("a", t)] }).versions[0];
    expect(treeOf(back, bars)).toEqual(t);
    expect(savedOf(splitLeg(base(), 0, 1)!.tree).subs).toEqual([]);
  });
  it("Gateway từ chối bản có cấu trúc con sai: mẹ không tồn tại, không bắt đầu ở điểm của mẹ, trùng sóng, quá nhiều", () => {
    const good = ver("a", full()), ok = (subs: unknown) => sanitizeCountsDoc({ versions: [{ ...good, subs }] }).versions.length;
    expect(ok(good.subs)).toBe(1);
    expect(ok([{ ...good.subs![0], parent: 5 }])).toBe(0);
    expect(ok([{ ...good.subs![0], leg: 2 }])).toBe(0);
    expect(ok([good.subs![0], good.subs![0]])).toBe(0);
    expect(ok(Array(41).fill(good.subs![0]))).toBe(0);
    expect(ok("x")).toBe(0);
    expect("subs" in sanitizeCountsDoc({ versions: [{ ...good, subs: undefined }] }).versions[0]).toBe(false);
  });
  it("quá dung lượng thì bỏ bản cũ nhất, giữ bản đang dùng", () => {
    const all = Array.from({ length: 20 }, (_, k) => ver(`v${k}`, full(), k + 1)), kept = fitVersions(all, "v0", 12_000);
    expect(new TextEncoder().encode(JSON.stringify(kept)).length).toBeLessThanOrEqual(12_000);
    expect(kept.map((v) => v.id)).toContain("v0");
    expect(kept[kept.length - 1].id).toBe("v19");
    expect(fitVersions(all.slice(0, 3), "v0")).toHaveLength(3);
  });
});

it("EW-58 — lấy cây của máy: kèm sóng con, chỉ phần đã xong", () => {
  const pt = (i: number) => ({ time: day(i), price: P(i).price });
  const mk = (degree: StructNode["degree"], token: StructNode["token"], a: number, b: number, complete: boolean, kind: StructNode["kind"] = "leg", children: StructNode[] = []): StructNode => ({ level: 0, degree, kind, pattern: kind === "motive" ? "IM" : kind === "corrective" ? "ZZ" : null, label: "", token, dir: P(b).price > P(a).price ? 1 : -1, start: pt(a), end: pt(b), complete, children });
  const l = (a: number, b: number, done = true) => mk("minor", null, a, b, done);
  const root = mk("intermediate", null, 0, 115, false, "motive", [mk("minor", "1", 0, 50, true, "motive", [l(0, 10), l(10, 20), l(20, 30), l(30, 40), l(40, 50)]), mk("minor", "2", 50, 80, true, "corrective", [l(50, 60), l(60, 70), l(70, 80)]), mk("minor", "3", 80, 115, false, "motive", [l(80, 95), l(95, 105), l(105, 115, false)])]);
  const trees = machineTrees(root, bars, (t) => { const i = bars.findIndex((b) => b.date === t); return i < 0 ? null : i; });
  expect(text(trees[0])).toEqual(text(full()));
  expect(text(trees[1])).toEqual(["Minor: 0-1-2"]);
  expect(machineTrees(root, bars, (t) => bars.findIndex((b) => b.date === t), 0)[0].subs).toEqual([]);
});

describe("EW-58 — vẽ và ẩn/hiện", () => {
  const draw = (view: Partial<MineView> = {}, editing = false, sel = 0) => { const t = full(); return elliottMineItems({ points: t.points, editing, violations: 0, tree: { groups: [t, ...t.subs], sel, levels: treeLevels(t), active: null, view: { ...MINE_VIEW_ALL, ...view } } }, bars); };
  const segs = (x: ReturnType<typeof draw>) => x.flatMap((i) => (i.kind === "segment" ? [i.b.price > i.a.price ? "up" : "down"] : [])), marks = (x: ReturnType<typeof draw>) => x.flatMap((i) => (i.kind === "pivots" ? [`${i.side}${i.rows[0].text}`] : []));
  it("ẩn sóng tăng hoặc sóng giảm: mất cả đường và nhãn ở cuối sóng đó, còn lại giữ nguyên", () => {
    const all = draw(), noUp = draw({ up: false }), noDown = draw({ down: false });
    expect(new Set(segs(all))).toEqual(new Set(["up", "down"]));
    expect(new Set(segs(noUp))).toEqual(new Set(["down"]));
    expect(new Set(segs(noDown))).toEqual(new Set(["up"]));
    expect(segs(noUp).length + segs(noDown).length).toBe(segs(all).length);
    expect(marks(noUp).filter((m) => m[0] === "H")).toEqual([]);
    expect(marks(noDown)).toContain("H1");
    const edit = draw({ up: false }, true);
    expect(marks(edit).filter((m) => m[0] === "H")).toEqual([]);
    expect(edit.filter((i) => i.kind === "ring")).toHaveLength(3); // vẫn kéo được
  });
  it("ẩn sóng con: chỉ còn bậc gốc, nhưng nhóm đang chỉnh vẫn thấy", () => {
    expect(segs(draw({ sub: false }))).toHaveLength(2);
    expect(marks(draw({ sub: false }))).toEqual(["L0", "H1", "L2"]);
    expect(draw({ sub: false }, true, 2).filter((i) => i.kind === "ring")).toHaveLength(4);
  });
  it("hai bậc trên cùng một nến: bậc nhỏ xếp trong, bậc lớn xếp ngoài", () => {
    const at = draw().flatMap((i) => (i.kind === "pivots" && i.t === day(50) ? [i.rows[0]] : []));
    expect(at.map((r) => [r.text, r.frame])).toEqual([["1", "paren"], ["5", null]]);
    expect(at[1].rank).toBeGreaterThan(at[0].rank);
  });
});
