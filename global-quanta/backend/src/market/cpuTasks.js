// T-042 L1b: các hàm thuần tốn CPU (vài trăm ms tới vài giây) có thể chạy ngoài luồng chính. Dùng chung cho worker và đường dự phòng.
import { patternDetail } from "./strategies/patternScan.js";
import { readFeatureFlags } from "./featureFlags.js";

// T-049 PI-1: chỉ nạp Pring Insight khi FEATURE_PRING_INSIGHT bật (worker đọc cùng biến môi trường) -> cờ tắt: worker y như main.
const pring = readFeatureFlags().pringInsight ? await import("./strategies/pring/insightTask.js") : null;

export const CPU_TASKS = {
  patternDetail: (symbol, series, opts) => patternDetail(symbol, series, opts),
  ...(pring ? { pringInsight: (symbol, series, opts) => pring.pringInsightDetail(symbol, series, opts) } : {}),
};
