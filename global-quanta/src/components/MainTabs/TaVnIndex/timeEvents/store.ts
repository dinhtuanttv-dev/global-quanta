// T-292 — lựa chọn và lô đang giữ của chỉ báo Thời điểm và sự kiện, lưu trên trình duyệt. Dữ liệu hỏng thì về mặc định, không ném lỗi.
import type { Lot } from "../../../../lib/ta-command-center/timeEvents/model";

export const STORE_KEY = "gq.ta.timeEvents.v1";
export interface Store { mode: "entry" | "hold"; lots: Record<string, Lot>; /** Dải ngành dưới các làn (T-293). */ sector: boolean }
const DAY = /^\d{4}-\d{2}-\d{2}$/;
export function parseStore(raw: string | null): Store {
  const out: Store = { mode: "entry", lots: {}, sector: true };
  try {
    const v = JSON.parse(raw ?? "null") as Partial<Store> | null;
    if (v?.mode === "hold") out.mode = "hold";
    if (v?.sector === false) out.sector = false;
    for (const [t, l] of Object.entries(v?.lots ?? {})) if (/^[A-Z0-9]{3,10}$/.test(t) && l && DAY.test(l.buy)) out.lots[t] = { buy: l.buy, stop: typeof l.stop === "number" && Number.isFinite(l.stop) && l.stop > 0 ? l.stop : null, setAt: DAY.test(l.setAt) ? l.setAt : l.buy };
  } catch { /* JSON hỏng */ }
  return out;
}
