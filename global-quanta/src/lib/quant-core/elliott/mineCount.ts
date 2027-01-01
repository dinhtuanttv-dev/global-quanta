// EW-57 — "Cách đếm của tôi" bản 2: sóng đẩy, A-B-C, W-X-Y, tam giác; chọn bậc; kéo điểm. Hàm thuần.
//   Luật lấy từ đúng bộ của bản chính thức (classifyMotive, closedLegal, trần 138,2%), nên một cách đếm tay đủ điểm chỉ "đạt" khi máy cũng coi là hợp luật.
//   Dạng lưu: nhãn + thẻ mô hình như cũ (Gateway đã nhận sẵn W, X, Y, D, E và bậc), không đổi lược đồ dữ liệu.
import type { OhlcvBar } from "../../ta-command-center/types";
import type { Degree, Token } from "./eval/gold";
import { classifyMotive, PATTERN_NAME, type PatternTag } from "./patterns";
import type { UserCountDisplayStatus, UserCountPoint, UserCountVersion } from "./userCount";
import type { StructNode } from "./v5/types";
import { positionPath } from "./v5/structure";
import { MAX_B_55, MAX_ETR_55 } from "./v52/official";
import { closedLegal } from "./v52/parser";
import { DEGREE_ORDER, waveText } from "./waveStyle";

export type MineKind = "motive" | "abc" | "wxy" | "tri";
export const MINE_KINDS: Record<MineKind, { name: string; labels: readonly string[]; patterns: readonly PatternTag[] }> = {
  motive: { name: "Sóng đẩy 1-5", labels: ["0", "1", "2", "3", "4", "5", "A", "B", "C"], patterns: ["IM", "LD", "ED"] },
  abc: { name: "A-B-C", labels: ["0", "A", "B", "C"], patterns: ["ZZ", "FL", "EX-FL", "RFL"] },
  wxy: { name: "W-X-Y", labels: ["0", "W", "X", "Y", "X", "Z"], patterns: ["D3", "DZ", "T3"] },
  tri: { name: "Tam giác", labels: ["0", "A", "B", "C", "D", "E"], patterns: ["TR", "RTR", "ETR"] },
};
export interface MineDraft { kind: MineKind; pattern: PatternTag | null; degree: Degree | null; points: UserCountPoint[] }
export const EMPTY_DRAFT: MineDraft = { kind: "motive", pattern: null, degree: null, points: [] };

const TRI = new Set<PatternTag>(MINE_KINDS.tri.patterns);
const isDegree = (d: unknown): d is Degree => DEGREE_ORDER.includes(d as Degree);
const len = (p: readonly UserCountPoint[], k: number) => Math.abs(p[k].price - p[k - 1].price);
const pct = (v: number) => `${(v * 100).toFixed(1).replace(".", ",")}%`;

/** Loại cấu trúc của một bản đã lưu: suy từ nhãn; 0-A-B-C dở dang của tam giác nhận ra nhờ thẻ mô hình. */
export function mineKindOf(points: readonly { label: string }[], pattern: PatternTag | null): MineKind {
  const has = (r: RegExp) => points.some((p) => r.test(p.label));
  return has(/^[WXYZ]$/) ? "wxy" : has(/^[1-5]$/) ? "motive" : has(/^[DE]$/) || (pattern && TRI.has(pattern)) ? "tri" : has(/^[ABC]$/) ? "abc" : "motive";
}
export const draftOf = (v: Pick<UserCountVersion, "points" | "pattern" | "degree">): MineDraft => {
  const kind = mineKindOf(v.points, v.pattern);
  return { kind, pattern: v.pattern && MINE_KINDS[kind].patterns.includes(v.pattern) ? v.pattern : null, degree: isDegree(v.degree) ? v.degree : null, points: v.points };
};
/** Đổi loại cấu trúc: giữ nguyên điểm đã đặt, đánh lại nhãn theo thứ tự của loại mới; điểm thừa bị bỏ (hoàn tác được). */
export function withKind(d: MineDraft, kind: MineKind): MineDraft {
  const L = MINE_KINDS[kind].labels;
  return { ...d, kind, pattern: kind === d.kind ? d.pattern : null, points: d.points.slice(0, L.length).map((p, k) => ({ ...p, label: L[k] })) };
}
export const nextMineLabel = (d: MineDraft): string | null => MINE_KINDS[d.kind].labels[d.points.length] ?? null;

