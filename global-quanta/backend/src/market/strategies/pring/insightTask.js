// Pring Insight PI-1: tác vụ tính cho MỘT mã (chạy ngoài luồng chính qua runCpu khi FEATURE_CPU_WORKER=1).
// Đầu vào: chuỗi của screenerSeries (cùng nguồn với patternDetail) + tài liệu OBP-r1 (có thể null). Đầu ra JSON thuần.

import { preparePattern } from "./index.js";
import { buildPringInsight, pringEventHistory, pringForecast } from "./insight.js";
import { FORECAST_TABLE_W } from "./forecastTableW.js";
import { isPartialWeek, weeklyBars } from "../patternScan.js";
import { eligibility } from "./validate.js";
import { obContext } from "./obContext.js";
import { insightGeometry } from "./insightGeometry.js";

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

/**
 * PI-2: dự báo mô hình kế tiếp khung TUẦN (bảng PCF-1W). Bỏ tuần đang dở (khác khung ngày: nến tuần chưa trọn thì mô hình
 * còn đổi). Ngưỡng thanh khoản = eligibility của phiên cuối tuần, như lúc dựng bảng (docs/pring/t049/weekly-extract.mjs).
 */
/** Backtest ngoài mẫu (docs/pring/t049/weekly-backtest.mjs): bảng 2014–2021, chấm 2022–2024 mỗi 4 tuần, so nền có điều kiện theo k. */
export const WEEKLY_BACKTEST = Object.freeze({
  forecasts: 4094, brierSkill9: 0.0076, brierSkillDir: -0.0106,
  note: "Theo hướng KÉM tỷ lệ nền: khung tuần không đoán được mô hình kế tiếp tăng hay giảm — chỉ đọc như tần suất lịch sử.",
});

export function pringWeeklyForecast(bars, table = FORECAST_TABLE_W, { v2 = false } = {}) {
  let wk = weeklyBars(bars);
  const partialDropped = wk.length > 0 && isPartialWeek(bars.at(-1)?.date);
  if (partialDropped) wk = wk.slice(0, -1);
  if (wk.length < 61) return null;
  const eligD = eligibility(bars), idx = new Map(bars.map((b, i) => [b.date, i]));
  const eligible = wk.map((w) => Boolean(eligD[idx.get(w.date)]));
  const S = preparePattern(wk), t = S.n - 1;
  const hist = pringEventHistory(S, t, { lookback: 30, eligible, keepShape: v2 });
  const out = { dataAsOf: S.date[t], partialDropped, forecast: pringForecast(S, t, hist, hist.current, table), backtest: WEEKLY_BACKTEST };
  // T-060 PI-3a: hình mô hình khung tuần (ngày = phiên cuối tuần; frontend đổi sang thứ Hai bằng toChartWeekly). Cờ tắt -> không có trường.
  if (v2) out.geometry = insightGeometry(S, t, hist, hist.current);
  return out;
}

export function pringInsightDetail(symbol, series, { obpDoc = null, v2 = false } = {}) {
  const bars = cleanPatternBars(series);
  if (bars.length < 61) return null;
  const ins = buildPringInsight(preparePattern(bars), { eligible: eligibility(bars), geometry: v2 ? insightGeometry : null });
  if (!ins) return null;
  let weekly = null;
  try { weekly = pringWeeklyForecast(bars, FORECAST_TABLE_W, { v2 }); } catch { weekly = null; }
  return { symbol, ...ins, priceBasis: series?.priceBasis ?? "UNKNOWN", ob: obContext(symbol, bars, obpDoc, pringLevels(ins)), weekly };
}
