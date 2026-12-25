// T-233 R2 (25/12/2026, cờ FEATURE_SN_V3): gom các mô hình CHỒNG NHAU trên cùng mã thành một cụm — một thẻ đại diện + các biến thể thu gọn.
// Ví dụ: ba "Tam giác đối xứng" (tiếp diễn / đảo chiều / đảo chiều) vẽ trên gần như cùng một đoạn nến.
// Luật cố định, không dò, không đổi engine hay bộ lọc nào; chỉ đổi cách HIỂN THỊ:
//   cùng cụm  ⇔  cùng loại mô hình  ∧  cùng khung  ∧  cửa sổ thời gian trùng ≥ 50% (giao / hợp)
//                ∧  (cùng hướng  ∨  loại hai chiều: tam giác đối xứng, chữ nhật — hướng do phá vỡ quyết định).
// Đại diện = phần tử đứng TRƯỚC trong danh sách đầu vào (giữ nguyên thứ tự / thứ hạng của nơi gọi).
// Nối theo bắc cầu (A~B, B~C → một cụm) để một mô hình không nằm ở hai cụm.

export interface ClusterKey {
  /** Loại mô hình (template / type). */
  kind: string;
  timeframe: string;
  dir: "bull" | "bear";
  /** Ngày ISO bắt đầu / kết thúc cửa sổ mô hình. */
  from: string;
  to: string;
}
export interface Cluster<T> { rep: T; variants: T[] }

/** Loại hai chiều: hướng chỉ rõ khi phá vỡ, nên hai bản khác hướng trên cùng đoạn nến vẫn là một mô hình. */
const BIDIR = new Set(["SYM_TRIANGLE", "RECTANGLE"]);
export const CLUSTER_MIN_OVERLAP = 0.5;

const day = (d: string) => Date.parse(`${d.slice(0, 10)}T00:00:00Z`);

/** Tỷ lệ trùng thời gian (giao / hợp, theo ngày; một mô hình 1 ngày tính là 1 ngày). */
export function timeOverlap(a: { from: string; to: string }, b: { from: string; to: string }): number {
  const a0 = day(a.from), a1 = day(a.to) + 86_400_000, b0 = day(b.from), b1 = day(b.to) + 86_400_000;
  if (![a0, a1, b0, b1].every(Number.isFinite)) return 0;
  const inter = Math.min(a1, b1) - Math.max(a0, b0);
  if (inter <= 0) return 0;
  return inter / (Math.max(a1, b1) - Math.min(a0, b0));
}

export function sameCluster(a: ClusterKey, b: ClusterKey): boolean {
  if (a.kind !== b.kind || a.timeframe !== b.timeframe) return false;
  if (a.dir !== b.dir && !BIDIR.has(a.kind)) return false;
  return timeOverlap(a, b) >= CLUSTER_MIN_OVERLAP;
}

/** Gom cụm, giữ thứ tự: cụm xếp theo vị trí đại diện; biến thể theo thứ tự đầu vào. */
export function clusterBy<T>(items: readonly T[], keyOf: (t: T) => ClusterKey): Cluster<T>[] {
  const n = items.length, keys = items.map(keyOf), parent = items.map((_, i) => i);
  const find = (i: number): number => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    if (sameCluster(keys[i], keys[j])) { const a = find(i), b = find(j); if (a !== b) parent[Math.max(a, b)] = Math.min(a, b); }
  }
  const byRoot = new Map<number, Cluster<T>>(), out: Cluster<T>[] = [];
  for (let i = 0; i < n; i++) {
    const r = find(i), c = byRoot.get(r);
    if (c) c.variants.push(items[i]);
    else { const nc = { rep: items[i], variants: [] as T[] }; byRoot.set(r, nc); out.push(nc); }
  }
  return out;
}
