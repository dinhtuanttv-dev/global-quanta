// T-237 G1/G2 — trình bày thẻ Smart Note: ngày dd/mm/yyyy, giá, khoảng cách so mức phá vỡ, cỡ chữ SVG cố định theo px thật.
// Chỉ hiển thị: không đổi dữ liệu bộ lọc hay phép tính nào.

/** "2026-12-25" -> "25/12/2026"; chuỗi khác giữ nguyên. */
export const vnDay = (d: string | null | undefined): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d ?? "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : d ?? "";
};

export const fmtPrice = (v: number) => (Math.abs(v) >= 1000 ? Math.round(v).toLocaleString("vi-VN") : v.toLocaleString("vi-VN", { maximumFractionDigits: 2 }));

/** % của mức so với mức phá vỡ / pivot (T12: "Mục tiêu 2" cao +61% trông ngang hàng mục tiêu 1). Null khi không tính được. */
export function pctFromPivot(price: number, pivot: number | null | undefined): number | null {
  if (!pivot || pivot <= 0 || !Number.isFinite(price)) return null;
  const p = (price / pivot - 1) * 100;
  return Math.abs(p) < 0.05 ? null : Math.round(p);
}
export const signedPct = (p: number) => `${p > 0 ? "+" : ""}${p}%`;

/** Cỡ chữ trong viewBox rộng `vbWidth` để chữ luôn cao `px` pixel thật khi SVG đang rộng `cssWidth` (G4). Chưa đo được -> `px`. */
export const svgFont = (px: number, cssWidth: number | null, vbWidth = 300) => (cssWidth && cssWidth > 0 ? (px * vbWidth) / cssWidth : px);

/** G4: tách nhãn mức giá đè nhau. Trả vị trí mới theo đúng thứ tự đầu vào, cách nhau ≥ `gap`, nằm trong [min, max]. */
export function spreadLabels(ys: readonly number[], gap: number, min: number, max: number): number[] {
  const order = ys.map((_, i) => i).sort((a, b) => ys[a] - ys[b]);
  const g = order.length > 1 ? Math.min(gap, (max - min) / (order.length - 1)) : gap; // quá nhiều nhãn: chia đều
  const out = new Array<number>(ys.length);
  let prev = -Infinity;
  for (const i of order) { prev = Math.max(ys[i], prev + g, min); out[i] = prev; }
  let next = Infinity;
  for (let k = order.length - 1; k >= 0; k--) { const i = order[k]; next = Math.min(out[i], next - g, max); out[i] = next; }
  return out;
}

type Bar = readonly [string, number, number, number, number, ...unknown[]];
type Pt = { label: string; date: string; price: number };
type Ln = { a: { date: string; price: number }; b: { date: string; price: number } };

/** T11 (mô tả): số điểm nêm / tam giác cách biên CỦA NÓ hơn nửa bề rộng mô hình tại nến đó (nội suy theo số nến). */
export function hollowPoints(points: readonly Pt[], lines: readonly Ln[], bars: readonly Bar[]): number {
  if (lines.length < 2 || bars.length < 2) return 0;
  const at = (d: string) => { let k = -1; for (let i = 0; i < bars.length && bars[i][0] <= d; i++) k = i; return k; };
  let n = 0;
  for (const p of points) {
    const top = /^Đỉnh/.test(p.label), bottom = /^Đáy/.test(p.label), k = at(p.date);
    if ((!top && !bottom) || k < 0) continue;
    const vals = lines.slice(0, 2).map((l) => {
      const a = at(l.a.date), b = at(l.b.date);
      return a < 0 || b < 0 || a === b ? null : l.a.price + ((l.b.price - l.a.price) * (k - a)) / (b - a);
    });
    if (vals.some((v) => v == null)) continue;
    const hi = Math.max(...(vals as number[])), lo = Math.min(...(vals as number[]));
    if (hi > lo && (top ? hi - p.price : p.price - lo) / (hi - lo) > 0.5) n++;
  }
  return n;
}

/** T10 / N7: mô hình vừa thất bại cùng loại, cùng khung, chồng thời gian với thẻ -> thẻ mới có thể là vẽ lại. */
export function redrawOf<E extends { type: string; timeframe: string; endDate: string; failDate: string | null }>(
  m: { template: string; timeframe: string; window: { from: string } }, ended: readonly E[] | undefined,
): E | null {
  return ended?.find((e) => e.type === m.template && e.timeframe === m.timeframe && e.endDate >= m.window.from) ?? null;
}
