// Pring Insight PI-1: tác vụ tính cho MỘT mã (chạy ngoài luồng chính qua runCpu khi FEATURE_CPU_WORKER=1).
// Đầu vào: chuỗi của screenerSeries (cùng nguồn với patternDetail) + tài liệu OBP-r1 (có thể null). Đầu ra JSON thuần.

import { preparePattern } from "./index.js";
import { buildPringInsight } from "./insight.js";
import { eligibility } from "./validate.js";
import { obContext } from "./obContext.js";

/** Làm sạch nến như patternDetail (bỏ nến tạm / giá 0, chỉnh high/low bao open/close). */
export function cleanPatternBars(series) {
  return (series?.bars ?? []).filter((b) => !b.partial && b.open > 0 && b.high > 0 && b.low > 0 && b.close > 0)
    .map((b) => ({ ...b, date: String(b.date).slice(0, 10), high: Math.max(b.high, b.open, b.close), low: Math.min(b.low, b.open, b.close), volume: Math.max(0, Number(b.volume) || 0) }));
}

/** Mức giá Pring để đối chiếu với vùng Order Block. */
function pringLevels(ins) {
  const out = [];
  const bt = ins.context.bullTrap, br = ins.context.bearTrap;
  if (bt?.failLevel) out.push({ label: "Mức thất bại (bẫy tăng)", price: bt.failLevel });
  if (bt?.breakoutLevel) out.push({ label: "Mức phá vỡ (bẫy tăng)", price: bt.breakoutLevel });
  if (br?.buy?.level) out.push({ label: "Mức phá vỡ (bẫy giảm)", price: br.buy.level });
  for (const f of ins.forecast.forming.slice(0, 2)) if (f.levelNow) out.push({ label: `Đường phá vỡ ${f.label}`, price: f.levelNow });
  return out;
}

export function pringInsightDetail(symbol, series, { obpDoc = null } = {}) {
  const bars = cleanPatternBars(series);
  if (bars.length < 61) return null;
  const ins = buildPringInsight(preparePattern(bars), { eligible: eligibility(bars) });
  if (!ins) return null;
  return { symbol, ...ins, priceBasis: series?.priceBasis ?? "UNKNOWN", ob: obContext(symbol, bars, obpDoc, pringLevels(ins)) };
}
