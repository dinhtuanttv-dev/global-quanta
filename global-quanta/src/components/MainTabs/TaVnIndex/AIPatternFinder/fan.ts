import type { SceneItem } from "../../../../lib/ta-command-center/chart/scene";
export type AnalogFan = {
  horizons: number[];
  p25: number[];
  p50: number[];
  p75: number[];
  /** Số mẫu tương tự đã đi hết 20 phiên, và số đợt 20 phiên khác nhau mà chúng rơi vào. */
  count: number;
  periods?: number;
  /** Mặt bằng mọi mã, đã theo độ biến động của mã này, ở phiên 20. */
  base?: { p25: number; p50: number; p75: number } | null;
};
export type FanTarget = { analogFan: AnalogFan; ticker: string; asOf: string };
export function fanBlockReason(
  basis: string | null,
  forming: boolean,
  provisional: boolean,
  source?: { partialToday?: boolean; isStale?: boolean } | null,
) {
  if (basis !== "ADJUSTED_CUMULATIVE") return "Cần giá điều chỉnh cộng dồn";
  if (source?.isStale) return "Nguồn giá đã cũ";
  if (forming || provisional || source?.partialToday) return "Chờ nến ngày chính thức";
  return null;
}
export function fanScene(
  target: FanTarget | undefined,
  ticker: string,
  last?: { date: string; close: number; partial?: boolean },
): SceneItem[] {
  if (
    !target ||
    target.ticker !== ticker ||
    !last ||
    last.partial ||
    last.date !== target.asOf ||
    !(last.close > 0)
  )
    return [];
  const f = target.analogFan;
  if (
    f.count < 8 ||
    f.horizons.length !== 20 ||
    !f.horizons.every(
      (k, i) =>
        k === i + 1 &&
        [f.p25[i], f.p50[i], f.p75[i]].every(Number.isFinite) &&
        f.p25[i] > -1 &&
        f.p25[i] <= f.p50[i] &&
        f.p50[i] <= f.p75[i],
    )
  )
    return [];
  return [
    {
      kind: "cone",
      fitScale: true,
      from: last.date,
      fromPrice: last.close,
      steps: f.horizons.map((k, i) => ({
        k,
        lo: last.close * (1 + f.p25[i]),
        mid: last.close * (1 + f.p50[i]),
        hi: last.close * (1 + f.p75[i]),
      })),
      fill: "rgba(148,163,184,.14)",
      stroke: "#94a3b8",
      midColor: "#cbd5e1",
    },
  ];
}
