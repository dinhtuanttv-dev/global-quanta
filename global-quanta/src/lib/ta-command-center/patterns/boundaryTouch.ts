// T-333 (docs/pattern-labels): điểm chạm biên của tam giác / nêm / mở rộng / chữ nhật. Gateway chỉ gửi `touch` khi bật
// FEATURE_PATTERN_TOUCH; KHÔNG có trường này thì mọi hàm dưới đây trả đúng như cũ. Chỉ đổi cách vẽ, không đổi tên điểm hay số liệu.

export interface TouchPoint { date: string; price: number; touch?: boolean; name?: string; label?: string }

const nameOf = (p: TouchPoint) => p.name ?? p.label ?? "";
const day = (d: string) => d.slice(0, 10);

export const hasTouch = (points: readonly TouchPoint[]) => points.some((p) => typeof p.touch === "boolean");

/** Điểm nằm trong hình (không chạm biên): vẽ chấm, không đánh số. */
export const isInner = (p: TouchPoint) => p.touch === false;

/** Nhãn hiển thị theo đúng thứ tự mảng vào: chỉ đánh số lại các "Đỉnh n" / "Đáy n" có chạm biên, điểm trong hình để trống. */
export function touchLabels(points: readonly TouchPoint[]): string[] {
  const out = points.map(nameOf);
  if (!hasTouch(points)) return out;
  const order = points.map((_, i) => i).sort((a, b) => points[a].date.localeCompare(points[b].date));
  const seen: Record<string, number> = {};
  for (const i of order) {
    const m = /^(Đỉnh|Đáy) \d+$/.exec(out[i]);
    if (isInner(points[i])) out[i] = "";
    else if (m) { seen[m[1]] = (seen[m[1]] ?? 0) + 1; out[i] = `${m[1]} ${seen[m[1]]}`; }
  }
  return out;
}

const sideOf = (line: string) => (line === "Biên trên" ? /^Đỉnh/ : line === "Biên dưới" ? /^Đáy/ : null);

/** Số lần chạm mỗi biên; null khi không có dữ liệu chạm. */
export function touchCounts(points: readonly TouchPoint[]): { upper: number; lower: number } | null {
  if (!hasTouch(points)) return null;
  const count = (re: RegExp) => points.filter((p) => p.touch === true && re.test(nameOf(p))).length;
  return { upper: count(/^Đỉnh/), lower: count(/^Đáy/) };
}

export interface BoundPart<T> { a: { t: T; price: number }; b: { t: T; price: number }; extended: boolean }

/**
 * Cắt một đường biên thành đoạn giữa điểm chạm đầu và cuối (nét liền) và phần kéo thêm hai đầu (`extended`, nét đứt).
 * Giá trên đường nội suy theo chỉ số nến `at`. Không đủ hai điểm chạm / không phải biên -> một đoạn nguyên như cũ.
 */
export function boundaryParts<T>(line: string, a: { t: T; price: number }, b: { t: T; price: number }, points: readonly TouchPoint[], at: (t: T) => number, atDate: (date: string) => T): BoundPart<T>[] {
  const re = sideOf(line), whole = [{ a, b, extended: false }];
  if (!re || !hasTouch(points)) return whole;
  const i0 = at(a.t), i1 = at(b.t);
  if (!(i1 > i0)) return whole;
  const touched = points.filter((p) => p.touch === true && re.test(nameOf(p))).map((p) => ({ t: atDate(p.date), date: day(p.date) }))
    .sort((x, y) => x.date.localeCompare(y.date));
  if (touched.length < 2) return whole;
  const clamp = (t: T) => (at(t) <= i0 ? a : at(t) >= i1 ? b : { t, price: a.price + ((b.price - a.price) * (at(t) - i0)) / (i1 - i0) });
  const from = clamp(touched[0].t), to = clamp(touched[touched.length - 1].t);
  const out: BoundPart<T>[] = [];
  if (at(from.t) > i0) out.push({ a, b: from, extended: true });
  if (at(to.t) > at(from.t)) out.push({ a: from, b: to, extended: false });
  if (i1 > at(to.t)) out.push({ a: to, b, extended: true });
  return out;
}

/**
 * Nhãn tên biên đặt tại đầu đường có thể trùng nhãn của điểm nằm đúng chỗ đó (nhãn đáy ở dưới điểm, nhãn đỉnh ở trên).
 * Trùng -> đẩy nhãn biên ra thêm một hàng chữ; không trùng -> giữ nguyên `dy`.
 */
export function clearLineLabel(dy: number, date: string, price: number, points: readonly TouchPoint[]): number {
  const hit = points.some((p) => day(p.date) === day(date) && Math.abs(p.price - price) <= Math.abs(price) * 0.005
    && !isInner(p) && (dy > 0 ? /^Đáy/ : /^Đỉnh/).test(nameOf(p)));
  return hit ? dy + (dy > 0 ? 13 : -13) : dy;
}