/** Thẻ mô hình để lưu và để kiểm. Tam giác luôn có thẻ (nếu không thì 0-A-B-C sẽ mở lại thành A-B-C); W-X-Y quá ba sóng là W-X-Y-X-Z. */
export function patternOf(d: MineDraft): PatternTag | null {
  if (d.kind === "wxy") return d.points.length > 4 ? "T3" : d.pattern === "DZ" || d.pattern === "T3" ? d.pattern : "D3";
  if (d.pattern || d.kind !== "tri") return d.pattern;
  const p = d.points;
  return p.length > 3 && len(p, 3) > len(p, 2) ? "ETR" : p.length > 2 && len(p, 2) > len(p, 1) ? "RTR" : "TR";
}

const indexOf = (bars: readonly OhlcvBar[], date: string) => bars.findIndex((b) => b.date === date);
const sgn = (p: readonly UserCountPoint[]) => (p[1].price > p[0].price ? 1 : -1);

/** Vị trí của B so với A và C so với cuối A. `p` bắt đầu từ gốc của A. */
function abcErrors(p: readonly UserCountPoint[], pattern: PatternTag | null): string[] {
  if (p.length < 3) return [];
  const b = len(p, 2) / len(p, 1), past = p.length > 3 ? sgn(p) * (p[3].price - p[1].price) > 0 : null, out: string[] = [], got = ` (đang là ${pct(b)})`;
  if (b > MAX_B_55) return [`Sóng B dài hơn 138,2% sóng A${got}.`];
  if (pattern === "ZZ" && b >= 1) out.push(`Zigzag: sóng B không được vượt gốc sóng A${got}.`);
  if (pattern === "FL" && (b < 0.9 || b > 1.05)) out.push(`Flat thường: sóng B phải bằng 90–105% sóng A${got}.`);
  if ((pattern === "EX-FL" || pattern === "RFL") && b <= 1) out.push(`${PATTERN_NAME[pattern]}: sóng B phải vượt gốc sóng A${got}.`);
  if (past === false && (pattern === "ZZ" || pattern === "EX-FL" || (!pattern && b < 0.9))) out.push("Sóng C chưa vượt điểm cuối sóng A.");
  if (past && pattern === "RFL") out.push("Flat chạy: sóng C không được vượt điểm cuối sóng A.");
  return out;
}

function motiveErrors(p: readonly UserCountPoint[], x: readonly number[], pattern: PatternTag | null): string[] {
  const s = p.length > 1 ? sgn(p) : 1, diag = pattern === "LD" || pattern === "ED";
  if (p.length >= 6) {
    const fits = classifyMotive(p.slice(0, 6).map((q, k) => ({ i: x[k], price: q.price })));
    if (!pattern && fits.some((f) => f.valid)) return [];
    return fits.find((f) => f.tag === (pattern ?? "IM"))!.rules.filter((r) => r.severity === "hard" && r.pass === false)
      .map((r) => (r.id === "w4-no-overlap" ? "Sóng 4 lấn vào vùng giá sóng 1, và năm sóng này cũng không tạo thành nêm." : `Không đạt: ${r.text}.`)).slice(0, 3);
  }
  const out: string[] = [];
  if (p.length > 2 && len(p, 2) >= len(p, 1)) out.push("Sóng 2 vượt gốc sóng 1.");
  if (p.length > 3 && s * (p[3].price - p[1].price) <= 0) out.push("Sóng 3 chưa vượt điểm cuối sóng 1.");
  if (p.length > 4 && diag && s * (p[4].price - p[2].price) <= 0) out.push("Nêm: sóng 4 vượt điểm cuối sóng 2.");
  if (p.length > 4 && !diag && s * (p[4].price - p[1].price) <= 0) out.push("Sóng 4 lấn vào vùng giá sóng 1: sai với sóng đẩy thường. Nếu đây là nêm, hãy chọn dạng nêm.");
  return out;
}

