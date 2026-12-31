// T-292 — lựa chọn và lô đang giữ của chỉ báo Thời điểm và sự kiện, lưu trên trình duyệt. Dữ liệu hỏng thì về mặc định, không ném lỗi.
import type { Lot } from "../../../../lib/ta-command-center/timeEvents/model";

export const STORE_KEY = "gq.ta.timeEvents.v1";
export type Strip = "sector" | "season" | "off";
export interface Store { mode: "entry" | "hold"; lots: Record<string, Lot>; /** Dải bối cảnh dưới các làn: lựa chọn cuối là mặc định cho mọi mã (T-297). */ strip: Strip; /** Vạch hôm nay, ghim, Tết (T-301). */ lines: boolean }
const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** T-312: mốc giá lúc đặt mức sai; hỏng thì bỏ, lô vẫn giữ. */
const anchorOf = (l: Lot): Pick<Lot, "at" | "moved"> => ({ ...(l.at && DAY.test(l.at.date) && Number.isFinite(l.at.close) && l.at.close > 0 && typeof l.at.basis === "string" ? { at: { date: l.at.date, close: l.at.close, basis: l.at.basis } } : {}), ...(l.moved && DAY.test(l.moved) ? { moved: l.moved } : {}) });
export function parseStore(raw: string | null): Store {
  const out: Store = { mode: "entry", lots: {}, strip: "sector", lines: true };
  try {
    const v = JSON.parse(raw ?? "null") as (Partial<Store> & { /** Bản trước T-297. */ sector?: boolean }) | null;
    if (v?.mode === "hold") out.mode = "hold";
    if (v?.lines === false) out.lines = false;
    if (v?.strip === "season" || v?.strip === "off") out.strip = v.strip; else if (!v?.strip && v?.sector === false) out.strip = "off";
    for (const [t, l] of Object.entries(v?.lots ?? {})) if (/^[A-Z0-9]{3,10}$/.test(t) && l && DAY.test(l.buy)) out.lots[t] = { buy: l.buy, stop: typeof l.stop === "number" && Number.isFinite(l.stop) && l.stop > 0 ? l.stop : null, setAt: DAY.test(l.setAt) ? l.setAt : l.buy, ...anchorOf(l) };
  } catch { /* JSON hỏng */ }
  return out;
}
