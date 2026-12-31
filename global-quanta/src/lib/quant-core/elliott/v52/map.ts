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

export function engineCounts52(c: ElliottCandle[], symbol: string, capY = false): WaveCount[] {
  const bars: Bar[] = c.map((b) => ({ date: day(b.time), open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume ?? null }) as Bar);
  const asOf = bars[bars.length - 1].date, { roots } = parse52(c, { capY });
  const out: WaveCount[] = [], said = new Set<string>();
  for (const n of roots) {
    if (out.length >= MAX_COUNTS_52 || n.score < MIN_SCORE_52) break;
    const days = (Date.parse(asOf) - Date.parse(day(c[n.start.i].time))) / 864e5, degree = rootDegree(days);
    const s = toStruct52(n, c, CFG52.depth, DEGREES.indexOf(degree));
    // Các phương án phải KHÁC nhau về điều đang nói: loại cấu trúc + sóng đang chạy + chiều. Cùng ý mà khác gốc thì chỉ giữ cái điểm cao nhất.
    const spec = nextWaveSpec(s), say = [s.kind, spec?.token, spec?.dir].join("|");
    if (said.has(say) || auditTree(s, bars).length) continue;
    const count: WaveCount = { id: `${symbol}|e52|${s.pattern}|${s.start.time}`, symbol, frame: "D", source: "engine", title: countTitle(s), rootDegree: degree, structure: s,
      createdAt: asOf, keptAt: asOf, status: "developing", rank: out.length + 1, pinned: false, hardInvalidation: null, projections: [] };
    count.hardInvalidation = hardInvalidation(count);
    // Giá đã phá mốc cứng của chính nó thì không được xếp hạng.
    if (countStatus(count, c).status === "invalidated") continue;
    said.add(say); count.rank = out.length + 1;
    out.push(count);
  }
  return out;
}

export function buildElliottMap52(daily: ElliottCandle[], opts: { symbol: string; prev?: WaveCount[]; /** EW-53: trần độ dài sóng Y. */ capY?: boolean }): ElliottMap {
  const asOf = daily.length ? day(daily[daily.length - 1].time) : "";
  // Cách đếm của bộ cũ không trộn vào bộ mới; chỉ giữ cách đếm người dùng, cách đã ghim và cách của chính bộ này.
  const prev = (opts.prev ?? []).filter((x) => x.source === "user" || x.pinned || x.id.includes("|e52|"));
  const base: ElliottMap = { version: ELLIOTT_V52_VERSION, bandsHash: BANDS_V1_HASH, symbol: opts.symbol, asOf, counts: prev, activeId: null, scenarios: [], error: null };
  if (daily.length < 120) return { ...base, error: "Thiếu dữ liệu (< 120 phiên)" };
  let fresh: WaveCount[];
  try { fresh = engineCounts52(daily, opts.symbol, opts.capY); } catch (e) { return { ...base, error: `Engine lỗi: ${(e as Error).message}` }; }
  const counts = syncLibrary(prev, fresh, daily, asOf);
  const live = counts.filter((x) => isLiveCount(x) && (x.rank != null || x.pinned)).slice(0, 5);
  return { ...base, counts, activeId: activeCount(counts)?.id ?? null, scenarios: live.flatMap((x) => evaluateCountScenarios(x, daily)), error: fresh.length ? null : NO_COUNT_52 };
}
