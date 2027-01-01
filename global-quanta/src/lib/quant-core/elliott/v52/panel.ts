// EW-55 — một kết quả cho mọi nơi: đổi cách đếm v5.3 đang chọn thành mô hình mà bảng Elliott Pro, lớp trên biểu đồ, cảnh báo và Bản tin
//   đang đọc (V4Model). Không đếm lại, không thêm luật: chỉ trình bày lại cùng một cây.
import type { ElliottCandle } from "../elliottGet.js";
import { degreeNotation, type Degree, type Token } from "../eval/gold";
import { PATTERN_NAME } from "../patterns";
import { DEGREE_VI, type V4Card, type V4Label, type V4Model, type V4Row, type V4Target, type V4Wave } from "../v4/panelModel";
import { countStatus, isStructNode, nextWaveSpec, positionPath, toWaveNode, type ElliottMap, type StructNode, type WaveCount } from "../v5";
import { DEGREE_ORDER, waveText } from "../waveStyle";
import { measurement, reachedAt } from "../v51/geometry";
import type { Bar } from "../v51/series";
import { buildElliottMap52, type PinNote } from "./map";
import type { PinSnap } from "./pin";
import { invalidation55, past55, token55 } from "./official";
import { ratios55 } from "./plan";

export const OFFICIAL_VERSION = "ew-v5.3";
const arrow = (d: number) => (d > 0 ? "↑" : "↓");
/** Cách viết ký hiệu sóng theo bậc trong câu chữ. `std` = quy chuẩn EW-56. */
type Say = (d: Degree, t: Token) => string;
const days = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 864e5;
const title = (n: StructNode) => `${n.pattern ? PATTERN_NAME[n.pattern] : n.kind === "motive" ? "Sóng đẩy" : "Sóng điều chỉnh"} ${arrow(n.children[0]?.dir ?? n.dir)}`;

function row(n: StructNode, level: number, asOf: string, close: number, outer: readonly StructNode[], bars: readonly Bar[], mark: Say = degreeNotation): V4Row {
  const spec = nextWaveSpec(n), last = n.children[n.children.length - 1];
  const live = spec?.running ? spec : null, tok = (live ? token55(n.pattern, live.token) : last?.token ?? null) as Token | null;
  const lv = invalidation55(n), limits = [lv, ...outer.map(invalidation55)];
  // Chỉ giữ mức còn ở phía trước, chưa chạm từ khi sóng này bắt đầu, không vượt trần của chính bậc này và không làm sai cách đếm bậc lớn hơn.
  const targets: V4Target[] = live ? ratios55(live.kind, n.pattern).flatMap((k) => {
    const m = measurement(n, k, true);
    if (!m || (m.price - close) * live.dir <= 0 || reachedAt({ ...m, price: m.price * (1 - live.dir * 1e-9) }, bars) || limits.some((x) => x && past55(m.price * (x.side === "below" ? 1 + 1e-9 : 1 - 1e-9), x))) return [];
    return [{ price: m.price, label: `sóng ${tok} = ${String(Math.round(k * 1000) / 10).replace(".", ",")}% sóng tham chiếu` }];
  }) : [];
  return { level, frame: days(last?.start.time ?? n.start.time, asOf) >= 180 ? "Tuần" : "Ngày", degree: n.degree, node: toWaveNode(n), title: title(n),
    current: tok && last ? { degree: last.degree, token: tok, text: `${DEGREE_VI[last.degree]} ${mark(last.degree, tok)}`, dir: live?.dir ?? last.dir } : null,
    invalidation: lv ? { price: lv.price, side: lv.side, text: lv.text } : null, targets };
}

/** EW-59: mức của sóng đang chạy có làm sai chính cấu trúc bên trong nó không (CTF: Y là tam giác đang ở sóng E, sai dưới 17.100, mà vẫn ghi mức Y = 11.988).
 *  Chỉ xét tầng trong khi nó đang ở sóng cuối cùng của mẫu: trước đó thì sóng sau vẫn có thể đi qua mốc ấy. */
export function breaksInner(price: number, inner: readonly StructNode[]): boolean {
  for (const n of inner) {
    const last = n.children[n.children.length - 1], tri = n.pattern === "TR" || n.pattern === "RTR" || n.pattern === "ETR";
    if (!last?.token || last.token !== (n.kind === "motive" ? "5" : tri ? "E" : "C") || last.complete) return false;
    const lv = invalidation55(n);
    if (lv && past55(price, lv)) return true;
  }
  return false;
}

