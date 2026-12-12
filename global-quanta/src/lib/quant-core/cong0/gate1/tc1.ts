// Cổng 1 · TC-1 (mục 2): gộp mọi SỰ KIỆN mua Phù hợp / Rất phù hợp trên tập khóa; lợi nhuận vượt VN-Index sau HORIZON phiên, đã trừ
// COST_RT, trừ giả dược. Đạt khi cận dưới CI 90% > 0 VÀ điểm ≥ +0,5% / 20 phiên, hai nửa tập khóa cùng dấu, n ≥ 200 (ít hơn: không kết luận).
import { bootstrapCi, type Ci, type Obs } from "./stats";

export const TC1 = { minEffect: 0.005, minN: 200, level: 0.9 } as const;

export type Verdict = "DAT" | "KHONG_DAT" | "KHONG_KET_LUAN";
export interface Tc1Result { n: number; ci: Ci | null; halves: [number, number] | null; sameSign: boolean | null; verdict: Verdict; reasons: string[] }

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);

export function runTc1(obs: readonly Obs[], calendar: readonly string[], opts: { lockStart: string; seed?: number; reps?: number; minN?: number } ): Tc1Result {
  const xs = obs.filter((o) => o.date >= opts.lockStart);
  const minN = opts.minN ?? TC1.minN;
  const reasons: string[] = [];
  if (xs.length < minN) return { n: xs.length, ci: null, halves: null, sameSign: null, verdict: "KHONG_KET_LUAN", reasons: [`chỉ có ${xs.length} sự kiện, cần ít nhất ${minN}`] };
  const ci = bootstrapCi(xs, calendar, TC1.level, { seed: opts.seed, reps: opts.reps });
  const dates = [...new Set(xs.map((o) => o.date))].sort();
  const t0 = Date.parse(dates[0]), t1 = Date.parse(dates[dates.length - 1]), mid = new Date((t0 + t1) / 2).toISOString().slice(0, 10);
  const h1 = mean(xs.filter((o) => o.date <= mid).map((o) => o.value)), h2 = mean(xs.filter((o) => o.date > mid).map((o) => o.value));
  const sameSign = Number.isFinite(h1) && Number.isFinite(h2) && Math.sign(h1) === Math.sign(h2) && h1 !== 0;
  if (!(ci.lo > 0)) reasons.push("cận dưới CI 90% không lớn hơn 0");
  if (!(ci.point >= TC1.minEffect)) reasons.push("ước lượng điểm dưới +0,5% / 20 phiên");
  if (!sameSign) reasons.push("hai nửa tập khóa khác dấu");
  return { n: xs.length, ci, halves: [h1, h2], sameSign, verdict: reasons.length ? "KHONG_DAT" : "DAT", reasons };
}