function triErrors(p: readonly UserCountPoint[], tag: PatternTag): string[] {
  const out: string[] = [], L = MINE_KINDS.tri.labels, n = p.length - 1;
  if (n >= 2 && tag === "TR" && len(p, 2) > len(p, 1)) out.push("Tam giác thu hẹp: sóng B không được vượt gốc sóng A. Nếu B vượt, hãy chọn tam giác chạy.");
  if (n >= 2 && tag === "RTR" && len(p, 2) <= len(p, 1)) out.push("Tam giác chạy: sóng B phải vượt gốc sóng A.");
  if (n >= 2 && tag === "RTR" && len(p, 2) > MAX_B_55 * len(p, 1)) out.push("Tam giác chạy: sóng B dài hơn 138,2% sóng A.");
  for (let k = 2; k <= n; k++) { // luật "vượt / không vượt đầu sóng trước" tính từ sóng C; trần 161,8% của tam giác mở rộng tính từ sóng B
    const r = len(p, k) / len(p, k - 1);
    if (k > 2 && (tag === "ETR" ? r <= 1 : r > 1)) out.push(`${PATTERN_NAME[tag]}: sóng ${L[k]} ${tag === "ETR" ? "phải vượt" : "không được vượt"} điểm đầu sóng ${L[k - 1]}.`);
    if (tag === "ETR" && r > MAX_ETR_55) out.push(`Tam giác mở rộng: sóng ${L[k]} dài hơn 161,8% sóng ${L[k - 1]}.`);
  }
  return out;
}

export interface MineCheck { /** Trái luật cứng: lưu được nhưng mang cờ. */ errors: string[]; /** Điều cần biết, không phải lỗi. */ notes: string[] }
/** Kiểm cách đếm tay, kể cả khi chưa đủ sóng. */
export function checkMine(d: MineDraft, bars: readonly OhlcvBar[]): MineCheck {
  const p = d.points, tag = patternOf(d), errors: string[] = [], notes: string[] = [];
  if (p.length < 2) return { errors, notes };
  for (let k = 1; k < p.length; k++) if (p[k].date <= p[k - 1].date) return { errors: [`Điểm ${p[k].label} phải nằm sau điểm ${p[k - 1].label}.`], notes };
  for (let k = 1; k < p.length; k++) if (p[k].price === p[k - 1].price || (k > 1 && p[k].price > p[k - 1].price === p[k - 1].price > p[k - 2].price))
    return { errors: [`Điểm ${p[k - 1].label} và ${p[k].label}: đỉnh và đáy phải xen kẽ.`], notes };
  const at = p.map((q) => indexOf(bars, q.date)), x = at.every((i) => i >= 0) ? at : p.map((q) => Date.parse(q.date) / 864e5);
  for (let k = 1; k < p.length - 1; k++) {
    if (at[k - 1] < 0 || at[k + 1] < 0) continue;
    const up = p[k].price > p[k - 1].price;
    if (bars.slice(at[k - 1] + 1, at[k + 1]).some((b) => (up ? b.high > p[k].price * (1 + 1e-9) : b.low < p[k].price * (1 - 1e-9))))
      notes.push(`Điểm ${p[k].label} không phải ${up ? "đỉnh cao" : "đáy thấp"} nhất giữa ${p[k - 1].label} và ${p[k + 1].label}. Chỉ hợp lý khi sóng bên trong kết thúc lệch.`);
  }
  if (d.kind === "motive") errors.push(...motiveErrors(p, x, tag), ...abcErrors(p.slice(5), null).map((t) => `Sau sóng 5: ${t}`));
  if (d.kind === "abc") errors.push(...abcErrors(p, tag));
  if (d.kind === "tri") errors.push(...triErrors(p, tag!));
  if (d.kind === "wxy") {
    for (const k of [2, 4]) if (p.length > k && len(p, k) >= len(p, k - 1)) errors.push(`Sóng X${k === 4 ? " thứ hai" : ""} vượt điểm đầu sóng ${p[k - 1].label}.`);
    if (d.pattern === "DZ" && p.length > 3 && sgn(p) * (p[3].price - p[1].price) <= 0) notes.push("Sóng Y chưa vượt điểm cuối W: giống kết hợp W-X-Y hơn là zigzag kép.");
    notes.push("W, Y và Z phải là sóng điều chỉnh. Cách đếm này không có sóng con nên chưa kiểm được điều đó.");
  }
  // Chốt cuối: đủ sóng thì hình dạng phải qua đúng cửa của bộ đếm chính thức (VD hai biên tam giác không hội tụ).
  const full = { motive: 6, abc: 4, wxy: 4, tri: 6 }[d.kind], q = p.slice(0, full).map((v, k) => ({ x: x[k], price: v.price }));
  if (!errors.length && p.length >= full && tag && tag !== "T3" && !closedLegal(tag === "DZ" ? "D3" : tag, q, true))
    errors.push(d.kind === "tri" ? `${PATTERN_NAME[tag]}: hai đường A-C và B-D phải ${tag === "ETR" ? "phân kỳ" : "hội tụ"}.` : `Hình dạng không khớp ${PATTERN_NAME[tag]}.`);
  return { errors, notes };
}

