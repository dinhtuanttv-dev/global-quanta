// Elliott Pro v5 · EV1 — bộ chiếu sóng có ràng buộc luật (Y-5), dải VN (Y-6), mốc kích hoạt (I-2) và "Tới một mức" (đảo ngược).
import type { RuleCheck } from "../patterns";
import { BAND_TITLE, bandZone, empiricalBands, type Band } from "./bands";
import { checkRules, nextWaveSpec, type WaveSpec } from "./rules";
import { pointsOf, positionPath } from "./structure";
import type { HardLevel, ProjForm, ProjStep, Pt, StructNode, WaveCount } from "./types";

export interface ProjectResult {
  ok: boolean;
  step: ProjStep | null;
  spec: WaveSpec | null;
  /** Luật cứng bị vi phạm (bước bị TỪ CHỐI khi không rỗng). */
  violations: RuleCheck[];
  /** Mốc kích hoạt theo giá ĐÓNG CỬA (ew-scn-1.0): điểm cuối sóng cùng hướng gần nhất trước điểm gốc đo. */
  trigger: { price: number } | null;
  /** Mức vô hiệu của phương án: điểm gốc đo (giá quay về quá điểm này thì sóng chiếu không còn). */
  invalidation: HardLevel | null;
  reason?: string;
}

const fmt = (v: number) => Math.round(v).toLocaleString("vi-VN");

/**
 * Chiếu sóng kế tiếp (hoặc sóng đang chạy) của cấu trúc làm việc tới một tỷ lệ hoặc một giá.
 * Từ chối khi: không có sóng để chiếu, ngược hướng, hoặc vi phạm luật cứng của sách (dùng chung bộ luật engine).
 */
export function projectStep(work: StructNode, end: { kind: "ratio"; ratio: number } | { kind: "price"; price: number }, form: ProjForm = "straight"): ProjectResult {
  const spec = nextWaveSpec(work);
  if (!spec || !(spec.refLen > 0)) return { ok: false, step: null, spec, violations: [], trigger: null, invalidation: null, reason: "Cấu trúc đã đủ sóng hoặc chưa đủ điểm để chiếu" };
  const price = end.kind === "ratio" ? spec.from.price + spec.dir * end.ratio * spec.refLen : end.price;
  const ratio = (spec.dir * (price - spec.from.price)) / spec.refLen;
  if (!Number.isFinite(price) || !Number.isFinite(ratio) || !(ratio > 0) || !(price > 0)) return { ok: false, step: null, spec, violations: [], trigger: null, invalidation: null, reason: "Mức chiếu không hợp lệ hoặc ngược hướng sóng" };
  const pts: Pt[] = pointsOf(work).slice(0, spec.index);
  // Điểm chiếu chưa có ngày. Tam giác xét hội tụ / phân kỳ của hai biên tại ĐIỂM D (chỗ xa nhất đã biết): ngoại suy tới ngày giả 9999 làm hai biên
  // luôn cắt nhau rồi rẽ ra, nên sóng E trước đây không bao giờ chiếu được (EW-51).
  const tri = work.kind === "corrective" && spec.index === 5;
  pts.push({ time: tri ? pts[4].time : "9999-12-31", price });
  // Số sóng con của sóng đầu (A / W) khi đã xong và đếm được; sóng đang chiếu chưa có sóng con -> không truyền (không chấm).
  const first = work.children[0];
  const aWaves = first && first.complete && (first.children.length === 3 || first.children.length === 5) ? first.children.length : null;
  const violations = checkRules(work.kind, work.pattern, pts, { aWaves });
  const b: Band | null = spec.kind ? empiricalBands(spec.kind) : null;
  const step: ProjStep = {
    wave: spec.token, form, end, price, ratio,
    band: b ? { kind: b.kind, p25: b.p25, p75: b.p75, n: b.n, coverage: b.coverage } : null,
  };
  // Mốc kích hoạt: sóng chiếu cùng hướng với sóng (index − 2) -> đóng cửa vượt điểm cuối sóng đó xác nhận sóng mới đang chạy
  // (sóng 3: vượt cuối sóng 1; sóng 5: vượt cuối sóng 3; sóng C: thủng cuối A). Sóng 2 / B không có mốc (chỉ mô tả).
  const all = pointsOf(work);
  const trigPt = spec.index >= 3 ? all[spec.index - 2] : null;
  const trigger = trigPt && spec.dir * (price - trigPt.price) > 0 ? { price: trigPt.price } : null;
  const invalidation: HardLevel = { price: spec.from.price, side: spec.dir > 0 ? "below" : "above",
    text: `${spec.dir > 0 ? "Thủng" : "Vượt"} điểm gốc sóng ${spec.token} ${fmt(spec.from.price)}` };
  return { ok: violations.length === 0, step, spec, violations, trigger, invalidation };
}

/** Dải giá 25–75% (và 10–90%) cho sóng cần chiếu của cấu trúc làm việc. */
export function projectBand(work: StructNode): { spec: WaveSpec; band: Band; p25: number; p50: number; p75: number; p10: number; p90: number; book: number } | null {
  const spec = nextWaveSpec(work);
  if (!spec?.kind || !(spec.refLen > 0)) return null;
  const b = empiricalBands(spec.kind);
  if (!b) return null;
  const at = (r: number) => spec.from.price + spec.dir * r * spec.refLen;
  return { spec, band: b, p10: at(b.p10), p25: at(b.p25), p50: at(b.p50), p75: at(b.p75), p90: at(b.p90), book: at(b.book) };
}

export interface ReverseHit { countId: string; title: string; work: StructNode; token: string; ratio: number; zone: string | null; bandTitle: string | null; violations: RuleCheck[] }

/** "Tới một mức": với mỗi cách đếm còn hiệu lực, sóng nào ở bậc nào cần mức giá này, tỷ lệ bao nhiêu, nằm đâu trong dải VN. */
export function reverseProject(price: number, library: WaveCount[]): ReverseHit[] {
  const out: ReverseHit[] = [];
  for (const c of library) {
    if (c.status === "invalidated" || c.status === "archived") continue;
    for (const work of positionPath(c.structure)) {
      const r = projectStep(work, { kind: "price", price });
      if (!r.step || !r.spec) continue;
      const b = r.spec.kind ? empiricalBands(r.spec.kind) : null;
      out.push({ countId: c.id, title: c.title, work, token: r.spec.token, ratio: r.step.ratio, zone: b ? bandZone(b, r.step.ratio) : null,
        bandTitle: r.spec.kind ? BAND_TITLE[r.spec.kind] : null, violations: r.violations });
    }
  }
  return out;
}
