// T-042 L1b: các hàm thuần tốn CPU (vài trăm ms tới vài giây) có thể chạy ngoài luồng chính. Dùng chung cho worker và đường dự phòng.
import { patternDetail } from "./strategies/patternScan.js";

export const CPU_TASKS = {
  patternDetail: (symbol, series, opts) => patternDetail(symbol, series, opts),
};