export interface MineLevel { price: number; side: "below" | "above"; text: string; /** Chạm đúng mức cũng là sai. */ touch?: true; /** Chỉ xét giá đóng cửa mới nhất: sóng Y được phép có nhịp vượt rồi quay lại. */ closeOnly?: true }
/**
 * Mốc khiến cách đếm sai. Sóng cuối có thể còn kéo dài hoặc đã xong, nên mốc là mức mà CẢ HAI cách hiểu đều sai. Tam giác có thể có hai mốc.
 * Cấu trúc đã đủ sóng (5, C, Y, Z) không còn mốc: giá quay lại sau đó là bình thường.
 */
export function mineLevels(d: MineDraft): MineLevel[] {
  const p = d.points, m = p.length - 1, tag = patternOf(d);
  if (m < 1 || p.some((q, k) => k > 0 && (q.price === p[k - 1].price || (k > 1 && q.price > p[k - 1].price === p[k - 1].price > p[k - 2].price)))) return []; // chưa xen kẽ thì mốc vô nghĩa
  const s = sgn(p), back = s > 0 ? "below" as const : "above" as const;
  const abc = (q: readonly UserCountPoint[], t: PatternTag | null): MineLevel[] => {
    const k = q.length - 1, c = k ? sgn(q) : 1, side = c > 0 ? "below" as const : "above" as const;
    return k < 1 || k > 2 ? [] : t === "ZZ" ? [{ price: q[0].price, side, text: "sóng B không vượt gốc sóng A" }]
      : [{ price: q[1].price - c * MAX_B_55 * len(q, 1), side, text: "sóng B không vượt 138,2% sóng A" }];
  };
  if (d.kind === "abc") return abc(p, tag);
  if (d.kind === "motive") {
    if (m > 5) return abc(p.slice(5), null);
    if (m === 5) return [];
    if (m < 3) return [{ price: p[0].price, side: back, text: "sóng 2 không vượt gốc sóng 1", touch: true }];
    return tag === "LD" || tag === "ED" ? [{ price: p[2].price, side: back, text: "sóng 4 của nêm không vượt điểm cuối sóng 2", touch: true }]
      : [{ price: p[1].price, side: back, text: "sóng 4 không lấn vùng giá sóng 1", touch: true }];
  }
  if (d.kind === "wxy") {
    if (m < 3) return [{ price: p[0].price, side: back, text: "sóng X không vượt gốc sóng W", closeOnly: true }];
    return m === 4 || (m === 3 && tag === "T3") ? [{ price: p[2].price, side: back, text: "sóng X thứ hai không vượt điểm đầu sóng Y", closeOnly: true }] : [];
  }
  const L = MINE_KINDS.tri.labels, out: MineLevel[] = [];
  for (const k of [m, m + 1]) { // sóng cuối còn kéo dài, hoặc sóng kế tiếp bắt đầu
    if (k < 2 || k > 5) continue;
    const dk = k % 2 ? s : -s, side = dk > 0 ? "above" as const : "below" as const;
    if (tag === "ETR" || (tag === "RTR" && k === 2)) {
      const cap = tag === "ETR" ? MAX_ETR_55 : MAX_B_55;
      out.push({ price: p[k - 1].price + dk * cap * len(p, k - 1), side, text: `sóng ${L[k]} không vượt ${pct(cap)} sóng ${L[k - 1]}` });
    } else out.push({ price: p[k - 2].price, side, text: k === 2 ? "sóng B không vượt gốc sóng A" : `sóng ${L[k]} không vượt điểm đầu sóng ${L[k - 1]}` });
  }
  return out;
}

export interface MineState { status: UserCountDisplayStatus; text: string | null }
/** Tình trạng với giá hiện tại: đã phá mốc nào và từ ngày nào, hay giá đã vượt điểm cuối (điểm cần dời). */
export function mineStatus(v: Pick<UserCountVersion, "points" | "pattern" | "degree" | "status">, bars: readonly OhlcvBar[]): MineState {
  const p = v.points, last = p[p.length - 1], after = last ? bars.filter((b) => b.date > last.date) : [];
  for (const lv of mineLevels(draftOf(v))) {
    const bad = (x: number) => (lv.side === "below" ? x < lv.price : x > lv.price) || (!!lv.touch && x === lv.price);
    const hit = lv.closeOnly ? [after[after.length - 1]].find((b) => b && bad(b.close)) : after.find((b) => bad(lv.side === "below" ? b.low : b.high));
    if (hit) return { status: "invalidated", text: `${hit.date}: ${lv.touch ? "chạm" : "vượt"} mốc ${Math.round(lv.price).toLocaleString("vi-VN")} (luật: ${lv.text})` };
  }
  const up = p.length > 1 && last.price > p[p.length - 2].price;
  const far = p.length > 1 ? after.find((b) => (up ? b.high > last.price : b.low < last.price)) : undefined;
  return far ? { status: "stale", text: `Từ ${far.date} giá đã vượt điểm ${last.label}: dời điểm này hoặc thêm điểm kế tiếp` } : { status: v.status, text: null };
}