export function modelFromCount(sel: WaveCount, ranked: readonly WaveCount[], c: readonly ElliottCandle[], asOf: string, mark: Say = degreeNotation, strict = false): V4Model {
  const path = positionPath(sel.structure), close = c[c.length - 1].close, bars = c.map((b) => ({ ...b, date: String(b.time).slice(0, 10) })) as unknown as Bar[];
  const all = path.map((n, i) => row(n, path.length - i, asOf, close, path.slice(0, i), bars, mark)), rows = strict ? all.map((r, i) => ({ ...r, targets: r.targets.filter((t) => !breaksInner(t.price, path.slice(i + 1))) })) : all;
  const say = (x: WaveCount, r: V4Row) => `${DEGREE_VI[x.rootDegree]} · ${r.title}${r.current ? ` · đang ${r.current.text} ${arrow(r.current.dir)}` : ""}`;
  const others = ranked.filter((x) => x.id !== sel.id && x.rank != null).slice(0, 2).map((x) => ({ x, r: row(x.structure, 1, asOf, close, [], bars, mark) }));
  const cards: V4Card[] = [{ id: "primary", weight: 0, countId: sel.id, rank: sel.rank, pinned: sel.pinned, text: say(sel, rows[0]), invalidation: rows[0].invalidation },
    ...others.map(({ x, r }, i): V4Card => ({ id: i ? "alt2" : "alt1", weight: 0, countId: x.id, rank: x.rank, pinned: x.pinned, text: say(x, r), invalidation: r.invalidation }))];
  const labels: V4Label[] = [], waves: V4Wave[] = [], at = new Map(c.map((b, i) => [String(b.time).slice(0, 10), i]));
  // Sóng tham chiếu về thời gian: sóng 2, 4 so với sóng 1, 2; sóng 3, 5 so với sóng 1; B, C so với A; D so với B, E so với C.
  const REF: Record<string, string> = { "2": "1", "3": "1", "4": "2", "5": "1", B: "A", C: "A", D: "B", E: "C", X: "W", Y: "W" };
  const walk = (n: StructNode, level: number, up = "") => {
    if (!isStructNode(n)) return;
    for (const [i, k] of n.children.entries()) {
      const tok = k.token as Token | null;
      if (tok) {
        const span = (x: typeof k) => { const a = at.get(x.start.time), b = x.complete ? at.get(x.end.time) : c.length - 1; return a == null || b == null ? 0 : b - a; };
        const ref = n.children.find((x) => x.token === REF[tok] && x.complete), d = ref ? span(ref) : 0, s = span(k);
        waves.push({ degree: k.degree, token: tok, dir: k.dir, start: k.start, end: k.end, complete: k.complete, open: !k.complete || k.provisional === true, bars: s, ratio: ref && d > 0 && s > 0 ? { of: ref.token as Token, x: s / d } : null, path: `${up}${i}` });
      }
      // Chỉ ghi nhãn sóng đã xong: đầu mút của sóng đang chạy còn dời, ghi nhãn ở đó trông như sóng đã kết thúc.
      if (tok && k.complete) labels.push({ time: k.end.time, price: k.end.price, type: k.end.price >= k.start.price ? "H" : "L", degree: k.degree, level: level - 1, token: tok, text: mark(k.degree, tok) });
      walk(k, level - 1, `${up}${i}.`);
    }
  };
  walk(sel.structure, path.length);
  return { version: OFFICIAL_VERSION, official: true, asOf, startDate: sel.structure.start.time, barCount: c.length, rows, cards, nested: true, guide: null, labels, waves: waves.sort((a, b) => DEGREE_ORDER.indexOf(a.degree) - DEGREE_ORDER.indexOf(b.degree) || (a.start.time < b.start.time ? -1 : 1)) };
}

export interface OfficialCount { map: ElliottMap; model: V4Model | null; /** Khác phiên trước ở đâu; null = không so được. */ change: string | null; /** EW-56: cách đếm đang được ghim / đang chỉ xem; tình trạng bản ghim. */ pin?: PinNote; view?: boolean }
const mainOf = (m: ElliottMap) => m.counts.find((x) => x.id === m.activeId && x.id.includes("|e52|")) ?? m.counts.find((x) => x.rank === 1) ?? null;

