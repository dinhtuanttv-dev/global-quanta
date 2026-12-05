// SN3 (05/12/2026): NGÀY TƯƠNG LAI bên phải nến cuối — để hình vẽ / kéo điểm neo vượt qua nến cuối (như TradingView).
// Trước đây chuột ở vùng trống bên phải bị kẹp về nến cuối vì hình vẽ lưu theo ngày nến thật và tương lai chưa có ngày.
// Nhịp theo chính chuỗi nến: ngày → ngày giao dịch tiếp theo (bỏ T7, CN và ngày nghỉ lễ VN theo quy tắc — vn-trading-calendar);
// tuần → +7 ngày; tháng → cùng ngày tháng sau. Nến trong ngày (có giờ) → không sinh (giữ kẹp như cũ). Hàm thuần.
import { ruleHolidaySet } from "../../cotuc/vn-trading-calendar";

const DAY = 86_400_000;
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const ts = (d: string) => Date.parse(`${d.slice(0, 10)}T00:00:00Z`);

export type Cadence = "D" | "W" | "M" | "intraday";
/** Nhịp của chuỗi ngày: trung vị khoảng cách 10 nến cuối. */
export function cadenceOf(dates: readonly string[]): Cadence {
  if (dates.length && dates[dates.length - 1].length > 10) return "intraday";
  const gaps: number[] = [];
  for (let i = Math.max(1, dates.length - 10); i < dates.length; i++) gaps.push((ts(dates[i]) - ts(dates[i - 1])) / DAY);
  if (!gaps.length) return "D";
  const g = gaps.sort((a, b) => a - b)[gaps.length >> 1];
  return g <= 4 ? "D" : g <= 10 ? "W" : "M";
}

/** `n` ngày tương lai sau ngày cuối của chuỗi, theo nhịp của chuỗi. Rỗng khi chuỗi rỗng hoặc nến trong ngày. */
export function futureDates(dates: readonly string[], n = 300): string[] {
  if (!dates.length || n <= 0) return [];
  const cad = cadenceOf(dates);
  if (cad === "intraday") return [];
  const last = ts(dates[dates.length - 1]);
  const out: string[] = [];
  if (cad === "D") {
    const y = new Date(last).getUTCFullYear();
    const hol = ruleHolidaySet(y, y + 3);
    for (let t = last + DAY; out.length < n; t += DAY) {
      const wd = new Date(t).getUTCDay(), d = iso(t);
      if (wd !== 0 && wd !== 6 && !hol.has(d)) out.push(d);
    }
  } else if (cad === "W") {
    for (let k = 1; k <= n; k++) out.push(iso(last + 7 * k * DAY));
  } else {
    const d0 = new Date(last);
    for (let k = 1; k <= n; k++) out.push(iso(Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth() + k, Math.min(d0.getUTCDate(), 28))));
  }
  return out;
}
