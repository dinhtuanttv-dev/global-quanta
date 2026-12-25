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
