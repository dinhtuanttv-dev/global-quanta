// Pring Insight v2 PI-3a (T-060, docs/reviews/T-059-pring-insight.md): HÌNH HỌC mô hình cho "Hiện trên chart".
// Chỉ đọc lại kết quả scanPatterns mà pringEventHistory đã quét (không quét thêm). Point-in-time:
//   • mô hình đã xác nhận: hình tại ĐÚNG phiên xác nhận (đầu mút đường kẹp ≤ phiên đó), kèm kết cục sau đó nếu đã có (T1 / thất bại);
//   • mô hình đang hình thành: hình tại phiên cuối t, kèm kịch bản giá "nếu đóng cửa vượt đường phá vỡ → mục tiêu 1×, vô hiệu ở biên đối diện".
// Kịch bản là mô tả quy tắc của Pring (ch6–ch7), KHÔNG phải dự báo. Nhãn: Mô tả, chưa kiểm định.
import { INSIGHT } from "./insight.js";
import { shapeOf } from "./insightShape.js";

export { shapeOf };

export const GEOMETRY = Object.freeze({ confirmedMax: 3, formingMax: 3 });

/**
 * Kịch bản giá của mô hình đang hình thành; null khi thiếu mức hoặc thứ tự mức sai chiều
 * (mua: vô hiệu < phá vỡ < mục tiêu; bán ngược lại). Backtest T-060 A3: 6/12.333 mô hình (tam giác quá điểm hội tụ) có
 * biên đối diện nằm sai phía đường phá vỡ -> trước đây giao diện sẽ in câu vô nghĩa; nay không dựng kịch bản.
 */
export function scenarioOf(s) {
  const trigger = s.levelNow, target = s.targets?.[0] ?? null, invalidation = s.invalidation;
  if (![trigger, target, invalidation].every(Number.isFinite)) return null;
  const ok = s.dir === "bull" ? invalidation < trigger && trigger < target : invalidation > trigger && trigger > target;
  return ok ? { trigger, target, invalidation } : null;
}

/**
 * Gộp mô hình lồng nhau cùng một lần phá vỡ (VD MBB 23/11/2026: hai "Tam giác giảm" cùng ngày xác nhận, cùng giá, khác điểm đầu):
 * cùng khoá nhóm -> giữ mô hình RỘNG nhất (điểm đầu sớm nhất). Giữ thứ tự thời gian của danh sách gốc. Chỉ lớp hiển thị, engine không đổi.
 */
export function dedupeWidest(list, groupOf, startOf) {
  const best = new Map();
  for (const e of list) { const g = groupOf(e), cur = best.get(g); if (!cur || startOf(e) < startOf(cur)) best.set(g, e); }
  const keep = new Set(best.values());
  return list.filter((e) => keep.has(e));
}

/**
 * T-063 PR2: mục tiêu k = 1..3 đạt SAU phá vỡ, POINT-IN-TIME — chỉ dùng nến (phá vỡ, t]; cùng vòng lặp với lifecycle
 * (đạt theo thứ tự 1× → 2× → 3×; dừng khi đóng cửa quay lại qua mức thất bại 50%). Hình đã xác nhận được chụp tại phiên xác nhận nên
 * `targetsHit` của hình gần như rỗng; hàm này tính lại tới t mà không nhìn nến sau t. Thiếu dữ liệu -> [].
 */
export function targetsHitAfter(S, t, shape) {
  const bo = shape?.breakout?.date, targets = (shape?.targets ?? []).filter(Number.isFinite), fail = shape?.failLevel;
  if (!bo || !targets.length) return [];
  let lo = 0, hi = t + 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (S.date[m] <= bo) lo = m + 1; else hi = m; } // nến đầu tiên sau phá vỡ
  const bull = shape.dir === "bull", out = [];
  for (let i = lo; i <= t && out.length < targets.length; i++) {
    if (Number.isFinite(fail) && (bull ? S.C[i] < fail : S.C[i] > fail)) break;
    while (out.length < targets.length && (bull ? S.H[i] >= targets[out.length] : S.L[i] <= targets[out.length])) out.push({ k: out.length + 1, date: S.date[i] });
  }
  return out;
}

const keyOf = (p) => `${p.type}|${p.startDate}|${p.endDate}|${p.dir}`;

/**
 * @param hist kết quả pringEventHistory(..., { keepShape: true })
 * @param current scanPatterns(S, t)
 * @returns {{ patterns: object[], mainKey: string | null, dataAsOf: string }}
 *   patterns: đang hình thành trước (gần đường phá vỡ nhất), rồi đã xác nhận (mới nhất trước).
 */
export function insightGeometry(S, t, hist, current) {
  const outcome = new Map();
  for (const x of hist.derived) if (!outcome.has(x.of)) outcome.set(x.of, { kind: x.kind, date: x.date });
  const forming = (current ?? [])
    .filter((p) => p.state === "FORMING" && Number.isFinite(p.distancePct) && Math.abs(p.distancePct) <= INSIGHT.formingNearPct)
    .sort((a, b) => Math.abs(a.distancePct) - Math.abs(b.distancePct))
    .filter((p, i, arr) => arr.findIndex((q) => q.type === p.type && q.dir === p.dir && q.levelNow === p.levelNow) === i) // cùng đường phá vỡ: giữ một
    .slice(0, GEOMETRY.formingMax)
    .map((p) => {
      const s = shapeOf(p);
      return { key: keyOf(p), kind: "forming", ...s, scenario: scenarioOf(s) };
    });
  const confirmed = dedupeWidest(hist.confirmed.filter((e) => e.shape), (e) => `${e.type}|${e.dir}|${e.date}`, (e) => e.shape.startDate)
    .slice(-GEOMETRY.confirmedMax).reverse()
    .map((e) => ({ key: e.key, kind: "confirmed", ...e.shape, confirmDate: e.date, eligible: e.eligible !== false, outcome: outcome.get(e.key) ?? null, targetsHitAfter: targetsHitAfter(S, t, e.shape) }));
  const patterns = [...forming, ...confirmed];
  return { dataAsOf: S.date[t], patterns, mainKey: patterns[0]?.key ?? null };
}
