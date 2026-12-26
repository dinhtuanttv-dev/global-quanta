// T-252 — NÉT KÉO TAY Ở KHUNG KHÁC (hàm thuần). Nét cọ lưu mỗi điểm = nến + phần lẻ của nến ấy ở khung lúc vẽ (`params.step`). Xem ở khung khác thì
// phần lẻ đó không còn nghĩa: nét khung Ngày mở ở khung Tuần bị co cụm và rối. Ở đây quy từng điểm về thời điểm thật rồi đặt lại vào nến đang xem.
import type { DomainPoint, DrawnPrimitive } from "../DrawingManager";
import { barPosition, dateAtPosition } from "../chart/futureDates";

const DAY = 86_400_000;
/** Bề dài một nến của khung (ms); 0 = khung lạ. */
export function stepMs(tf: string): number {
  if (tf === "D") return DAY;
  if (tf === "W") return 7 * DAY;
  if (tf === "M") return 30.4 * DAY;
  const m = /^(\d+)(m|H)$/.exec(tf);
  return m ? Number(m[1]) * (m[2] === "H" ? 60 : 1) * 60_000 : 0;
}
const intraday = (d: string) => d.length > 10;
/** Mốc đầu nến; nến ngày tính từ 9:00 giờ Việt Nam khi đặt vào khung trong ngày (nét trải trong phiên, không rơi về nửa đêm). */
const startOf = (date: string, open: boolean) => Date.parse(intraday(date) ? date : `${date}T${open ? "09" : "00"}:00:00+07:00`);

export const isStrokeShape = (p: DrawnPrimitive): boolean => p.toolType === "shape" && (p.kind === "brush" || p.kind === "highlighter");
const stepOf = (p: DrawnPrimitive): string | null => (typeof p.params?.step === "string" && stepMs(p.params.step) ? p.params.step : null);

/** Một phiên 9:00 – 14:45: bề ngang của nến ngày khi đổi qua lại với khung trong ngày. */
const SESSION = 5.75 * 3_600_000;
export function rebaseStroke(points: readonly DomainPoint[], step: string, bars: readonly { date: string }[], tf = ""): DomainPoint[] {
  const toIntraday = bars.length > 0 && intraday(bars[0].date), len = stepMs(step), span = toIntraday && step === "D" ? SESSION : len;
  return points.map((p) => {
    const t = startOf(p.date, toIntraday && !intraday(p.date)) + (p.f ?? 0) * span, day = new Date(t + 7 * 3_600_000).toISOString();
    const key = toIntraday ? `${day.slice(0, 19)}+07:00` : day.slice(0, 10), i = barPosition(bars, key), date = dateAtPosition(bars, i), next = dateAtPosition(bars, i + 1);
    if (date === null) return p; // trước nến đầu đã tải: để nguyên, bộ chiếu tự kẹp như mọi hình khác
    const session = tf === "D" && intraday(p.date), t0 = startOf(date, session), w = session ? SESSION : next ? startOf(next, false) - t0 : len, f = w > 0 ? Math.round(Math.max(0, Math.min(0.99, (t - t0) / w)) * 100) / 100 : 0;
    return { date, price: p.price, ...(f > 0 ? { f } : {}) };
  });
}

const cache = new WeakMap<DrawnPrimitive, { bars: readonly { date: string }[]; out: DrawnPrimitive }>();
/** Hình như nó hiện ở khung `tf`: nét kéo tay của khung khác được đặt lại; hình khác trả nguyên. */
export function inFrame(p: DrawnPrimitive, tf: string, bars: readonly { date: string }[]): DrawnPrimitive {
  const step = isStrokeShape(p) ? stepOf(p) : null;
  if (!step || step === tf || p.toolType !== "shape" || !bars.length) return p;
  const hit = cache.get(p);
  if (hit?.bars === bars) return hit.out;
  const out = { ...p, points: rebaseStroke(p.points, step, bars, tf) };
  cache.set(p, { bars, out });
  return out;
}
