// Elliott Pro v5.2 (EW-52) — dựng bản đồ từ bộ đếm ngữ pháp cứng. Cùng kiểu dữ liệu với v5 nên giao diện, chiếu sóng và cảnh báo dùng lại được.
//   Chỉ xếp hạng cách đếm qua được bộ kiểm luật v5.1 ở MỌI nút. Không có cách nào đạt thì nói "chưa có cách đếm hợp lệ", không cố dán nhãn.
import type { ElliottCandle } from "../elliottGet.js";
import type { Degree } from "../eval/gold";
import { waveLabel } from "../v3/waveTree";
import { tokenOf } from "../v4/panelModel";
import { activeCount, countStatus, countTitle, evaluateCountScenarios, hardInvalidation, isLiveCount, isStructNode, nextWaveSpec, syncLibrary, type ElliottMap, type Pt, type StructNode, type WaveCount } from "../v5";
import { BANDS_V1_HASH } from "../v5/bands";
import { audit } from "../v51/geometry";
import type { Bar } from "../v51/series";
import { normalize } from "../v51/series";
import { broken55, invalidation55 } from "./official";
import { resolvePin, type PinSnap } from "./pin";
import { CFG52, parse52, type Node52, type Pivot52 } from "./parser";

export const ELLIOTT_V52_VERSION = "ew-v5.2";
export const MAX_COUNTS_52 = 3;
/** Dưới mức này coi như chưa đủ rõ để đếm (bài 6, 11: không rõ thì chờ). Quy ước, chốt trước khi đo. */
export const MIN_SCORE_52 = 0.45;
export const NO_COUNT_52 = "Chưa có cách đếm hợp lệ. Tác giả dạy: không rõ thì chờ.";

const DEGREES: Degree[] = ["minuette", "minute", "minor", "intermediate", "primary", "cycle", "supercycle"];
/** Bậc đặt SAU khi đếm, theo thời lượng của gốc (bài 13, 14: Primary tính bằng năm, Intermediate bằng tháng, Minor bằng tuần). */
export function rootDegree(days: number): Degree {
  const k = [21, 90, 365, 365 * 6, 365 * 25].findIndex((v) => days < v);
  return DEGREES[k < 0 ? 6 : k + 1];
}
const day = (t: string | number) => String(t).slice(0, 10);

export function toStruct52(n: Node52, c: ElliottCandle[], level: number, degree: number, label = ""): StructNode {
  const pt = (p: Pivot52): Pt => ({ time: day(c[p.i].time), price: p.price });
  const lv = Math.max(0, level);
  return {
    level: lv, degree: DEGREES[Math.max(0, degree)], kind: n.kind, pattern: n.pattern, label, token: tokenOf(label), dir: n.dir,
    start: pt(n.start), end: pt(n.end), complete: n.complete, ...(n.end.confirmed ? {} : { provisional: true as const }),
    children: n.children.map((k, i) => toStruct52(k, c, level - 1, degree - 1, waveLabel(Math.max(1, lv), i, n.pattern))),
  };
}
const nodesOf = (s: StructNode): StructNode[] => (isStructNode(s) ? [s, ...s.children.flatMap(nodesOf)] : []);
export const auditTree = (s: StructNode, bars: Bar[], closeOnlyUntil: string | null = null) => nodesOf(s).flatMap((n) => audit(n, bars, closeOnlyUntil).errors);

export function engineCounts52(c: ElliottCandle[], symbol: string, capY = false, pins: readonly string[] = [], official = false, closeOnlyUntil: string | null = null, snap: PinSnap | null = null, note?: { pin?: PinNote }): WaveCount[] {
  const bars: Bar[] = c.map((b) => ({ date: day(b.time), open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume ?? null }) as Bar);
  const asOf = bars[bars.length - 1].date, { roots } = parse52(c, { capY, official });
  const out: WaveCount[] = [], said = new Set<string>();
  const make = (n: Node52, rank: number | null): WaveCount => {
    const degree = rootDegree((Date.parse(asOf) - Date.parse(day(c[n.start.i].time))) / 864e5), s = toStruct52(n, c, CFG52.depth, DEGREES.indexOf(degree));
    const count: WaveCount = { id: `${symbol}|e52|${s.pattern}|${s.start.time}`, symbol, frame: "D", source: "engine", title: countTitle(s), rootDegree: degree, structure: s,
      createdAt: asOf, keptAt: asOf, status: "developing", rank, ...(official ? { score: n.score } : {}), pinned: false, hardInvalidation: null, projections: [] };
    count.hardInvalidation = official ? invalidation55(s) : hardInvalidation(count);
    return count;
  };
  const sound = (x: WaveCount) => !auditTree(x.structure, bars, official ? closeOnlyUntil : null).length && countStatus(x, c).status !== "invalidated" && !(official && broken55(x.structure, c));
  for (const n of roots) {
    if (out.length >= MAX_COUNTS_52 || (!official && n.score < MIN_SCORE_52)) break;
    if (n.score < MIN_SCORE_52) continue; // xung lực được xếp trước một chút nên cách đếm sau nó vẫn có thể đủ điểm
    const count = make(n, out.length + 1), s = count.structure;
    // Các phương án phải KHÁC nhau về điều đang nói: loại cấu trúc + sóng đang chạy + chiều. Cùng ý mà khác gốc thì chỉ giữ cái điểm cao nhất.
    const spec = nextWaveSpec(s), say = [s.kind, spec?.token, spec?.dir].join("|");
    // Sai luật ở bất kỳ nút nào, hoặc giá đã phá mốc cứng của chính nó, thì không được xếp hạng.
    if (said.has(say) || !sound(count)) continue;
    said.add(say);
    out.push(count);
  }
  // Cách đếm đã ghim nhưng không còn trong ba cách đứng đầu: dựng lại đúng loại cấu trúc và điểm gốc đó, giữ cho tới khi nó sai luật thật.
  for (const n of pins.length ? roots : []) {
    const id = `${symbol}|e52|${n.pattern}|${day(c[n.start.i].time)}`;
    if (!pins.includes(id) || out.some((x) => x.id === id)) continue;
    const count = make(n, null);
    if (sound(count)) out.push(count);
  }
  // EW-56: có ảnh chụp thì bản ghim dựng từ ảnh chụp, không đếm lại từ đầu.
  if (snap && official) {
    const ok = (s: StructNode) => !auditTree(s, bars, closeOnlyUntil).length && !broken55(s, c) && countStatus({ ...shell(s), hardInvalidation: invalidation55(s) }, c).status !== "invalidated";
    const shell = (s: StructNode): WaveCount => ({ id: snap.id, symbol, frame: "D", source: "engine", title: countTitle(s), rootDegree: s.degree, structure: s, createdAt: snap.at, keptAt: asOf, status: "developing", rank: null, pinned: true, hardInvalidation: null, projections: [] });
    const r = resolvePin(snap, c, roots.filter((n) => `${symbol}|e52|${n.pattern}|${day(c[n.start.i].time)}` === snap.id).map((n) => make(n, null).structure), ok,
      (s) => countStatus({ ...shell(s), hardInvalidation: invalidation55(s) }, c).reason ?? null);
    const top = out.find((x) => x.rank === 1) ?? null, k = out.findIndex((x) => x.id === snap.id);
    if (r.ok) {
      const pin = { ...shell(r.structure), hardInvalidation: invalidation55(r.structure), rank: k < 0 ? null : out[k].rank };
      if (note) note.pin = { ok: true, by: r.by, same: k >= 0 && JSON.stringify(ends(out[k].structure)) === JSON.stringify(ends(pin.structure)), top: top?.title ?? null };
      if (k < 0) out.push(pin); else out[k] = pin;
    } else if (note) note.pin = { ok: false, reason: r.reason };
    for (const x of out) x.pinned = r.ok && x.id === snap.id;
    return out;
  }
  for (const x of out) x.pinned = pins.includes(x.id);
  return out;
}