export function officialCount(c: ElliottCandle[], opts: { symbol: string; pins?: readonly string[]; closeOnlyUntil?: string | null; snap?: PinSnap | null; /** Chỉ xem một cách đếm khác, không ghim. */ pick?: string | null; std?: boolean; /** EW-59: bỏ mức tỉ lệ trái với cấu trúc bên trong. */ clear?: boolean; /** EW-65 (cờ elliottRead): dòng so phiên trước đúng khi đang ghim, thêm lý do khi mốc cả cách đếm bị phá. */ read?: boolean }): OfficialCount {
  const build = (x: ElliottCandle[]) => buildElliottMap52(x, { ...opts, capY: true, official: true });
  const map = build(c), main = mainOf(map), sel = (opts.pick ? map.counts.find((x) => x.id === opts.pick && x.status !== "invalidated") : null) ?? main;
  const ranked = [...map.counts].sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99));
  if (!sel) return { map, model: null, change: null };
  const before = c.length > 121 ? build(c.slice(0, -1)) : null, prev = before ? mainOf(before) : null;
  return { map, model: modelFromCount(sel, ranked, c, map.asOf, opts.std ? waveText : degreeNotation, opts.clear), change: before && main && opts.read ? changeNote(before, map, main, c) : prev && main ? changeOf(prev, main) : null, ...(map.pin ? { pin: map.pin } : {}), ...(sel !== main ? { view: true } : {}) };
}
/** EW-59: hai cách đếm đầu chênh điểm dưới 0,02 thì thứ hạng gần như ngẫu nhiên (đo trước 2020: 74% số lần), nên phải nói ra. */
export const TIE = 0.02;
export function tieNote(counts: readonly WaveCount[]): string | null {
  const top = counts.filter((x) => x.rank != null && x.score != null).sort((a, b) => a.rank! - b.rank!), tied = top.filter((x) => Math.abs(x.score! - top[0].score!) < TIE).map((x) => x.rank);
  return tied.length > 1 ? `Cách đếm ${tied.slice(0, -1).join(", ")} và ${tied[tied.length - 1]} khớp gần như ngang nhau: chưa có căn cứ để tin riêng một cách.` : null;
}

/**
 * EW-65 (cờ elliottRead): câu so phiên trước, sửa một câu sai và thêm một lý do chắc chắn.
 *  - Đang ghim mà bản đếm phiên trước không áp được ghim (ảnh chụp có điểm ở nến cuối): so với đúng cách đếm đó của phiên trước,
 *    không so với hạng 1 của máy. Không có gì để so thì không nói.
 *  - Đổi cách đếm vì nến cuối phá mốc vô hiệu của CẢ cách đếm cũ thì nói thẳng mốc đó. Mốc của một sóng nhỏ không đủ để quy nguyên nhân (EW-63).
 */
export function changeNote(prev: ElliottMap & { pin?: PinNote }, map: ElliottMap & { pin?: PinNote }, main: WaveCount, bars: readonly ElliottCandle[]): string | null {
  const old = mainOf(prev);
  if (map.pin?.ok && main.pinned && prev.pin?.ok !== true) {
    const same = prev.counts.find((x) => x.id === main.id), note = same ? changeOf(same, main) : null;
    return note?.startsWith("Không đổi") ? note : null;
  }
  if (!old) return null;
  const lv = old.hardInvalidation, last = bars[bars.length - 1];
  if (old.id !== main.id && lv && last) {
    const px = lv.side === "below" ? last.low : last.high;
    if (past55(px, lv) && countStatus(old, [...bars]).status === "invalidated") {
      const verb = px === lv.price ? "chạm" : lv.side === "below" ? "thủng" : "vượt";
      return `Đổi cách đếm vì giá ${verb} ${lv.price.toLocaleString("vi-VN", { maximumFractionDigits: 2 })}, mốc sai của cách cũ (${old.title.split(" · ")[0]}).`;
    }
  }
  return changeOf(old, main);
}

/** So với phiên trước: đổi hẳn cách đếm, hay sóng đang chạy tiến sang sóng sau. */
export function changeOf(a: WaveCount, b: WaveCount): string {
  const tok = (x: WaveCount) => { const s = nextWaveSpec(x.structure); return s ? token55(x.structure.pattern, s.token) : "đủ sóng"; };
  if (a.id !== b.id) return `Đổi cách đếm chính so với phiên trước: từ ${a.title} (từ ${a.structure.start.time}) sang ${b.title} (từ ${b.structure.start.time}).`;
  return tok(a) === tok(b) ? "Không đổi cách đếm chính so với phiên trước." : `Cùng cách đếm, sóng đang xét chuyển từ ${tok(a)} sang ${tok(b)}.`;
}
