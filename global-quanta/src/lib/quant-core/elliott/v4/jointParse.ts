// Elliott Pro v4 · EW3 — phân tích CHUNG Tuần -> Ngày (ew-v4.1).
//   Tuần đếm trước (cây v4.1 trên nến tuần gộp từ chính chuỗi ngày). Mọi pivot Tuần được đặt về đúng phiên tạo đỉnh / đáy của tuần đó;
//   cây Ngày GIỮ NGUYÊN các bậc, nhãn và cấu trúc của Tuần, chỉ chia tiếp các sóng nhỏ nhất của Tuần bằng dữ liệu ngày
//   (các bậc thang dưới thang nền Tuần). Vì vậy mỗi sóng Ngày nằm trọn trong một sóng Tuần, và hai khung không bao giờ mâu thuẫn.
//   (Khung Tháng: gộp từ cùng chuỗi theo cùng cách khi cần; EW3 đo Tuần -> Ngày — hai khung có nhãn chuẩn.)
import type { ElliottCandle } from "../elliottGet.js";
import { zigzag } from "../elliottGet.js";
import { withParseContext, type StructureScorer, type TreePivot, type WaveNode, type WaveTree } from "../v3/waveTree";
import { rungOf, rungPct } from "./degree";
import { assembleTree, buildScaleTree, nodeBuilder, WAVE_TREE_V41_VERSION, type ScaleTree } from "./scaleTree";
import { stickyBasePct } from "./waveTreeV4";

const isStruct = (n: WaveNode) => n.kind === "motive" || n.kind === "corrective";

/** Gộp nến ngày thành nến tuần (Thứ Hai → Thứ Sáu; ngày đại diện = phiên cuối tuần) + khoảng chỉ số ngày của mỗi tuần. */
export function weeklyFromDaily(daily: ElliottCandle[]): { weekly: ElliottCandle[]; ranges: [number, number][] } {
  const weekly: ElliottCandle[] = [], ranges: [number, number][] = [];
  let key = "";
  daily.forEach((b, i) => {
    const d = new Date(`${String(b.time).slice(0, 10)}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    const k = d.toISOString().slice(0, 10);
    if (k !== key) { weekly.push({ ...b }); ranges.push([i, i]); key = k; return; }
    const w = weekly[weekly.length - 1];
    w.time = b.time; w.high = Math.max(w.high, b.high); w.low = Math.min(w.low, b.low); w.close = b.close; w.volume = (w.volume ?? 0) + (b.volume ?? 0);
    ranges[ranges.length - 1][1] = i;
  });
  return { weekly, ranges };
}

export interface JointResult {
  weekly: ScaleTree | null;
  /** Cây Ngày đầy đủ: các bậc Tuần (đặt về phiên) + các bậc chia tiếp bằng dữ liệu ngày. */
  daily: ScaleTree | null;
  /** Chỉ các bậc Ngày (dưới thang nền Tuần) — dùng cho M6 "sóng Ngày lồng trong sóng Tuần". */
  dailyOnly: WaveTree | null;
}

export function buildJoint(daily: ElliottCandle[], opts: { extra?: StructureScorer | null; version?: string } = {}): JointResult {
  const none: JointResult = { weekly: null, daily: null, dailyOnly: null };
  const { weekly: wc, ranges } = weeklyFromDaily(daily);
  const weekly = buildScaleTree(wc, { extra: opts.extra, version: opts.version });
  if (!weekly || !weekly.levels[0]?.length) return { ...none, weekly };
  const wStart = wc.length - weekly.barCount;
  const toAbs = (p: TreePivot): number => {
    const [s, e] = ranges[wStart + p.i];
    let best = s;
    for (let i = s; i <= e; i++) if (p.type === "H" ? daily[i].high > daily[best].high : daily[i].low < daily[best].low) best = i;
    return best;
  };
  const dStart = toAbs(weekly.levels[0][0].start);
  const c = daily.slice(dStart);
  if (c.length < 20) return { ...none, weekly };
  const map = (p: TreePivot): TreePivot => {
    const i = toAbs(p) - dStart;
    return { i, price: p.type === "H" ? c[i].high : c[i].low, time: String(c[i].time), type: p.type, confirmed: p.confirmed, ci: null };
  };
  const kMinD = Math.min(weekly.kMin, rungOf(stickyBasePct(daily)));
  const off = weekly.kMin - kMinD;
  const roleH = new Set<number>(), roleL = new Set<number>();
  for (const p of zigzag(c, { pct: rungPct(kMinD) })) (p.type === "H" ? roleH : roleL).add(p.i);
  const lastLeaf = weekly.levels[0][weekly.levels[0].length - 1];

  return withParseContext({ roleH, roleL, strictMotive: true, edgeStart: true, extra: opts.extra ?? null }, () => {
    const B = nodeBuilder(c, kMinD, roleH, roleL);
    const memo = new Map<WaveNode, WaveNode>();
    let prevLeafKind: WaveNode["kind"] | null = null;
    const conv = (n: WaveNode, expect: WaveNode["kind"] | null): WaveNode => {
      const hit = memo.get(n);
      if (hit) return hit;
      let out: WaveNode;
      if (n.level === 0) {
        const a = map(n.start);
        B.addRole(a);
        const edge = n === lastLeaf;
        const b = edge ? null : map(n.end);
        if (b) B.addRole(b);
        out = off > 0 && (edge || b!.i > a.i) ? B.build(a, b, off, rungPct(weekly.kMin), prevLeafKind, expect) : { ...n, start: a, end: b ?? map(n.end), children: [] };
        prevLeafKind = out.kind;
      } else {
        const children = n.children.map((ch, k) => conv(ch, isStruct(n) ? B.expectChild(n, k) : n.children.length === 1 ? expect : null));
        const start = children[0]?.start ?? map(n.start), end = children[children.length - 1]?.end ?? map(n.end);
        out = { ...n, level: n.level + off, start, end, children, dir: end.price >= start.price ? 1 : -1 };
      }
      memo.set(n, out);
      return out;
    };
    const topLevel = weekly.levels.length - 1;
    const top = weekly.levels[topLevel].map((n) => conv(n, null));
    const alternates = weekly.alternates.map((a) => ({ level: a.level + off, node: conv(a.node, null) }));
    const full = assembleTree(top, topLevel + off, alternates, c, kMinD, weekly.kTop, rungPct(kMinD), opts.version ?? WAVE_TREE_V41_VERSION);
    const dl = full.levels.slice(0, off + 1);
    const dailyOnly: WaveTree | null = off > 0
      ? { ...full, levels: dl, position: dl.slice(1).map((l) => l[l.length - 1]).reverse(), alternates: [], dualLabel: null }
      : null;
    return { weekly, daily: full, dailyOnly };
  });
}
