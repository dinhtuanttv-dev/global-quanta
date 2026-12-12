// @gq/quant-core · cycle3d v1.3 — gộp phiếu trùng (đặc tả mục 6, quy tắc 4). Chạy MỘT LẦN trên dev 2012–2020, rồi ghi kết quả vào cấu hình.
// Đầu vào: chuỗi trạng thái chuẩn khung W của từng trường phái, xếp cùng thứ tự (mã × tuần). Chỉ cặp có cả hai trạng thái rõ mới tính.
import { cohenKappa } from "../../cong0/gate1/kappa";
import type { CanonicalState, School } from "../core/contract";

export interface PairKappa { a: School; b: School; kappa: number | null; n: number }

export function pairKappas(series: Partial<Record<School, CanonicalState[]>>): PairKappa[] {
  const names = Object.keys(series) as School[], out: PairKappa[] = [];
  for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
    const A = series[names[i]]!, B = series[names[j]]!, a: CanonicalState[] = [], b: CanonicalState[] = [];
    for (let t = 0; t < Math.min(A.length, B.length); t++) if (A[t] !== "KHONG_RO" && B[t] !== "KHONG_RO") { a.push(A[t]); b.push(B[t]); }
    out.push({ a: names[i], b: names[j], kappa: a.length ? cohenKappa(a, b) : null, n: a.length });
  }
  return out;
}

/** Nhóm bắc cầu: cặp có kappa > threshold vào cùng nhóm. Chỉ trả nhóm từ hai thành viên trở lên. */
export function groupsByKappa(pairs: PairKappa[], threshold = 0.8): School[][] {
  const parent = new Map<School, School>();
  const find = (x: School): School => { const p = parent.get(x) ?? x; if (p === x) return x; const r = find(p); parent.set(x, r); return r; };
  for (const p of pairs) { parent.set(p.a, find(p.a)); parent.set(p.b, find(p.b)); }
  for (const p of pairs) if (p.kappa != null && p.kappa > threshold) parent.set(find(p.a), find(p.b));
  const g = new Map<School, School[]>();
  for (const s of parent.keys()) { const r = find(s); g.set(r, [...(g.get(r) ?? []), s]); }
  return [...g.values()].filter((x) => x.length > 1).map((x) => x.sort());
}
