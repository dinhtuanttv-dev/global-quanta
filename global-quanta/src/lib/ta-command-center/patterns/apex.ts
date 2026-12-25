// T-237 F6: giá của "Đỉnh tam giác" = nơi hai biên gặp nhau, nội suy CÙNG cách các biên được vẽ (theo chỉ số nến của chart / hình).
// Trước đây vòng tròn đặt ở `levelNow` (biên phá vỡ tại nến cuối) — lệch khỏi giao điểm (snapshot 15/12: trung vị 2,6%, p90 19,9%).
export interface ApexLine { d0: string; p0: number; d1: string; p1: number }

/** Trung bình giá hai biên tại chỉ số `at`; null khi không đủ hai biên vẽ được (giữ hành vi cũ ở nơi gọi). */
export function apexPriceAt(lines: readonly ApexLine[], indexOf: (d: string) => number | null | undefined, at: number): number | null {
  const v: number[] = [];
  for (const l of lines) {
    const i0 = indexOf(l.d0), i1 = indexOf(l.d1);
    if (i0 == null || i1 == null || i0 === i1) continue;
    v.push(l.p0 + ((l.p1 - l.p0) * (at - i0)) / (i1 - i0));
    if (v.length === 2) break;
  }
  return v.length === 2 && v.every(Number.isFinite) && (v[0] + v[1]) / 2 > 0 ? (v[0] + v[1]) / 2 : null;
}