/** Giá quá khứ được tính lại khi có cổ tức hay chia tách, nên giá đã lưu có thể lệch khỏi nến: đưa điểm về đúng đỉnh hoặc đáy của nến cùng ngày. */
export function refitPoints(points: readonly UserCountPoint[], bars: readonly OhlcvBar[]): UserCountPoint[] {
  const by = new Map(bars.map((b) => [b.date, b])), same = (a: number, b: number) => Math.abs(a / b - 1) < 1e-6;
  return points.map((p, k) => {
    const b = by.get(p.date), o = points[k ? k - 1 : 1];
    return !b || !o || same(p.price, b.high) || same(p.price, b.low) ? p : { ...p, price: p.price > o.price ? b.high : b.low };
  });
}

/** Kéo điểm k tới (ngày, giá): bám nến gần nhất nằm giữa hai điểm kề, giữ phía đỉnh/đáy, chỉ đổi phía khi con trỏ đi hẳn qua bên kia của nến. */
export function dragPoint(points: readonly UserCountPoint[], k: number, bars: readonly OhlcvBar[], date: string, price: number): UserCountPoint[] {
  const p = points[k], from = k ? indexOf(bars, points[k - 1].date) + 1 : 0, next = points[k + 1] ? indexOf(bars, points[k + 1].date) : bars.length, to = (next < 0 ? bars.length : next) - 1;
  if (!p || from > to) return [...points];
  let i = bars.findIndex((b) => b.date >= date);
  i = Math.min(to, Math.max(from, i < 0 ? bars.length - 1 : i));
  const b = bars[i], old = bars[indexOf(bars, p.date)], high = old ? Math.abs(p.price - old.high) <= Math.abs(p.price - old.low) : price >= (b.high + b.low) / 2;
  const top = high ? price >= b.low : price > b.high;
  return points.map((q, j) => (j === k ? { ...q, date: b.date, price: top ? b.high : b.low } : q));
}

/** Một nút của máy thành bản nháp, chỉ lấy sóng đã xong; null khi không đặt được lên nến của khung này. `at` đổi ngày của máy sang nến. */
export function machineGroup(n: StructNode, bars: readonly OhlcvBar[], at: (date: string) => number | null): MineDraft | null {
  if (!isDegree(n.degree) || (n.kind !== "motive" && n.kind !== "corrective")) return null;
  const kind: MineKind = n.kind === "motive" ? "motive" : n.pattern && TRI.has(n.pattern) ? "tri" : n.pattern === "D3" || n.pattern === "DZ" || n.pattern === "T3" ? "wxy" : "abc";
  const done = n.children.filter((c) => c.complete), L = MINE_KINDS[kind].labels, d = n.children[0]?.dir ?? n.dir;
  const points = [n.start, ...done.map((c) => c.end)].slice(0, L.length).map((q, k) => {
    const i = at(q.time), high = (k % 2 ? d : -d) > 0;
    return i == null ? null : { date: bars[i].date, price: high ? bars[i].high : bars[i].low, label: L[k] };
  });
  if (points.length < 2 || points.some((q) => !q) || points.some((q, k) => k > 0 && q!.date <= points[k - 1]!.date)) return null;
  return { kind, pattern: n.pattern && MINE_KINDS[kind].patterns.includes(n.pattern) ? n.pattern : null, degree: n.degree, points: points as UserCountPoint[] };
}
/** Các cấu trúc máy đang đếm dọc đường đang chạy, mỗi bậc một bản nháp. */
export const machineDrafts = (root: StructNode | null | undefined, bars: readonly OhlcvBar[], at: (date: string) => number | null): MineDraft[] =>
  (root ? positionPath(root) : []).flatMap((n) => machineGroup(n, bars, at) ?? []);

/** Chuỗi nhãn theo ký hiệu của bậc, VD "0-(1)-(2)". */
export const mineText = (d: Pick<MineDraft, "degree" | "points">) => d.points.map((p) => (d.degree && p.label !== "0" ? waveText(d.degree, p.label as Token) : p.label)).join("-");
