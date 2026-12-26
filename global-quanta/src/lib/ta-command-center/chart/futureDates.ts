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

// T-247: VỊ TRÍ NẾN của một ngày, tính cả nến tương lai (nến cuối = n − 1, phiên kế tiếp = n…). Trước đây mọi phép đếm nến của hình vẽ
// chỉ tra trong nến đã có nên điểm neo ở tương lai bị kẹp về nến cuối (số nến, độ dốc kênh sai). Nhớ theo mảng nến: dựng scene chạy mỗi lần dời chuột.
const futureCache = new WeakMap<readonly { date: string }[], string[]>();
function futureOf(bars: readonly { date: string }[]): string[] {
  let f = futureCache.get(bars);
  if (!f) { f = futureDates(bars.map((b) => b.date)); futureCache.set(bars, f); }
  return f;
}
/** Phần tử cuối cùng ≤ `date` trong danh sách tăng dần; −1 nếu tất cả đều sau `date`. */
export function lastAtOrBefore(dates: readonly string[], date: string): number {
  let lo = 0, hi = dates.length - 1, ans = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (dates[m] <= date) { ans = m; lo = m + 1; } else hi = m - 1; }
  return ans;
}
/** Chỉ số nến chứa `date` (chính nó hoặc nến gần nhất trước đó), nối tiếp sang nến tương lai; −1 nếu trước nến đầu. */
export function barPosition(bars: readonly { date: string }[], date: string): number {
  const n = bars.length;
  if (!n) return -1;
  if (date > bars[n - 1].date) return n - 1 + lastAtOrBefore(futureOf(bars), date) + 1;
  let lo = 0, hi = n - 1, ans = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (bars[m].date <= date) { ans = m; lo = m + 1; } else hi = m - 1; }
  return ans;
}
/** Ngày tại vị trí nến (kể cả tương lai); null nếu ngoài phạm vi. */
export function dateAtPosition(bars: readonly { date: string }[], pos: number): string | null {
  return pos < 0 ? null : pos < bars.length ? bars[pos].date : futureOf(bars)[pos - bars.length] ?? null;
}