/** Điểm cuối các sóng lớn đã xong: dùng để nói máy nay đếm khác bản ghim hay không. */
const ends = (s: StructNode) => s.children.filter((k) => k.complete).map((k) => k.end.time);
/** Tình trạng bản ghim có ảnh chụp: còn giữ (máy đếm tiếp được hay không, có trùng cách đếm nay của máy không) hay đã mất và vì sao. */
export type PinNote = { ok: true; by: "engine" | "extend"; same: boolean; top: string | null } | { ok: false; reason: string };

/** Cách đếm đã ghim từ bộ cũ (v5.0/v4.2, chưa qua bộ kiểm luật này): còn trong thư viện, không làm cách đếm chính. */
export const legacy = (x: WaveCount) => x.source === "engine" && !x.id.includes("|e52|");

export function buildElliottMap52(daily: ElliottCandle[], opts: { symbol: string; prev?: WaveCount[]; /** EW-53: trần độ dài sóng Y. */ capY?: boolean; /** Id các cách đếm người dùng đã ghim. */ pins?: readonly string[]; /** EW-55: bộ luật thống nhất của bản chính thức. */ official?: boolean; closeOnlyUntil?: string | null; /** EW-56: ảnh chụp cách đếm đang ghim. */ snap?: PinSnap | null }): ElliottMap & { pin?: PinNote } {
  const asOf = daily.length ? day(daily[daily.length - 1].time) : "";
  // Cách đếm của bộ cũ không trộn vào bộ mới; chỉ giữ cách đếm người dùng, cách đã ghim và cách của chính bộ này.
  const prev = (opts.prev ?? []).filter((x) => x.source === "user" || x.pinned || x.id.includes("|e52|"));
  const base: ElliottMap = { version: ELLIOTT_V52_VERSION, bandsHash: BANDS_V1_HASH, symbol: opts.symbol, asOf, counts: prev, activeId: null, scenarios: [], error: null };
  if (daily.length < 120) return { ...base, error: "Thiếu dữ liệu (< 120 phiên)" };
  // Một nến hỏng cũng đủ đổi cách đếm hạng 1: thà nói dữ liệu lỗi.
  if (opts.official) try { normalize(daily.map((b) => ({ date: day(b.time), open: b.open, high: b.high, low: b.low, close: b.close }))); } catch (e) { return { ...base, error: `Dữ liệu giá lỗi: ${(e as Error).message}` }; }
  let fresh: WaveCount[];
  const note: { pin?: PinNote } = {};
  try { fresh = engineCounts52(daily, opts.symbol, opts.capY, opts.pins, opts.official, opts.closeOnlyUntil, opts.snap ?? null, note); } catch (e) { return { ...base, error: `Engine lỗi: ${(e as Error).message}` }; }
  const counts = syncLibrary(opts.snap ? prev.map((x) => ({ ...x, pinned: false })) : prev, fresh, daily, asOf).map((x) => (opts.snap ? { ...x, pinned: note.pin?.ok === true && x.id === opts.snap.id } : x));
  const live = counts.filter((x) => isLiveCount(x) && (x.rank != null || x.pinned)).slice(0, 5);
  return { ...base, ...note, counts, activeId: (activeCount(counts.filter((x) => !legacy(x))) ?? activeCount(counts))?.id ?? null, scenarios: live.flatMap((x) => evaluateCountScenarios(x, daily)), error: fresh.length ? null : NO_COUNT_52 };
}
