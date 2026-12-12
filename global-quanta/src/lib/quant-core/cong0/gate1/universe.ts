// Cổng 1 · rổ mã (Q-11): rổ kiểm định = mọi mã qua lọc thanh khoản TẠI TỪNG THỜI ĐIỂM (ADV_MIN, PRICE_MIN), gồm cả mã đã hủy niêm yết;
// tập phát triển 30 mã phân tầng sàn × nhóm ngành × tam phân vị thanh khoản (chọn có hạt giống, tái lập).
import { mulberry32 } from "../synthetic";
import type { Exchange } from "../types";

export interface UniverseMeta { ma: string; exchange: Exchange; nganh: string; adv: number; delisted?: boolean }

export function stratifiedDevSet(meta: readonly UniverseMeta[], size = 30, seed = 20261211): string[] {
  const sorted = [...meta].sort((a, b) => a.adv - b.adv);
  const tercile = new Map(sorted.map((m, i) => [m.ma, Math.min(2, Math.floor((3 * i) / Math.max(1, sorted.length)))]));
  const strata = new Map<string, string[]>();
  for (const m of meta) {
    const k = `${m.exchange}|${m.nganh}|${tercile.get(m.ma)}`;
    if (!strata.has(k)) strata.set(k, []);
    strata.get(k)!.push(m.ma);
  }
  const rnd = mulberry32(seed);
  const shuffle = <T,>(xs: T[]) => { for (let i = xs.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [xs[i], xs[j]] = [xs[j], xs[i]]; } return xs; };
  for (const k of strata.keys()) shuffle(strata.get(k)!.sort());
  // Thứ tự tầng: xen kẽ theo sàn rồi theo ngành, trộn có hạt giống trong từng sàn, để khi số tầng > size
  // không tầng nào (vd. cả sàn UPCOM) bị bỏ chỉ vì đứng cuối bảng chữ cái.
  const byEx = new Map<string, string[]>();
  for (const k of [...strata.keys()].sort()) { const ex = k.split("|")[0]; if (!byEx.has(ex)) byEx.set(ex, []); byEx.get(ex)!.push(k); }
  const groups = [...byEx.values()].map((g) => shuffle(g));
  const keys: string[] = [];
  for (let i = 0; keys.length < strata.size; i++) for (const g of groups) if (i < g.length) keys.push(g[i]);
  const out: string[] = [];
  // vòng tròn qua các tầng để phủ đều
  for (let round = 0; out.length < Math.min(size, meta.length); round++) {
    let added = false;
    for (const k of keys) { const xs = strata.get(k)!; if (round < xs.length && out.length < size) { out.push(xs[round]); added = true; } }
    if (!added) break;
  }
  return out.sort();
}

/** Tỷ lệ mã đã hủy niêm yết trong rổ (cần > 0 để tránh lệch sống sót; mục 4). */
export const delistedShare = (meta: readonly UniverseMeta[]) => (meta.length ? meta.filter((m) => m.delisted).length / meta.length : 0);
