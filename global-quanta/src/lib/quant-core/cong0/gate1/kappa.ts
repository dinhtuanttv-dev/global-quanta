// Cổng 1 · độ nhất quán nhãn tay Q-07: hệ số kappa Cohen giữa hai lần gán nhãn (cần ≥ 0,6, thấp hơn thì sửa định nghĩa pha).
export function cohenKappa<T extends string>(a: readonly T[], b: readonly T[]): number {
  if (a.length !== b.length || !a.length) throw new Error("hai chuỗi nhãn phải cùng độ dài và khác rỗng");
  const n = a.length, cats = [...new Set([...a, ...b])];
  let agree = 0;
  for (let i = 0; i < n; i++) if (a[i] === b[i]) agree++;
  const po = agree / n;
  let pe = 0;
  for (const c of cats) pe += (a.filter((x) => x === c).length / n) * (b.filter((x) => x === c).length / n);
  return pe === 1 ? 1 : (po - pe) / (1 - pe);
}
export const KAPPA_MIN = 0.6;
