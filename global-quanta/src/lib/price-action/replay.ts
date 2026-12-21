import { analyzeMarketPriceAction, type MarketPriceActionInput } from "./market";
import { setupLevelsConsistent } from "./view";
import { DEFAULT_PA_PARAMS } from "./params";
import type { PASetup } from "./types";

export function frame(input: MarketPriceActionInput, index: number) {
  const count = input.bars.length - (input.closed ? 0 : 1);
  if (!Number.isInteger(index) || index < 0 || index >= count) return [];
  const bars = input.bars.slice(0, index + 1);
  const result = analyzeMarketPriceAction({ ...input, bars, closed: true });
  return result?.status === "ready" ? result.setups.filter(setupLevelsConsistent).reverse() : [];
}
export interface Scenario {
  omit: "" | "volume" | "breakout" | "context" | "failed";
  entry?: number;
  stop?: number;
  target?: number;
}
// What-if overlay: never mutate engine output or create a real alert.
export function assess(s: PASetup, scenario: Scenario, close: number) {
  const entry = scenario.entry ?? s.entryReference,
    stop = scenario.stop ?? s.invalidationLevel;
  const target = scenario.target ?? s.targetReferences[0]?.price;
  const sign = s.direction === "bullish" ? 1 : -1;
  const risk = entry != null && stop != null ? sign * (entry - stop) : 0;
  const valid =
    Number.isFinite(entry) &&
    Number.isFinite(stop) &&
    (target == null || Number.isFinite(target)) &&
    entry != null &&
    stop != null &&
    entry > 0 &&
    stop > 0 &&
    risk > 0 &&
    (target == null || (target > 0 && sign * (target - entry) > 0));
  const raw = valid && target != null ? ((target - entry!) * sign) / risk : null;
  const rr = Number.isFinite(raw) ? raw : null;
  const issues: string[] = [];
  if (!valid) issues.push("Mốc không hợp lệ");
  if (scenario.omit === "context") issues.push("Thiếu vùng hoặc xu hướng");
  if (scenario.omit === "failed") issues.push("Giả định phá vỡ thất bại");
  if (s.state === "expired" || s.state === "invalidated") issues.push(s.stateReason);
  else if (
    scenario.omit === "breakout" ||
    s.state !== "triggered" ||
    (scenario.entry != null && (close - scenario.entry) * sign <= 0)
  )
    issues.push("Chưa xác nhận đóng cửa");
  if (scenario.omit === "volume" || s.volume.confirmed == null) issues.push("Thiếu xác nhận KL");
  else if (!s.volume.confirmed) issues.push("KL chưa đạt");
  if (rr == null) issues.push("Chưa đo được R:R");
  else if (rr < DEFAULT_PA_PARAMS.setup.minRewardRisk)
    issues.push("Dưới " + DEFAULT_PA_PARAMS.setup.minRewardRisk + "R");
  return { entry, stop, target, rr, issues, valid };
}
