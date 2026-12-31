// EW-52 — bài 21 "Giả thuyết hay kế hoạch": HAI phép đo độc lập rơi vào cùng MỘT MỨC GIÁ = kế hoạch; một phép đo = giả thuyết.
//   Khác v5.1: thời gian không còn là điều kiện bắt buộc (bài học không đòi), chỉ là thông tin thêm; các bậc trên đường đang chạy đều được
//   so với nhau. "Độc lập" = không dùng chung đoạn giá tham chiếu, KHÔNG phải độc lập thống kê. Không sinh xác suất.
//   Không có cách đếm hợp lệ thì không có mục tiêu ("No count, no target"). Giá đã qua hết các mức thì phải đếm lại.
import { nextWaveSpec, positionPath, type StructNode } from "../v5";
import { TIME_WINDOW_51, type Dropped51, type Measure51 } from "../v51/confluence";
import { audit, measurement, ratiosFor, reachedAt } from "../v51/geometry";
import type { Bar } from "../v51/series";

/** Hai mức cách nhau không quá 1,5% coi là "cùng một mức". Quy ước dự án (tác giả không công bố dung sai), chốt trước khi đo. */
export const SAME_LEVEL_52 = 0.015;
export interface Plan52 { lo: number; hi: number; dir: 1 | -1; measures: Measure51[]; /** Cửa sổ thời gian của các phép đo có giao nhau không; null = thiếu mốc. */ timeMeets: boolean | null }
export interface PlanSet52 { plans: Plan52[]; hypotheses: Measure51[]; dropped: Dropped51[]; /** Bậc mà giá đã đi qua mọi mức chiếu. */ recount: string[]; pairs: number }

const overlaps = (a: Measure51, b: Measure51) => a.ref[0].time < b.ref[1].time && b.ref[0].time < a.ref[1].time;

export function plan52(root: StructNode, daily: readonly Bar[], log = true): PlanSet52 {
  const out: PlanSet52 = { plans: [], hypotheses: [], dropped: [], recount: [], pairs: 0 };
  const at = new Map(daily.map((d, i) => [d.date, i])), now = daily.length - 1, all: (Measure51 & { dir: 1 | -1; node: StructNode })[] = [];
  const path = positionPath(root);
  if (path.some((n) => audit(n, daily as Bar[], null).errors.length)) return out;
  for (const node of path) {
    const spec = nextWaveSpec(node);
    if (!spec) continue;
    const ratios = ratiosFor(spec.kind, node.pattern);
    let passed = 0;
    for (const ratio of ratios) {
      const m = measurement(node, ratio, log);
      if (!m) { out.dropped.push({ degree: node.degree, token: spec.token, ratio, reason: "vi phạm luật của cách đếm hoặc chưa có điểm gốc đã chốt" }); continue; }
      const hit = reachedAt(m, daily);
      if (hit) { passed++; out.dropped.push({ degree: node.degree, token: spec.token, ratio, reason: `đã chạm ngày ${hit}` }); continue; }
      const a = at.get(m.a.time), b = at.get(m.b.time), f = at.get(m.spec.from.time), d = a != null && b != null ? b - a : 0;
      all.push({ degree: node.degree, token: spec.token, ratio, price: m.price, ref: [m.a, m.b], from: m.spec.from, dir: spec.dir, node,
        window: f != null && d > 0 ? [f + Math.max(1, Math.ceil(TIME_WINDOW_51.lo * d)), f + Math.floor(TIME_WINDOW_51.hi * d)] : null });
    }
    if (passed === ratios.length) out.recount.push(`${node.degree} sóng ${spec.token}`);
  }
  // Gom quanh từng mức: mỗi bậc góp nhiều nhất một phép đo (gần nhất), cùng chiều, không chung đoạn tham chiếu.
  const seen = new Set<string>();
  for (const [i, m] of all.entries()) {
    const group = [m];
    const rest = all.filter((x, j) => j !== i && x.dir === m.dir).sort((x, y) => Math.abs(Math.log(x.price / m.price)) - Math.abs(Math.log(y.price / m.price)));
    for (const x of rest) {
      out.pairs++;
      const ps = [...group, x].map((g) => g.price);
      if (Math.max(...ps) / Math.min(...ps) - 1 > SAME_LEVEL_52 || group.some((g) => g.node === x.node || overlaps(g, x))) continue;
      group.push(x);
    }
    if (group.length < 2) continue;
    const key = group.map((g) => g.from.time + g.ratio).sort().join("|");
    if (seen.has(key)) continue;
    seen.add(key);
    const w = group.map((g) => g.window), prices = group.map((g) => g.price);
    out.plans.push({ lo: Math.min(...prices), hi: Math.max(...prices), dir: m.dir, measures: group,
      timeMeets: w.every((v) => v) ? Math.max(now + 1, ...w.map((v) => v![0])) <= Math.min(...w.map((v) => v![1])) : null });
  }
  out.pairs /= 2;
  const last = daily[now].close;
  out.plans.sort((a, b) => b.measures.length - a.measures.length || Math.abs(Math.log(a.lo / last)) - Math.abs(Math.log(b.lo / last)));
  const used = new Set(out.plans.flatMap((p) => p.measures));
  out.hypotheses = all.filter((m) => !used.has(m)).sort((a, b) => Math.abs(Math.log(a.price / last)) - Math.abs(Math.log(b.price / last)));
  return out;
}
