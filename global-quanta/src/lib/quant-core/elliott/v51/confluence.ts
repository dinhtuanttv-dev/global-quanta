// EW-51 — hội tụ nhiều phép đo ĐỘC LẬP theo giá và thời gian (02-Bo-dem §4 "Hội tụ có kiểm soát"). Hàm thuần.
//   Chỉ gộp các phép đo cùng MỘT sự kiện kết thúc: cuối sóng con cuối cùng = cuối sóng cha đang chạy, chứng minh bằng đường dẫn cây.
//   Mỗi bậc góp tối đa một phép đo; các đoạn giá tham chiếu không được chồng thời gian (chung một điểm biên thì được).
//   "Độc lập" ở đây là không dùng chung đoạn giá, KHÔNG phải độc lập thống kê. Không sinh xác suất.
import { nextWaveSpec, projectStep, type Pt, type StructNode } from "../v5";
import { intersection, measurement, ratiosFor, reachedAt } from "./geometry";
import type { Bar } from "./series";

/** Quy ước dự án, khoá trước khi kiểm: sóng dự kiến dài 0,618–1,618 lần số phiên của đoạn tham chiếu. Chưa được chứng minh. */
export const TIME_WINDOW_51 = Object.freeze({ version: "ew51-time-1", lo: 0.618, hi: 1.618 });
const isStruct = (n: StructNode | undefined): n is StructNode => !!n && n.kind !== "leg" && n.children.length > 0;
export const lastIndexOf = (n: StructNode) =>
  n.kind === "motive" || ["TR", "RTR", "ETR", "T3"].includes(n.pattern ?? "") ? 5 : 3;

/** Các chuỗi nút cùng kết thúc tại một sự kiện, lớn trước nhỏ sau. */
export function terminalChains(root: StructNode): StructNode[][] {
  const chains: StructNode[][] = [];
  let chain: StructNode[] = [], cur: StructNode | undefined = root;
  while (isStruct(cur) && !(cur.complete && cur.children[cur.children.length - 1].complete)) {
    const spec = nextWaveSpec(cur), closes = spec != null && spec.index === lastIndexOf(cur);
    // Nút con chỉ chung điểm kết thúc với cha khi sóng đang chiếu của nó là sóng CUỐI của nó và chính nó là sóng đang chạy của cha.
    if (chain.length && !closes) { chains.push(chain); chain = []; }
    if (spec) chain.push(cur); else { if (chain.length) chains.push(chain); chain = []; }
    const next: StructNode | undefined = cur.children[cur.children.length - 1];
    if (!spec?.running) break; // sóng kế chưa bắt đầu -> không có cây con cho nó
    cur = next;
  }
  if (chain.length) chains.push(chain);
  return chains;
}

export interface Measure51 {
  degree: string; token: string; ratio: number; price: number;
  ref: [Pt, Pt]; from: Pt;
  /** Cửa sổ kết thúc dự kiến theo chỉ số phiên của chuỗi ngày (có thể vượt nến cuối). null = thiếu mốc trong chuỗi. */
  window: [number, number] | null;
  /** EW-55: tới mức này thì cách đếm của bậc nêu tên đã sai; null = không. */
  breaks?: string | null;
}
export interface Dropped51 { degree: string; token: string; ratio: number; reason: string }
export interface Zone51 { lo: number; hi: number; first: number; from: number; to: number; measures: Measure51[] }
export interface Confluence51 { zones: Zone51[]; /** Gần giá nhưng thời gian không giao hoặc thiếu mốc thời gian. */ priceOnly: Zone51[]; measures: Measure51[]; dropped: Dropped51[]; trials: number }

const overlaps = (a: [Pt, Pt], b: [Pt, Pt]) => a[0].time < b[1].time && b[0].time < a[1].time;

export function confluence(root: StructNode, daily: readonly Bar[], o: { log: boolean; tick: number; tolerance: number }): Confluence51 {
  const out: Confluence51 = { zones: [], priceOnly: [], measures: [], dropped: [], trials: 0 };
  const at = new Map(daily.map((d, i) => [d.date, i])), now = daily.length - 1;
  for (const chain of terminalChains(root)) {
    const levels = chain.map((node) => {
      const spec = nextWaveSpec(node)!;
      return ratiosFor(spec.kind, node.pattern).flatMap((ratio): Measure51[] => {
        const m = measurement(node, ratio, o.log);
        if (!m) {
          const r = projectStep(node, { kind: "ratio", ratio });
          out.dropped.push({ degree: node.degree, token: spec.token, ratio, reason: r.violations.map((v) => v.text).join("; ") || r.reason || "thiếu điểm gốc đã chốt" });
          return [];
        }
        const hit = reachedAt(m, daily);
        if (hit) { out.dropped.push({ degree: node.degree, token: spec.token, ratio, reason: `đã chạm ngày ${hit}` }); return []; }
        const a = at.get(m.a.time), b = at.get(m.b.time), f = at.get(m.spec.from.time);
        const d = a != null && b != null ? b - a : 0;
        const window: [number, number] | null = f != null && d > 0 ? [f + Math.max(1, Math.ceil(TIME_WINDOW_51.lo * d)), f + Math.floor(TIME_WINDOW_51.hi * d)] : null;
        if (window && window[1] <= now) { out.dropped.push({ degree: node.degree, token: spec.token, ratio, reason: "đã quá cửa sổ thời gian dự kiến" }); return []; }
        return [{ degree: node.degree, token: spec.token, ratio, price: m.price, ref: [m.a, m.b], from: m.spec.from, window }];
      });
    });
    out.measures.push(...levels.flat());
    const found: Zone51[] = [];
    const visit = (i: number, picked: Measure51[]) => {
      if (i === levels.length) {
        if (picked.length < 2) return;
        out.trials++;
        const x = intersection(picked.map((m) => m.price), o.tolerance, o.tick); if (!x) return;
        const w = picked.every((m) => m.window) ? picked.map((m) => m.window!) : null;
        const from = w ? Math.max(now + 1, ...w.map((v) => v[0])) : NaN, to = w ? Math.min(...w.map((v) => v[1])) : NaN;
        found.push({ ...x, from, to, measures: picked });
        return;
      }
      visit(i + 1, picked);
      for (const m of levels[i]) if (!picked.some((p) => overlaps(p.ref, m.ref))) visit(i + 1, [...picked, m]);
    };
    visit(0, []);
    const contains = (big: Zone51, small: Zone51) => big !== small && big.measures.length > small.measures.length && small.measures.every((m) => big.measures.includes(m));
    const timed = found.filter((z) => z.from <= z.to), rest = found.filter((z) => !(z.from <= z.to));
    out.zones.push(...timed.filter((z) => !timed.some((b) => contains(b, z))));
    out.priceOnly.push(...rest.filter((z) => !rest.some((b) => contains(b, z)) && !timed.some((b) => contains(b, z))));
  }
  out.zones.sort((a, b) => b.measures.length - a.measures.length || a.lo - b.lo);
  return out;
}
